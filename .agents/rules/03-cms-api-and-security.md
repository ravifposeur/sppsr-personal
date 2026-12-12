# RULE 03: CUSTOM CMS API CONTRACT, STORAGE & SECURITY

## 1. Canonical SQLite Schema (WAL Mode Required)
- Enable `PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;` on startup.
- `entries`: `id`, `slug` (UNIQUE), `title`, `bucket` (`projects` | `writing`), `tag` (`SYSTEMS` | `TOOL` | `TECH` | `ESSAY` | `MISC`), `summary` (<= 120 chars), `body_md`, `cover_url`, `overhang_feature` (INTEGER 0/1), `draft` (INTEGER 0/1), `created_at`, `updated_at`.
- `media`: `id`, `filename`, `slot` (`right-wing` | `seam-thumb` | `article-figure` | `optics-gallery`), `width`, `height`, `size_bytes`, `caption`, `created_at`.

## 2. Security Non-Negotiables
- **Single-Admin Auth:** Hash admin password with Argon2id (from env var `ADMIN_PASSWORD_HASH`, never hardcoded). Issue signed `HttpOnly; SameSite=Strict` session cookie (with `Secure` in production). Apply basic IP rate limiting on `POST /api/auth/login`.
- **Upload Hygiene:** Validate real image magic bytes (JPEG/PNG/WebP), enforce `<= 5MB` raw upload limit, strip EXIF, resize to slot caps (`<= 90KB` right-wing, `<= 45KB` others), and store as clean WebP with UUID filenames—NEVER trust user-supplied filenames or bake Bayer dithering permanently on disk.
- **XSS Prevention:** Sanitize all Markdown-rendered HTML on the frontend before insertion (strip `<script>`, `<iframe>`, `on*` handlers, `javascript:` URLs).
- **Graceful Degradation:** If `cms-api` is temporarily unreachable, frontend shows a crisp 1-line status banner (`API OFFLINE ▪ CACHED VIEW`) and falls back cleanly without breaking the chassis.
