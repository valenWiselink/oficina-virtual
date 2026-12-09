import { useEffect, useSyncExternalStore } from 'react';

/**
 * Whether the sidebar is shown, remembered in this browser (Ctrl B or the
 * header's button). Wide, it is docked; narrow, it opens over the chat and a
 * choice there is not remembered.
 */
const KEY = 'oficina.sidebar';
const listeners = new Set<() => void>();

function stored(): boolean {
  try {
    return localStorage.getItem(KEY) !== '0';
  } catch {
    return true;
  }
}

let shown = stored();

export function setSidebarShown(next: boolean): void {
  shown = next;
  try {
    localStorage.setItem(KEY, next ? '1' : '0');
  } catch {
    /* blocked storage: it lasts this tab */
  }
  for (const l of listeners) l();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useSidebarShown(): boolean {
  return useSyncExternalStore(subscribe, () => shown);
}

/** Ctrl B (⌘B) shows or hides it, wherever the focus is but a terminal. */
export function useSidebarShortcut(toggle: () => void): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'b') {
        return;
      }
      if ((e.target as Element | null)?.closest?.('.xterm')) return;
      e.preventDefault();
      toggle();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggle]);
}
