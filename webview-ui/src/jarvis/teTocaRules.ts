import type { PendingAskEntry } from '../../../core/src/messages.js';
import { nowQueue } from '../now/nowRules.js';
import type { MeetingTime } from '../now/nowTime.js';
import { splitOpen } from '../pendingAsks/pendingAsksView.js';

/**
 * The «Te toca» Jarvis's chat shows (design «Lectura», 2026-12-09): what
 * waits on Valentín now, the same ones «Hilos» lists under «Te necesita»
 * (not the ones an agent does, nor what looks done, nor what is for later).
 */
export function waitingNow(
  open: readonly PendingAskEntry[],
  now: number,
  meetings: readonly MeetingTime[] = [],
): PendingAskEntry[] {
  const queue = nowQueue(splitOpen(open).waiting, { now, agents: [], meetings });
  return [...(queue.first ? [queue.first] : []), ...queue.next].map((r) => r.ask);
}

/** The newest of them: the one above the box. */
export function latestAsk(asks: readonly PendingAskEntry[]): PendingAskEntry | undefined {
  let latest: PendingAskEntry | undefined;
  for (const ask of asks) if (!latest || ask.at > latest.at) latest = ask;
  return latest;
}

/** «1 te toca», «3 te tocan». */
export function tocaCountText(n: number): string {
  return n === 1 ? '1 te toca' : `${n} te tocan`;
}

/** «y 1 más», «y 2 más»: the others, in the list. */
export function moreText(n: number): string {
  return `y ${n} más`;
}
