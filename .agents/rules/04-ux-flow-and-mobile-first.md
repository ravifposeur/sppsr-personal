# RULE 04: UX FLOW, READABILITY & MOBILE-FIRST ERGONOMICS

## 1. Mobile-First Mandatory
- Author base CSS for narrow mobile viewports (`360px–430px`) FIRST and scale upward with `min-width` breakpoints (`640px`, `768px`, `840px`, `1100px`).

## 2. Readability & Touch-Target Floor
- **Body Copy:** `15px–16px`, `line-height >= 1.65`, comfortable measure (`<= 65ch`).
- **UI Labels, Metadata & Buttons:** Strictly `>= 12px` for every readable label, caption, badge, odometer digit, or button.
- **Touch Targets:** Minimum `44px × 44px` on mobile (`>= 36px`–`40px` compact desktop secondary controls).

## 3. Breathing Room & Zero Overlapping Chrome
- Generous internal viewport padding (`>= 16px` mobile, `>= 38px` desktop) and clear gaps between dossiers/cards.
- Secondary tools never float over readable content; they live inside the `[DECK]` drawer or bottom bezel.

## 4. Personal-First Entry, 5 Doors & Y2K Core Features
- **Home (`INDEX` / `/`):** Sculptural PS1/PS2 Main Menu paired with a chamfered switchable Bayer portrait (`GLITCH` lens default) and live CRT readout well. Five numbered doors:
  - `01 PROJECTS` — Backend systems, Linux, networking & infra.
  - `02 WRITING` — Essays, tech notes & `[MISC]`.
  - `03 OPTICS` — Photography albums + exclusive 3-thumbnail Highlight Roll.
  - `04 ABOUT` — Profile, tech stack & direct contact links.
  - `05 GUESTBOOK` — Real visitor transmissions stored in SQLite (`cms-api`).
- **First-Visit Guide (`WELCOME.EXE`):** Broken-CRT glitch popup (`[SKIP]`, `[« BACK]`, `[NEXT »]`), ending with **`[ENTER SILENT]`** vs **`[ENTER WITH SOUND »]`** so visitors can opt in to lofi audio + SFX immediately. Replayable anytime via **`[?]`**.
- **System `[DECK]` Drawer:**
  1. `SYSTEM` — **Memory Card Theme Switcher** (`ECLIPSE`, `2A STEEL`, `OTHERWORLD`, `NOIR`), **`GLITCH MODE` (`STD` / `MAX`)**, **5 Bayer Optics Lenses** (`GLITCH`, `STEEL`, `ICE`, `AMBER`, `MONO`), `MOTION` toggle, Mini Audio Deck, and Dual-Mode Oscilloscope.
  2. `PONG.EXE` — Playable arena with large touch controls.
  3. `UPDATES` — Chronological feed of latest published entries.
- **Bottom Machined Trim Rail:** Houses live `AUDIO` status + `.eq-bars`, real **6-digit Hit Counter Odometer**, quick **`[GLITCH: STD / MAX]`** toggle, and `[CONSOLE]` trigger.
