use std::path::Path;
use std::sync::Mutex;

use chrono::{SecondsFormat, Utc};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

const MIGRATION_0001: &str = include_str!("../migrations/0001_init.sql");

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EntrySummary {
    pub id: String,
    pub slug: String,
    pub title: String,
    pub bucket: String,
    pub tag: String,
    pub summary: String,
    pub cover_url: Option<String>,
    pub overhang_feature: i64,
    pub draft: i64,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RevisionSummary {
    pub id: String,
    pub title: String,
    pub summary: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EntryDetail {
    pub id: String,
    pub slug: String,
    pub title: String,
    pub bucket: String,
    pub tag: String,
    pub summary: String,
    pub body_md: String,
    pub cover_url: Option<String>,
    pub overhang_feature: i64,
    pub draft: i64,
    pub created_at: String,
    pub updated_at: String,
    pub revisions: Vec<RevisionSummary>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateItem {
    pub id: String,
    pub slug: String,
    pub title: String,
    pub bucket: String,
    pub tag: String,
    pub date: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MediaItem {
    pub id: String,
    pub filename: String,
    pub url: String,
    pub slot: String,
    pub width: i64,
    pub height: i64,
    pub size_bytes: i64,
    pub caption: String,
    pub hover_text: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct MediaUpdatePayload {
    pub slot: String,
    pub caption: String,
    #[serde(default)]
    pub hover_text: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct EntryPayload {
    pub slug: String,
    pub title: String,
    pub bucket: String,
    pub tag: String,
    pub summary: String,
    pub body_md: String,
    pub cover_url: Option<String>,
    #[serde(default)]
    pub overhang_feature: i64,
    #[serde(default)]
    pub draft: i64,
}

#[derive(Debug)]
pub enum DbError {
    Validation(String),
    Conflict(String),
    Internal(String),
}

impl From<rusqlite::Error> for DbError {
    fn from(err: rusqlite::Error) -> Self {
        match &err {
            rusqlite::Error::SqliteFailure(sqlite_err, _)
                if sqlite_err.code == rusqlite::ErrorCode::ConstraintViolation =>
            {
                DbError::Conflict("entry slug or constraint already exists".to_string())
            }
            _ => DbError::Internal(err.to_string()),
        }
    }
}

pub struct Database {
    conn: Mutex<Connection>,
}

impl Database {
    pub fn open(path: &Path) -> Result<Self, rusqlite::Error> {
        if let Some(parent) = path.parent() {
            if !parent.as_os_str().is_empty() {
                let _ = std::fs::create_dir_all(parent);
            }
        }

        let conn = Connection::open(path)?;
        conn.execute_batch(
            "
            PRAGMA journal_mode = WAL;
            PRAGMA synchronous = NORMAL;
            PRAGMA foreign_keys = ON;
            PRAGMA busy_timeout = 5000;
            ",
        )?;
        conn.execute_batch(MIGRATION_0001)?;

        // Idempotent column migration for existing databases created prior to hover_text
        let has_hover_text: bool = {
            let mut stmt = conn.prepare("PRAGMA table_info(media)")?;
            let cols = stmt.query_map([], |row| row.get::<_, String>(1))?;
            let found = cols.filter_map(Result::ok).any(|name| name == "hover_text");
            found
        };
        if !has_hover_text {
            conn.execute_batch(
                "ALTER TABLE media ADD COLUMN hover_text TEXT NOT NULL DEFAULT '';",
            )?;
        }

        Ok(Self {
            conn: Mutex::new(conn),
        })
    }

    pub fn health_check(&self) -> Result<(), DbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Internal("db lock poisoned".to_string()))?;
        let val: i64 = conn.query_row("SELECT 1", [], |row| row.get(0))?;
        if val == 1 {
            Ok(())
        } else {
            Err(DbError::Internal("unexpected health probe output".to_string()))
        }
    }

    pub fn checkpoint(&self) -> Result<(), DbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Internal("db lock poisoned".to_string()))?;
        conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);")?;
        Ok(())
    }

    pub fn list_published_entries(
        &self,
        bucket: Option<&str>,
        tag: Option<&str>,
    ) -> Result<Vec<EntrySummary>, DbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Internal("db lock poisoned".to_string()))?;

        let mut stmt = conn.prepare(
            "
            SELECT id, slug, title, bucket, tag, summary, cover_url, overhang_feature, draft, created_at, updated_at
            FROM entries
            WHERE draft = 0
              AND (?1 IS NULL OR bucket = ?1)
              AND (?2 IS NULL OR tag = ?2)
            ORDER BY created_at DESC, rowid DESC
            ",
        )?;

        let rows = stmt.query_map(params![bucket, tag], row_to_summary)?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    pub fn list_all_entries_admin(&self) -> Result<Vec<EntrySummary>, DbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Internal("db lock poisoned".to_string()))?;

        let mut stmt = conn.prepare(
            "
            SELECT id, slug, title, bucket, tag, summary, cover_url, overhang_feature, draft, created_at, updated_at
            FROM entries
            ORDER BY created_at DESC, rowid DESC
            ",
        )?;

        let rows = stmt.query_map([], row_to_summary)?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    pub fn get_published_entry_by_slug(
        &self,
        slug: &str,
    ) -> Result<Option<EntryDetail>, DbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Internal("db lock poisoned".to_string()))?;

        let entry = conn
            .query_row(
                "
                SELECT id, slug, title, bucket, tag, summary, body_md, cover_url, overhang_feature, draft, created_at, updated_at
                FROM entries
                WHERE slug = ?1 AND draft = 0
                ",
                params![slug],
                row_to_detail_without_revisions,
            )
            .optional()?;

        match entry {
            Some(mut detail) => {
                detail.revisions = fetch_revisions(&conn, &detail.id)?;
                Ok(Some(detail))
            }
            None => Ok(None),
        }
    }

    pub fn get_entry_by_id_admin(&self, id: &str) -> Result<Option<EntryDetail>, DbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Internal("db lock poisoned".to_string()))?;

        let entry = conn
            .query_row(
                "
                SELECT id, slug, title, bucket, tag, summary, body_md, cover_url, overhang_feature, draft, created_at, updated_at
                FROM entries
                WHERE id = ?1
                ",
                params![id],
                row_to_detail_without_revisions,
            )
            .optional()?;

        match entry {
            Some(mut detail) => {
                detail.revisions = fetch_revisions(&conn, &detail.id)?;
                Ok(Some(detail))
            }
            None => Ok(None),
        }
    }

    pub fn list_updates(&self, limit: i64) -> Result<Vec<UpdateItem>, DbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Internal("db lock poisoned".to_string()))?;

        let mut stmt = conn.prepare(
            "
            SELECT id, slug, title, bucket, tag, created_at
            FROM entries
            WHERE draft = 0
            ORDER BY created_at DESC, rowid DESC
            LIMIT ?1
            ",
        )?;

        let rows = stmt.query_map(params![limit], |row| {
            let created_at: String = row.get(5)?;
            let date = created_at
                .get(..10)
                .unwrap_or(&created_at)
                .replace('-', ".");
            Ok(UpdateItem {
                id: row.get(0)?,
                slug: row.get(1)?,
                title: row.get(2)?,
                bucket: row.get(3)?,
                tag: row.get(4)?,
                date,
            })
        })?;

        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    pub fn create_entry(&self, payload: &EntryPayload) -> Result<EntryDetail, DbError> {
        validate_entry_payload(payload)?;

        let mut conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Internal("db lock poisoned".to_string()))?;

        let now = now_iso();
        let entry_id = Uuid::new_v4().to_string();
        let rev_id = Uuid::new_v4().to_string();
        let overhang = if payload.overhang_feature != 0 { 1 } else { 0 };
        let draft = if payload.draft != 0 { 1 } else { 0 };

        let tx = conn.transaction()?;
        tx.execute(
            "
            INSERT INTO entries (id, slug, title, bucket, tag, summary, body_md, cover_url, overhang_feature, draft, created_at, updated_at)
            VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?11)
            ",
            params![
                entry_id,
                payload.slug,
                payload.title.trim(),
                payload.bucket,
                payload.tag,
                payload.summary.trim(),
                payload.body_md,
                payload.cover_url,
                overhang,
                draft,
                now
            ],
        )?;

        tx.execute(
            "
            INSERT INTO revisions (id, entry_id, title, summary, body_md, created_at)
            VALUES (?1, ?2, ?3, ?4, ?5, ?6)
            ",
            params![
                rev_id,
                entry_id,
                payload.title.trim(),
                payload.summary.trim(),
                payload.body_md,
                now
            ],
        )?;
        tx.commit()?;

        let detail = conn.query_row(
            "
            SELECT id, slug, title, bucket, tag, summary, body_md, cover_url, overhang_feature, draft, created_at, updated_at
            FROM entries
            WHERE id = ?1
            ",
            params![entry_id],
            row_to_detail_without_revisions,
        )?;
        let revisions = fetch_revisions(&conn, &detail.id)?;
        Ok(EntryDetail { revisions, ..detail })
    }

    pub fn update_entry(
        &self,
        id: &str,
        payload: &EntryPayload,
    ) -> Result<Option<EntryDetail>, DbError> {
        validate_entry_payload(payload)?;

        let mut conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Internal("db lock poisoned".to_string()))?;

        let now = now_iso();
        let rev_id = Uuid::new_v4().to_string();
        let overhang = if payload.overhang_feature != 0 { 1 } else { 0 };
        let draft = if payload.draft != 0 { 1 } else { 0 };

        let tx = conn.transaction()?;
        let affected = tx.execute(
            "
            UPDATE entries
            SET slug = ?2,
                title = ?3,
                bucket = ?4,
                tag = ?5,
                summary = ?6,
                body_md = ?7,
                cover_url = ?8,
                overhang_feature = ?9,
                draft = ?10,
                updated_at = ?11
            WHERE id = ?1
            ",
            params![
                id,
                payload.slug,
                payload.title.trim(),
                payload.bucket,
                payload.tag,
                payload.summary.trim(),
                payload.body_md,
                payload.cover_url,
                overhang,
                draft,
                now
            ],
        )?;

        if affected == 0 {
            return Ok(None);
        }

        tx.execute(
            "
            INSERT INTO revisions (id, entry_id, title, summary, body_md, created_at)
            VALUES (?1, ?2, ?3, ?4, ?5, ?6)
            ",
            params![
                rev_id,
                id,
                payload.title.trim(),
                payload.summary.trim(),
                payload.body_md,
                now
            ],
        )?;
        tx.commit()?;

        let detail = conn.query_row(
            "
            SELECT id, slug, title, bucket, tag, summary, body_md, cover_url, overhang_feature, draft, created_at, updated_at
            FROM entries
            WHERE id = ?1
            ",
            params![id],
            row_to_detail_without_revisions,
        )?;
        let revisions = fetch_revisions(&conn, &detail.id)?;
        Ok(Some(EntryDetail { revisions, ..detail }))
    }

    pub fn delete_entry(&self, id: &str) -> Result<bool, DbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Internal("db lock poisoned".to_string()))?;
        let affected = conn.execute("DELETE FROM entries WHERE id = ?1", params![id])?;
        Ok(affected > 0)
    }

    pub fn insert_media(
        &self,
        filename: &str,
        slot: &str,
        width: u32,
        height: u32,
        size_bytes: usize,
        caption: &str,
        hover_text: &str,
    ) -> Result<MediaItem, DbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Internal("db lock poisoned".to_string()))?;

        let id = Uuid::new_v4().to_string();
        let now = now_iso();
        let trimmed_caption = caption.trim();
        let trimmed_hover = hover_text.trim();

        conn.execute(
            "
            INSERT INTO media (id, filename, slot, width, height, size_bytes, caption, hover_text, created_at)
            VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
            ",
            params![
                id,
                filename,
                slot,
                width as i64,
                height as i64,
                size_bytes as i64,
                trimmed_caption,
                trimmed_hover,
                now
            ],
        )?;

        Ok(MediaItem {
            id,
            filename: filename.to_string(),
            url: format!("/uploads/{filename}"),
            slot: slot.to_string(),
            width: width as i64,
            height: height as i64,
            size_bytes: size_bytes as i64,
            caption: trimmed_caption.to_string(),
            hover_text: trimmed_hover.to_string(),
            created_at: now,
        })
    }

    pub fn update_media(
        &self,
        id: &str,
        payload: &MediaUpdatePayload,
    ) -> Result<Option<MediaItem>, DbError> {
        if !matches!(
            payload.slot.as_str(),
            "right-wing" | "seam-thumb" | "article-figure" | "optics-gallery"
        ) {
            return Err(DbError::Validation("invalid media slot".to_string()));
        }

        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Internal("db lock poisoned".to_string()))?;

        let trimmed_caption = payload.caption.trim();
        let trimmed_hover = payload.hover_text.trim();

        let affected = conn.execute(
            "
            UPDATE media
            SET slot = ?2,
                caption = ?3,
                hover_text = ?4
            WHERE id = ?1
            ",
            params![id, payload.slot, trimmed_caption, trimmed_hover],
        )?;

        if affected == 0 {
            return Ok(None);
        }

        let item = conn.query_row(
            "
            SELECT id, filename, slot, width, height, size_bytes, caption, hover_text, created_at
            FROM media
            WHERE id = ?1
            ",
            params![id],
            |row| {
                let filename: String = row.get(1)?;
                Ok(MediaItem {
                    id: row.get(0)?,
                    url: format!("/uploads/{filename}"),
                    filename,
                    slot: row.get(2)?,
                    width: row.get(3)?,
                    height: row.get(4)?,
                    size_bytes: row.get(5)?,
                    caption: row.get(6)?,
                    hover_text: row.get(7)?,
                    created_at: row.get(8)?,
                })
            },
        )?;

        Ok(Some(item))
    }

    pub fn list_media(&self) -> Result<Vec<MediaItem>, DbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Internal("db lock poisoned".to_string()))?;

        let mut stmt = conn.prepare(
            "
            SELECT id, filename, slot, width, height, size_bytes, caption, hover_text, created_at
            FROM media
            ORDER BY created_at DESC, rowid DESC
            ",
        )?;

        let rows = stmt.query_map([], |row| {
            let filename: String = row.get(1)?;
            Ok(MediaItem {
                id: row.get(0)?,
                url: format!("/uploads/{filename}"),
                filename,
                slot: row.get(2)?,
                width: row.get(3)?,
                height: row.get(4)?,
                size_bytes: row.get(5)?,
                caption: row.get(6)?,
                hover_text: row.get(7)?,
                created_at: row.get(8)?,
            })
        })?;

        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    pub fn delete_media(&self, id: &str) -> Result<Option<String>, DbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Internal("db lock poisoned".to_string()))?;

        let filename: Option<String> = conn
            .query_row(
                "SELECT filename FROM media WHERE id = ?1",
                params![id],
                |row| row.get(0),
            )
            .optional()?;

        if filename.is_some() {
            conn.execute("DELETE FROM media WHERE id = ?1", params![id])?;
        }
        Ok(filename)
    }
}

fn now_iso() -> String {
    Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true)
}

fn fetch_revisions(
    conn: &Connection,
    entry_id: &str,
) -> Result<Vec<RevisionSummary>, rusqlite::Error> {
    let mut stmt = conn.prepare(
        "
        SELECT id, title, summary, created_at
        FROM revisions
        WHERE entry_id = ?1
        ORDER BY created_at DESC, rowid DESC
        ",
    )?;
    let rows = stmt.query_map(params![entry_id], |row| {
        Ok(RevisionSummary {
            id: row.get(0)?,
            title: row.get(1)?,
            summary: row.get(2)?,
            created_at: row.get(3)?,
        })
    })?;

    let mut out = Vec::new();
    for row in rows {
        out.push(row?);
    }
    Ok(out)
}

fn row_to_summary(row: &rusqlite::Row<'_>) -> Result<EntrySummary, rusqlite::Error> {
    Ok(EntrySummary {
        id: row.get(0)?,
        slug: row.get(1)?,
        title: row.get(2)?,
        bucket: row.get(3)?,
        tag: row.get(4)?,
        summary: row.get(5)?,
        cover_url: row.get(6)?,
        overhang_feature: row.get(7)?,
        draft: row.get(8)?,
        created_at: row.get(9)?,
        updated_at: row.get(10)?,
    })
}

fn row_to_detail_without_revisions(
    row: &rusqlite::Row<'_>,
) -> Result<EntryDetail, rusqlite::Error> {
    Ok(EntryDetail {
        id: row.get(0)?,
        slug: row.get(1)?,
        title: row.get(2)?,
        bucket: row.get(3)?,
        tag: row.get(4)?,
        summary: row.get(5)?,
        body_md: row.get(6)?,
        cover_url: row.get(7)?,
        overhang_feature: row.get(8)?,
        draft: row.get(9)?,
        created_at: row.get(10)?,
        updated_at: row.get(11)?,
        revisions: Vec::new(),
    })
}

fn validate_entry_payload(payload: &EntryPayload) -> Result<(), DbError> {
    if payload.slug.is_empty()
        || payload.slug.len() > 100
        || payload.slug.starts_with('-')
        || payload.slug.ends_with('-')
        || !payload
            .slug
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
    {
        return Err(DbError::Validation(
            "slug must be lowercase alphanumeric with hyphens".to_string(),
        ));
    }
    if payload.title.trim().is_empty() {
        return Err(DbError::Validation("title cannot be empty".to_string()));
    }
    if payload.bucket != "projects" && payload.bucket != "writing" {
        return Err(DbError::Validation(
            "bucket must be 'projects' or 'writing'".to_string(),
        ));
    }
    if !matches!(
        payload.tag.as_str(),
        "SYSTEMS" | "TOOL" | "TECH" | "ESSAY" | "MISC"
    ) {
        return Err(DbError::Validation(
            "tag must be SYSTEMS, TOOL, TECH, ESSAY, or MISC".to_string(),
        ));
    }
    if payload.summary.trim().chars().count() > 120 {
        return Err(DbError::Validation(
            "summary must be <= 120 characters".to_string(),
        ));
    }
    Ok(())
}
