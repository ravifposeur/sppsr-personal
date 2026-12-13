// Top-left -> bottom-right diagonal boot choreography (Rule 02, <= 360ms total)

const BOOT_CLASS_CLEANUP_MS = 420;

export function runBootWipe(): void {
  if (document.documentElement.dataset.motion === 'off') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const targets: Array<[Element | null, string]> = [
    [document.querySelector('.chassis-frame'), 'boot-chassis'],
    [document.querySelector('.stage-header-shell'), 'boot-header'],
    [document.querySelector('.right-wing'), 'boot-wing'],
    [document.getElementById('lower-stage-host'), 'boot-main'],
    [document.getElementById('overhang-module'), 'boot-overhang'],
  ];

  const thumbs = document.querySelectorAll('.seam-thumb-frame');
  thumbs.forEach((el, idx) => {
    if (idx < 3) {
      targets.push([el, `boot-thumb-${idx}`]);
    }
  });

  const applied: Array<[Element, string]> = [];
  for (const [el, cls] of targets) {
    if (!el) continue;
    el.classList.add(cls);
    applied.push([el, cls]);
  }

  // Strip boot classes after choreography completes so tab switches never re-animate outer shell
  window.setTimeout(() => {
    for (const [el, cls] of applied) {
      el.classList.remove(cls);
    }
  }, BOOT_CLASS_CLEANUP_MS);
}
