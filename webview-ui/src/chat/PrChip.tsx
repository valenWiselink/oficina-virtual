import { usePrStatuses } from '../prs/prStatusStore.js';
import { type PrLook, prLook, prRef } from './prRef.js';

const WORD: Record<PrLook, string> = {
  open: 'abierto',
  merged: 'mergeado',
  closed: 'cerrado',
  draft: 'borrador',
  unknown: '',
};

const ICON: Record<PrLook, string> = {
  open: 'call_merge',
  merged: 'merge',
  closed: 'close',
  draft: 'edit_note',
  unknown: 'call_merge',
};

/**
 * A PR in an answer as a chip: its number and state, painted by state
 * (open green, merged violet, closed red, draft grey); the repo and title on
 * hover. The state is also a word, so the colour is never the only cue.
 */
export function PrChip({ href, label }: { href: string; label?: string }) {
  const ref = prRef(href);
  const statuses = usePrStatuses();
  if (!ref) return null;
  const status = statuses.get(ref.url);
  const look = prLook(status);
  const hover = [`${ref.owner}/${ref.repo} #${ref.number}`, status?.title ?? label]
    .filter(Boolean)
    .join(' · ');
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={hover}
      data-pr={look}
      className="pr-chip inline-flex items-center gap-[0.3em] align-baseline px-[0.5em] py-[0.05em] rounded-full no-underline text-[0.9em] font-medium whitespace-nowrap"
    >
      <span className="material-symbols-sharp pr-chip-icon text-[1.05em]" aria-hidden="true">
        {ICON[look]}
      </span>
      <span>#{ref.number}</span>
      {look !== 'unknown' && <span className="font-normal text-text-2">{WORD[look]}</span>}
    </a>
  );
}
