# MASTER SPECIFICATION — SUPERPOSER DARK GLITCHCORE × 2001 CONSOLE

## 0. Brand & Identity Split
- **Console Brand Name:** `SUPERPOSER` (`superposer.space`).
- **Real Identity:** **Ravif Gayuh Wicaksono** — bio, stack, and contact links inside `ABOUT`, with a concise greeting on `INDEX`.

## 1. Visual Direction: Silent Hill × Glitchcore 2001
- **Default Theme (`eclipse`):** Charred gunmetal/iron & ash with crimson-eclipse signal (`#dc263e`) and cold ghost-cyan trace (`#6ec4e8`) — dark, moody, high-legibility without being overly blue.
- **Memory Card Themes (`localStorage: superposer_memcard_theme`):**
  - `01 ECLIPSE` (default — dark ash + crimson + ghost cyan)
  - `02 2A STEEL` (classic 2001 dark steel-blue + industrial orange)
  - `03 OTHERWORLD` (dark rust/sepia + amber phosphor)
  - `04 NOIR` (stark monochrome + blood-red signal)
- **Glitch Mode (`localStorage: superposer_glitch_mode`):** `STD` (balanced readability + subtle glitchcore atmosphere) or `MAX` (amplified RGB tear, richer data rain/eclipse, auto-switches lens to `GLITCH`).

## 2. Typography Floors
- Body: `Tahoma, Verdana, Geneva, sans-serif`, `15px–16px`, `line-height: 1.68`.
- Code: `Lucida Console, "Courier New", monospace`, `13px–14px`.
- Display (`>= 24px`): `Barlow Condensed`, uppercase bold, `#xp-crisp` + theme RGB bleed.
- HUD / Controls / Odometer: `Silkscreen`, strictly `>= 12px`.

## 3. Navigation, Views & Features
- **Top Bezel & Control Deck:** Compact louver bezel + ice-silver `SUPERPOSER` logo + slanted desktop subpage tabs (`PROJECTS`, `WRITING`, `OPTICS`, `ABOUT`, `GUESTBOOK`) + `[?]` & `[DECK]`.
- **Home (`INDEX`):** Slanted PS1/PS2 menu (`01–05`), live CRT description readout, and chamfered switchable Bayer portrait (`portrait` slot, `GLITCH` lens default).
- **`WELCOME.EXE`:** Glitching 3-step Win98/XP guide ending with `[ENTER SILENT]` vs `[ENTER WITH SOUND »]`.
- **`[DECK]` Drawer:** `SYSTEM` (Memory Card Themes, Glitch Mode, 5 Bayer Lenses, Motion, 4-Channel Procedural WebAudio Deck: `FOG DRONE` / `ECLIPSE STATIC` / `PS1 BIOS` / `BROKEN BREAK`, Oscilloscope), `GAMES` (`01 STATIC_SNAKE.EXE` + `02 PONG.EXE`), `UPDATES`.
- **`GUESTBOOK` (`/guestbook`):** Public visitor log with mood tags, optional `http(s)://` URL, honeypot + IP rate limit, moderated inside `/console` `GUESTBOOK` tab.
- **Bottom Trim Rail:** `AUDIO` button w/ `.eq-bars`, real **6-digit Hit Counter Odometer**, quick `[GLITCH: STD/MAX]` latch, `[CONSOLE]` (`Ctrl+Shift+K`), and louver cap.

## 4. `<RetroImage>` Live Bayer 4×4 Lenses
`GLITCH` (default — crushed dark Bayer + RGB subpixel split + deterministic horizontal scanline tears), `STEEL`, `ICE`, `AMBER`, `MONO`.

## 5. Custom Backend CMS (`cms-api/`)
Single-binary Rust Axum + SQLite WAL (`cms.db`) + local `uploads/`:
- Public: `GET /api/health`, `GET /sitemap.xml`, `GET /api/entries`, `GET /api/entries/:slug`, `GET /api/updates`, `GET /api/optics`, `GET /api/albums`, `GET /api/visits`, `POST /api/visits/hit`, `GET /api/guestbook`, `POST /api/guestbook`, `GET /uploads/:filename`.
- Admin (HttpOnly cookie): `/api/auth/*`, CRUD `/api/admin/entries`, `/api/admin/media`, `/api/admin/albums`, `GET /api/admin/guestbook`, `DELETE /api/admin/guestbook/:id`.
