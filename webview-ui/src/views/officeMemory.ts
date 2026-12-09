import { useSyncExternalStore } from 'react';

/** Your name, in this browser (for the greeting). */
const NAME_KEY = 'oficina.nombre';

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* blocked storage: it lasts this tab */
  }
}

let name = read<string>(NAME_KEY, '');
const listeners = new Set<() => void>();

export function setOperatorName(next: string): void {
  name = next.trim().slice(0, 40);
  write(NAME_KEY, name);
  for (const l of listeners) l();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Your name for the greeting ("" when not set). */
export function useOperatorName(): string {
  return useSyncExternalStore(subscribe, () => name);
}
