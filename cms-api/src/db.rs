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
pub struct AlbumItem {
    pub id: String,
    pub slug: String,
    pub title: String,
    pub description: String,
    pub created_at: String,
    pub media_count: i64,
    pub cover_url: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct AlbumPayload {
    #[serde(default)]
    pub slug: Option<String>,
    pub title: String,
    #[serde(default)]
    pub description: String,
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
    pub album_id: Option<String>,
    pub album_slug: Option<String>,
    pub album_title: Option<String>,
    pub entry_id: Option<String>,
    pub entry_slug: Option<String>,
    pub entry_title: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct MediaUpdatePayload {
    pub slot: String,
    pub caption: String,
    #[serde(default)]
    pub hover_text: String,
    #[serde(default)]
    pub album_id: Option<String>,
    #[serde(default)]
    pub entry_id: Option<String>,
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

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GuestbookEntry {
    pub id: String,
    pub name: String,
    pub message: String,
    pub mood: String,
    pub site_url: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct GuestbookPayload {
    pub name: String,
    pub message: String,
    #[serde(default)]
    pub mood: Option<String>,
    #[serde(default)]
    pub site_url: Option<String>,
    #[serde(default)]
    pub trap: Option<String>,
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

        let mut conn = Connection::open(path)?;
        conn.execute_batch(
            "
            PRAGMA journal_mode = WAL;
            PRAGMA synchronous = NORMAL;
            PRAGMA foreign_keys = ON;
            PRAGMA busy_timeout = 5000;
            ",
        )?;
        conn.execute_batch(MIGRATION_0001)?;

        // Idempotent schema migrations for existing production databases
        conn.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS albums (
                id TEXT PRIMARY KEY,
                slug TEXT NOT NULL UNIQUE,
                title TEXT NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL
            );
            ",
        )?;

        let (has_hover_text, has_album_id, has_entry_id) = {
            let mut stmt = conn.prepare("PRAGMA table_info(media)")?;
            let cols: Vec<String> = stmt
                .query_map([], |row| row.get::<_, String>(1))?
                .filter_map(Result::ok)
                .collect();
            (
                cols.iter().any(|name| name == "hover_text"),
                cols.iter().any(|name| name == "album_id"),
                cols.iter().any(|name| name == "entry_id"),
            )
        };
        if !has_hover_text {
            conn.execute_batch(
                "ALTER TABLE media ADD COLUMN hover_text TEXT NOT NULL DEFAULT '';",
            )?;
        }
        if !has_album_id {
            conn.execute_batch(
                "ALTER TABLE media ADD COLUMN album_id TEXT REFERENCES albums(id) ON DELETE SET NULL;",
            )?;
        }
        if !has_entry_id {
            conn.execute_batch(
                "ALTER TABLE media ADD COLUMN entry_id TEXT REFERENCES entries(id) ON DELETE SET NULL;",
            )?;
        }

        conn.execute_batch(
            "
            CREATE INDEX IF NOT EXISTS idx_media_album ON media (album_id, created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_media_entry ON media (entry_id, created_at DESC);
            CREATE TABLE IF NOT EXISTS site_counters (
                key TEXT PRIMARY KEY,
                value INTEGER NOT NULL DEFAULT 0
            );
            CREATE TABLE IF NOT EXISTS guestbook (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 32),
                message TEXT NOT NULL CHECK (length(message) BETWEEN 1 AND 280),
                mood TEXT NOT NULL DEFAULT 'SIGNAL' CHECK (length(mood) BETWEEN 1 AND 16),
                site_url TEXT,
                ip_hash TEXT NOT NULL DEFAULT '',
                approved INTEGER NOT NULL DEFAULT 1 CHECK (approved IN (0, 1)),
                created_at TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_guestbook_pub ON guestbook (approved, created_at DESC);
            ",
        )?;

        migrate_legacy_media_slot_check(&mut conn)?;
        migrate_legacy_entries_tag_check(&mut conn)?;

        backfill_entry_media_links(&conn)?;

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
        let tag = validate_entry_payload(payload)?;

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
                tag,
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
        link_referenced_media_to_entry(
            &tx,
            &entry_id,
            &payload.body_md,
            payload.cover_url.as_deref(),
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
        let tag = validate_entry_payload(payload)?;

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
                tag,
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
        link_referenced_media_to_entry(
            &tx,
            id,
            &payload.body_md,
            payload.cover_url.as_deref(),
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
        album_id: Option<&str>,
        entry_id: Option<&str>,
    ) -> Result<MediaItem, DbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Internal("db lock poisoned".to_string()))?;

        let id = Uuid::new_v4().to_string();
        let now = now_iso();
        let trimmed_caption = caption.trim();
        let trimmed_hover = hover_text.trim();
        let (clean_album, clean_entry) = normalize_group_ids(album_id, entry_id);

        conn.execute(
            "
            INSERT INTO media (id, filename, slot, width, height, size_bytes, caption, hover_text, album_id, entry_id, created_at)
            VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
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
                clean_album,
                clean_entry,
                now
            ],
        )?;

        fetch_media_by_id(&conn, &id)?
            .ok_or_else(|| DbError::Internal("inserted media disappeared".to_string()))
    }

    pub fn update_media(
        &self,
        id: &str,
        payload: &MediaUpdatePayload,
    ) -> Result<Option<MediaItem>, DbError> {
        if !matches!(
            payload.slot.as_str(),
            "portrait" | "right-wing" | "seam-thumb" | "article-figure" | "optics-gallery"
        ) {
            return Err(DbError::Validation("invalid media slot".to_string()));
        }

        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Internal("db lock poisoned".to_string()))?;

        let trimmed_caption = payload.caption.trim();
        let trimmed_hover = payload.hover_text.trim();
        let (clean_album, clean_entry) =
            normalize_group_ids(payload.album_id.as_deref(), payload.entry_id.as_deref());

        let affected = conn.execute(
            "
            UPDATE media
            SET slot = ?2,
                caption = ?3,
                hover_text = ?4,
                album_id = ?5,
                entry_id = ?6
            WHERE id = ?1
            ",
            params![
                id,
                payload.slot,
                trimmed_caption,
                trimmed_hover,
                clean_album,
                clean_entry
            ],
        )?;

        if affected == 0 {
            return Ok(None);
        }

        Ok(fetch_media_by_id(&conn, id)?)
    }

    pub fn list_media(&self, public_only: bool) -> Result<Vec<MediaItem>, DbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Internal("db lock poisoned".to_string()))?;

        let sql = if public_only {
            "
            SELECT
                m.id, m.filename, m.slot, m.width, m.height, m.size_bytes,
                m.caption, m.hover_text,
                m.album_id, a.slug, a.title,
                m.entry_id, e.slug, e.title,
                m.created_at
            FROM media m
            LEFT JOIN albums a ON a.id = m.album_id
            LEFT JOIN entries e ON e.id = m.entry_id
            WHERE (m.entry_id IS NULL OR e.draft = 0)
            ORDER BY m.created_at DESC, m.rowid DESC
            "
        } else {
            "
            SELECT
                m.id, m.filename, m.slot, m.width, m.height, m.size_bytes,
                m.caption, m.hover_text,
                m.album_id, a.slug, a.title,
                m.entry_id, e.slug, e.title,
                m.created_at
            FROM media m
            LEFT JOIN albums a ON a.id = m.album_id
            LEFT JOIN entries e ON e.id = m.entry_id
            ORDER BY m.created_at DESC, m.rowid DESC
            "
        };

        let mut stmt = conn.prepare(sql)?;
        let rows = stmt.query_map([], row_to_media_item)?;

        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    pub fn list_albums(&self, public_only: bool) -> Result<Vec<AlbumItem>, DbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Internal("db lock poisoned".to_string()))?;

        let mut stmt = conn.prepare(
            "
            SELECT
                a.id, a.slug, a.title, a.description, a.created_at,
                COUNT(m.id) AS media_count,
                (
                    SELECT m2.filename
                    FROM media m2
                    WHERE m2.album_id = a.id
                    ORDER BY m2.created_at DESC, m2.rowid DESC
                    LIMIT 1
                ) AS cover_filename
            FROM albums a
            LEFT JOIN media m ON m.album_id = a.id
            GROUP BY a.id
            HAVING (?1 = 0 OR COUNT(m.id) > 0)
            ORDER BY a.created_at DESC, a.rowid DESC
            ",
        )?;

        let flag: i64 = if public_only { 1 } else { 0 };
        let rows = stmt.query_map(params![flag], row_to_album_item)?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    pub fn create_album(&self, payload: &AlbumPayload) -> Result<AlbumItem, DbError> {
        let (title, slug, description) = normalize_and_validate_album(payload)?;

        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Internal("db lock poisoned".to_string()))?;

        let id = Uuid::new_v4().to_string();
        let now = now_iso();

        conn.execute(
            "
            INSERT INTO albums (id, slug, title, description, created_at)
            VALUES (?1, ?2, ?3, ?4, ?5)
            ",
            params![id, slug, title, description, now],
        )?;

        fetch_album_by_id(&conn, &id)?
            .ok_or_else(|| DbError::Internal("inserted album disappeared".to_string()))
    }

    pub fn update_album(
        &self,
        id: &str,
        payload: &AlbumPayload,
    ) -> Result<Option<AlbumItem>, DbError> {
        let (title, slug, description) = normalize_and_validate_album(payload)?;

        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Internal("db lock poisoned".to_string()))?;

        let affected = conn.execute(
            "
            UPDATE albums
            SET slug = ?2,
                title = ?3,
                description = ?4
            WHERE id = ?1
            ",
            params![id, slug, title, description],
        )?;

        if affected == 0 {
            return Ok(None);
        }

        Ok(fetch_album_by_id(&conn, id)?)
    }

    pub fn delete_album(&self, id: &str) -> Result<bool, DbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Internal("db lock poisoned".to_string()))?;
        let affected = conn.execute("DELETE FROM albums WHERE id = ?1", params![id])?;
        Ok(affected > 0)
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

    pub fn get_visits(&self) -> Result<i64, DbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Internal("db lock poisoned".to_string()))?;
        let val: Option<i64> = conn
            .query_row(
                "SELECT value FROM site_counters WHERE key = 'total_visits'",
                [],
                |row| row.get(0),
            )
            .optional()?;
        Ok(val.unwrap_or(0))
    }

    pub fn increment_visits(&self) -> Result<i64, DbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Internal("db lock poisoned".to_string()))?;
        let val: i64 = conn.query_row(
            "
            INSERT INTO site_counters (key, value)
            VALUES ('total_visits', 1)
            ON CONFLICT(key) DO UPDATE SET value = value + 1
            RETURNING value
            ",
            [],
            |row| row.get(0),
        )?;
        Ok(val)
    }

    pub fn list_guestbook(
        &self,
        public_only: bool,
        limit: i64,
    ) -> Result<Vec<GuestbookEntry>, DbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Internal("db lock poisoned".to_string()))?;

        let sql = if public_only {
            "
            SELECT id, name, message, mood, site_url, created_at
            FROM guestbook
            WHERE approved = 1
            ORDER BY created_at DESC, rowid DESC
            LIMIT ?1
            "
        } else {
            "
            SELECT id, name, message, mood, site_url, created_at
            FROM guestbook
            ORDER BY created_at DESC, rowid DESC
            LIMIT ?1
            "
        };

        let mut stmt = conn.prepare(sql)?;
        let rows = stmt.query_map(params![limit], |row| {
            Ok(GuestbookEntry {
                id: row.get(0)?,
                name: row.get(1)?,
                message: row.get(2)?,
                mood: row.get(3)?,
                site_url: row.get(4)?,
                created_at: row.get(5)?,
            })
        })?;

        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    pub fn create_guestbook_entry(
        &self,
        payload: &GuestbookPayload,
        ip_hash: &str,
    ) -> Result<GuestbookEntry, DbError> {
        if let Some(trap) = payload.trap.as_deref() {
            if !trap.trim().is_empty() {
                return Err(DbError::Validation("invalid submission".to_string()));
            }
        }

        let name = payload.name.trim().to_string();
        let name_len = name.chars().count();
        if name_len == 0 || name_len > 32 {
            return Err(DbError::Validation(
                "name must be 1..32 characters".to_string(),
            ));
        }

        let message = payload.message.trim().to_string();
        let msg_len = message.chars().count();
        if msg_len == 0 || msg_len > 280 {
            return Err(DbError::Validation(
                "message must be 1..280 characters".to_string(),
            ));
        }

        let mood_raw = payload
            .mood
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or("SIGNAL")
            .to_ascii_uppercase();
        if mood_raw.len() > 16
            || !mood_raw
                .bytes()
                .all(|b| b.is_ascii_uppercase() || b.is_ascii_digit() || b == b'-')
        {
            return Err(DbError::Validation(
                "mood must be 1..16 uppercase letters, digits, or hyphens".to_string(),
            ));
        }

        let site_url = match payload
            .site_url
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            Some(url) => {
                if url.chars().count() > 120
                    || (!url.starts_with("https://") && !url.starts_with("http://"))
                {
                    return Err(DbError::Validation(
                        "site_url must start with http:// or https:// (<= 120 chars)".to_string(),
                    ));
                }
                Some(url.to_string())
            }
            None => None,
        };

        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Internal("db lock poisoned".to_string()))?;

        let id = Uuid::new_v4().to_string();
        let now = now_iso();

        conn.execute(
            "
            INSERT INTO guestbook (id, name, message, mood, site_url, ip_hash, approved, created_at)
            VALUES (?1, ?2, ?3, ?4, ?5, ?6, 1, ?7)
            ",
            params![id, name, message, mood_raw, site_url, ip_hash, now],
        )?;

        Ok(GuestbookEntry {
            id,
            name,
            message,
            mood: mood_raw,
            site_url,
            created_at: now,
        })
    }

    pub fn delete_guestbook_entry(&self, id: &str) -> Result<bool, DbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Internal("db lock poisoned".to_string()))?;
        let affected = conn.execute("DELETE FROM guestbook WHERE id = ?1", params![id])?;
        Ok(affected > 0)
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

fn validate_entry_payload(payload: &EntryPayload) -> Result<String, DbError> {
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
    let tag = normalize_tag(&payload.tag)?;
    if payload.summary.trim().chars().count() > 120 {
        return Err(DbError::Validation(
            "summary must be <= 120 characters".to_string(),
        ));
    }
    Ok(tag)
}

fn normalize_tag(raw: &str) -> Result<String, DbError> {
    let trimmed = raw.trim().to_ascii_uppercase();
    let len = trimmed.chars().count();
    if len == 0 || len > 24 {
        return Err(DbError::Validation(
            "tag must be 1..24 characters".to_string(),
        ));
    }
    if !trimmed.bytes().all(|b| {
        b.is_ascii_uppercase()
            || b.is_ascii_digit()
            || matches!(b, b'-' | b'_' | b' ' | b'/' | b'.' | b'+')
    }) {
        return Err(DbError::Validation(
            "tag contains unsupported characters".to_string(),
        ));
    }
    Ok(trimmed)
}

fn migrate_legacy_media_slot_check(conn: &mut Connection) -> Result<(), rusqlite::Error> {
    let media_sql: String = conn.query_row(
        "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'media'",
        [],
        |row| row.get(0),
    )?;
    if media_sql.contains("'portrait'") {
        return Ok(());
    }

    conn.execute_batch("PRAGMA foreign_keys = OFF;")?;
    let tx = conn.transaction()?;
    tx.execute_batch(
        "
        CREATE TABLE media_new (
            id TEXT PRIMARY KEY,
            filename TEXT NOT NULL UNIQUE,
            slot TEXT NOT NULL CHECK (slot IN ('portrait', 'right-wing', 'seam-thumb', 'article-figure', 'optics-gallery')),
            width INTEGER NOT NULL,
            height INTEGER NOT NULL,
            size_bytes INTEGER NOT NULL,
            caption TEXT NOT NULL DEFAULT '',
            hover_text TEXT NOT NULL DEFAULT '',
            album_id TEXT REFERENCES albums(id) ON DELETE SET NULL,
            entry_id TEXT REFERENCES entries(id) ON DELETE SET NULL,
            created_at TEXT NOT NULL
        );
        INSERT INTO media_new (id, filename, slot, width, height, size_bytes, caption, hover_text, album_id, entry_id, created_at)
        SELECT id, filename, slot, width, height, size_bytes, caption, hover_text, album_id, entry_id, created_at
        FROM media;
        DROP TABLE media;
        ALTER TABLE media_new RENAME TO media;
        CREATE INDEX IF NOT EXISTS idx_media_slot ON media (slot, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_media_album ON media (album_id, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_media_entry ON media (entry_id, created_at DESC);
        ",
    )?;
    tx.commit()?;
    conn.execute_batch("PRAGMA foreign_keys = ON;")?;
    Ok(())
}

fn migrate_legacy_entries_tag_check(conn: &mut Connection) -> Result<(), rusqlite::Error> {
    let entries_sql: String = conn.query_row(
        "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'entries'",
        [],
        |row| row.get(0),
    )?;
    if !entries_sql.contains("CHECK (tag IN") {
        return Ok(());
    }

    conn.execute_batch("PRAGMA foreign_keys = OFF;")?;
    let tx = conn.transaction()?;
    tx.execute_batch(
        "
        CREATE TABLE entries_new (
            id TEXT PRIMARY KEY,
            slug TEXT NOT NULL UNIQUE,
            title TEXT NOT NULL,
            bucket TEXT NOT NULL CHECK (bucket IN ('projects', 'writing')),
            tag TEXT NOT NULL CHECK (length(tag) BETWEEN 1 AND 24),
            summary TEXT NOT NULL CHECK (length(summary) <= 120),
            body_md TEXT NOT NULL,
            cover_url TEXT,
            overhang_feature INTEGER NOT NULL DEFAULT 0 CHECK (overhang_feature IN (0, 1)),
            draft INTEGER NOT NULL DEFAULT 0 CHECK (draft IN (0, 1)),
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        INSERT INTO entries_new (id, slug, title, bucket, tag, summary, body_md, cover_url, overhang_feature, draft, created_at, updated_at)
        SELECT id, slug, title, bucket, tag, summary, body_md, cover_url, overhang_feature, draft, created_at, updated_at
        FROM entries;
        DROP TABLE entries;
        ALTER TABLE entries_new RENAME TO entries;
        CREATE INDEX IF NOT EXISTS idx_entries_pub ON entries (draft, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_entries_bucket_tag ON entries (bucket, tag);
        ",
    )?;
    tx.commit()?;
    conn.execute_batch("PRAGMA foreign_keys = ON;")?;
    Ok(())
}

fn clean_opt_id(val: Option<&str>) -> Option<String> {
    val.map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
}

fn normalize_group_ids(
    album_id: Option<&str>,
    entry_id: Option<&str>,
) -> (Option<String>, Option<String>) {
    let album = clean_opt_id(album_id);
    if album.is_some() {
        (album, None)
    } else {
        (None, clean_opt_id(entry_id))
    }
}

fn row_to_media_item(row: &rusqlite::Row<'_>) -> Result<MediaItem, rusqlite::Error> {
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
        album_id: row.get(8)?,
        album_slug: row.get(9)?,
        album_title: row.get(10)?,
        entry_id: row.get(11)?,
        entry_slug: row.get(12)?,
        entry_title: row.get(13)?,
        created_at: row.get(14)?,
    })
}

fn fetch_media_by_id(
    conn: &Connection,
    id: &str,
) -> Result<Option<MediaItem>, rusqlite::Error> {
    conn.query_row(
        "
        SELECT
            m.id, m.filename, m.slot, m.width, m.height, m.size_bytes,
            m.caption, m.hover_text,
            m.album_id, a.slug, a.title,
            m.entry_id, e.slug, e.title,
            m.created_at
        FROM media m
        LEFT JOIN albums a ON a.id = m.album_id
        LEFT JOIN entries e ON e.id = m.entry_id
        WHERE m.id = ?1
        ",
        params![id],
        row_to_media_item,
    )
    .optional()
}

fn row_to_album_item(row: &rusqlite::Row<'_>) -> Result<AlbumItem, rusqlite::Error> {
    let cover_filename: Option<String> = row.get(6)?;
    Ok(AlbumItem {
        id: row.get(0)?,
        slug: row.get(1)?,
        title: row.get(2)?,
        description: row.get(3)?,
        created_at: row.get(4)?,
        media_count: row.get(5)?,
        cover_url: cover_filename.map(|f| format!("/uploads/{f}")),
    })
}

fn fetch_album_by_id(
    conn: &Connection,
    id: &str,
) -> Result<Option<AlbumItem>, rusqlite::Error> {
    conn.query_row(
        "
        SELECT
            a.id, a.slug, a.title, a.description, a.created_at,
            COUNT(m.id) AS media_count,
            (
                SELECT m2.filename
                FROM media m2
                WHERE m2.album_id = a.id
                ORDER BY m2.created_at DESC, m2.rowid DESC
                LIMIT 1
            ) AS cover_filename
        FROM albums a
        LEFT JOIN media m ON m.album_id = a.id
        WHERE a.id = ?1
        GROUP BY a.id
        ",
        params![id],
        row_to_album_item,
    )
    .optional()
}

fn slugify_album_title(title: &str) -> String {
    let mut slug = String::new();
    let mut prev_dash = false;
    for ch in title.trim().chars() {
        let lower = ch.to_ascii_lowercase();
        if lower.is_ascii_alphanumeric() {
            slug.push(lower);
            prev_dash = false;
        } else if !prev_dash && !slug.is_empty() {
            slug.push('-');
            prev_dash = true;
        }
    }
    while slug.ends_with('-') {
        slug.pop();
    }
    if slug.len() > 80 {
        slug.truncate(80);
        while slug.ends_with('-') {
            slug.pop();
        }
    }
    slug
}

fn normalize_and_validate_album(
    payload: &AlbumPayload,
) -> Result<(String, String, String), DbError> {
    let title = payload.title.trim().to_string();
    if title.is_empty() || title.chars().count() > 80 {
        return Err(DbError::Validation(
            "album title must be 1..80 characters".to_string(),
        ));
    }

    let description = payload.description.trim().to_string();
    if description.chars().count() > 240 {
        return Err(DbError::Validation(
            "album description must be <= 240 characters".to_string(),
        ));
    }

    let slug = match payload.slug.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        Some(custom) => custom.to_string(),
        None => slugify_album_title(&title),
    };

    if slug.is_empty()
        || slug.len() > 80
        || slug.starts_with('-')
        || slug.ends_with('-')
        || !slug
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
    {
        return Err(DbError::Validation(
            "album slug must be lowercase alphanumeric with hyphens".to_string(),
        ));
    }

    Ok((title, slug, description))
}

fn extract_upload_filenames(body_md: &str, cover_url: Option<&str>) -> Vec<String> {
    let mut filenames = Vec::new();
    for source in [Some(body_md), cover_url].into_iter().flatten() {
        let mut rest = source;
        while let Some(pos) = rest.find("/uploads/") {
            let after = &rest[pos + "/uploads/".len()..];
            let token: String = after
                .chars()
                .take_while(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_' || *c == '.')
                .collect();
            if token.ends_with(".webp")
                && !token.contains("..")
                && !filenames.iter().any(|existing| existing == &token)
            {
                filenames.push(token);
            }
            rest = after;
        }
    }
    filenames
}

fn link_referenced_media_to_entry(
    conn: &Connection,
    entry_id: &str,
    body_md: &str,
    cover_url: Option<&str>,
) -> Result<(), rusqlite::Error> {
    for filename in extract_upload_filenames(body_md, cover_url) {
        conn.execute(
            "
            UPDATE media
            SET entry_id = ?1
            WHERE filename = ?2
              AND entry_id IS NULL
              AND album_id IS NULL
            ",
            params![entry_id, filename],
        )?;
    }
    Ok(())
}

fn backfill_entry_media_links(conn: &Connection) -> Result<(), rusqlite::Error> {
    let mut stmt = conn.prepare(
        "SELECT id, body_md, cover_url FROM entries ORDER BY created_at ASC, rowid ASC",
    )?;
    let rows = stmt.query_map([], |row| {
        Ok((
            row.get::<_, String>(0)?,
            row.get::<_, String>(1)?,
            row.get::<_, Option<String>>(2)?,
        ))
    })?;
    let mut items = Vec::new();
    for row in rows {
        items.push(row?);
    }
    drop(stmt);

    for (entry_id, body_md, cover_url) in items {
        link_referenced_media_to_entry(conn, &entry_id, &body_md, cover_url.as_deref())?;
    }
    Ok(())
}
