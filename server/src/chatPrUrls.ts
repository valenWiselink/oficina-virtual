import type { ChatItem } from '../../core/src/messages.js';

/**
 * PRs named in a chat (an answer or a note), so the office learns their state
 * and the chat paints them (webview chat/PrChip.tsx). The newest are kept;
 * PR watching asks gh about them like the ones a «Te toca» leaves.
 */
const MAX_KEPT = 200;
const IN_TEXT = /https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/\d+/g;

const urls = new Set<string>();
let onNew: (() => void) | undefined;

export function notePrUrls(items: readonly ChatItem[]): void {
  let added = false;
  for (const item of items) {
    if (item.role !== 'assistant' && item.role !== 'note') continue;
    for (const url of item.text.match(IN_TEXT) ?? []) {
      if (urls.has(url)) {
        // Newest last, so the oldest go first.
        urls.delete(url);
        urls.add(url);
        continue;
      }
      urls.add(url);
      added = true;
    }
  }
  while (urls.size > MAX_KEPT) urls.delete(urls.values().next().value as string);
  if (added) onNew?.();
}

export function chatPrUrls(): Iterable<string> {
  return urls;
}

/** Called when a chat names a PR the office did not know (to ask gh now). */
export function onNewChatPr(listener: (() => void) | undefined): void {
  onNew = listener;
}

/** Tests only. */
export function forgetChatPrUrls(): void {
  urls.clear();
  onNew = undefined;
}
