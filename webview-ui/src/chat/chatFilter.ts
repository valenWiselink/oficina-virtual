import { useSyncExternalStore } from 'react';

import { onStorageChange } from '../storageSync.js';

/**
 * What Jarvis's chat shows (2026-12-09, design «Lectura»): everything, or only
 * the messages, without the lines of what he did with the agents (who he
 * wrote to, who he opened, the tools he used). Remembered in this browser.
 */
export type ChatFilter = 'todo' | 'mensajes';

const KEY = 'oficina.chatFiltro';

let filter: ChatFilter = recall();
const listeners = new Set<() => void>();

function recall(): ChatFilter {
  try {
    return localStorage.getItem(KEY) === 'mensajes' ? 'mensajes' : 'todo';
  } catch {
    return 'todo';
  }
}

export function setChatFilter(next: ChatFilter): void {
  if (next === filter) return;
  filter = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    /* blocked storage: it lasts this tab */
  }
  for (const l of listeners) l();
}

// Changed in the office's other window (the compact chat or the big one).
onStorageChange(KEY, () => {
  const next = recall();
  if (next === filter) return;
  filter = next;
  for (const l of listeners) l();
});

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The chat's filter, re-rendering when it changes. */
export function useChatFilter(): ChatFilter {
  return useSyncExternalStore(subscribe, () => filter);
}
