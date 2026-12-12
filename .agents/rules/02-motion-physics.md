# RULE 02: DIAGONAL SHUTTER WIPE & HARD LOCK (SPACEX 2002 / YU-GI-OH! POC)

## Core Physics
Panels NEVER fade gently, float upward, or bounce. Elements sweep open along a razor-sharp diagonal from **Top-Left `(0, 0)` → Bottom-Right `(100%, 100%)`** in `160ms–220ms` and snap dead-still with a 1-frame highlight lock.

## Strict Motion Bans
- NO spring physics, NO elastic overshoot (`cubic-bezier` outside `[0, 1]` is forbidden).
- NO `translateY` fade-ins.
- NO single-panel animation longer than `280ms`.
- Must bypass all animations instantly when `[data-motion="off"]` or `prefers-reduced-motion: reduce` is active.

## Exact 3-Vertex Diagonal Polygon CSS
```css
@keyframes diag-shutter-in {
  0% {
    clip-path: polygon(0 0, 0 0, 0 0);
    filter: brightness(1.55) contrast(1.18);
  }
  78% {
    clip-path: polygon(0 0, 175% 0, 0 175%);
    filter: brightness(1.22) contrast(1.08);
  }
  100% {
    clip-path: polygon(0 0, 200% 0, 0 200%);
    filter: brightness(1) contrast(1);
  }
}

@keyframes hard-lock-flash {
  0%   { filter: brightness(1.75); }
  50%  { filter: brightness(1.22); }
  100% { filter: brightness(1); }
}

.wipe-in {
  animation: diag-shutter-in 200ms cubic-bezier(0.08, 0.92, 0.18, 1) both;
}

.wipe-in-stepped {
  animation: diag-shutter-in 170ms steps(6, end) both;
}

.tab-lock {
  animation: hard-lock-flash 90ms steps(2, end) both;
}
```

## Choreography (Total <= 360ms)
1. `0ms`   — Outer chassis border & top telemetry bar (`120ms`).
2. `30ms`  — Slanted header banner & nav tabs (`180ms`, `.wipe-in`).
3. `75ms`  — 3 Cross-Seam Thumbnails cascade (`140ms`, `.wipe-in-stepped`, `25ms` stagger).
4. `105ms` — Right Vertical Photo Wing sweeps top-left → bottom-right (`210ms`, `.wipe-in`).
5. `140ms` — Main content pane & recessed `UPDATES` log sweep open (`200ms`, `.wipe-in`).
6. `190ms` — Bottom overhang box (Audio Deck + Oscilloscope) locks in (`150ms`, `.wipe-in-stepped`).

## Tab & Game Expansion Rule
On tab switch, NEVER re-animate the outer chassis or right wing; fire `.tab-lock` on the clicked tab and `.wipe-in` (`165ms`) ONLY on the swapped content pane. Opening `PONG.EXE` or `/console` uses `.wipe-in-stepped`.
