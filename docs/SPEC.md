# MASTER SPECIFICATION — 2ADVANCED DARK CONSOLE + CUSTOM CMS

## 0. Brand & Identity Split
- **Console Brand Name:** `SUPERPOSEUR` (displayed in the Top Telemetry Bar, Slanted Header logo slot, footer copyright, and browser `<title>`).
- **Brand Assets Path:** `frontend/public/brand/logo-superposeur.svg` (header wordmark) and `frontend/public/brand/mark-32.png` (top-bar micro icon & favicon). If missing during Pass 1–2, render a sharp typographic placeholder styled after SpaceX 2002 / 2Advanced until user drops the final logo.
- **Real Identity Placement:** Full legal name (**Ravif Gayuh Wicaksono**), backend engineering bio, experience, and formal contact links live explicitly inside the `ABOUT` view and `PROJECTS` case-study headers—keeping `INDEX`, `WRITING`, and `OPTICS` unified under the `SUPERPOSEUR` console persona.
- 
## 1. Visual Direction & Color System (2Advanced Dark Steel-Blue)
- **Atmosphere:** Dark metallic steel-blue & slate-charcoal cockpit engineered to make self-shot and curated photography pop cleanly.
- **Photography Motif:** Urban geometry, concrete/glass architecture, open skies/horizons, night transit, and raw direct-flash retro-core snapshots (never PCBs, open HDDs, or server racks).
- **Color Tokens (`tokens.css`):**
  - `--void-bg`: `#0e1318` (outer static 2px dot-matrix chassis void)
  - `--chassis-base`: `#161f28` (main structural metal)
  - `--steel-mid`: `#233445` (headers, active rails, bevelled bars)
  - `--steel-bright`: `#385570` (slanted accents, active tab fill)
  - `--read-bg`: `#111820` (dark textured reading viewport with subtle 1px horizontal scanline weave)
  - `--read-ink`: `#ccd6e0` (high-legibility off-white text, never harsh `#fff`)
  - `--read-muted`: `#7d94aa` (dates, captions, metadata)
  - `--bevel-hi`: `#5f82a3` (1px top/left highlight)
  - `--bevel-lo`: `#080c10` (1px bottom/right recessed shadow groove)
  - `--signal-accent`: `#d9622b` (industrial orange for `▪`, `»`, active indicators, fault spikes)
  - `--scope-trace`: `#6fc3ff` (oscilloscope normal) / `#ff6433` (fault/paddle spike)

## 2. Analog / Non-Clean Font Rasterization (Windows XP ClearType-OFF DNA)
Avoid smooth modern vector typography. Combine authentic early-2000s font stacks with intentional raster crunch:
- **Body & Blog Copy:** `Tahoma, Verdana, Geneva, sans-serif` at `11px`–`11.5px`, `line-height: 1.52`, `-webkit-font-smoothing: none`.
- **Code Blocks:** `Lucida Console, "Courier New", monospace` at `11px` inside a 1px recessed dark well.
- **Condensed Display Headers:** `Barlow Condensed` or `Arial Narrow`, uppercase, bold.
- **Micro HUD / Counters / Game Score:** Crisp bitmap/pixel font (`Silkscreen` / `04b03` / `Pixelify Sans`) strictly at integer sizes (`8px`, `10px`, `12px`).
- **Global SVG 1-Bit Alpha Threshold Filter (`#xp-crisp`):**
  Mount one hidden `<svg>` in `index.html` containing `<feComponentTransfer><feFuncA type="discrete" tableValues="0 1"/></feComponentTransfer>` and apply `filter: url(#xp-crisp)` to HUD headers, slanted tabs, and pixel counters to kill smooth browser anti-aliasing and reproduce jagged Windows XP 1-bit edges.
- **Subtle Analog CRT Chromatic Bleed (Headers & Telemetry):**
  `text-shadow: -0.5px 0 rgba(255, 75, 75, 0.22), 0.5px 0 rgba(70, 210, 255, 0.24);` (apply lightly on headers/HUD; keep body copy clean-aliased for effortless long-form reading).

## 3. Asymmetric Chassis Layout (920px Centered Desktop Frame)
- **Top Telemetry Bar (`28px`):**
  - Left: Compact mark + `SYS ONLINE ▪ WIB HH:MM:SS` + subtle `[GAME]` trigger.
  - Right: Mechanical switches: `OPTICS: 2002 / RAW` | `MOTION: ON / OFF` | `AUDIO: OFF / ON`.
- **Asymmetric Main Split:**
  - **Left Operational Stage (`73%` / `~668px`):**
    1. *Slanted Header (`~144px`):* Diagonal chamfered top-right cut, stepped steel-blue gradient, condensed uppercase title, tight trapezoidal tabs (`INDEX`, `PROJECTS`, `WRITING`, `OPTICS`, `ABOUT`).
    2. *Cross-Seam Photo Strip:* 3 rectangular `<RetroImage>` thumbnails (`108px × 62px`) overlapping the header-to-body boundary via negative vertical margin.
    3. *Asymmetric Lower Body:* Wide dark-textured reading/project pane (`~64%`) on the left + recessed `UPDATES` panel (`~36%`) on the right with a classic 2004 internal scrollbar (expands to full width when reading a single long article).
  - **Center Divider (`6px`):** Grooved metallic bar with 1px highlight on both edges.
  - **Right Vertical Wing (`27%` / `~246px`, full height):**
    - One tall vertical `<RetroImage>` (urban architecture / sky / horizon), capped at the bottom with a compact caption bar.
- **Bottom Overhang Module (2Advanced `FEATURE` DNA):**
  - Anchored at bottom-right of the Left Stage, protruding `12px–14px` over the bottom chassis border, 45° chamfered top-left corner, 1px double bevel.
  - Houses:
    1. Compact `[MISC]` / Dispatch spotlight header + tiny `[GAME]` & `[X]` buttons.
    2. **Mini Audio Deck:** Micro buttons (`|<`, `|>`, `[]`), pixel track ticker, and 2–3 short optional ambient/demo loops in `frontend/public/audio/`.
    3. **Dual-Mode Oscilloscope (`140px × 34px`):**
       - `AUDIO: OFF` -> Live RTT Heartbeat polling `GET /api/health` every `4000ms` (falls back to client frame-pacing if offline), paired with a tiny `SPIKE` fault-injection button (orange waveform jolt + 150ms scanline glitch -> `RECOVERED 140ms`).
       - `AUDIO: ON` -> Live WebAudio `AnalyserNode` waveform driven by the Mini Audio Deck.
    4. **Expandable `PONG.EXE` Mode:** Clicking `[GAME]` diagonally wipes the overhang box open into a `280px × 170px` playable Pong arena using the exact same steel-blue palette, scanlines, and Bayer-dithered ball trail. Mouse or Up/Down arrows control the left paddle; every paddle hit fires a mechanical WebAudio click and spikes the oscilloscope.

## 4. `<RetroImage>` Live Bayer 4x4 Engine (`frontend/src/engine/retro-image.ts`)
Applied automatically to EVERY image across the site:
- **Default (`OPTICS: 2002`):** Offscreen-cached Bayer 4x4 ordered dithering + subtle pixel step (`0.55x–0.65x`, `image-rendering: pixelated`) + restrained steel-blue harmonizer so mixed camera & free-stock photos look unified.
- **Hover / Click:** Fast `160ms` diagonal shutter wipe reveals the crisp, full-color original photo underneath.
- **Global Switch (`OPTICS: 2002 / RAW`):** Toggles dither mode site-wide instantly without re-fetching.

## 5. Inline Admin CMS (`/console` or `Ctrl+Shift+K`)
Blogger-style personal publishing studio rendered inside the exact same 2002 dark steel chassis:
- **Login Gate:** Minimal centered 1px beveled password dialog posting to `POST /api/auth/login`.
- **Console Tabs:** `POSTS` | `NEW ENTRY` | `MEDIA` | `EXIT CONSOLE`.
- **Split Composer:**
  - Left pane: Title, Slug, Bucket (`projects` / `writing`), Tag (`SYSTEMS`, `TOOL`, `TECH`, `ESSAY`, `MISC`), Summary (< 14 words), Draft toggle, Overhang Feature toggle, Markdown body, and drag-and-drop Image Upload button (calls `POST /api/media`).
  - Right pane: Live preview rendered in crisp `Tahoma/Verdana` over the dark textured reading background, showing uploaded images through live `<RetroImage>` Bayer 4x4 preview.
- **Commit Action:** Clicking `COMMIT ENTRY` saves to `cms-api`, flashes 1-frame hard lock, and plays a mechanical click if `AUDIO: ON`.

## 6. Custom Backend CMS (`cms-api/`)
Single-binary REST API + SQLite WAL (`cms.db`) + local `uploads/` (or S3-compatible bucket):
- **Public Endpoints:**
  - `GET /api/health` -> `{ status: "ok", uptime_s, db_ok: true }` (used by Oscilloscope RTT monitor)
  - `GET /api/entries?bucket=&tag=` -> Published entry summaries (cached with `ETag`)
  - `GET /api/entries/:slug` -> Full entry + Markdown + revision list
  - `GET /api/updates?limit=15` -> Compact chronological feed for the recessed `UPDATES` box
  - `GET /api/optics` -> Curated media items for `OPTICS` tab, right wing, and 3 seam thumbnails
  - `GET /uploads/:filename` -> Immutable cached WebP assets (`Cache-Control: public, max-age=31536000, immutable`)
- **Admin Endpoints (Protected by HttpOnly Session Cookie):**
  - `POST /api/auth/login` | `POST /api/auth/logout` | `GET /api/auth/me`
  - `GET /api/admin/entries` (includes drafts)
  - `POST /api/admin/entries` | `PUT /api/admin/entries/:id` | `DELETE /api/admin/entries/:id`
  - `POST /api/admin/media` (validates magic bytes, max 5MB, resizes & converts to clean WebP `< 90KB`, saves metadata)
