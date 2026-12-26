// Slimmed-Down [DECK] Slide-Over Drawer: DISPLAY (Themes, Glitch, Optics, Motion) & UPDATES
// Audio moved to compact AUDIO_DECK.EXE popup; Games moved to dedicated ARCADE.EXE modal.

import type { UpdateItem } from '../api/client';
import type { AudioDeck } from '../engine/audio-deck';
import { OPTICS_FILTERS, type OpticsFilter } from '../engine/retro-image';

export type DeckTabId = 'display' | 'updates';
export type ConsoleTheme = 'eclipse' | 'steel' | 'rust' | 'noir';
export type GlitchLevel = 'std' | 'max';

export const CONSOLE_THEMES: ReadonlyArray<{
  id: ConsoleTheme;
  label: string;
}> = [
  { id: 'eclipse', label: '01 ECLIPSE' },
  { id: 'steel', label: '02 2A STEEL' },
  { id: 'rust', label: '03 OTHERWORLD' },
  { id: 'noir', label: '04 NOIR' },
];

export interface DeckOptions {
  audioDeck: AudioDeck;
  initialTheme: ConsoleTheme;
  initialGlitch: GlitchLevel;
  initialOptics: OpticsFilter;
  initialMotion: 'on' | 'off';
  updates: UpdateItem[];
  onSelectTheme: (theme: ConsoleTheme) => void;
  onToggleGlitch: () => void;
  onSelectOptics: (filter: OpticsFilter) => void;
  onToggleMotion: () => void;
  onOpenArticle: (slug: string) => void;
  onOpenChange?: (open: boolean) => void;
}

export interface DeckController {
  open: (tab?: DeckTabId) => void;
  close: () => void;
  toggle: (tab?: DeckTabId) => void;
  isOpen: () => boolean;
  syncThemeUi: (theme: ConsoleTheme) => void;
  syncGlitchUi: (level: GlitchLevel) => void;
  syncOpticsUi: (filter: OpticsFilter) => void;
  syncMotionUi: (motion: 'on' | 'off') => void;
  updateUpdatesList: (updates: UpdateItem[], activeSlug: string | null) => void;
  destroy: () => void;
}

function escapeText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function tagClass(tag: string): string {
  return tag === 'MISC'
    ? 'update-row__tag update-row__tag--misc'
    : 'update-row__tag';
}

export function mountDeckDrawer(
  host: HTMLElement,
  opts: DeckOptions,
): DeckController {
  const {
    audioDeck,
    onSelectTheme,
    onToggleGlitch,
    onSelectOptics,
    onToggleMotion,
    onOpenArticle,
    onOpenChange,
  } = opts;

  let openState = false;
  let activeTab: DeckTabId = 'display';
  let currentUpdates: UpdateItem[] = opts.updates.slice();
  let currentActiveSlug: string | null = null;

  host.innerHTML = `
    <div class="deck-backdrop" id="deck-backdrop" hidden>
      <aside
        class="deck-drawer glitch-popup-in"
        id="deck-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="System Deck Drawer"
      >
        <div class="deck-drawer__inner">
          <div class="deck-header">
            <div class="deck-header__louvers louver-notches" aria-hidden="true"></div>
            <div class="deck-header__title steel-plate hud-pixel">
              <span>▪ SYSTEM DECK</span>
              <span style="color: var(--scope-trace);" id="deck-count-label">
                ${String(currentUpdates.length).padStart(2, '0')} LOGS
              </span>
            </div>
            <button
              type="button"
              class="deck-close-btn hud-pixel"
              id="btn-deck-close"
              aria-label="Close system deck"
            >
              X
            </button>
          </div>

          <div class="deck-tabs deck-tabs--two" role="tablist" aria-label="Deck Sections">
            <button
              type="button"
              class="deck-tab hud-pixel"
              role="tab"
              data-deck-tab="display"
              aria-selected="true"
            >
              DISPLAY
            </button>
            <button
              type="button"
              class="deck-tab hud-pixel"
              role="tab"
              data-deck-tab="updates"
              aria-selected="false"
            >
              UPDATES
            </button>
          </div>

          <div class="deck-body stage-atmosphere">
            <!-- COMPACT DISPLAY & MEMORY CARD PANEL -->
            <section class="deck-panel" id="deck-panel-display" role="tabpanel">
              <div class="deck-card bevel-channel">
                <div class="deck-card__head steel-plate hud-pixel">
                  <span>MEMORY CARD THEME</span>
                  <span style="color: var(--signal-accent);" id="deck-theme-val">
                    ${opts.initialTheme.toUpperCase()}
                  </span>
                </div>
                <div class="deck-card__body scanline-weave">
                  <div class="optics-selector">
                    ${CONSOLE_THEMES.map(
                      (t) => `
                        <button
                          type="button"
                          class="deck-option-btn hud-pixel"
                          data-theme-choice="${t.id}"
                          aria-pressed="${t.id === opts.initialTheme}"
                        >
                          ${t.label}
                        </button>
                      `,
                    ).join('')}
                  </div>

                  <div class="dotted-rail-h" aria-hidden="true"></div>

                  <div class="optics-selector">
                    <button
                      type="button"
                      class="deck-btn hud-pixel"
                      id="btn-deck-glitch"
                      data-active="${opts.initialGlitch === 'max'}"
                    >
                      GLITCH: ${opts.initialGlitch.toUpperCase()}
                    </button>
                    <button
                      type="button"
                      class="deck-btn hud-pixel"
                      id="btn-deck-motion"
                      data-active="${opts.initialMotion === 'on'}"
                    >
                      MOTION: ${opts.initialMotion.toUpperCase()}
                    </button>
                  </div>
                </div>
              </div>

              <div class="deck-card bevel-channel">
                <div class="deck-card__head steel-plate hud-pixel">
                  <span>OPTICS LENS (BAYER 4×4)</span>
                  <span style="color: var(--scope-trace);" id="deck-optics-val">
                    ${opts.initialOptics.toUpperCase()}
                  </span>
                </div>
                <div class="deck-card__body scanline-weave">
                  <div class="optics-selector">
                    ${OPTICS_FILTERS.map(
                      (f) => `
                        <button
                          type="button"
                          class="deck-option-btn hud-pixel"
                          data-optics-choice="${f}"
                          aria-pressed="${f === opts.initialOptics}"
                        >
                          ${f.toUpperCase()}
                        </button>
                      `,
                    ).join('')}
                  </div>
                </div>
              </div>
            </section>

            <!-- UPDATES LOG PANEL -->
            <section class="deck-panel" id="deck-panel-updates" role="tabpanel" hidden>
              <div class="deck-card__hint">
                Catatan &amp; rilisan terbaru dari Projects maupun Writing.
              </div>
              <div class="dotted-rail-h" aria-hidden="true"></div>
              <div class="deck-updates-list" id="deck-updates-list"></div>
            </section>
          </div>
        </div>
      </aside>
    </div>
  `;

  const backdrop = host.querySelector<HTMLElement>('#deck-backdrop')!;
  const drawer = host.querySelector<HTMLElement>('#deck-drawer')!;
  const countLabel = host.querySelector<HTMLElement>('#deck-count-label')!;
  const themeValEl = host.querySelector<HTMLElement>('#deck-theme-val')!;
  const glitchBtn = host.querySelector<HTMLButtonElement>('#btn-deck-glitch')!;
  const opticsValEl = host.querySelector<HTMLElement>('#deck-optics-val')!;
  const motionBtn = host.querySelector<HTMLButtonElement>('#btn-deck-motion')!;
  const updatesListEl = host.querySelector<HTMLElement>('#deck-updates-list')!;

  const renderUpdates = (): void => {
    countLabel.textContent = `${String(currentUpdates.length).padStart(2, '0')} LOGS`;
    updatesListEl.innerHTML = '';

    if (currentUpdates.length === 0) {
      updatesListEl.innerHTML = `<p class="copy-block copy-muted">Belum ada catatan terbaru.</p>`;
      return;
    }

    currentUpdates.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className =
        item.slug === currentActiveSlug ? 'update-row is-active' : 'update-row';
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
      btn.addEventListener('click', () => {
        audioDeck.playSfx('click');
        close();
        onOpenArticle(item.slug);
      });
      updatesListEl.appendChild(btn);
    });
  };

  renderUpdates();

  const selectTab = (tab: DeckTabId): void => {
    activeTab = tab;
    host.querySelectorAll<HTMLButtonElement>('[data-deck-tab]').forEach((btn) => {
      btn.setAttribute('aria-selected', String(btn.dataset.deckTab === tab));
    });
    (['display', 'updates'] as const).forEach((id) => {
      const panel = host.querySelector<HTMLElement>(`#deck-panel-${id}`);
      if (panel) panel.hidden = id !== tab;
    });
  };

  const open = (tab?: DeckTabId): void => {
    if (tab) activeTab = tab;
    openState = true;
    backdrop.hidden = false;
    drawer.classList.remove('glitch-popup-in');
    void drawer.offsetWidth;
    drawer.classList.add('glitch-popup-in');
    selectTab(activeTab);
    onOpenChange?.(true);
  };

  const close = (): void => {
    if (!openState) return;
    openState = false;
    backdrop.hidden = true;
    onOpenChange?.(false);
  };

  const toggle = (tab?: DeckTabId): void => {
    if (openState && (!tab || tab === activeTab)) {
      close();
    } else {
      open(tab ?? activeTab);
    }
  };

  const syncThemeUi = (theme: ConsoleTheme): void => {
    themeValEl.textContent = theme.toUpperCase();
    host
      .querySelectorAll<HTMLButtonElement>('[data-theme-choice]')
      .forEach((btn) => {
        btn.setAttribute(
          'aria-pressed',
          String(btn.dataset.themeChoice === theme),
        );
      });
  };

  const syncGlitchUi = (level: GlitchLevel): void => {
    glitchBtn.dataset.active = String(level === 'max');
    glitchBtn.textContent = `GLITCH: ${level.toUpperCase()}`;
  };

  const syncOpticsUi = (filter: OpticsFilter): void => {
    opticsValEl.textContent = filter.toUpperCase();
    host
      .querySelectorAll<HTMLButtonElement>('[data-optics-choice]')
      .forEach((btn) => {
        btn.setAttribute(
          'aria-pressed',
          String(btn.dataset.opticsChoice === filter),
        );
      });
  };

  const syncMotionUi = (motion: 'on' | 'off'): void => {
    motionBtn.dataset.active = String(motion === 'on');
    motionBtn.textContent = `MOTION: ${motion.toUpperCase()}`;
  };

  host.querySelectorAll<HTMLButtonElement>('[data-deck-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      audioDeck.playSfx('click');
      const target = btn.dataset.deckTab as DeckTabId | undefined;
      if (target) selectTab(target);
    });
  });

  host
    .querySelectorAll<HTMLButtonElement>('[data-theme-choice]')
    .forEach((btn) => {
      btn.addEventListener('click', () => {
        audioDeck.playSfx('click');
        const choice = btn.dataset.themeChoice as ConsoleTheme | undefined;
        if (choice) onSelectTheme(choice);
      });
    });

  glitchBtn.addEventListener('click', () => {
    audioDeck.playSfx('click');
    onToggleGlitch();
  });

  host
    .querySelectorAll<HTMLButtonElement>('[data-optics-choice]')
    .forEach((btn) => {
      btn.addEventListener('click', () => {
        audioDeck.playSfx('click');
        const choice = btn.dataset.opticsChoice as OpticsFilter | undefined;
        if (choice) onSelectOptics(choice);
      });
    });

  motionBtn.addEventListener('click', () => {
    audioDeck.playSfx('click');
    onToggleMotion();
  });

  host.querySelector('#btn-deck-close')?.addEventListener('click', () => {
    audioDeck.playSfx('click');
    close();
  });

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) {
      audioDeck.playSfx('click');
      close();
    }
  });

  const handleKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && openState) {
      close();
    }
  };
  window.addEventListener('keydown', handleKeyDown);

  return {
    open,
    close,
    toggle,
    isOpen: () => openState,
    syncThemeUi,
    syncGlitchUi,
    syncOpticsUi,
    syncMotionUi,
    updateUpdatesList: (updates, activeSlug) => {
      currentUpdates = updates.slice();
      currentActiveSlug = activeSlug;
      renderUpdates();
    },
    destroy: () => {
      window.removeEventListener('keydown', handleKeyDown);
    },
  };
}
