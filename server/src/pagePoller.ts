/**
 * Runs a read only while a tokened page is open: the first page to join gets
 * one now (or when the last one said the next is due), the last to leave stops
 * it. Each read says how long until the next.
 */
export class PagePoller {
  private clients = 0;
  private dueAt = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  /** The read under way: a second call waits for it instead of starting another. */
  private inFlight: Promise<void> | null = null;
  private stopped = false;

  constructor(
    /** One read; resolves with the wait (ms) until the next one. */
    private readonly read: () => Promise<number>,
    private readonly now: () => number = Date.now,
  ) {}

  clientJoined(): void {
    this.clients += 1;
    if (this.clients === 1) this.schedule(Math.max(0, this.dueAt - this.now()));
  }

  clientLeft(): void {
    this.clients = Math.max(0, this.clients - 1);
    if (this.clients === 0) this.clearTimer();
  }

  stop(): void {
    this.stopped = true;
    this.clients = 0;
    this.clearTimer();
  }

  /** Read now (and again later, while a page is open). */
  poll(): Promise<void> {
    if (this.stopped) return Promise.resolve();
    this.inFlight ??= this.readOnce().finally(() => {
      this.inFlight = null;
    });
    return this.inFlight;
  }

  private async readOnce(): Promise<void> {
    const wait = await this.read();
    this.dueAt = this.now() + wait;
    if (this.clients > 0 && !this.stopped) this.schedule(wait);
  }

  private schedule(delay: number): void {
    this.clearTimer();
    this.timer = setTimeout(() => void this.poll().catch(() => {}), delay);
    this.timer.unref?.();
  }

  private clearTimer(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}
