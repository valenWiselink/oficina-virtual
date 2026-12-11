/**
 * Web addresses written in a text (yours, an answer, a note, a «Te toca»):
 * where they start and end, without the punctuation of the sentence around
 * them, and only http/https — a click hands them to the browser (the desktop
 * app's window-open handler), so nothing else may get there by this road.
 * Pure, so it is tested without a DOM; WebLink.tsx draws them.
 */

/** A bare address: it ends at a space, a quote or an angle bracket. */
export const WEB_URL_SOURCE = String.raw`https?:\/\/[^\s<>"'\`«»]+`;
const WEB_URL = new RegExp(WEB_URL_SOURCE, 'gi');

/** Sentence punctuation that closes a link's sentence, not the link. */
const TRAILING = /[.,;:!?*_]+$/;
const CLOSERS: Record<string, string> = { ')': '(', ']': '[', '}': '{' };

const count = (text: string, ch: string) => text.split(ch).length - 1;

/** `https://x.com/a).` → `https://x.com/a`; a closing bracket stays when the
 *  address opened it (`…/wiki/Foo_(bar)`). */
export function trimUrlEnd(raw: string): string {
  let url = raw;
  for (;;) {
    const before = url;
    url = url.replace(TRAILING, '');
    const last = url.at(-1);
    const opener = last ? CLOSERS[last] : undefined;
    if (opener && count(url, opener) < count(url, last as string)) url = url.slice(0, -1);
    if (url === before) return url;
  }
}

/** The address as the browser gets it (scheme and host normalized), or null
 *  when it is not a whole http/https address with a host. */
export function safeWebUrl(raw: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  if (!parsed.hostname) return null;
  return parsed.href;
}

export interface WebUrlMatch {
  /** First and one-past-last index in the text. */
  start: number;
  end: number;
  /** As written. */
  text: string;
  /** As it opens (safeWebUrl). */
  href: string;
}

/** The web addresses in a text, in order. */
export function findWebUrls(text: string): WebUrlMatch[] {
  const found: WebUrlMatch[] = [];
  for (const m of text.matchAll(WEB_URL)) {
    const written = trimUrlEnd(m[0]);
    const href = safeWebUrl(written);
    if (!href) continue;
    found.push({ start: m.index, end: m.index + written.length, text: written, href });
  }
  return found;
}

/** What a link shows when it is a chip: the address without its scheme and
 *  without a lone trailing slash ("github.com/a/b/pull/3"). */
export function urlLabel(text: string): string {
  return text.replace(/^https?:\/\//i, '').replace(/\/$/, '');
}
