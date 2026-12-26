// CRT Ignition & Top-left -> bottom-right diagonal boot choreography (Rule 02, <= 580ms total)

import { isMotionDisabled, triggerShutterScan } from './y2k-fx';

const BOOT_CLASS_CLEANUP_MS = 680;

export function runBootWipe(): void {
  if (isMotionDisabled()) return;

  const targets: Array<[Element | null, string]> = [
    [document.querySelector('.console-chassis'), 'boot-chassis'],
    [document.querySelector('.console-viewport'), 'boot-crt-ignite'],
    [document.querySelector('.console-deck-bar'), 'boot-topbar'],
    [document.querySelector('.portal-menu-col'), 'boot-menu'],
    [document.querySelector('.portal-portrait-col'), 'boot-portrait'],
    [document.querySelector('.page-banner'), 'boot-stage'],
    [document.querySelector('.primary-pane'), 'boot-stage'],
  ];

  document.querySelectorAll('.ps2-menu-item').forEach((el) => {
    targets.push([el, 'boot-menu-item']);
  });

  const applied: Array<[Element, string]> = [];
  for (const [el, cls] of targets) {
    if (!el) continue;
    el.classList.add(cls);
    applied.push([el, cls]);
  }

  window.setTimeout(() => {
    triggerShutterScan(document.querySelector<HTMLElement>('.portal-portrait-viewport'));
  }, 280);

  window.setTimeout(() => {
    for (const [el, cls] of applied) {
      el.classList.remove(cls);
    }
  }, BOOT_CLASS_CLEANUP_MS);
}
