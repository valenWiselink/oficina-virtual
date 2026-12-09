/**
 * The one way terminal code writes and reads the system clipboard, on secure
 * AND plain-http origins. A phone opening a tokened LAN `http://` URL is not
 * a secure context: `navigator.clipboard` is undefined there, so touching it
 * unguarded throws.
 */

/**
 * Put `text` on the clipboard. Resolves true once it is there.
 *
 * Secure contexts use the async Clipboard API. Elsewhere (or when it
 * refuses) a `copy` event is raised by hand and filled in — this only works
 * while the triggering click / key press still counts as a user gesture, so
 * call it synchronously from the handler.
 */
export async function writeClipboardText(text: string): Promise<boolean> {
  if (window.isSecureContext && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (err: unknown) {
      console.warn('[Webview] Clipboard write refused, trying a copy event:', err);
    }
  }
  return copyViaEvent(text);
}

function copyViaEvent(text: string): boolean {
  let written = false;
  // Capture on window: runs before any other copy listener (the terminal
  // host's selection re-flow included) and ends the dispatch.
  const onCopy = (ev: ClipboardEvent) => {
    if (!ev.clipboardData) return;
    ev.clipboardData.setData('text/plain', text);
    ev.preventDefault();
    ev.stopImmediatePropagation();
    written = true;
  };
  window.addEventListener('copy', onCopy, true);
  try {
    return document.execCommand('copy') && written;
  } catch {
    return false;
  } finally {
    window.removeEventListener('copy', onCopy, true);
  }
}
