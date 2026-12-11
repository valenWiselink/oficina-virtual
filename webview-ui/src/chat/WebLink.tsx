import { urlLabel } from './webLinks.js';

/**
 * A web address in a text. It opens in your browser, outside the office: a
 * new window from the page is denied by the desktop app and handed to the
 * system browser, only when it is http/https (desktop/main.ts); `href` comes
 * from safeWebUrl, so nothing else ever gets here.
 *
 * - answer: on the page (an answer, a note, a «Te toca»), a link in the
 *   accent colour, as written, wrapping where it must.
 * - bubble: in your own bubble (bg-active-bg), the same light plate as a
 *   pasted path (FileChip «bubble»): a link icon and the address without its
 *   scheme (whole, wrapping), the address with it on hover.
 */
export function WebLink({
  href,
  text,
  tone = 'answer',
}: {
  href: string;
  /** What the text says (the address as written, or a Markdown link's words). */
  text: string;
  tone?: 'answer' | 'bubble';
}) {
  if (tone === 'answer') {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="text-accent-bright no-underline hover:underline break-all"
      >
        {text}
      </a>
    );
  }
  // Inline, not a flex chip: a long address wraps inside the bubble instead
  // of widening it past the screen (390 px, 2026-12-11).
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={href}
      className="px-[0.35em] rounded-md no-underline font-medium leading-[1.45] break-all [box-decoration-break:clone] bg-bg/70 text-text hover:bg-bg"
    >
      <span
        className="material-symbols-sharp mr-[0.25em] align-[-0.15em] text-[1.05em] leading-none text-accent"
        aria-hidden="true"
      >
        link
      </span>
      {urlLabel(text)}
    </a>
  );
}
