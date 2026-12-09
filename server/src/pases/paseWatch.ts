import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import type { LastPase, LastPaseInfo } from '../../../core/src/messages.js';
import { LAYOUT_FILE_DIR } from '../constants.js';
import { PagePoller } from '../pagePoller.js';
import { parseLastPase } from './lastPase.js';

export const PASE_POLL_MS = 60_000;
/** Where the folder chosen in Ajustes is kept (its own file: config.json drops unknown keys). */
export const PASES_SETTINGS_FILE = 'pases.json';
/** What the release tool writes after every run, under its folder. */
const SUMMARY = path.join('resultados', 'ULTIMO.md');
const SUMMARY_MAX_BYTES = 256 * 1024;

interface PaseWatchDeps {
  broadcast: (message: LastPase) => void;
  /** The settings file (tests). */
  file?: string;
  now?: () => number;
}

function settingsPath(file?: string): string {
  return file ?? path.join(os.homedir(), LAYOUT_FILE_DIR, PASES_SETTINGS_FILE);
}

function readFolder(file: string): string | undefined {
  try {
    const saved = JSON.parse(fs.readFileSync(file, 'utf-8')) as { folder?: unknown };
    return typeof saved.folder === 'string' && saved.folder.trim() ? saved.folder : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The last production release for the sidebar: the summary file of the
 * folder chosen in Ajustes, read again when it changes, while a tokened page
 * is open. No folder: nothing shows.
 */
export class PaseWatch {
  private readonly file: string;
  private readonly poller: PagePoller;
  private folder: string | undefined;
  private pase: LastPaseInfo | undefined;
  private seenMtime = -1;

  constructor(private readonly deps: PaseWatchDeps) {
    this.file = settingsPath(deps.file);
    this.folder = readFolder(this.file);
    this.poller = new PagePoller(() => this.read(), deps.now);
  }

  message(): LastPase {
    return {
      type: 'lastPase',
      ...(this.folder ? { folder: this.folder } : {}),
      ...(this.pase ? { pase: this.pase } : {}),
    };
  }

  /** The summary file, when there is a folder. */
  summaryFile(): string | undefined {
    return this.folder ? path.join(this.folder, SUMMARY) : undefined;
  }

  clientJoined(): void {
    this.poller.clientJoined();
  }

  clientLeft(): void {
    this.poller.clientLeft();
  }

  stop(): void {
    this.poller.stop();
  }

  poll(): Promise<void> {
    return this.poller.poll();
  }

  /**
   * The folder chosen in Ajustes; empty takes it out. An existing folder only:
   * false (and nothing changes) for anything else.
   */
  setFolder(raw: unknown): boolean {
    const folder = typeof raw === 'string' ? raw.trim() : '';
    if (folder && !isFolder(folder)) return false;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(this.file, JSON.stringify(folder ? { folder } : {}, null, 2));
    } catch (err) {
      console.warn(`[Pixel Agents] Could not save the pases folder: ${String(err)}`);
      return false;
    }
    this.folder = folder || undefined;
    this.pase = undefined;
    this.seenMtime = -1;
    this.deps.broadcast(this.message());
    void this.poll();
    return true;
  }

  private async read(): Promise<number> {
    const summary = this.summaryFile();
    if (!summary) return PASE_POLL_MS;
    let stat: fs.Stats;
    try {
      stat = await fs.promises.stat(summary);
    } catch {
      this.publish(undefined);
      return PASE_POLL_MS;
    }
    if (stat.mtimeMs === this.seenMtime) return PASE_POLL_MS;
    this.seenMtime = stat.mtimeMs;
    if (stat.size > SUMMARY_MAX_BYTES) {
      this.publish(undefined);
      return PASE_POLL_MS;
    }
    try {
      const text = await fs.promises.readFile(summary, 'utf-8');
      this.publish(parseLastPase(text, Math.round(stat.mtimeMs)));
    } catch {
      this.seenMtime = -1; // Locked mid-write: try again next time.
    }
    return PASE_POLL_MS;
  }

  private publish(pase: LastPaseInfo | undefined): void {
    if (JSON.stringify(pase) === JSON.stringify(this.pase)) return;
    this.pase = pase;
    this.deps.broadcast(this.message());
  }
}

function isFolder(folder: string): boolean {
  try {
    return path.isAbsolute(folder) && fs.statSync(folder).isDirectory();
  } catch {
    return false;
  }
}
