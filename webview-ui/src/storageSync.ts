/**
 * The desktop app can show two pages of the same office at once (the office
 * and Jarvis's compact chat). What one of them saves in localStorage (theme,
 * the chat's filter and letter size, Jarvis muted) reaches the other through
 * the `storage` event, which only fires in the OTHER pages of the origin.
 */
export function onStorageChange(key: string, apply: () => void): void {
  if (typeof window === 'undefined') return;
  window.addEventListener('storage', (e) => {
    if (e.key === key || e.key === null) apply();
  });
}
