---
name: publish-entry
description: Draft, validate, and publish a new backend project, technical blog post, essay, or casual [MISC] entry to cms-api (or local seed data) conforming to the canonical CMS schema and 2002 archival naming rules.
---

# Skill: Publish Entry to Custom CMS

## Formatting Standards
- Clean archival titles only—no `//`, no `snake_case`.
- `summary` strictly under 14 words for the recessed `UPDATES` box.
- Tag correctly: `SYSTEMS`/`TOOL` for `projects`; `TECH`/`ESSAY`/`MISC` for `writing`.
- Ensure any embedded images exist in `cms-api` media storage and render via `<RetroImage>`.

## Steps
1. Validate payload fields (`slug`, `title`, `bucket`, `tag`, `summary`, `body_md`, `cover_url`, `overhang_feature`, `draft`).
2. Submit to `POST /api/admin/entries` (or update local seed JSON during early passes before Pass 5).
3. Verify the published entry appears cleanly in the dark-textured reading pane and recessed `UPDATES` log.
