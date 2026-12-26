# RULE 02: DIAGONAL SHUTTER WIPE, BROKEN-CRT GLITCH POPUPS & AMBIENT TELEMETRY

## Core Physics
Panels NEVER fade gently, float upward, or bounce. Primary surfaces sweep open diagonally or ignite from a sharp CRT slit; popups/modals snap in with a **broken-CRT horizontal glitch tear** (`.glitch-popup-in`).

## Strict Motion Bans
- NO spring physics, NO elastic overshoot (`cubic-bezier` outside `[0, 1]` is forbidden).
- NO `translateY` float-ins on content panels.
- NO single interactive transition longer than `280ms`.
- Must bypass ALL animations, sweeps, glitch tears, ambient loops, and text decode instantly when `[data-motion="off"]` or `prefers-reduced-motion: reduce` is active.

## Allowed Glitchcore & Y2K FX
- **Initial CRT Boot Ignition & Cascade (`<= 650ms` total):** CRT phosphor ignition slit, chassis lock, deck bar sweep, staggered PS1/PS2 menu cascade, and portrait optical shutter scan.
- **Broken-CRT Glitching Popups (`.glitch-popup-in`, `240ms`):** Used on `WELCOME.EXE` (and step swaps), `[DECK]` drawer open, Lightbox viewer, and Memory Card save toast—horizontal clip-slice jitter + RGB edge split before locking crisp.
- **Horizontal Frame-Tear Transition (`.is-tearing`, `150ms`):** Brief slice jitter + crimson/cyan edge flash when switching views, portraits, themes, or glitch overdrive.
- **Tactile Y2K Button FX:** Diagonal `45°` specular laser sheen (`260ms`) + 2-frame RGB chromatic tear on hover, mechanical `1px` sink on `:active`, and subtle `18ms` WebAudio micro-tick on hover when `AUDIO: ON`.
- **Glitch Overdrive (`[GLITCH: STD / MAX]`):** `STD` keeps typography calm and readable with subtle dark-eclipse telemetry; `MAX` intensifies RGB split, data rain, eclipse glow, and auto-activates the `GLITCH` Bayer RGB lens.
- **Living Ambient HUD Canvas:** Fractured crimson eclipse ring, drifting corrupted hex/katakana edge columns, ash motes, wireframe octahedron, periodic micro signal-tear, pulse ripples, and desktop crosshair tracking—auto-paused when hidden or when `MOTION: OFF`.

## Exact Keyframe Primitives
- `.wipe-in` (`diag-shutter-in 170ms`) / `.wipe-in-stepped` (`160ms steps(6, end)`)
- `.tab-lock` (`hard-lock-flash 90ms steps(2, end)`)
- `.glitch-popup-in` (`glitch-popup-in 240ms linear both`)
- `.is-tearing` (`frame-tear-flash 150ms steps(3, end) both`)
