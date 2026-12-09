import type { OpenPr, OpenPrsList } from '../../../core/src/messages.js';
import { PagePoller } from '../pagePoller.js';
import { type OpenPrsQuery, queryOpenPrs } from './openPrsQuery.js';

export const OPEN_PRS_POLL_MS = 2 * 60_000;
const RETRY_MS = 60_000;
/** gh missing or logged out: look again now and then, in case that changed. */
const OFF_POLL_MS = 15 * 60_000;

interface OpenPrsWatchDeps {
  broadcast: (message: OpenPrsList) => void;
  query?: OpenPrsQuery;
  now?: () => number;
}

/**
 * The user's open PRs for the sidebar, only in memory, asked of gh while a
 * tokened page is open. `available: false` (the section does not show) until a
 * search worked; a failed search keeps what is on screen.
 */
export class OpenPrsWatch {
  private readonly query: OpenPrsQuery;
  private readonly poller: PagePoller;
  private available = false;
  private prs: OpenPr[] = [];
  private warned = false;
  private retryWarned = false;

  constructor(private readonly deps: OpenPrsWatchDeps) {
    this.query = deps.query ?? queryOpenPrs;
    this.poller = new PagePoller(() => this.read(), deps.now);
  }

  message(): OpenPrsList {
    return { type: 'openPrs', available: this.available, prs: this.prs };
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

  /** One search now (tests, and a merge done from the office). */
  poll(): Promise<void> {
    return this.poller.poll();
  }

  private async read(): Promise<number> {
    const answer = await this.query().catch(() => ({ kind: 'retry' as const, reason: 'threw' }));
    if (answer.kind === 'prs') {
      this.publish(true, answer.prs);
      return OPEN_PRS_POLL_MS;
    }
    if (answer.kind === 'off') {
      if (!this.warned) console.warn(`[Pixel Agents] Open PRs: ${answer.reason}`);
      this.warned = true;
      this.publish(false, []);
      return OFF_POLL_MS;
    }
    if (!this.retryWarned) console.warn(`[Pixel Agents] Open PRs, will retry: ${answer.reason}`);
    this.retryWarned = true;
    return this.available ? OPEN_PRS_POLL_MS : RETRY_MS;
  }

  private publish(available: boolean, prs: OpenPr[]): void {
    const changed =
      available !== this.available || JSON.stringify(prs) !== JSON.stringify(this.prs);
    this.available = available;
    this.prs = prs;
    if (changed) this.deps.broadcast(this.message());
  }
}
