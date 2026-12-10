import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import { SERVER_JSON_DIR } from '../constants.js';

/**
 * Whether the user wants the office's status line, kept apart from
 * ~/.claude/settings.json: an update's silent Setup runs the OLD version's
 * uninstaller, which takes our `statusLine` out (2026-12-10, 1.0.62 → 1.0.63),
 * and the office has to know it was on to put it back.
 *
 * Its own file, not config.json: `writeConfig` drops keys it does not know.
 */
export const STATUS_LINE_INTENT_FILE_NAME = 'barra-de-limites.json';

export function defaultIntentFile(): string {
  return path.join(os.homedir(), SERVER_JSON_DIR, STATUS_LINE_INTENT_FILE_NAME);
}

/** true / false as last chosen, or undefined when never recorded (or unreadable). */
export function readStatusLineIntent(file: string): boolean | undefined {
  try {
    const value = (JSON.parse(fs.readFileSync(file, 'utf-8')) as { enabled?: unknown }).enabled;
    return typeof value === 'boolean' ? value : undefined;
  } catch {
    return undefined;
  }
}

/** Best effort: a failed write only means no repair after the next update. */
export function writeStatusLineIntent(file: string, enabled: boolean): void {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ enabled }, null, 2) + '\n');
  } catch {
    // ignored: see above
  }
}
