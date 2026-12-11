import { useState } from 'react';

import type { PendingAskEntry } from '../../../core/src/messages.js';
import { LinkedText } from '../chat/UserText.js';
import { Button } from '../components/ui/Button.js';
import { closePendingAsk, takeBackPendingAsk } from './pendingAsksStore.js';
import { askWhen } from './pendingAsksView.js';

const COPIED_MS = 1500;

/** Copies the command an ask brings, and says so for a moment. */
export function CopyCommand({ command }: { command: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copy = () => {
    const done = (next: 'copied' | 'failed') => {
      setState(next);
      setTimeout(() => setState('idle'), COPIED_MS);
    };
    void navigator.clipboard
      .writeText(command)
      .then(() => done('copied'))
      .catch(() => done('failed'));
  };
  const label = { idle: 'Copiar comando', copied: 'Copiado', failed: 'No se pudo copiar' }[state];
  return (
    <Button size="sm" onClick={copy} title={command}>
      {label}
    </Button>
  );
}

/** One an agent (or Jarvis) is doing: who and since when; it can come back
 *  to «Te toca», or be closed once done. */
export function DelegatedAsk({ ask, now }: { ask: PendingAskEntry; now: number }) {
  const by = ask.delegatedTo;
  return (
    <li className="flex flex-col gap-3 px-6 py-6 border-b border-border last:border-b-0">
      <span className="text-xs text-text-2 break-words">
        <LinkedText text={ask.text} />
      </span>
      <span className="text-2xs text-text-muted">
        {by ? `lo hace «${by.agent}» · ${askWhen(by.at, now)}` : ask.from}
      </span>
      <div className="flex flex-wrap items-center gap-6 pt-2">
        <Button size="sm" variant="ghost" onClick={() => takeBackPendingAsk(ask.id)}>
          Volver a Te toca
        </Button>
        <Button size="sm" variant="ghost" onClick={() => closePendingAsk(ask.id)}>
          Ya está hecho
        </Button>
      </div>
    </li>
  );
}
