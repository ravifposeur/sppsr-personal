// WELCOME.EXE — Dual-Path Glitching Console Intro (WORK / SERIOUS vs PERSONAL / VIBE)

const WELCOME_STORAGE_KEY = 'superposer_welcome_seen';

export type WelcomePathChoice = 'work' | 'personal' | 'title';

export interface WelcomeWizardOptions {
  onPlayClickSfx?: () => void;
  onSelectPath?: (choice: WelcomePathChoice, withSound: boolean) => void;
  onReplayBoot?: () => void;
  onClose?: () => void;
}

let activeBackdrop: HTMLElement | null = null;
let activeEscHandler: ((e: KeyboardEvent) => void) | null = null;

export function markWelcomeSeen(): void {
  try {
    window.localStorage.setItem(WELCOME_STORAGE_KEY, '1');
  } catch {
    // Ignore storage failures in strict privacy contexts
  }
}

export function shouldAutoShowWelcome(): boolean {
  try {
    return window.localStorage.getItem(WELCOME_STORAGE_KEY) !== '1';
  } catch {
    return false;
  }
}

export function isWelcomeOpen(): boolean {
  return activeBackdrop !== null;
}

export function closeWelcomeWizard(): void {
  if (activeBackdrop) {
    activeBackdrop.remove();
    activeBackdrop = null;
  }
  if (activeEscHandler) {
    window.removeEventListener('keydown', activeEscHandler);
    activeEscHandler = null;
  }
}

export function openWelcomeWizard(opts: WelcomeWizardOptions = {}): void {
  closeWelcomeWizard();

  let soundEnabled = true;

  const backdrop = document.createElement('div');
  backdrop.className = 'welcome-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-labelledby', 'welcome-dialog-title');

  const wrap = document.createElement('div');
  wrap.className = 'welcome-wrap glitch-popup-in';

  const ear = document.createElement('div');
  ear.className = 'welcome-ear hud-pixel';
  ear.setAttribute('aria-hidden', 'true');
  ear.textContent = '▪ ▪ ▪';

  const dialog = document.createElement('div');
  dialog.className = 'welcome-dialog';
  wrap.append(ear, dialog);
  backdrop.appendChild(wrap);

  const finish = (choice: WelcomePathChoice, enableSound = false): void => {
    markWelcomeSeen();
    closeWelcomeWizard();
    opts.onSelectPath?.(choice, enableSound);
    opts.onClose?.();
  };

  dialog.innerHTML = `
    <div class="welcome-dialog__inner">
      <div class="welcome-titlebar">
        <div class="welcome-titlebar__text steel-plate hud-pixel">
          <span class="action-btn__accent">▪</span>
          <span>WELCOME.EXE ▪ SELECT MODE</span>
        </div>
        <div class="welcome-titlebar__louvers louver-notches" aria-hidden="true"></div>
        <button
          type="button"
          class="welcome-titlebar__close hud-pixel"
          id="btn-welcome-close"
          aria-label="Close welcome dialog"
        >
          X
        </button>
      </div>

      <div class="welcome-body scanline-weave bevel-recessed">
        <span class="portal-kicker hud-pixel">▪ SUPERPOSER ▪ DUAL CONSOLE</span>
        <h2 class="welcome-heading xp-crisp-display" id="welcome-dialog-title">
          CHOOSE YOUR SIDE
        </h2>
        <p class="welcome-text">
          Selamat datang di rumah digital Ravif. Mau langsung lihat sisi serius/engineering
          atau keliling sisi personal &amp; arsip santai?
        </p>

        <div class="welcome-paths">
          <button
            type="button"
            class="welcome-path-card bevel-channel"
            id="btn-welcome-work"
          >
            <span class="welcome-path-card__head hud-pixel">
              <span class="welcome-path-card__num">01 / WORK</span>
              <span class="welcome-path-card__tag">[SERIOUS]</span>
            </span>
            <span class="welcome-path-card__title">ENGINEERING &amp; PROFILE</span>
            <span class="welcome-path-card__desc">
              Backend systems, Linux &amp; networking projects, tech notes, dan RPG Character Profile.
            </span>
          </button>

          <button
            type="button"
            class="welcome-path-card welcome-path-card--personal bevel-channel"
            id="btn-welcome-personal"
          >
            <span class="welcome-path-card__head hud-pixel">
              <span class="welcome-path-card__num">02 / PERSONAL</span>
              <span class="welcome-path-card__tag">[VIBE]</span>
            </span>
            <span class="welcome-path-card__title">ARCHIVE, OPTICS &amp; GUESTBOOK</span>
            <span class="welcome-path-card__desc">
              Esai &amp; [MISC], galeri foto Bayer 4×4, guestbook, plus mini-game di [ARCADE].
            </span>
          </button>
        </div>

        <div class="dotted-rail-h" aria-hidden="true"></div>
        <p class="welcome-micro hud-pixel">
          TIP: [ARCADE] DI ATAS UNTUK GAME ▪ BAR AUDIO DI BAWAH ▪ [DECK] UNTUK TEMA
        </p>
      </div>

      <div class="welcome-footer">
        <button
          type="button"
          class="welcome-btn hud-pixel"
          id="btn-welcome-sound-toggle"
          aria-pressed="true"
        >
          [SOUND: ON]
        </button>

        <div class="welcome-footer__nav">
          ${
            opts.onReplayBoot
              ? `<button
                  type="button"
                  class="welcome-btn hud-pixel"
                  id="btn-welcome-replay-boot"
                >
                  [REPLAY BOOT]
                </button>`
              : ''
          }
          <button
            type="button"
            class="welcome-btn hud-pixel"
            id="btn-welcome-title"
          >
            [TITLE SCREEN »]
          </button>
        </div>
      </div>
    </div>
  `;

  const soundToggleBtn = dialog.querySelector<HTMLButtonElement>(
    '#btn-welcome-sound-toggle',
  );
  soundToggleBtn?.addEventListener('click', () => {
    opts.onPlayClickSfx?.();
    soundEnabled = !soundEnabled;
    soundToggleBtn.setAttribute('aria-pressed', String(soundEnabled));
    soundToggleBtn.textContent = soundEnabled ? '[SOUND: ON]' : '[SOUND: OFF]';
  });

  dialog
    .querySelector('#btn-welcome-work')
    ?.addEventListener('click', () => finish('work', soundEnabled));

  dialog
    .querySelector('#btn-welcome-personal')
    ?.addEventListener('click', () => finish('personal', soundEnabled));

  dialog
    .querySelector('#btn-welcome-replay-boot')
    ?.addEventListener('click', () => {
      closeWelcomeWizard();
      opts.onReplayBoot?.();
    });

  dialog
    .querySelector('#btn-welcome-title')
    ?.addEventListener('click', () => finish('title', soundEnabled));

  dialog
    .querySelector('#btn-welcome-close')
    ?.addEventListener('click', () => finish('title', false));

  document.body.appendChild(backdrop);
  activeBackdrop = backdrop;

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) {
      finish('title', false);
    }
  });

  activeEscHandler = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      finish('title', false);
    }
  };
  window.addEventListener('keydown', activeEscHandler);
}
