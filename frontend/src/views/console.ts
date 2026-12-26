import {
  adminCreateAlbum,
  adminCreateEntry,
  adminDeleteAlbum,
  adminDeleteEntry,
  adminDeleteGuestbook,
  adminDeleteMedia,
  adminGetEntry,
  adminListAlbums,
  adminListEntries,
  adminListGuestbook,
  adminListMedia,
  adminUpdateEntry,
  adminUpdateMedia,
  adminUploadMedia,
  authLogin,
  authLogout,
  authMe,
  DEFAULT_ENTRY_TAGS,
  type AlbumItem,
  type Entry,
  type EntryBucket,
  type EntryTag,
  type GuestbookItem,
  type MediaSlotValue,
  type OpticItem,
} from '../api/client';
import {
  hydrateMarkdownRetroImages,
  renderSafeMarkdown,
} from '../engine/markdown';
import { createRetroImage, type OpticsFilter } from '../engine/retro-image';

export interface ConsoleViewContext {
  opticsFilter: OpticsFilter;
  onExitConsole: () => void;
  onDataMutated: () => Promise<void>;
  onOpenLiveArticle: (slug: string) => void;
  onPlayClickSfx: () => void;
}

type StudioTab = 'POSTS' | 'NEW ENTRY' | 'MEDIA' | 'GUESTBOOK';

interface ComposerDraft {
  editingId: string | null;
  title: string;
  slug: string;
  slugTouched: boolean;
  bucket: EntryBucket;
  tag: EntryTag;
  summary: string;
  body_md: string;
  cover_url: string;
  overhang_feature: boolean;
  draft: boolean;
}

function escapeText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function slugifyTitle(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function freshDraft(): ComposerDraft {
  return {
    editingId: null,
    title: '',
    slug: '',
    slugTouched: false,
    bucket: 'writing',
    tag: 'TECH',
    summary: '',
    body_md: '',
    cover_url: '',
    overhang_feature: false,
    draft: false,
  };
}

function parseGroupValue(raw: string): {
  album_id: string | null;
  entry_id: string | null;
} {
  if (raw.startsWith('album:')) {
    return { album_id: raw.slice('album:'.length), entry_id: null };
  }
  if (raw.startsWith('entry:')) {
    return { album_id: null, entry_id: raw.slice('entry:'.length) };
  }
  return { album_id: null, entry_id: null };
}

function buildGroupSelectOptions(
  selectedValue: string,
  albums: AlbumItem[],
  entries: Entry[],
): string {
  const albumOpts = albums
    .map((a) => {
      const val = `album:${a.id}`;
      return `<option value="${escapeText(val)}" ${selectedValue === val ? 'selected' : ''}>[ALBUM] ${escapeText(a.title)}</option>`;
    })
    .join('');

  const entryOpts = entries
    .map((e) => {
      const val = `entry:${e.id}`;
      return `<option value="${escapeText(val)}" ${selectedValue === val ? 'selected' : ''}>[POST] ${escapeText(e.title)}</option>`;
    })
    .join('');

  return `
    <option value="" ${selectedValue === '' ? 'selected' : ''}>Unfiled (Auto / Standalone)</option>
    ${albumOpts ? `<optgroup label="CUSTOM ALBUMS">${albumOpts}</optgroup>` : ''}
    ${entryOpts ? `<optgroup label="POST ALBUMS">${entryOpts}</optgroup>` : ''}
  `;
}

export function renderConsoleView(
  container: HTMLElement,
  ctx: ConsoleViewContext,
): void {
  container.innerHTML = '';

  const split = document.createElement('div');
  split.className = 'lower-split';

  const shell = document.createElement('main');
  shell.className =
    'console-shell primary-pane bevel-recessed scanline-weave wipe-in-stepped';
  split.appendChild(shell);
  container.appendChild(split);

  let activeStudioTab: StudioTab = 'POSTS';
  let composer: ComposerDraft = freshDraft();
  let mediaFilterGroup = 'ALL';
  let knownTags: string[] = [...DEFAULT_ENTRY_TAGS];
  let bannerMsg: { text: string; isError: boolean; viewSlug?: string } | null =
    null;

  const mergeKnownTags = (tags: string[]): void => {
    tags.forEach((raw) => {
      const t = raw.trim().toUpperCase();
      if (t && !knownTags.includes(t)) {
        knownTags.push(t);
      }
    });
  };

  const showChecking = (): void => {
    shell.innerHTML = `
      <div class="entry-header-bar steel-plate bevel-machined">
        <span class="entry-header-bar__title">/CONSOLE ▪ ADMIN PUBLISHING STUDIO</span>
        <span class="entry-header-bar__meta hud-pixel">HANDSHAKE</span>
      </div>
      <p class="copy-block copy-muted">Verifying admin session with cms-api...</p>
    `;
  };

  const renderOfflineGate = (reason: string): void => {
    shell.innerHTML = `
      <div class="entry-header-bar steel-plate bevel-machined">
        <span class="entry-header-bar__title">/CONSOLE ▪ CMS API UNREACHABLE</span>
        <span class="entry-header-bar__meta hud-pixel">OFFLINE</span>
      </div>
      <div class="console-status-msg console-status-msg--err hud-pixel">
        <span>▪ ${escapeText(reason)} — START CMS-API ON :8080 TO PUBLISH</span>
      </div>
      <div style="display: flex; gap: 8px;">
        <button type="button" class="action-btn hud-pixel" id="btn-retry-auth">
          <span class="action-btn__accent">»</span>
          <span>RETRY HANDSHAKE</span>
        </button>
        <button type="button" class="action-btn hud-pixel" id="btn-exit-offline">
          <span>EXIT CONSOLE</span>
        </button>
      </div>
    `;
    shell.querySelector('#btn-retry-auth')?.addEventListener('click', () => {
      ctx.onPlayClickSfx();
      void bootConsole();
    });
    shell.querySelector('#btn-exit-offline')?.addEventListener('click', () => {
      ctx.onPlayClickSfx();
      ctx.onExitConsole();
    });
  };

  const renderLoginGate = (errorText?: string): void => {
    shell.innerHTML = `
      <div class="entry-header-bar steel-plate bevel-machined">
        <span class="entry-header-bar__title">/CONSOLE ▪ AUTHENTICATION GATE</span>
        <button type="button" class="action-btn hud-pixel" id="btn-login-exit">
          <span>EXIT CONSOLE</span>
        </button>
      </div>

      <div class="console-login bevel-machined">
        <div class="console-login__inner bevel-recessed">
          <div class="console-login__head steel-plate bevel-machined hud-pixel">
            <span>ADMIN SESSION LOGIN</span>
            <span style="color: var(--signal-accent);">ARGON2ID</span>
          </div>

          ${
            errorText
              ? `<div class="console-status-msg console-status-msg--err hud-pixel">
                  <span>▪ ${escapeText(errorText)}</span>
                </div>`
              : ''
          }

          <form class="console-form" id="console-login-form">
            <div class="console-field">
              <label class="console-label hud-pixel" for="admin-pass-input">
                PASSPHRASE (HTTPONLY SESSION COOKIE)
              </label>
              <input
                id="admin-pass-input"
                type="password"
                class="console-input"
                autocomplete="current-password"
                required
                placeholder="Enter admin passphrase..."
              />
            </div>

            <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
              <span class="hud-pixel" style="font-size: 12px; color: var(--read-muted);">
                CTRL+SHIFT+K TOGGLE
              </span>
              <button type="submit" class="action-btn hud-pixel" id="btn-login-submit">
                <span class="action-btn__accent">»</span>
                <span>AUTHENTICATE</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    `;

    shell.querySelector('#btn-login-exit')?.addEventListener('click', () => {
      ctx.onPlayClickSfx();
      ctx.onExitConsole();
    });

    const input = shell.querySelector<HTMLInputElement>('#admin-pass-input');
    input?.focus();

    shell
      .querySelector<HTMLFormElement>('#console-login-form')
      ?.addEventListener('submit', async (e) => {
        e.preventDefault();
        ctx.onPlayClickSfx();
        const password = input?.value ?? '';
        const submitBtn = shell.querySelector<HTMLButtonElement>('#btn-login-submit');
        if (submitBtn) submitBtn.disabled = true;

        try {
          const res = await authLogin(password);
          if (res.ok) {
            bannerMsg = { text: 'SESSION ACTIVE ▪ STUDIO UNLOCKED', isError: false };
            await renderStudio();
          } else {
            renderLoginGate(res.error ?? 'INVALID CREDENTIALS');
          }
        } catch {
          renderLoginGate('CMS API UNREACHABLE');
        }
      });
  };

  const renderStudioChrome = (bodyContainer: HTMLElement): void => {
    shell.innerHTML = `
      <div class="console-topbar bevel-recessed">
        <div class="console-tabs" role="tablist" aria-label="Admin Studio Tabs">
          <button
            type="button"
            class="console-tab hud-pixel"
            role="tab"
            data-studio-tab="POSTS"
            aria-selected="${activeStudioTab === 'POSTS'}"
          >
            POSTS
          </button>
          <button
            type="button"
            class="console-tab hud-pixel"
            role="tab"
            data-studio-tab="NEW ENTRY"
            aria-selected="${activeStudioTab === 'NEW ENTRY'}"
          >
            ${composer.editingId ? 'EDIT ENTRY' : 'NEW ENTRY'}
          </button>
          <button
            type="button"
            class="console-tab hud-pixel"
            role="tab"
            data-studio-tab="MEDIA"
            aria-selected="${activeStudioTab === 'MEDIA'}"
          >
            MEDIA
          </button>
          <button
            type="button"
            class="console-tab hud-pixel"
            role="tab"
            data-studio-tab="GUESTBOOK"
            aria-selected="${activeStudioTab === 'GUESTBOOK'}"
          >
            GUESTBOOK
          </button>
          <button
            type="button"
            class="console-tab console-tab--exit hud-pixel"
            id="btn-studio-exit"
          >
            EXIT CONSOLE
          </button>
        </div>

        <button type="button" class="action-btn hud-pixel" id="btn-studio-logout">
          <span>LOGOUT</span>
        </button>
      </div>
    `;

    if (bannerMsg) {
      const msgEl = document.createElement('div');
      msgEl.className = bannerMsg.isError
        ? 'console-status-msg console-status-msg--err hud-pixel'
        : 'console-status-msg hud-pixel';
      msgEl.innerHTML = `
        <span>▪ ${escapeText(bannerMsg.text)}</span>
        ${
          bannerMsg.viewSlug
            ? `<button type="button" class="action-btn hud-pixel" id="btn-view-live-slug">
                <span class="action-btn__accent">»</span>
                <span>VIEW LIVE</span>
              </button>`
            : ''
        }
      `;
      if (bannerMsg.viewSlug) {
        const slugToOpen = bannerMsg.viewSlug;
        msgEl.querySelector('#btn-view-live-slug')?.addEventListener('click', () => {
          ctx.onPlayClickSfx();
          ctx.onOpenLiveArticle(slugToOpen);
        });
      }
      shell.appendChild(msgEl);
    }

    shell.appendChild(bodyContainer);

    shell.querySelectorAll<HTMLButtonElement>('[data-studio-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ctx.onPlayClickSfx();
        const next = btn.dataset.studioTab as StudioTab | undefined;
        if (!next) return;
        if (next === 'NEW ENTRY' && activeStudioTab !== 'NEW ENTRY' && !composer.editingId) {
          composer = freshDraft();
        }
        activeStudioTab = next;
        bannerMsg = null;
        void renderStudio();
      });
    });

    shell.querySelector('#btn-studio-exit')?.addEventListener('click', () => {
      ctx.onPlayClickSfx();
      ctx.onExitConsole();
    });

    shell.querySelector('#btn-studio-logout')?.addEventListener('click', async () => {
      ctx.onPlayClickSfx();
      await authLogout();
      renderLoginGate('SESSION TERMINATED');
    });
  };

  const renderPostsTab = async (body: HTMLElement): Promise<void> => {
    body.innerHTML = `<p class="copy-block copy-muted">Loading entries...</p>`;
    let entries: Entry[];
    try {
      entries = await adminListEntries();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load entries';
      if (msg === 'SESSION EXPIRED') {
        renderLoginGate('SESSION EXPIRED');
        return;
      }
      body.innerHTML = `<div class="console-status-msg console-status-msg--err hud-pixel"><span>▪ ${escapeText(msg)}</span></div>`;
      return;
    }

    body.innerHTML = `
      <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; margin-bottom: 12px;">
        <span class="hud-pixel" style="font-size: 12px; color: var(--read-muted);">
          TOTAL ENTRIES: ${String(entries.length).padStart(2, '0')} (INCLUDING DRAFTS)
        </span>
        <button type="button" class="action-btn hud-pixel" id="btn-posts-new">
          <span class="action-btn__accent">+</span>
          <span>NEW ENTRY</span>
        </button>
      </div>
      <div class="console-posts-list" id="console-posts-list"></div>
    `;

    body.querySelector('#btn-posts-new')?.addEventListener('click', () => {
      ctx.onPlayClickSfx();
      composer = freshDraft();
      activeStudioTab = 'NEW ENTRY';
      bannerMsg = null;
      void renderStudio();
    });

    const listEl = body.querySelector('#console-posts-list');
    if (!listEl) return;

    if (entries.length === 0) {
      listEl.innerHTML = `<p class="copy-block copy-muted">No entries stored in SQLite yet. Click [+ NEW ENTRY] to publish your first post.</p>`;
      return;
    }

    entries.forEach((entry) => {
      mergeKnownTags([entry.tag]);
      const row = document.createElement('div');
      row.className = 'console-post-row bevel-raised';
      row.innerHTML = `
        <div class="console-post-row__main">
          <div class="console-post-row__title">${escapeText(entry.title)}</div>
          <div class="console-post-row__meta hud-pixel">
            <span class="${entry.draft === 1 ? 'badge-draft' : 'badge-live'}">
              ${entry.draft === 1 ? 'DRAFT' : 'LIVE'}
            </span>
            <span>[${escapeText(entry.tag)}]</span>
            <span>${escapeText(entry.bucket.toUpperCase())}</span>
            ${entry.overhang_feature === 1 ? '<span style="color: var(--signal-accent);">OVERHANG</span>' : ''}
            <span>/api/entries/${escapeText(entry.slug)}</span>
          </div>
        </div>
        <div class="console-post-row__actions">
          <button type="button" class="action-btn hud-pixel js-toggle-draft">
            ${entry.draft === 1 ? 'PUB' : 'UNPUB'}
          </button>
          <button type="button" class="action-btn hud-pixel js-edit">EDIT</button>
          <button type="button" class="action-btn hud-pixel js-del">DEL</button>
        </div>
      `;

      row
        .querySelector('.js-toggle-draft')
        ?.addEventListener('click', async () => {
          ctx.onPlayClickSfx();
          try {
            const full = await adminGetEntry(entry.id);
            const nextDraft: 0 | 1 = full.draft === 1 ? 0 : 1;
            await adminUpdateEntry(full.id, {
              slug: full.slug,
              title: full.title,
              bucket: full.bucket,
              tag: full.tag,
              summary: full.summary,
              body_md: full.body_md,
              cover_url: full.cover_url ?? null,
              overhang_feature: full.overhang_feature,
              draft: nextDraft,
            });
            await ctx.onDataMutated();
            bannerMsg = {
              text:
                nextDraft === 0
                  ? `PUBLISHED "${full.slug}"`
                  : `MOVED TO DRAFT "${full.slug}"`,
              isError: false,
              viewSlug: nextDraft === 0 ? full.slug : undefined,
            };
            await renderStudio();
          } catch (err) {
            bannerMsg = {
              text: err instanceof Error ? err.message : 'Status update failed',
              isError: true,
            };
            await renderStudio();
          }
        });

      row.querySelector('.js-edit')?.addEventListener('click', async () => {
        ctx.onPlayClickSfx();
        try {
          const full = await adminGetEntry(entry.id);
          composer = {
            editingId: full.id,
            title: full.title,
            slug: full.slug,
            slugTouched: true,
            bucket: full.bucket,
            tag: full.tag,
            summary: full.summary,
            body_md: full.body_md,
            cover_url: full.cover_url ?? '',
            overhang_feature: full.overhang_feature === 1,
            draft: full.draft === 1,
          };
          activeStudioTab = 'NEW ENTRY';
          bannerMsg = null;
          await renderStudio();
        } catch (err) {
          bannerMsg = {
            text: err instanceof Error ? err.message : 'Failed to load entry',
            isError: true,
          };
          await renderStudio();
        }
      });

      row.querySelector('.js-del')?.addEventListener('click', async () => {
        ctx.onPlayClickSfx();
        try {
          await adminDeleteEntry(entry.id);
          await ctx.onDataMutated();
          bannerMsg = { text: `DELETED "${entry.slug}"`, isError: false };
          await renderStudio();
        } catch (err) {
          bannerMsg = {
            text: err instanceof Error ? err.message : 'Delete failed',
            isError: true,
          };
          await renderStudio();
        }
      });

      listEl.appendChild(row);
    });
  };

  const renderComposerTab = (body: HTMLElement): void => {
    const tags: readonly string[] = knownTags;

    body.innerHTML = `
      <div class="composer-split">
        <form class="composer-pane" id="composer-form">
          <div class="console-field">
            <label class="console-label hud-pixel" for="cmp-title">TITLE</label>
            <input
              id="cmp-title"
              type="text"
              class="console-input"
              required
              value="${escapeText(composer.title)}"
              placeholder="Deterministic WAL Ingestion..."
            />
          </div>

          <div class="composer-row-2">
            <div class="console-field">
              <label class="console-label hud-pixel" for="cmp-slug">SLUG (KEBAB-CASE)</label>
              <input
                id="cmp-slug"
                type="text"
                class="console-input"
                required
                value="${escapeText(composer.slug)}"
                placeholder="deterministic-wal-ingestion"
              />
            </div>

            <div class="composer-row-2">
              <div class="console-field">
                <label class="console-label hud-pixel" for="cmp-bucket">BUCKET</label>
                <select id="cmp-bucket" class="console-select">
                  <option value="writing" ${composer.bucket === 'writing' ? 'selected' : ''}>writing</option>
                  <option value="projects" ${composer.bucket === 'projects' ? 'selected' : ''}>projects</option>
                </select>
              </div>

              <div class="console-field">
                <label class="console-label hud-pixel" for="cmp-tag">TAG (PRESET OR CUSTOM)</label>
                <input
                  id="cmp-tag"
                  type="text"
                  maxlength="24"
                  list="cmp-tag-presets"
                  class="console-input"
                  style="text-transform: uppercase;"
                  required
                  value="${escapeText(composer.tag)}"
                  placeholder="WEBSITE, BACKEND, TOOL..."
                />
                <datalist id="cmp-tag-presets">
                  ${tags
                    .map((t) => `<option value="${escapeText(t)}"></option>`)
                    .join('')}
                </datalist>
              </div>
            </div>
          </div>

          <div class="console-field">
            <div class="console-label-row">
              <label class="console-label hud-pixel" for="cmp-summary">SUMMARY (&lt;= 120 CHARS)</label>
              <span class="console-label hud-pixel" id="cmp-summary-count">
                ${composer.summary.length} / 120
              </span>
            </div>
            <input
              id="cmp-summary"
              type="text"
              maxlength="120"
              class="console-input"
              required
              value="${escapeText(composer.summary)}"
              placeholder="Concise one-line archival summary..."
            />
          </div>

          <div class="composer-toggles bevel-recessed">
            <label class="console-check hud-pixel">
              <input type="checkbox" id="cmp-draft" ${composer.draft ? 'checked' : ''} />
              <span>SAVE AS DRAFT</span>
            </label>
            <label class="console-check hud-pixel">
              <input type="checkbox" id="cmp-overhang" ${composer.overhang_feature ? 'checked' : ''} />
              <span>OVERHANG SPOTLIGHT</span>
            </label>
          </div>

          <div class="upload-dropzone" id="cmp-dropzone">
            <div class="upload-dropzone__bar">
              <span class="console-label hud-pixel">IMAGE UPLOAD (JPEG/PNG/WEBP &lt;= 5MB)</span>
              <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                <select id="cmp-upload-slot" class="console-select" style="width: auto; padding: 6px 8px; font-size: 12px;">
                  <option value="article-figure">article-figure</option>
                  <option value="optics-gallery">optics-gallery</option>
                  <option value="portrait">portrait (home hero &lt;= 90KB)</option>
                  <option value="seam-thumb">seam-thumb</option>
                  <option value="right-wing">right-wing (legacy)</option>
                </select>
                <button type="button" class="action-btn hud-pixel" id="btn-cmp-browse">
                  UPLOAD IMAGE
                </button>
                <input type="file" id="cmp-file-input" accept="image/jpeg,image/png,image/webp" hidden />
              </div>
            </div>
          <div class="composer-row-2">
            <input
              id="cmp-upload-caption"
              type="text"
              class="console-input"
              style="padding: 8px 10px; font-size: 13px;"
              placeholder="Photo name / caption (e.g. KRL MIDNIGHT)"
            />
            <input
              id="cmp-upload-hover"
              type="text"
              class="console-input"
              style="padding: 8px 10px; font-size: 13px;"
              placeholder="Hover HUD text (e.g. JKT ▪ 23:40 WIB)"
            />
          </div>
            <span class="upload-dropzone__hint hud-pixel" id="cmp-upload-status">
              DRAG &amp; DROP IMAGE HERE TO TRANSCODE TO WEBP &amp; AUTO-GROUP TO THIS POST ALBUM
            </span>
          </div>

          <div class="composer-existing-media bevel-recessed">
            <select id="cmp-existing-media" class="console-select" style="padding: 8px 10px; font-size: 13px;">
              <option value="">Insert existing media from library...</option>
            </select>
            <button type="button" class="action-btn hud-pixel" id="btn-cmp-insert-existing">
              INSERT MD
            </button>
          </div>

          <div class="console-field">
            <label class="console-label hud-pixel" for="cmp-body">BODY (MARKDOWN)</label>
            <textarea
              id="cmp-body"
              class="console-textarea"
              placeholder="## Section&#10;&#10;Write technical notes or [MISC] dispatches..."
            >${escapeText(composer.body_md)}</textarea>
          </div>

          <div class="composer-actions">
            ${
              composer.editingId
                ? `<button type="button" class="action-btn hud-pixel" id="btn-cmp-reset">
                    NEW BLANK ENTRY
                  </button>`
                : '<span></span>'
            }
            <button type="submit" class="action-btn hud-pixel" id="btn-cmp-commit">
              <span class="action-btn__accent">»</span>
              <span>COMMIT ENTRY</span>
            </button>
          </div>
        </form>

        <div class="composer-preview-wrap">
          <div class="entry-header-bar steel-plate bevel-machined">
            <span class="entry-header-bar__title" style="font-size: 15px;">
              LIVE BAYER 4X4 PREVIEW
            </span>
            <span class="entry-header-bar__meta hud-pixel" id="cmp-prev-tag">
              [${composer.tag}]
            </span>
          </div>
          <div class="composer-preview bevel-recessed scanline-weave" id="cmp-preview-pane"></div>
        </div>
      </div>
    `;

    const titleEl = body.querySelector<HTMLInputElement>('#cmp-title')!;
    const slugEl = body.querySelector<HTMLInputElement>('#cmp-slug')!;
    const bucketEl = body.querySelector<HTMLSelectElement>('#cmp-bucket')!;
    const tagEl = body.querySelector<HTMLInputElement>('#cmp-tag')!;
    const summaryEl = body.querySelector<HTMLInputElement>('#cmp-summary')!;
    const summaryCountEl = body.querySelector<HTMLElement>('#cmp-summary-count')!;
    const draftEl = body.querySelector<HTMLInputElement>('#cmp-draft')!;
    const overhangEl = body.querySelector<HTMLInputElement>('#cmp-overhang')!;
    const bodyEl = body.querySelector<HTMLTextAreaElement>('#cmp-body')!;
    const previewEl = body.querySelector<HTMLElement>('#cmp-preview-pane')!;
    const prevTagEl = body.querySelector<HTMLElement>('#cmp-prev-tag')!;
    const dropzoneEl = body.querySelector<HTMLElement>('#cmp-dropzone')!;
    const uploadSlotEl = body.querySelector<HTMLSelectElement>('#cmp-upload-slot')!;
    const uploadCaptionEl = body.querySelector<HTMLInputElement>('#cmp-upload-caption')!;
    const uploadHoverEl = body.querySelector<HTMLInputElement>('#cmp-upload-hover')!;
    const uploadStatusEl = body.querySelector<HTMLElement>('#cmp-upload-status')!;
    const fileInputEl = body.querySelector<HTMLInputElement>('#cmp-file-input')!;
    const existingMediaEl = body.querySelector<HTMLSelectElement>('#cmp-existing-media')!;

    let hydrateTimer: number | null = null;

    const refreshPreview = (): void => {
      prevTagEl.textContent = `[${composer.tag.trim() || 'TAG'}]`;
      const heading = escapeText(composer.title || 'UNTITLED DISPATCH');
      const sum = escapeText(composer.summary || 'Summary preview...');
      previewEl.innerHTML = `
        <div style="font-family: var(--font-display); font-size: 22px; font-weight: 700; text-transform: uppercase; color: #e4edf6;">
          ${heading}
        </div>
        <div class="hud-pixel" style="font-size: 12px; color: var(--read-muted); padding-bottom: 10px; border-bottom: 1px solid var(--metal-mid);">
          ${escapeText(composer.bucket.toUpperCase())} ▪ ${sum}
        </div>
        <div class="reader-article">
          ${renderSafeMarkdown(composer.body_md)}
        </div>
      `;

      if (hydrateTimer !== null) window.clearTimeout(hydrateTimer);
      hydrateTimer = window.setTimeout(() => {
        hydrateMarkdownRetroImages(previewEl, ctx.opticsFilter);
      }, 120);
    };

    refreshPreview();

    titleEl.addEventListener('input', () => {
      composer.title = titleEl.value;
      if (!composer.slugTouched) {
        composer.slug = slugifyTitle(composer.title);
        slugEl.value = composer.slug;
      }
      refreshPreview();
    });

    slugEl.addEventListener('input', () => {
      composer.slugTouched = true;
      composer.slug = slugEl.value;
    });

    bucketEl.addEventListener('change', () => {
      composer.bucket = bucketEl.value as EntryBucket;
      refreshPreview();
    });

    const syncTagInput = (): void => {
      composer.tag = tagEl.value.toUpperCase();
      refreshPreview();
    };
    tagEl.addEventListener('input', syncTagInput);
    tagEl.addEventListener('change', syncTagInput);

    summaryEl.addEventListener('input', () => {
      composer.summary = summaryEl.value;
      summaryCountEl.textContent = `${composer.summary.length} / 120`;
      refreshPreview();
    });

    draftEl.addEventListener('change', () => {
      composer.draft = draftEl.checked;
    });

    overhangEl.addEventListener('change', () => {
      composer.overhang_feature = overhangEl.checked;
    });

    bodyEl.addEventListener('input', () => {
      composer.body_md = bodyEl.value;
      refreshPreview();
    });

    const insertMarkdownSnippet = (caption: string, url: string): void => {
      const snippet = `\n![${caption}](${url})\n`;
      const cursor = bodyEl.selectionStart ?? bodyEl.value.length;
      const before = bodyEl.value.slice(0, cursor);
      const after = bodyEl.value.slice(cursor);
      bodyEl.value = `${before}${snippet}${after}`;
      composer.body_md = bodyEl.value;
      if (!composer.cover_url) {
        composer.cover_url = url;
      }
      refreshPreview();
    };

    const populateExistingMedia = async (): Promise<void> => {
      try {
        const list = await adminListMedia();
        existingMediaEl.innerHTML =
          '<option value="">Insert existing media from library...</option>';
        list.forEach((m) => {
          const opt = document.createElement('option');
          opt.value = JSON.stringify({ caption: m.caption, url: m.url });
          opt.textContent = `[${m.slot}] ${m.caption}`;
          existingMediaEl.appendChild(opt);
        });
      } catch {
        // Non-fatal if media inventory fails to load
      }
    };
    void populateExistingMedia();

    body.querySelector('#btn-cmp-insert-existing')?.addEventListener('click', () => {
      ctx.onPlayClickSfx();
      const raw = existingMediaEl.value;
      if (!raw) return;
      const parsed = JSON.parse(raw) as { caption: string; url: string };
      insertMarkdownSnippet(parsed.caption, parsed.url);
      uploadStatusEl.textContent = `INSERTED EXISTING "${parsed.caption.toUpperCase()}"`;
      existingMediaEl.value = '';
    });

    const handleUploadFile = async (file: File): Promise<void> => {
      const slot = uploadSlotEl.value as MediaSlotValue;
      const cap = uploadCaptionEl.value.trim() || 'ARCHIVAL OPTIC';
      const hover = uploadHoverEl.value.trim();
      uploadStatusEl.textContent = `UPLOADING & TRANSCODING "${file.name.toUpperCase()}"...`;

      try {
        const uploaded = await adminUploadMedia(file, slot, cap, hover, {
          entry_id: composer.editingId ?? null,
        });
        insertMarkdownSnippet(uploaded.caption, uploaded.url);
        uploadCaptionEl.value = '';
        uploadHoverEl.value = '';
        uploadStatusEl.textContent = `INSERTED "${uploaded.caption.toUpperCase()}" (${uploaded.location})`;
        await ctx.onDataMutated();
        void populateExistingMedia();
      } catch (err) {
        uploadStatusEl.textContent =
          err instanceof Error ? err.message.toUpperCase() : 'UPLOAD FAILED';
      }
    };

    body.querySelector('#btn-cmp-browse')?.addEventListener('click', () => {
      ctx.onPlayClickSfx();
      fileInputEl.click();
    });

    fileInputEl.addEventListener('change', () => {
      const file = fileInputEl.files?.[0];
      if (file) void handleUploadFile(file);
      fileInputEl.value = '';
    });

    dropzoneEl.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzoneEl.classList.add('is-dragover');
    });

    dropzoneEl.addEventListener('dragleave', () => {
      dropzoneEl.classList.remove('is-dragover');
    });

    dropzoneEl.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzoneEl.classList.remove('is-dragover');
      const file = e.dataTransfer?.files?.[0];
      if (file) void handleUploadFile(file);
    });

    body.querySelector('#btn-cmp-reset')?.addEventListener('click', () => {
      ctx.onPlayClickSfx();
      composer = freshDraft();
      bannerMsg = null;
      void renderStudio();
    });

    body
      .querySelector<HTMLFormElement>('#composer-form')
      ?.addEventListener('submit', async (e) => {
        e.preventDefault();
        ctx.onPlayClickSfx();

        const commitBtn = body.querySelector<HTMLButtonElement>('#btn-cmp-commit');
        if (commitBtn) {
          commitBtn.classList.remove('tab-lock');
          void commitBtn.offsetWidth;
          commitBtn.classList.add('tab-lock');
          commitBtn.disabled = true;
        }

        try {
          const payload = {
            slug: composer.slug.trim(),
            title: composer.title.trim(),
            bucket: composer.bucket,
            tag: composer.tag.trim().toUpperCase(),
            summary: composer.summary.trim(),
            body_md: composer.body_md,
            cover_url: composer.cover_url.trim() || null,
            overhang_feature: (composer.overhang_feature ? 1 : 0) as 0 | 1,
            draft: (composer.draft ? 1 : 0) as 0 | 1,
          };

          const saved = composer.editingId
            ? await adminUpdateEntry(composer.editingId, payload)
            : await adminCreateEntry(payload);

          composer.editingId = saved.id;
          composer.tag = saved.tag;
          mergeKnownTags([saved.tag]);
          await ctx.onDataMutated();

          bannerMsg = {
            text:
              saved.draft === 1
                ? `DRAFT SAVED: "${saved.slug}"`
                : `COMMITTED LIVE: "${saved.slug}"`,
            isError: false,
            viewSlug: saved.draft === 0 ? saved.slug : undefined,
          };
          await renderStudio();
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Commit failed';
          if (msg === 'SESSION EXPIRED') {
            renderLoginGate('SESSION EXPIRED');
            return;
          }
          bannerMsg = { text: msg, isError: true };
          await renderStudio();
        }
      });
  };

  const renderMediaTab = async (body: HTMLElement): Promise<void> => {
    body.innerHTML = `<p class="copy-block copy-muted">Loading media &amp; album inventory...</p>`;
    let items: OpticItem[];
    let albums: AlbumItem[];
    let entries: Entry[];
    try {
      [items, albums, entries] = await Promise.all([
        adminListMedia(),
        adminListAlbums(),
        adminListEntries(),
      ]);
    } catch (err) {
      body.innerHTML = `<div class="console-status-msg console-status-msg--err hud-pixel"><span>▪ ${escapeText(
        err instanceof Error ? err.message : 'Failed to load media',
      )}</span></div>`;
      return;
    }

    const filteredItems = items.filter((item) => {
      if (mediaFilterGroup === 'ALL') return true;
      if (mediaFilterGroup === 'UNFILED') return !item.album_id && !item.entry_id;
      if (mediaFilterGroup.startsWith('album:')) {
        return item.album_id === mediaFilterGroup.slice('album:'.length);
      }
      if (mediaFilterGroup.startsWith('entry:')) {
        return item.entry_id === mediaFilterGroup.slice('entry:'.length);
      }
      return true;
    });

    body.innerHTML = `
      <div class="console-albums-box bevel-recessed">
        <div class="console-label-row">
          <span class="console-label hud-pixel">CUSTOM OPTICS ALBUMS (${String(albums.length).padStart(2, '0')})</span>
          <span class="console-label hud-pixel">POST IMAGES AUTO-GROUP BY ENTRY</span>
        </div>

        <form id="album-create-form" class="console-albums-form">
          <input id="album-new-title" type="text" maxlength="80" class="console-input" style="padding: 4px 7px;" placeholder="New album title (e.g. Jakarta Night Walk)" required />
          <input id="album-new-desc" type="text" maxlength="240" class="console-input" style="padding: 4px 7px;" placeholder="Short description (optional)" />
          <button type="submit" class="action-btn hud-pixel">
            <span class="action-btn__accent">+</span>
            <span>NEW ALBUM</span>
          </button>
        </form>

        ${
          albums.length > 0
            ? `<div class="console-album-chips">
                ${albums
                  .map(
                    (a) => `
                      <div class="console-album-chip bevel-raised hud-pixel">
                        <span>[ALBUM] ${escapeText(a.title)} (${String(a.media_count).padStart(2, '0')})</span>
                        <button type="button" class="console-album-chip__del js-del-album" data-album-id="${escapeText(a.id)}" title="Delete album (photos become unfiled)">X</button>
                      </div>
                    `,
                  )
                  .join('')}
              </div>`
            : `<span class="console-label hud-pixel">NO CUSTOM ALBUMS YET — CREATE ONE ABOVE OR LINK IMAGES IN POSTS</span>`
        }
      </div>

      <div class="upload-dropzone" id="media-dropzone" style="margin-bottom: 12px;">
        <div class="upload-dropzone__bar">
          <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
            <select id="media-slot" class="console-select" style="width: auto; padding: 6px 8px; font-size: 12px;">
              <option value="optics-gallery">optics-gallery (&lt;= 45KB)</option>
              <option value="portrait">portrait (home hero &lt;= 90KB)</option>
              <option value="article-figure">article-figure (&lt;= 45KB)</option>
              <option value="seam-thumb">seam-thumb (216x124 &lt;= 22KB)</option>
              <option value="right-wing">right-wing (legacy &lt;= 90KB)</option>
            </select>
            <select id="media-group" class="console-select" style="width: auto; max-width: 240px; padding: 6px 8px; font-size: 12px;">
              ${buildGroupSelectOptions('', albums, entries)}
            </select>
            <input id="media-caption" type="text" class="console-input" style="width: 165px; padding: 4px 7px;" placeholder="Photo name (e.g. JKT SKYLINE)" />
            <input id="media-hover" type="text" class="console-input" style="width: 165px; padding: 4px 7px;" placeholder="Hover HUD text (optional)" />
          </div>
          <button type="button" class="action-btn hud-pixel" id="btn-media-upload">
            <span class="action-btn__accent">+</span>
            <span>SELECT IMAGE</span>
          </button>
          <input type="file" id="media-file-input" accept="image/jpeg,image/png,image/webp" hidden />
        </div>
        <span class="upload-dropzone__hint hud-pixel" id="media-upload-status">
          DRAG &amp; DROP RAW CAMERA PHOTO — AUTO-STRIPS EXIF &amp; COMPRESSES TO WEBP
        </span>
      </div>

      <div class="console-media-toolbar bevel-recessed">
        <span class="console-label hud-pixel">FILTER PHOTOS (${String(filteredItems.length).padStart(2, '0')} / ${String(items.length).padStart(2, '0')})</span>
        <select id="media-filter-group" class="console-select" style="width: auto; max-width: 280px; padding: 6px 8px; font-size: 12px;">
          <option value="ALL" ${mediaFilterGroup === 'ALL' ? 'selected' : ''}>ALL MEDIA</option>
          <option value="UNFILED" ${mediaFilterGroup === 'UNFILED' ? 'selected' : ''}>UNFILED ONLY</option>
          ${albums
            .map((a) => {
              const val = `album:${a.id}`;
              return `<option value="${escapeText(val)}" ${mediaFilterGroup === val ? 'selected' : ''}>[ALBUM] ${escapeText(a.title)}</option>`;
            })
            .join('')}
          ${entries
            .map((e) => {
              const val = `entry:${e.id}`;
              return `<option value="${escapeText(val)}" ${mediaFilterGroup === val ? 'selected' : ''}>[POST] ${escapeText(e.title)}</option>`;
            })
            .join('')}
        </select>
      </div>

      <div class="console-media-grid" id="console-media-grid"></div>
    `;

    body.querySelector<HTMLFormElement>('#album-create-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      ctx.onPlayClickSfx();
      const titleInput = body.querySelector<HTMLInputElement>('#album-new-title')!;
      const descInput = body.querySelector<HTMLInputElement>('#album-new-desc')!;
      try {
        const created = await adminCreateAlbum({
          title: titleInput.value.trim(),
          description: descInput.value.trim(),
        });
        await ctx.onDataMutated();
        mediaFilterGroup = `album:${created.id}`;
        bannerMsg = {
          text: `CREATED ALBUM "${created.title.toUpperCase()}"`,
          isError: false,
        };
        await renderStudio();
      } catch (err) {
        bannerMsg = {
          text: err instanceof Error ? err.message : 'Failed to create album',
          isError: true,
        };
        await renderStudio();
      }
    });

    body.querySelectorAll<HTMLButtonElement>('.js-del-album').forEach((btn) => {
      btn.addEventListener('click', async () => {
        ctx.onPlayClickSfx();
        const id = btn.dataset.albumId;
        if (!id) return;
        try {
          await adminDeleteAlbum(id);
          await ctx.onDataMutated();
          if (mediaFilterGroup === `album:${id}`) {
            mediaFilterGroup = 'ALL';
          }
          bannerMsg = { text: 'ALBUM REMOVED (PHOTOS KEPT AS UNFILED)', isError: false };
          await renderStudio();
        } catch (err) {
          bannerMsg = {
            text: err instanceof Error ? err.message : 'Delete album failed',
            isError: true,
          };
          await renderStudio();
        }
      });
    });

    body.querySelector<HTMLSelectElement>('#media-filter-group')?.addEventListener('change', (e) => {
      ctx.onPlayClickSfx();
      mediaFilterGroup = (e.target as HTMLSelectElement).value;
      void renderStudio();
    });

    const dropEl = body.querySelector<HTMLElement>('#media-dropzone')!;
    const slotEl = body.querySelector<HTMLSelectElement>('#media-slot')!;
    const groupEl = body.querySelector<HTMLSelectElement>('#media-group')!;
    const captionEl = body.querySelector<HTMLInputElement>('#media-caption')!;
    const hoverEl = body.querySelector<HTMLInputElement>('#media-hover')!;
    const statusEl = body.querySelector<HTMLElement>('#media-upload-status')!;
    const fileInput = body.querySelector<HTMLInputElement>('#media-file-input')!;
    const gridEl = body.querySelector<HTMLElement>('#console-media-grid')!;

    if (mediaFilterGroup.startsWith('album:') || mediaFilterGroup.startsWith('entry:')) {
      groupEl.value = mediaFilterGroup;
    }

    const uploadMediaFile = async (file: File): Promise<void> => {
      const slot = slotEl.value as MediaSlotValue;
      const cap = captionEl.value.trim() || 'ARCHIVAL OPTIC';
      const hover = hoverEl.value.trim();
      const group = parseGroupValue(groupEl.value);
      statusEl.textContent = `TRANSCODING "${file.name.toUpperCase()}"...`;
      try {
        const created = await adminUploadMedia(file, slot, cap, hover, group);
        await ctx.onDataMutated();
        bannerMsg = {
          text: `UPLOADED "${created.caption.toUpperCase()}" [${created.slot.toUpperCase()}]`,
          isError: false,
        };
        await renderStudio();
      } catch (err) {
        statusEl.textContent =
          err instanceof Error ? err.message.toUpperCase() : 'UPLOAD FAILED';
      }
    };

    body.querySelector('#btn-media-upload')?.addEventListener('click', () => {
      ctx.onPlayClickSfx();
      fileInput.click();
    });

    fileInput.addEventListener('change', () => {
      const f = fileInput.files?.[0];
      if (f) void uploadMediaFile(f);
      fileInput.value = '';
    });

    dropEl.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropEl.classList.add('is-dragover');
    });

    dropEl.addEventListener('dragleave', () => {
      dropEl.classList.remove('is-dragover');
    });

    dropEl.addEventListener('drop', (e) => {
      e.preventDefault();
      dropEl.classList.remove('is-dragover');
      const f = e.dataTransfer?.files?.[0];
      if (f) void uploadMediaFile(f);
    });

    if (filteredItems.length === 0) {
      gridEl.innerHTML = `<p class="copy-block copy-muted">No uploaded WebP assets match this filter yet.</p>`;
      return;
    }

    const slots: readonly MediaSlotValue[] = [
      'optics-gallery',
      'portrait',
      'article-figure',
      'seam-thumb',
      'right-wing',
    ];

    filteredItems.forEach((item) => {
      const card = document.createElement('div');
      card.className = 'console-media-card bevel-raised';

      const currentGroupVal = item.album_id
        ? `album:${item.album_id}`
        : item.entry_id
          ? `entry:${item.entry_id}`
          : '';

      const vp = document.createElement('div');
      vp.className = 'console-media-card__vp bevel-recessed';
      vp.appendChild(
        createRetroImage({
          src: item.url,
          alt: item.caption,
          width: 300,
          height: 165,
          pixelStep: 0.6,
          label: item.album_title
            ? item.album_title.toUpperCase()
            : item.entry_title
              ? item.entry_title.toUpperCase()
              : item.slot.toUpperCase(),
          coords: item.location,
          filter: ctx.opticsFilter,
        }),
      );

      const editBox = document.createElement('div');
      editBox.className = 'console-media-card__edit';
      editBox.innerHTML = `
        <input
          type="text"
          class="console-input js-edit-caption"
          style="padding: 8px 10px; font-size: 13px;"
          value="${escapeText(item.caption)}"
          placeholder="Photo name / caption"
        />
        <input
          type="text"
          class="console-input js-edit-hover"
          style="padding: 8px 10px; font-size: 13px;"
          value="${escapeText(item.hover_text ?? '')}"
          placeholder="Hover HUD text (e.g. JKT ▪ 18:14 WIB)"
        />
        <select class="console-select js-edit-group" style="padding: 6px 8px; font-size: 12px;">
          ${buildGroupSelectOptions(currentGroupVal, albums, entries)}
        </select>
        <div class="console-media-card__actions">
          <select class="console-select js-edit-slot" style="width: auto; padding: 6px 8px; font-size: 12px;">
            ${slots
              .map(
                (s) =>
                  `<option value="${s}" ${item.slot === s ? 'selected' : ''}>${s}</option>`,
              )
              .join('')}
          </select>
          <div style="display: flex; gap: 6px; flex-shrink: 0;">
            <button type="button" class="action-btn hud-pixel js-save">SAVE</button>
            <button type="button" class="action-btn hud-pixel js-copy">MD</button>
            <button type="button" class="action-btn hud-pixel js-del">DEL</button>
          </div>
        </div>
      `;

      const editCapEl = editBox.querySelector<HTMLInputElement>('.js-edit-caption')!;
      const editHoverEl = editBox.querySelector<HTMLInputElement>('.js-edit-hover')!;
      const editGroupEl = editBox.querySelector<HTMLSelectElement>('.js-edit-group')!;
      const editSlotEl = editBox.querySelector<HTMLSelectElement>('.js-edit-slot')!;

      editBox.querySelector('.js-save')?.addEventListener('click', async () => {
        ctx.onPlayClickSfx();
        const group = parseGroupValue(editGroupEl.value);
        try {
          const updated = await adminUpdateMedia(item.id, {
            slot: editSlotEl.value as MediaSlotValue,
            caption: editCapEl.value.trim() || 'ARCHIVAL OPTIC',
            hover_text: editHoverEl.value.trim(),
            album_id: group.album_id,
            entry_id: group.entry_id,
          });
          await ctx.onDataMutated();
          bannerMsg = {
            text: `SAVED OPTIC "${updated.caption.toUpperCase()}" [${updated.slot.toUpperCase()}]`,
            isError: false,
          };
          await renderStudio();
        } catch (err) {
          bannerMsg = {
            text: err instanceof Error ? err.message : 'Save failed',
            isError: true,
          };
          await renderStudio();
        }
      });

      editBox.querySelector('.js-copy')?.addEventListener('click', () => {
        ctx.onPlayClickSfx();
        const cap = editCapEl.value.trim() || item.caption;
        const md = `![${cap}](${item.url})`;
        void navigator.clipboard?.writeText(md);
        statusEl.textContent = `COPIED: ${md}`;
      });

      editBox.querySelector('.js-del')?.addEventListener('click', async () => {
        ctx.onPlayClickSfx();
        try {
          await adminDeleteMedia(item.id);
          await ctx.onDataMutated();
          bannerMsg = { text: `REMOVED "${item.caption.toUpperCase()}"`, isError: false };
          await renderStudio();
        } catch (err) {
          bannerMsg = {
            text: err instanceof Error ? err.message : 'Delete failed',
            isError: true,
          };
          await renderStudio();
        }
      });

      card.append(vp, editBox);
      gridEl.appendChild(card);
    });
  };

  const renderGuestbookTab = async (body: HTMLElement): Promise<void> => {
    body.innerHTML = `<p class="copy-block copy-muted">Loading guestbook transmissions...</p>`;
    let items: GuestbookItem[];
    try {
      items = await adminListGuestbook();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load guestbook';
      if (msg === 'SESSION EXPIRED') {
        renderLoginGate('SESSION EXPIRED');
        return;
      }
      body.innerHTML = `<div class="console-status-msg console-status-msg--err hud-pixel"><span>▪ ${escapeText(msg)}</span></div>`;
      return;
    }

    body.innerHTML = `
      <div style="margin-bottom: 12px;">
        <span class="hud-pixel" style="font-size: 12px; color: var(--read-muted);">
          TOTAL TRANSMISSIONS: ${String(items.length).padStart(2, '0')}
        </span>
      </div>
      <div class="console-posts-list" id="console-gb-list"></div>
    `;

    const listEl = body.querySelector('#console-gb-list');
    if (!listEl) return;

    if (items.length === 0) {
      listEl.innerHTML = `<p class="copy-block copy-muted">No guestbook messages yet.</p>`;
      return;
    }

    items.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'console-post-row bevel-raised';
      row.innerHTML = `
        <div class="console-post-row__main">
          <div class="console-post-row__title">${escapeText(item.name)}</div>
          <div class="console-post-row__meta hud-pixel">
            <span>[${escapeText(item.mood)}]</span>
            <span>${escapeText(item.created_at.slice(0, 10))}</span>
            ${item.site_url ? `<span>${escapeText(item.site_url)}</span>` : ''}
          </div>
          <p class="copy-block" style="font-size: 14px;">${escapeText(item.message)}</p>
        </div>
        <div class="console-post-row__actions">
          <button type="button" class="action-btn hud-pixel js-del-gb">DEL</button>
        </div>
      `;

      row.querySelector('.js-del-gb')?.addEventListener('click', async () => {
        ctx.onPlayClickSfx();
        try {
          await adminDeleteGuestbook(item.id);
          await ctx.onDataMutated();
          bannerMsg = { text: `REMOVED MESSAGE BY "${item.name.toUpperCase()}"`, isError: false };
          await renderStudio();
        } catch (err) {
          bannerMsg = {
            text: err instanceof Error ? err.message : 'Delete failed',
            isError: true,
          };
          await renderStudio();
        }
      });

      listEl.appendChild(row);
    });
  };

  const renderStudio = async (): Promise<void> => {
    const body = document.createElement('div');
    renderStudioChrome(body);

    if (activeStudioTab === 'POSTS') {
      await renderPostsTab(body);
    } else if (activeStudioTab === 'NEW ENTRY') {
      renderComposerTab(body);
    } else if (activeStudioTab === 'MEDIA') {
      await renderMediaTab(body);
    } else {
      await renderGuestbookTab(body);
    }
  };

  const bootConsole = async (): Promise<void> => {
    showChecking();
    try {
      const authed = await authMe();
      if (authed) {
        await renderStudio();
      } else {
        renderLoginGate();
      }
    } catch {
      renderOfflineGate('CMS API OFFLINE');
    }
  };

  void bootConsole();
}
