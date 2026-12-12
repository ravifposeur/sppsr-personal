# EXECUTION PLAN — 0 TO PRODUCTION (7 PASSES)

## Pass 1: Asymmetric 2Advanced Dark Chassis & Analog Font Setup
- Initialize `frontend/` (Vite + TypeScript) with `tokens.css`, `textures.css`, static dot-matrix `#0e1318` outer void, fixed `920px` centered chassis, 1px double-bevel seams, and the hidden SVG `#xp-crisp` 1-bit alpha filter.
- Build the Top Telemetry Bar (`OPTICS: 2002/RAW`, `MOTION: ON/OFF`, `AUDIO: OFF/ON`, `[GAME]`, live `WIB` clock) and the exact **73% Left Stage / 6px Grooved Steel Divider / 27% Full-Height Right Wing** skeleton.
- **Refs to inspect:** `refs/full/03-2advanced.png`, `refs/full/01-spacex-v1.jpg`, `refs/crops/crop-bevel-corner.png`.
- **Done when:** Dark metallic frame, 1px bevel buffers, and jagged XP-style HUD typography look unmistakably 2001–2002 with zero SaaS cards.

## Pass 2: Slanted Header, Cross-Seam Strip & `<RetroImage>` Bayer Engine
- Build the slanted diagonal header banner and tight trapezoidal tabs (`INDEX`, `PROJECTS`, `WRITING`, `OPTICS`, `ABOUT`).
- Implement `frontend/src/engine/retro-image.ts` (offscreen-cached Bayer 4x4 + pixel render + 160ms diagonal hover reveal + global `OPTICS: 2002 / RAW` switch).
- Mount sample photos from `refs/photos-sample/` into the Right Vertical Wing and the 3 Cross-Seam Thumbnails overlapping the header-body seam.
- **Refs to inspect:** `refs/full/02-spacex-v2.jpg`, `refs/crops/crop-slanted-tabs.png`, `refs/crops/crop-seam-thumbnails.png`.
- **Done when:** All images unify cleanly in Bayer 2002 mode, reveal raw color cleanly on hover/toggle, and stay locked at 60fps.

## Pass 3: Dark Textured Reading Pane, Recessed Log & Client Data Layer
- Build the asymmetric lower body inside the Left Stage: dark-textured `Tahoma/Verdana 11.5px` reading pane + recessed right-side `UPDATES` box with classic 2004 internal scrollbar.
- Build `frontend/src/api/client.ts` with clean mock/seed fallback so all 5 public views (`INDEX`, `PROJECTS`, `WRITING` with `[ALL] [TECH] [ESSAY] [MISC]` filters, `OPTICS`, `ABOUT`) work immediately before the backend is attached.
- **Refs to inspect:** `refs/full/04-steam-2004.png`, `refs/full/03-2advanced.png`.
- **Done when:** Long-form writing and `[MISC]` dispatches are crisp, dark-textured, and comfortable to read.

## Pass 4: Overhang Module, Audio Deck, Dual-Mode Oscilloscope, `PONG.EXE` & Motion
- Build the chamfered bottom-right overhang box protruding `12px–14px` past the bottom border (`refs/crops/crop-overhang-box.png`).
- Implement `audio-deck.ts`, `scope.ts` (Audio Visualizer when `AUDIO: ON`, Heartbeat + `SPIKE` fault button when `AUDIO: OFF`), and `pong.ts` (`280×170` diagonal-expandable Pong arena with Bayer ball trail & oscilloscope spike on paddle hit).
- Wire full top-left → bottom-right diagonal shutter wipe (`motion.css` & `boot-wipe.ts`) synced to `MOTION: ON / OFF`.
- **Done when:** Boot/tab wipes snap diagonally in `<= 360ms` with zero bounce, Audio Deck drives the scope live, and `PONG.EXE` plays smoothly at 60fps.

## Pass 5: Custom Backend CMS API (`cms-api/`)
- Scaffold `cms-api/` (Rust Axum + SQLite WAL, or Go + SQLite) with `migrations/001_init.sql` (`entries`, `media`, `revisions`).
- Implement single-admin auth (`Argon2` + `HttpOnly` cookie + login rate-limit), CRUD entry endpoints, `/api/health`, and `POST /api/admin/media` (magic-byte check, 5MB limit, server-side resize + clean WebP output).
- Write automated integration tests covering auth rejection, entry CRUD, draft hiding on public endpoints, and WebP upload validation.
- **Done when:** All endpoints pass tests, `/api/health` responds in `< 5ms` locally, and uploaded images auto-compress under slot caps.

## Pass 6: Inline `/console` Admin CMS & Live Frontend-Backend Wiring
- Connect `frontend/src/api/client.ts` to `cms-api/` (measuring real RTT on every `/api/health` poll for the oscilloscope).
- Build the inline 2002-styled `/console` view (`Login`, `POSTS`, `NEW ENTRY` split Markdown composer + drag-and-drop media uploader + live `<RetroImage>` Bayer preview, `MEDIA` manager).
- Verify end-to-end flow: login -> upload raw camera photo -> write a `[TECH]` or `[MISC]` post -> click `COMMIT ENTRY` -> confirm it appears live on `WRITING` and `UPDATES`.

## Pass 7: Responsive Fallback, Performance Audit & Deployment
- Add narrow-viewport fallback (`< 860px`) preserving hard 1px bevels and converting the Right Vertical Wing into a crisp horizontal photo strip.
- Audit bundle size, sanitized Markdown output, CORS/cookie headers, SQLite daily backup script, and single-VPS/container deployment (`Dockerfile` + reverse proxy).
- **Done when:** Site loads fast, stays 60fps on desktop and mobile, and you can publish new blog posts and photos directly from `/console`.
