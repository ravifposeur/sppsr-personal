# RULE 01: ANTI-SLOP GEOMETRY, SILENT HILL × GLITCHCORE PALETTE & ANALOG XP FONTS

## 1. Banned Patterns (Immediate Failure)
- **Anti-Generic-Webpage Ban:** NEVER strip the console into a naked sticky-navbar webpage or a generic 2-column SaaS card hero floating over empty background. Always frame the experience inside a **sculpted 2001 machined metallic chassis** (`.console-chassis`) with outer dot-matrix void + desktop full-width horizontal structural guide rails, top angled louver nameplate bezel, nested double-1px bevel channels, dotted drafting tracks (`.dotted-rail-h`), deep atmospheric CRT stage, and angled chamfered plates (`clip-path`).
- **PS1/PS2 Menu Rule:** Home menu items MUST NOT look like stacked identical boxed SaaS cards; inactive rows sit open over the atmospheric CRT stage, and the selected/hovered item lights up as a **slanted parallelogram highlight bar** (`clip-path`) paired with a **recessed CRT description readout well** on desktop (and clean inline subtitle on mobile touchscreens).
- NEVER use equal-width 3-column card grids (`grid-template-columns: repeat(3, 1fr)` on content cards) or Bento grids.
- NEVER use `border-radius` other than `0px` (use `clip-path: polygon(...)` for 45° chamfers and slanted tabs).
- NEVER use `backdrop-filter: blur()`, soft diffused drop shadows, or glossy modern gradients.
- NEVER use `//` prefixes, excessive `snake_case`, or fake hacker jargon. Use authentic 2002 separators (`|`, `▪`, `»`, `◄`, `►`) and clean uppercase labels (`PROJECTS`, `WRITING`, `OPTICS`, `ABOUT`, `GUESTBOOK`).
- NEVER use smooth modern geometric fonts (`Inter`, `Poppins`, `Geist`, `IBM Plex`).
- NEVER use hardware/electronic clichés (PCBs, open HDDs, glowing server racks).

## 2. Default Palette & Memory Card Themes
- **Default Theme (`eclipse` — Silent Hill × Glitchcore):** Charred iron & ash (`#07080a` void, `#101216` chassis, `#0b0d10` CRT well, `#d8dde3` ink, `#939ba6` muted) with crimson-eclipse signal accent (`#dc263e`) and cold ghost-cyan trace (`#6ec4e8`). Do NOT revert the default theme to bright steel-blue.
- **Additional Memory Card Themes (`html[data-theme]` saved in `localStorage`):**
  - `steel`: Classic 2Advanced 2001 dark steel-blue (`#0e1318` / `#161f28` / `#d9622b`).
  - `rust`: Silent Hill Otherworld dark rust/sepia (`#0b0806` / `#17120e` / `#d97736`).
  - `noir`: Signal Loss monochrome charcoal (`#060606` / `#111111` / `#ff2442`).

## 3. Mobile-First 2000s Machined Console Structural DNA
- **Fluid Mobile-First Chassis:** Build from narrow mobile screens (`360px–430px`) upward using `min-width` breakpoints over the static dot-matrix outer void. Center the machined `.console-chassis` (`max-width: 1040px`) on desktop with inner calm reading measures:
  - Home Portal (`INDEX`): sculptural asymmetric 2-column stage inside `.console-viewport`
  - Reading / `PROJECTS` / `WRITING` / `ABOUT` / `GUESTBOOK`: `max-width: 740px`
  - `OPTICS` Gallery: `max-width: 920px`
  - `/console` Admin Studio: `max-width: 980px`
- **Sculpted Top Hardware Bezel + Control Deck:** Compact `28px` louver/nameplate bezel (`.bezel-top`) separated by a 3px groove channel from `.console-deck-bar`.
- **Zero Permanent Sidebar Clutter:** Personal portrait bay lives on `INDEX`; the 3 Highlight/Seam Thumbnails live exclusively inside `OPTICS`.
- **1px Buffer Rule:** Separate contrasting structural panels with a crisp nested double-1px channel (`.bevel-channel`) while keeping generous negative space.

## 4. Analog Typography With Modern Legibility
- **Body & Blog Copy:** `Tahoma, Verdana, Geneva, sans-serif` at `15px–16px`, `line-height: 1.68`, `-webkit-font-smoothing: none`.
- **Code Blocks:** `Lucida Console, "Courier New", monospace` at `13px–14px` inside a recessed 1px beveled well.
- **Display Headers (`>= 24px` Bold):** `Barlow Condensed` uppercase with `#xp-crisp` 1-bit alpha threshold filter + theme-aware RGB chromatic bleed (`var(--rgb-r)` / `var(--rgb-c)`).
- **Pixel HUD & Interactive Labels:** `Silkscreen` strictly `>= 12px` for every readable label, metadata, caption, or interactive button.
