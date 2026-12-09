import { useSyncExternalStore } from 'react';

import type { LastPase, OpenPrsList } from '../../../core/src/messages.js';
import { transport } from '../transport/index.js';
import { readLastPaseMessage, readOpenPrsMessage } from './sidebarRules.js';

/** One message kind as the office last sent it; null until it sends one. */
function latest<T>(read: (msg: Record<string, unknown>) => T | null): () => T | null {
  let current: T | null = null;
  const listeners = new Set<() => void>();
  transport.onMessage((msg) => {
    const next = read(msg as unknown as Record<string, unknown>);
    if (!next) return;
    current = next;
    for (const l of listeners) l();
  });
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  const snapshot = () => current;
  return () => useSyncExternalStore(subscribe, snapshot);
}

export const useOpenPrs: () => OpenPrsList | null = latest(readOpenPrsMessage);
export const useLastPase: () => LastPase | null = latest(readLastPaseMessage);
