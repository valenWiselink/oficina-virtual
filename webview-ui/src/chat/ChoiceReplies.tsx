import { useState } from 'react';

import { playBonkSound } from '../notificationSound.js';
import { sendToAgent } from '../terminal/agentInput.js';
import type { AgentView } from '../views/agentViews.js';
import { choiceButtons } from '../views/cardRules.js';
import { markReplySent, useSentReply } from '../views/sentReplies.js';

const REPLY_LOOK = {
  choice:
    'max-w-full overflow-hidden text-ellipsis whitespace-nowrap border bg-active-bg hover:bg-btn-hover text-text text-2xs font-semibold rounded-full px-8 py-2 cursor-pointer disabled:cursor-default',
} as const;

/** One reply button: while a reply goes out the others dim and the one you
 *  tapped stays lit; once it reached the terminal it carries a ✓. */
function ReplyButton({
  look,
  label,
  text,
  sending,
  tapped,
  sent,
  onClick,
}: {
  look: keyof typeof REPLY_LOOK;
  label: string;
  text: string;
  sending: boolean;
  tapped: boolean;
  sent: boolean;
  onClick: () => void;
}) {
  const border = sent
    ? 'border-status-success'
    : look === 'choice'
      ? 'border-accent/40'
      : 'border-border';
  return (
    <button
      type="button"
      title={sent ? `Le llegó: «${text}»` : `Le escribe: «${text}»`}
      aria-label={sent ? `${label}: le llegó` : undefined}
      disabled={sending}
      className={`${REPLY_LOOK[look]} ${border} ${tapped ? '' : 'disabled:opacity-60'}`}
      onClick={onClick}
    >
      {sent && (
        <span className="text-status-success" aria-hidden="true">
          ✓{' '}
        </span>
      )}
      {label}
    </button>
  );
}

/**
 * Write to an agent and learn whether it really went out: the answer can
 * take a while (its terminal may be reconnecting), so the buttons wait,
 * then run `onSent` — or say it did not arrive, with a "bonk". A reply
 * with a `key` is marked as sent (sentReplies.ts) before `onSent`, which
 * may move the card.
 */
function useAgentSend(view: AgentView) {
  const [state, setState] = useState<'idle' | 'sending' | 'failed'>('idle');
  const [tapped, setTapped] = useState<string>();
  const send = (
    text: string,
    onSent: () => void,
    key?: string,
    track?: () => (sent: boolean) => void,
  ) => {
    if (state === 'sending') return;
    const settle = track?.();
    setState('sending');
    setTapped(key);
    const recordAt = view.lastRecordAt;
    void sendToAgent(view.id, text).then((ok) => {
      settle?.(ok);
      setState(ok ? 'idle' : 'failed');
      setTapped(undefined);
      if (!ok) {
        void playBonkSound();
        return;
      }
      if (key) markReplySent(view.id, key, recordAt);
      onSent();
    });
  };
  return { state, tapped, send };
}

function NotArrived() {
  return <span className="text-2xs text-danger">No le llegó: fijate en su terminal.</span>;
}

/** The options its answer offers ("1 · Solo el dropdown") and "Como
 *  recomendás": one tap writes "Andá con la 1." to the agent. `onSent`
 *  only runs when the message really went out; `track` (the chat) hears of
 *  it before it goes, and whether it arrived. */
export function ChoiceReplies({
  view,
  onSent,
  track,
}: {
  view: AgentView;
  onSent: (text: string) => void;
  track?: (text: string) => (sent: boolean) => void;
}) {
  const { state, tapped, send } = useAgentSend(view);
  const marked = useSentReply(view.id, view.lastRecordAt);
  const buttons = choiceButtons(view.choices);
  if (buttons.length === 0) return null;
  return (
    <div
      className="flex flex-wrap items-center gap-4"
      onClick={(e) => e.stopPropagation()}
      role="group"
      aria-label="Elegí una opción"
    >
      {buttons.map((b) => {
        const key = `c:${b.key}`;
        return (
          <ReplyButton
            key={key}
            look="choice"
            label={b.label}
            text={b.text}
            sending={state === 'sending'}
            tapped={tapped === key}
            sent={marked === key}
            onClick={() => send(b.text, () => onSent(b.text), key, track && (() => track(b.text)))}
          />
        );
      })}
      {state === 'failed' && <NotArrived />}
    </div>
  );
}
