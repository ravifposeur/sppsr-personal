import type { Entry, EntryTag, OpticItem, UpdateItem } from '../api/client';
import { hydrateMarkdownRetroImages, renderSafeMarkdown } from '../engine/markdown';
import { createRetroImage, type OpticsFilter } from '../engine/retro-image';

export type NavTabId = 'INDEX' | 'PROJECTS' | 'WRITING' | 'OPTICS' | 'ABOUT';
export type WritingFilter = 'ALL' | 'TECH' | 'ESSAY' | 'MISC';

export interface ViewRenderContext {
  activeTab: NavTabId;
  writingFilter: WritingFilter;
  activeArticle: Entry | null;
  entries: Entry[];
  optics: OpticItem[];
  opticsFilter: OpticsFilter;
  telemetryLine: string;
  onOpenArticle: (slug: string) => void;
  onCloseArticle: () => void;
  onSelectWritingFilter: (filter: WritingFilter) => void;
  onNavigateTab: (tab: NavTabId) => void;
}

function escapeText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDate(iso: string): string {
  return iso.slice(0, 10).replace(/-/g, '.');
}

function tagClass(tag: EntryTag): string {
  return tag === 'MISC' ? 'update-row__tag update-row__tag--misc' : 'update-row__tag';
}

export interface FloatingUpdatesOptions {
  updates: UpdateItem[];
  activeSlug: string | null;
  isOpen: boolean;
  onOpenArticle: (slug: string) => void;
  onToggleOpen: (open: boolean) => void;
}

export function renderFloatingUpdates(
  host: HTMLElement,
  opts: FloatingUpdatesOptions,
): void {
  const countLabel = String(opts.updates.length).padStart(2, '0');
  host.innerHTML = '';

  const panel = document.createElement('aside');
  panel.className = 'updates-float wipe-in-stepped';
  panel.id = 'updates-float';
  panel.dataset.open = String(opts.isOpen);
  panel.setAttribute('aria-label', 'Floating Updates Log');

  panel.innerHTML = `
    <div class="updates-float__inner">
      <div class="updates-float__bar" id="updates-drag-bar" title="Drag to move | Double-click to snap right">
        <div class="updates-float__grip louver-notches" aria-hidden="true"></div>
        <div class="updates-float__title steel-plate hud-pixel">
          <span>▪ UPDATES</span>
          <span class="updates-header__count">[${countLabel}]</span>
        </div>
        <button
          type="button"
          class="updates-float__fold hud-pixel"
          id="btn-fold-updates"
          aria-label="Collapse updates log"
          title="Dock to right edge"
        >
          —
        </button>
      </div>
      <div class="updates-scroll" id="updates-scroll"></div>
      <div class="updates-float__footer hud-pixel">
        <span>DRAG BAR</span>
        <span>DBL-CLICK SNAP</span>
      </div>
    </div>
  `;

  const list = panel.querySelector<HTMLElement>('#updates-scroll');
  if (list) {
    populateUpdateRows(list, opts.updates, opts.activeSlug, opts.onOpenArticle);
  }

  const edgeTab = document.createElement('button');
  edgeTab.type = 'button';
  edgeTab.className = 'updates-edge-tab hud-pixel';
  edgeTab.id = 'updates-edge-tab';
  edgeTab.dataset.visible = String(!opts.isOpen);
  edgeTab.setAttribute('aria-label', 'Open floating updates log');
  edgeTab.title = 'Open floating UPDATES log';
  edgeTab.innerHTML = `
    <span class="updates-edge-tab__arrow">»</span>
    <span class="status-dot" aria-hidden="true"></span>
    <span class="updates-edge-tab__text">UPDATES</span>
    <span class="updates-edge-tab__count">[${countLabel}]</span>
  `;

  panel.querySelector('#btn-fold-updates')?.addEventListener('click', () => {
    opts.onToggleOpen(false);
  });

  edgeTab.addEventListener('click', () => {
    opts.onToggleOpen(true);
  });

  // Pointer dragging + double-click snap back onto .chassis-frame
  const dragBar = panel.querySelector<HTMLElement>('#updates-drag-bar');
  if (dragBar) {
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let startLeft = 0;
    let startTop = 0;
    let parentLeft = 0;
    let parentTop = 0;
    let activePointerId: number | null = null;

    dragBar.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('button')) return;
      if (e.button !== 0) return;

      const parentEl = panel.offsetParent as HTMLElement | null;
      const parentRect = parentEl?.getBoundingClientRect() ?? new DOMRect(0, 0, 0, 0);
      const rect = panel.getBoundingClientRect();
      dragging = true;
      activePointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      parentLeft = parentRect.left;
      parentTop = parentRect.top;
      startLeft = rect.left - parentLeft;
      startTop = rect.top - parentTop;

      panel.style.left = `${startLeft}px`;
      panel.style.top = `${startTop}px`;
      panel.style.right = 'auto';
      panel.classList.add('is-detached', 'is-dragging');
      dragBar.setPointerCapture(e.pointerId);
    });

    dragBar.addEventListener('pointermove', (e) => {
      if (!dragging || e.pointerId !== activePointerId) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      const minLeft = 8 - parentLeft;
      const maxLeft = Math.max(minLeft, window.innerWidth - panel.offsetWidth - 8 - parentLeft);
      const minTop = 8 - parentTop;
      const maxTop = Math.max(minTop, window.innerHeight - panel.offsetHeight - 8 - parentTop);
      const nextLeft = Math.min(maxLeft, Math.max(minLeft, startLeft + dx));
      const nextTop = Math.min(maxTop, Math.max(minTop, startTop + dy));
      panel.style.left = `${nextLeft}px`;
      panel.style.top = `${nextTop}px`;
    });

    const endDrag = (e: PointerEvent): void => {
      if (!dragging || e.pointerId !== activePointerId) return;
      dragging = false;
      activePointerId = null;
      panel.classList.remove('is-dragging');
      if (dragBar.hasPointerCapture(e.pointerId)) {
        dragBar.releasePointerCapture(e.pointerId);
      }
    };

    dragBar.addEventListener('pointerup', endDrag);
    dragBar.addEventListener('pointercancel', endDrag);

    dragBar.addEventListener('dblclick', (e) => {
      if ((e.target as HTMLElement).closest('button')) return;
      panel.style.left = '';
      panel.style.right = '';
      panel.style.top = '';
      panel.classList.remove('is-detached');
    });
  }

  host.append(panel, edgeTab);
}

function populateUpdateRows(
  list: HTMLElement,
  updates: UpdateItem[],
  activeSlug: string | null,
  onOpenArticle: (slug: string) => void,
): void {
  list.innerHTML = '';
  updates.forEach((item) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className =
      item.slug === activeSlug ? 'update-row is-active' : 'update-row';
    btn.dataset.slug = item.slug;
    btn.innerHTML = `
      <span class="update-row__meta hud-pixel">
        <span>${escapeText(item.date)}</span>
        <span class="${tagClass(item.tag)}">[${escapeText(item.tag)}]</span>
      </span>
      <span class="update-row__title">
        <span class="action-btn__accent">▪</span> ${escapeText(item.title)}
      </span>
    `;
    btn.addEventListener('click', () => onOpenArticle(item.slug));
    list.appendChild(btn);
  });
}

export function refreshFloatingUpdatesList(
  host: HTMLElement,
  opts: {
    updates: UpdateItem[];
    activeSlug: string | null;
    onOpenArticle: (slug: string) => void;
  },
): void {
  const countLabel = String(opts.updates.length).padStart(2, '0');
  const headerCount = host.querySelector('.updates-header__count');
  if (headerCount) headerCount.textContent = `[${countLabel}]`;
  const edgeCount = host.querySelector('.updates-edge-tab__count');
  if (edgeCount) edgeCount.textContent = `[${countLabel}]`;

  const list = host.querySelector<HTMLElement>('#updates-scroll');
  if (list) {
    populateUpdateRows(list, opts.updates, opts.activeSlug, opts.onOpenArticle);
  }
}

export function updateFloatingUpdatesState(
  host: HTMLElement,
  opts: { activeSlug: string | null; isOpen: boolean },
): void {
  const panel = host.querySelector<HTMLElement>('#updates-float');
  const edgeTab = host.querySelector<HTMLElement>('#updates-edge-tab');

  if (panel) {
    const wasOpen = panel.dataset.open === 'true';
    panel.dataset.open = String(opts.isOpen);
    if (!wasOpen && opts.isOpen) {
      panel.classList.remove('wipe-in-stepped');
      void panel.offsetWidth;
      panel.classList.add('wipe-in-stepped');
    }
  }

  if (edgeTab) {
    edgeTab.dataset.visible = String(!opts.isOpen);
  }

  host.querySelectorAll<HTMLButtonElement>('.update-row').forEach((row) => {
    row.classList.toggle('is-active', row.dataset.slug === opts.activeSlug);
  });
}

function renderArticleReader(ctx: ViewRenderContext, entry: Entry): HTMLElement {
  const pane = document.createElement('main');
  pane.className = 'primary-pane bevel-recessed scanline-weave wipe-in';

  const returnLabel = entry.bucket === 'projects' ? 'PROJECTS' : 'WRITING';

  pane.innerHTML = `
    <div class="reader-topbar">
      <button type="button" class="action-btn hud-pixel" id="btn-back-archive">
        <span class="action-btn__accent">«</span>
        <span>RETURN TO ${returnLabel}</span>
      </button>
      <span class="hud-pixel" style="font-size: 10px; color: var(--read-muted);">
        FULL-WIDTH READER ▪ ${escapeText(formatDate(entry.created_at))}
      </span>
    </div>

    <div class="entry-header-bar steel-plate bevel-machined">
      <span class="entry-header-bar__title">${escapeText(entry.title)}</span>
      <span class="entry-header-bar__meta hud-pixel">[${escapeText(entry.tag)}]</span>
    </div>

    <div class="entry-kicker hud-pixel">
      <span class="tag-badge">${escapeText(entry.bucket.toUpperCase())}</span>
      <span>▪</span>
      <span>${escapeText(entry.summary)}</span>
    </div>

    ${
      entry.specs
        ? `<div class="spec-strip bevel-recessed">
            ${Object.entries(entry.specs)
              .map(
                ([k, v]) => `
                  <div class="spec-strip__pair">
                    <span class="spec-strip__k">${escapeText(k)}</span>
                    <span class="spec-strip__v">${escapeText(v)}</span>
                  </div>
                `,
              )
              .join('')}
          </div>`
        : ''
    }

    <article class="reader-article">
      ${renderSafeMarkdown(entry.body_md)}
    </article>
  `;

  const articleEl = pane.querySelector<HTMLElement>('.reader-article');
  if (articleEl) {
    hydrateMarkdownRetroImages(articleEl, ctx.opticsFilter);
  }

  pane.querySelector('#btn-back-archive')?.addEventListener('click', () => {
    ctx.onCloseArticle();
  });

  return pane;
}

function renderIndexView(ctx: ViewRenderContext): HTMLElement {
  const pane = document.createElement('main');
  pane.className = 'primary-pane bevel-recessed scanline-weave wipe-in';

  const featured = ctx.entries[0];
  const recentHighlights = ctx.entries.slice(1, 4);

  pane.innerHTML = `
    <div class="entry-header-bar steel-plate bevel-machined">
      <span class="entry-header-bar__title">
        ${featured ? escapeText(featured.title) : 'SYSTEMS ARCHIVE ONLINE'}
      </span>
      <span class="entry-header-bar__meta hud-pixel">
        ${featured ? escapeText(formatDate(featured.created_at)) : '2026.12.12'}
      </span>
    </div>

    <div class="entry-kicker hud-pixel">
      <span class="tag-badge">${featured ? escapeText(featured.tag) : 'SYSTEMS'}</span>
      <span>▪</span>
      <span id="telemetry-status">${escapeText(ctx.telemetryLine)}</span>
    </div>

    <p class="copy-block">
      ${
        featured
          ? escapeText(featured.summary)
          : 'Deterministic storage engines, single-binary HTTP services, and twilight optics.'
      }
    </p>

    <div style="display: flex; gap: 8px; flex-wrap: wrap;">
      ${
        featured
          ? `<button type="button" class="action-btn hud-pixel" id="btn-read-featured">
              <span class="action-btn__accent">»</span>
              <span>READ FULL DISPATCH</span>
            </button>`
          : ''
      }
      <button type="button" class="action-btn hud-pixel" id="btn-jump-writing">
        <span class="action-btn__accent">▪</span>
        <span>BROWSE WRITING &amp; [MISC]</span>
      </button>
    </div>

    <section class="arch-log-section" aria-label="Selected Dispatches">
      <div class="arch-log-heading hud-pixel">
        FEATURED INDEX »
      </div>
      <div class="entry-list" id="index-highlights"></div>
    </section>
  `;

  if (featured) {
    pane.querySelector('#btn-read-featured')?.addEventListener('click', () => {
      ctx.onOpenArticle(featured.slug);
    });
  }

  pane.querySelector('#btn-jump-writing')?.addEventListener('click', () => {
    ctx.onNavigateTab('WRITING');
  });

  const highlightsEl = pane.querySelector('#index-highlights');
  if (highlightsEl) {
    recentHighlights.forEach((entry) => {
      const row = document.createElement('div');
      row.className = 'entry-row bevel-raised';
      row.innerHTML = `
        <div class="entry-row__top">
          <button type="button" class="entry-row__title-btn">
            ${escapeText(entry.title)}
          </button>
          <span class="entry-row__date">${escapeText(formatDate(entry.created_at))}</span>
        </div>
        <div class="entry-row__meta hud-pixel">
          <span class="${tagClass(entry.tag)}">[${escapeText(entry.tag)}]</span>
          <span>▪</span>
          <span>${escapeText(entry.bucket.toUpperCase())}</span>
        </div>
        <p class="entry-row__summary">${escapeText(entry.summary)}</p>
      `;
      row.querySelector('.entry-row__title-btn')?.addEventListener('click', () => {
        ctx.onOpenArticle(entry.slug);
      });
      highlightsEl.appendChild(row);
    });
  }

  return pane;
}

function renderProjectsView(ctx: ViewRenderContext): HTMLElement {
  const pane = document.createElement('main');
  pane.className = 'primary-pane bevel-recessed scanline-weave wipe-in';

  const projects = ctx.entries.filter((e) => e.bucket === 'projects');

  pane.innerHTML = `
    <div class="entry-header-bar steel-plate bevel-machined">
      <span class="entry-header-bar__title">BACKEND SYSTEMS &amp; TOOLING DOSSIERS</span>
      <span class="entry-header-bar__meta hud-pixel">${String(projects.length).padStart(2, '0')} ITEMS</span>
    </div>
    <div class="entry-list" id="projects-list"></div>
  `;

  const list = pane.querySelector('#projects-list');
  if (list) {
    projects.forEach((proj) => {
      const row = document.createElement('article');
      row.className = 'entry-row bevel-raised';
      row.innerHTML = `
        <div class="entry-row__top">
          <button type="button" class="entry-row__title-btn">${escapeText(proj.title)}</button>
          <span class="entry-row__date">${escapeText(formatDate(proj.created_at))}</span>
        </div>
        <div class="entry-row__meta hud-pixel">
          <span class="tag-badge">${escapeText(proj.tag)}</span>
          <span>▪</span>
          <span>SINGLE-NODE ARCHITECTURE</span>
        </div>
        <p class="entry-row__summary">${escapeText(proj.summary)}</p>
        ${
          proj.specs
            ? `<div class="spec-strip bevel-recessed">
                ${Object.entries(proj.specs)
                  .map(
                    ([k, v]) => `
                      <div class="spec-strip__pair">
                        <span class="spec-strip__k">${escapeText(k)}</span>
                        <span class="spec-strip__v">${escapeText(v)}</span>
                      </div>
                    `,
                  )
                  .join('')}
              </div>`
            : ''
        }
        <div>
          <button type="button" class="action-btn hud-pixel js-open-proj">
            <span class="action-btn__accent">»</span>
            <span>INSPECT ARCHITECTURE</span>
          </button>
        </div>
      `;
      row.querySelector('.entry-row__title-btn')?.addEventListener('click', () => {
        ctx.onOpenArticle(proj.slug);
      });
      row.querySelector('.js-open-proj')?.addEventListener('click', () => {
        ctx.onOpenArticle(proj.slug);
      });
      list.appendChild(row);
    });
  }

  return pane;
}

function renderWritingView(ctx: ViewRenderContext): HTMLElement {
  const pane = document.createElement('main');
  pane.className = 'primary-pane bevel-recessed scanline-weave wipe-in';

  const filters: readonly WritingFilter[] = ['ALL', 'TECH', 'ESSAY', 'MISC'];
  const writing = ctx.entries.filter((e) => {
    if (e.bucket !== 'writing') return false;
    if (ctx.writingFilter === 'ALL') return true;
    return e.tag === ctx.writingFilter;
  });

  pane.innerHTML = `
    <div class="entry-header-bar steel-plate bevel-machined">
      <span class="entry-header-bar__title">WRITING ▪ TECHNICAL LOGS &amp; [MISC]</span>
      <span class="entry-header-bar__meta hud-pixel">${String(writing.length).padStart(2, '0')} ENTRIES</span>
    </div>

    <div class="filter-strip bevel-recessed">
      <span class="filter-strip__label hud-pixel">FILTER:</span>
      ${filters
        .map(
          (f) => `
            <button
              type="button"
              class="filter-btn hud-pixel"
              data-filter="${f}"
              aria-pressed="${f === ctx.writingFilter ? 'true' : 'false'}"
            >
              [${f}]
            </button>
          `,
        )
        .join('')}
    </div>

    <div class="entry-list" id="writing-list"></div>
  `;

  pane.querySelectorAll<HTMLButtonElement>('.filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.filter as WritingFilter | undefined;
      if (next) ctx.onSelectWritingFilter(next);
    });
  });

  const list = pane.querySelector('#writing-list');
  if (list) {
    if (writing.length === 0) {
      list.innerHTML = `<p class="copy-block copy-muted">No dispatches matched filter [${escapeText(ctx.writingFilter)}].</p>`;
    } else {
      writing.forEach((post) => {
        const row = document.createElement('article');
        row.className = 'entry-row bevel-raised';
        row.innerHTML = `
          <div class="entry-row__top">
            <button type="button" class="entry-row__title-btn">${escapeText(post.title)}</button>
            <span class="entry-row__date">${escapeText(formatDate(post.created_at))}</span>
          </div>
          <div class="entry-row__meta hud-pixel">
            <span class="${tagClass(post.tag)}">[${escapeText(post.tag)}]</span>
            <span>▪</span>
            <span>CLICK TO OPEN FULL READER</span>
          </div>
          <p class="entry-row__summary">${escapeText(post.summary)}</p>
        `;
        row.querySelector('.entry-row__title-btn')?.addEventListener('click', () => {
          ctx.onOpenArticle(post.slug);
        });
        list.appendChild(row);
      });
    }
  }

  return pane;
}

function renderOpticsView(ctx: ViewRenderContext): HTMLElement {
  const pane = document.createElement('main');
  pane.className = 'primary-pane bevel-recessed scanline-weave wipe-in';

  pane.innerHTML = `
    <div class="entry-header-bar steel-plate bevel-machined">
      <span class="entry-header-bar__title">OPTICS CONTACT SHEET ▪ BAYER 4X4</span>
      <span class="entry-header-bar__meta hud-pixel">${ctx.opticsFilter.toUpperCase()}</span>
    </div>

    <p class="copy-block copy-muted">
      Curated twilight horizons, architectural windows, and direct-flash studies rendered live
      through the cached Bayer 4x4 engine. Cycle presets via the OPTICS switch in the top bar.
    </p>

    <div class="optics-asymmetric" id="optics-sheet"></div>
  `;

  const sheet = pane.querySelector('#optics-sheet');
  const thumbs = ctx.optics.filter((item) => item.slot !== 'right-wing');

  if (sheet && thumbs.length > 0) {
    let idx = 0;
    while (idx < thumbs.length) {
      if (idx + 1 < thumbs.length) {
        const pair = document.createElement('div');
        pair.className = 'optics-pair';

        for (let offset = 0; offset < 2; offset++) {
          const item = thumbs[idx + offset];
          const num = String(idx + offset + 1).padStart(2, '0');
          const plate = document.createElement('figure');
          plate.className = 'optic-plate bevel-raised';
          plate.style.margin = '0';

          const vp = document.createElement('div');
          vp.className = 'optic-plate__viewport bevel-recessed';
          vp.appendChild(
            createRetroImage({
              src: item.url,
              alt: item.caption,
              width: offset === 0 ? 370 : 260,
              height: 210,
              pixelStep: 0.6,
              label: num,
              coords: item.location,
              caption: item.caption,
              lightbox: true,
              filter: ctx.opticsFilter,
            }),
          );

          const bar = document.createElement('figcaption');
          bar.className = 'optic-plate__bar steel-plate hud-pixel';
          bar.innerHTML = `
            <span>${escapeText(item.caption)}</span>
            <span class="optic-plate__loc">${escapeText(formatDate(item.created_at))}</span>
          `;

          plate.append(vp, bar);
          pair.appendChild(plate);
        }

        sheet.appendChild(pair);
        idx += 2;
      }

      if (idx < thumbs.length) {
        const wideItem = thumbs[idx];
        const num = String(idx + 1).padStart(2, '0');
        const widePlate = document.createElement('figure');
        widePlate.className = 'optic-plate bevel-raised';
        widePlate.style.margin = '0';

        const vp = document.createElement('div');
        vp.className = 'optic-plate__viewport optic-plate__viewport--wide bevel-recessed';
        vp.appendChild(
          createRetroImage({
            src: wideItem.url,
            alt: wideItem.caption,
            width: 650,
            height: 185,
            pixelStep: 0.58,
            label: num,
            coords: wideItem.location,
            caption: wideItem.caption,
            lightbox: true,
            filter: ctx.opticsFilter,
          }),
        );

        const bar = document.createElement('figcaption');
        bar.className = 'optic-plate__bar steel-plate hud-pixel';
        bar.innerHTML = `
          <span>${escapeText(wideItem.caption)}</span>
          <span class="optic-plate__loc">${escapeText(wideItem.location)}</span>
        `;

        widePlate.append(vp, bar);
        sheet.appendChild(widePlate);
        idx += 1;
      }
    }
  }

  return pane;
}

function renderAboutView(): HTMLElement {
  const pane = document.createElement('main');
  pane.className = 'primary-pane bevel-recessed scanline-weave wipe-in';

  pane.innerHTML = `
    <div class="entry-header-bar steel-plate bevel-machined">
      <span class="entry-header-bar__title">OPERATOR DOSSIER ▪ SUPERPOSER</span>
      <span class="entry-header-bar__meta hud-pixel">WIB UTC+7</span>
    </div>

    <p class="copy-block">
    My real name is Ravif. I enjoy building backend services,
    poking around Linux internals, and messing with whatever systems, networking,
    or some tech rabbit hole I stumble into next. Rather than claiming one rigid specialty,
    I like taking software apart to see how it ticks and self-hosting experiments on bare metal.
    Outside code, this console archives poems, essays,
    DIY zines, street photography, and amateur guitar sketches (heavy on lofi).    </p>

    <table class="spec-table">
      <tbody>
        <tr>
          <th class="hud-pixel">LANGUAGES</th>
          <td>Go, Rust, C, C++, JavaScript, TS, Python, Bash, SQL</td>
        </tr>
        <tr>
          <th class="hud-pixel">INFRA & DATA</th>
          <td>PostgreSQL, Redis, MinIO, Docker, Nginx, Cloudflare Tunnel, Linux (KVM)</td>
        </tr>
        <tr>
          <th class="hud-pixel">CURRENTLY INTO</th>
          <td>Backend systems, Linux & networking, self-hosted infra, web & security</td>
        </tr>
        <tr>
          <th class="hud-pixel">ACTIVE RESEARCH</th>
          <td>Crash-consistency & power-loss fault injection on P2P CRDT storage (iroh_blobs, Automerge)</td>
        </tr>
        <tr>
          <th class="hud-pixel">OFF-DUTY LOGS</th>
          <td>Poems, essays & zines, photography (anything but the good ones), guitar & music (Mom Jeans. enjoyer)</td>
        </tr>
      </tbody>
    </table>

    <div class="about-links">
      <a
        href="https://github.com/ravifposeur"
        target="_blank"
        rel="noopener noreferrer"
        class="action-btn about-link-btn hud-pixel"
      >
        <span class="action-btn__accent">»</span>
        <span>GITHUB ▪ RAVIFPOSEUR</span>
      </a>
      <a
        href="https://www.linkedin.com/in/ravifgayuhwicaksono/"
        target="_blank"
        rel="noopener noreferrer"
        class="action-btn about-link-btn hud-pixel"
      >
        <span class="action-btn__accent">»</span>
        <span>LINKEDIN ▪ PROFILE</span>
      </a>
      <a
        href="mailto:ravifgayuhwicaksono@gmail.com"
        class="action-btn about-link-btn hud-pixel"
      >
        <span class="action-btn__accent">»</span>
        <span>EMAIL ME</span>
      </a>
      <span class="hud-pixel" style="font-size: 9px; color: var(--read-muted); margin-left: auto;">
        WEBSITE: PFTT (YOU ARE HERE)
      </span>
    </div>
  `;

  return pane;
}

export function renderLowerBody(
  container: HTMLElement,
  ctx: ViewRenderContext,
): void {
  container.innerHTML = '';

  const split = document.createElement('div');
  split.className = 'lower-split';

  let primaryPane: HTMLElement;
  if (ctx.activeArticle) {
    primaryPane = renderArticleReader(ctx, ctx.activeArticle);
  } else {
    switch (ctx.activeTab) {
      case 'PROJECTS':
        primaryPane = renderProjectsView(ctx);
        break;
      case 'WRITING':
        primaryPane = renderWritingView(ctx);
        break;
      case 'OPTICS':
        primaryPane = renderOpticsView(ctx);
        break;
      case 'ABOUT':
        primaryPane = renderAboutView();
        break;
      case 'INDEX':
      default:
        primaryPane = renderIndexView(ctx);
        break;
    }
  }

  split.appendChild(primaryPane);
  container.appendChild(split);
}
