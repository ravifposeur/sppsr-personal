---
name: retro-photo-prep
description: Locally optimize raw camera photos or free-stock images into clean lightweight WebP assets sized for chassis slots (right-wing, seam-thumb, article-figure, optics-gallery) for seeding or direct upload to cms-api.
---

# Skill: Retro Photo Prep (Local / Seed Pipeline)

## When to Use
Trigger when preparing initial seed photos from `raw-photos/` (self-shot or free stock: urban architecture, skies, transit, retro-core) before uploading them via `/console` or seeding `frontend/`.

## Critical Rule
NEVER bake Bayer dithering or heavy blue tint into saved files. Store clean, lightly contrast-balanced WebP files so `<RetroImage>` can toggle cleanly between `OPTICS: 2002` and `OPTICS: RAW`.

## Slot Caps
- `right-wing`: width `420px`, aspect ~`2:5`, WebP quality `76`, max `90KB`.
- `seam-thumb`: exact `216px × 124px`, WebP quality `74`, max `22KB`.
- `article-figure` / `optics-gallery`: max width `640px`, WebP quality `78`, max `45KB`.

## Steps
1. Inspect raw photo and confirm target slot.
2. Crop, resize, strip EXIF bloat via `sharp` or `ffmpeg`/`imagemagick`, and verify output is strictly under the cap.
3. Save to `frontend/public/seed-media/` or upload directly through `POST /api/admin/media`.
