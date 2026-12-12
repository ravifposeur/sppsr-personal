# WORKFLOW: INCREMENTAL VISUAL-VERIFIED BUILD PASS

Execute ONLY ONE Pass from `docs/PLAN.md` per invocation. Never combine passes.

## Steps
1. **Load Ground Truth:** Read `AGENTS.md`, `docs/SPEC.md`, `.agent/rules/*`, `docs/PLAN.md`, and inspect the images in `refs/full/` and `refs/crops/` assigned to the active Pass.
2. **Audit Current Code:** Check for SaaS drift (rounded corners, uniform grids, smooth modern fonts, missing 1px bevels, hardware clichés, or uncached canvas loops).
3. **Implement Active Pass Only:** Write clean, minimal code strictly within the Pass scope.
4. **Verification Gate:**
   - For UI Passes (1–4, 6, 7): Run dev server at `1280×800`, capture a live screenshot, and compare directly against `refs/full/` and `refs/crops/`. Verify 1px bevels, `#xp-crisp` analog edges, `<RetroImage>` Bayer/RAW toggle, diagonal shutter wipe, and 60fps oscilloscope/`PONG.EXE`.
   - For Backend Pass (5): Run automated API tests (auth, draft isolation, CRUD, magic-byte upload rejection, WebP output size, `/api/health`).
5. **Patch Immediately:** Fix any rule violations before finishing and re-verify.
6. **Report:** Summarize touched files, confirm Pass Definition of Done, and wait for user approval before advancing.
