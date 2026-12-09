import { useSyncExternalStore } from 'react';

import type { UpcomingMeetings } from '../../../core/src/messages.js';
import { transport } from '../transport/index.js';
import { readMeetingsMessage } from './meetingsView.js';

/**
 * The meetings as the office last sent them. Null until the first message: an
 * office that never sends one (read-only, older server) shows nothing.
 */
let current: UpcomingMeetings | null = null;
const listeners = new Set<() => void>();

transport.onMessage((msg) => {
  const next = readMeetingsMessage(msg as unknown as Record<string, unknown>);
  if (!next) return;
  current = next;
  for (const l of listeners) l();
});

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useUpcomingMeetings(): UpcomingMeetings | null {
  return useSyncExternalStore(subscribe, () => current);
}
