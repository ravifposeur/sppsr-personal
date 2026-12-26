CREATE TABLE IF NOT EXISTS entries (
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

CREATE TABLE IF NOT EXISTS revisions (
    id TEXT PRIMARY KEY,
    entry_id TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    summary TEXT NOT NULL,
    body_md TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS albums (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS media (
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

CREATE INDEX IF NOT EXISTS idx_entries_pub ON entries (draft, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_entries_bucket_tag ON entries (bucket, tag);
CREATE INDEX IF NOT EXISTS idx_revisions_entry ON revisions (entry_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_media_slot ON media (slot, created_at DESC);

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
