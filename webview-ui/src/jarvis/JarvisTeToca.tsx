import type { PendingAskEntry } from '../../../core/src/messages.js';
import { LinkedText } from '../chat/UserText.js';
import { Button } from '../components/ui/Button.js';
import { type JarvisLink, MergeButton } from '../now/AskActions.js';
import { useTellJarvis } from '../now/askHooks.js';
import { answerChoices, answerLine } from '../now/nowRules.js';
import { closePendingAsk } from '../pendingAsks/pendingAsksStore.js';
import { latestAsk, moreText } from './teTocaRules.js';

/** «Ver el PR»: the PR on GitHub, a link dressed as a button. */
function PrLink({ url }: { url: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="border border-transparent rounded-lg py-4 px-10 text-xs font-medium no-underline bg-btn-bg text-text hover:bg-btn-hover outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
    >
      Ver el PR
    </a>
  );
}

/** What settles it from here: its answers, or «Hecho»; with a PR, see it and merge it. */
function TocaButtons({ ask, jarvis }: { ask: PendingAskEntry; jarvis?: JarvisLink }) {
  const { tell, failed, can } = useTellJarvis(jarvis);
  // An answer goes to Jarvis with the ask's id: the office marks it answered.
  const choices = can ? answerChoices(ask) : [];
  return (
    <div className="ml-auto flex flex-wrap items-center justify-end gap-6">
      {ask.mergeUrl && <PrLink url={ask.mergeUrl} />}
      <MergeButton ask={ask} />
      {choices.map((choice, i) => (
        <Button
          key={choice}
          size="sm"
          variant={i === 0 && !ask.mergeUrl ? 'accent' : 'default'}
          onClick={() => tell(answerLine(ask, choice))}
        >
          {choice}
        </Button>
      ))}
      {choices.length === 0 && (
        <Button
          size="sm"
          variant={ask.mergeUrl ? 'default' : 'accent'}
          onClick={() => closePendingAsk(ask.id)}
        >
          Hecho
        </Button>
      )}
      {failed && (
        <span className="w-full text-right text-2xs text-status-error">
          No le llegó a Jarvis: escribile desde el campo.
        </span>
      )}
    </div>
  );
}

/**
 * The newest thing that waits on Valentín, right above Jarvis's box (design
 * «Lectura», 2026-12-09): one soft amber row, never over what you write, with
 * the buttons that settle it. The rest are in «Hilos»: «y 2 más» goes there.
 */
export function JarvisTeToca({
  asks,
  jarvis,
  onShowAsks,
}: {
  /** What waits on him now (teTocaRules.waitingNow). */
  asks: readonly PendingAskEntry[];
  jarvis?: JarvisLink;
  /** Opens «Hilos» on its «Te toca». */
  onShowAsks?: () => void;
}) {
  const ask = latestAsk(asks);
  if (!ask) return null;
  const more = asks.length - 1;
  return (
    <section
      aria-label="Te toca"
      className="flex flex-wrap items-center gap-x-10 gap-y-6 rounded-xl bg-status-permission-bg shadow-soft pl-12 pr-6 py-6"
    >
      <span
        className="material-symbols-sharp text-lg leading-none text-status-permission shrink-0"
        aria-hidden="true"
      >
        person
      </span>
      <span className="shrink-0 text-sm font-medium text-status-permission-text">Te toca</span>
      <span
        className="flex-1 min-w-[12em] text-sm leading-snug text-text line-clamp-2 break-words"
        title={ask.text}
      >
        <LinkedText text={ask.text} />
      </span>
      {more > 0 &&
        (onShowAsks ? (
          <button
            type="button"
            onClick={onShowAsks}
            title="Verlos en Hilos"
            className="shrink-0 border-0 bg-transparent p-0 text-xs text-status-permission-text cursor-pointer hover:underline rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            {moreText(more)}
          </button>
        ) : (
          <span className="shrink-0 text-xs text-status-permission-text">{moreText(more)}</span>
        ))}
      <TocaButtons key={ask.id} ask={ask} jarvis={jarvis} />
    </section>
  );
}
