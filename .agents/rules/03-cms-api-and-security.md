# RULE 03: CUSTOM CMS API CONTRACT, STORAGE & SECURITY

## 1. Canonical SQLite Schema (WAL Mode Required)
- Enable `PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;` on startup.
- `entries`: `id`, `slug` (UNIQUE), `title`, `bucket` (`projects` | `writing`), `tag` (uppercase `1..24` chars), `summary` (<= 120 chars), `body_md`, `cover_url`, `overhang_feature` (0/1), `draft` (0/1), `created_at`, `updated_at`.
- `revisions`: `id`, `entry_id` (FK -> `entries.id` ON DELETE CASCADE), `title`, `summary`, `body_md`, `created_at`.
- `albums`: `id`, `slug` (UNIQUE), `title`, `description`, `created_at`.
- `media`: `id`, `filename` (UNIQUE), `slot` (`portrait` | `right-wing` | `seam-thumb` | `article-figure` | `optics-gallery`), `width`, `height`, `size_bytes`, `caption`, `hover_text`, `album_id` (FK ON DELETE SET NULL), `entry_id` (FK ON DELETE SET NULL), `created_at`.
- `site_counters`: `key` (PRIMARY KEY), `value` (INTEGER) — powers the real 6-digit `total_visits` hit counter odometer (`POST /api/visits/hit` deduplicated per IP with a 10-minute cooldown).
- `guestbook`: `id`, `name` (`1..32` chars), `message` (`1..280` chars), `mood` (`1..16` uppercase alnum/hyphen), `site_url` (optional `http(s)://`, `<= 120` chars), `ip_hash` (salted SHA-256, NEVER returned publicly), `approved` (0/1), `created_at`.

## 2. Security Non-Negotiables
- **Single-Admin Auth:** Argon2id password hash (`ADMIN_PASSWORD_HASH`), signed `HttpOnly; SameSite=Strict` cookie (`Secure` in production), IP rate limiting (prioritizing `CF-Connecting-IP`) on `POST /api/auth/login`.
- **Guestbook Anti-Spam & Hygiene:** `POST /api/guestbook` enforces honeypot field rejection (`trap` must be empty), strict length & `http(s)://` URL validation, salted IP hashing (never exposed in responses), IP rate limiting (3 accepted posts / 10 min), HTML escaping on render, and authenticated admin moderation (`GET /api/admin/guestbook`, `DELETE /api/admin/guestbook/:id`).
- **Upload Hygiene:** Validate image magic bytes (JPEG/PNG/WebP), `<= 5MB` raw limit, strip EXIF via RGB re-encode, resize to slot caps (`<= 90KB` `portrait` / `right-wing`, `<= 22KB` `seam-thumb`, `<= 45KB` `article-figure` / `optics-gallery`), UUID `.webp` filenames—never bake dithering permanently on disk.
- **XSS Prevention:** Escape HTML first in Markdown & Guestbook rendering; disallow `<script>`, `<iframe>`, `on*`, and `javascript:` URLs.
- **Graceful Degradation:** Show `API OFFLINE ▪ CACHED VIEW` banner and fall back cleanly to local seed data if `cms-api` is unreachable.
