# AGENTS.md — 2001–2003 Archival Console & Custom Blogger-Style CMS

## Project Identity
Personal portfolio, technical & casual blog, and visual archive for a Backend Engineer. Styled primarily after **2Advanced Studios (2001)** dark steel-blue cyber-industrial tones combined with **SpaceX (2002)** asymmetric framing and **Steam (2004)** recessed logs—powered by a lightweight self-built backend CMS (`cms-api/`) with an inline 2002-styled `/console` admin editor.

## Mandatory Reading Order Before Editing
1. Always obey `.agent/rules/01-anti-slop-geometry.md`, `.agent/rules/02-motion-physics.md`, and `.agent/rules/03-cms-api-and-security.md`.
2. Read `docs/SPEC.md` for exact color tokens, analog XP font rasterization filters, `<RetroImage>`, Dual-Mode Oscilloscope + Audio Deck, `PONG.EXE`, and CMS endpoints.
3. Inspect `refs/full/` and `refs/crops/` before modifying any UI structure or CSS.
4. Follow `docs/PLAN.md` strictly ONE Pass at a time via `.agent/workflows/build-pass.md`.

## Repository Boundaries
- `legacy-proto/index.html`: Reference ONLY for Bayer 4x4 matrix math and WebAudio click ideas. NEVER reuse its HTML grid layout or standalone upload-lab UI.
- `refs/`: Visual ground truth only. NEVER import or bundle files from `refs/`.
- NO separate `LAB` tab: casual/unserious creations live inside `WRITING` under `[MISC]` and rotate in the bottom overhang spotlight.
- NO hardware-repair, PCB, or server-rack placeholder imagery.

## Hard Performance Budget
- Zero heavy UI/animation libraries (no Framer Motion, no GSAP, no WebGL, no rounded SaaS presets).
- Pure CSS for all structural chrome (chamfers, 1px bevels, scanlines, dot-grids).
- `<RetroImage>` caches Bayer 4x4 offscreen canvases once per image so scrolling, hovering, `PONG.EXE`, and diagonal wipes stay locked at 60fps.
