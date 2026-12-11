import type { BrowserWindow } from 'electron';

/**
 * Test runs drive the app on someone's own PC (a fake home, CDP): with
 * OFICINA_VENTANAS_QUIETAS=1 its windows show without taking the focus, so
 * nothing typed in another app lands in them.
 */
const quiet = process.env.OFICINA_VENTANAS_QUIETAS === '1';

/** Show it and give it the focus (in a test run, only show it). */
export function present(win: BrowserWindow): void {
  if (quiet) {
    win.showInactive();
    return;
  }
  win.show();
  win.focus();
}
