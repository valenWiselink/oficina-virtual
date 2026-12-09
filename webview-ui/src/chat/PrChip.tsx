import { usePrStatuses } from '../prs/prStatusStore.js';
import { type PrLook, prLook, prRef } from './prRef.js';

/** The state in words, its icon and its colour (the word is always there,
 *  so the colour is never the only cue). Nothing while it is unknown. */
const STATE: Record<Exclude<PrLook, 'unknown'>, { word: string; icon: string; color: string }> = {
  open: { word: 'abierto', icon: 'radio_button_unchecked', color: 'text-status-success' },
  merged: { word: 'mergeado', icon: 'check', color: 'text-[var(--color-pr-merged)]' },
  closed: { word: 'cerrado', icon: 'close', color: 'text-danger' },
  draft: { word: 'borrador', icon: 'edit_note', color: 'text-text-muted' },
};

/** A link's words worth showing as the PR's title: not its address, not
 *  just its number. */
function titleFrom(label: string | undefined): string | undefined {
  if (!label || /^https?:\/\//.test(label) || /^(PR\s*)?#?\d+$/i.test(label.trim())) return;
  return label;
}

/**
 * A PR in an answer as a chip: the PR icon, the repo and number, its title
 * and its state in its colour (open green, merged violet, closed red, draft
 * grey); the whole reference on hover.
 */
export function PrChip({ href, label }: { href: string; label?: string }) {
  const ref = prRef(href);
  const statuses = usePrStatuses();
  if (!ref) return null;
  const status = statuses.get(ref.url);
  const look = prLook(status);
  const title = status?.title ?? titleFrom(label);
  const hover = [`${ref.owner}/${ref.repo} #${ref.number}`, title].filter(Boolean).join(' · ');
  const state = look === 'unknown' ? undefined : STATE[look];
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={hover}
      data-pr={look}
      className="pr-chip inline-flex items-center gap-[0.45em] max-w-full align-middle px-[0.6em] py-[0.15em] border border-solid border-border rounded-lg bg-bg text-text no-underline whitespace-nowrap leading-[1.45] hover:border-border-strong"
    >
      <span
        className="material-symbols-sharp shrink-0 text-[1.1em] leading-none text-accent"
        aria-hidden="true"
      >
        merge
      </span>
      <span className="shrink-0 text-xs text-text-muted">
        {ref.repo} #{ref.number}
      </span>
      {title && <span className="min-w-0 truncate max-w-[22em] font-medium">{title}</span>}
      {state && (
        <span className={`shrink-0 inline-flex items-center gap-[0.2em] text-xs ${state.color}`}>
          <span className="material-symbols-sharp text-[1.1em] leading-none" aria-hidden="true">
            {state.icon}
          </span>
          {state.word}
        </span>
      )}
    </a>
  );
}
