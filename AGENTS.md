# AGENTS.md — 2000s Mobile-First Personal Console & Custom CMS

## Project Identity
Personal digital house, portfolio, essays/casual archive, and visual gallery for a Backend Engineer (`SUPERPOSER` / `superposer.space`). Styled with **2Advanced Studios (2001)** dark steel-blue metallic tones and **PS1/PS2 main-menu** clarity—engineered **mobile-first** with generous breathing room, `WELCOME.EXE` onboarding, a consolidated `[DECK]` drawer, and a lightweight self-built Rust CMS (`cms-api/`) with an inline `/console` admin editor.

## Mandatory Reading Order Before Editing
1. Always obey `.agents/rules/01-anti-slop-geometry.md`, `.agents/rules/02-motion-physics.md`, `.agents/rules/03-cms-api-and-security.md`, and `.agents/rules/04-ux-flow-and-mobile-first.md`.
2. Read `docs/SPEC.md` for exact color tokens, typography floors, Personal Portal + PS1/PS2 Home layout, `WELCOME.EXE`, `[DECK]` drawer, `<RetroImage>`, and CMS endpoints.
3. Inspect `refs/` only as tonal/material inspiration (never copy its cramped desktop density).
4. Keep `cms-api/` security, WebP processing, and clean URL routing intact across changes.

## Repository Boundaries
- `legacy-proto/index.html`: Reference ONLY for Bayer 4x4 matrix math and WebAudio click ideas. NEVER reuse its HTML grid layout or standalone upload-lab UI.
- `refs/`: Visual ground truth only. NEVER import or bundle files from `refs/`.
- NO separate `LAB` tab: casual/unserious creations live inside `WRITING` under `[MISC]`.
- NO hardware-repair, PCB, or server-rack placeholder imagery.

## Hard Performance Budget
- Zero heavy UI/animation libraries (no Framer Motion, no GSAP, no WebGL, no rounded SaaS presets).
- Pure CSS for all structural chrome (chamfers, 1px bevels, scanlines, dot-grids).
- `<RetroImage>` caches Bayer 4x4 offscreen canvases once per image and filter so transitions stay locked at 60fps; the oscilloscope and `PONG.EXE` only run while the `[DECK]` drawer is open on their respective tabs.
