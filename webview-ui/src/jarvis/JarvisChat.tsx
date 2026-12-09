import { type ReactNode, useEffect, useState } from 'react';

import type { Meeting } from '../../../core/src/messages.js';
import { useChatFilter } from '../chat/chatFilter.js';
import { ChatPane } from '../chat/ChatPane.js';
import { Button } from '../components/ui/Button.js';
import { useNow } from '../hooks/useNow.js';
import { useUpcomingMeetings } from '../meetings/meetingsStore.js';
import { usePendingAsks } from '../pendingAsks/pendingAsksStore.js';
import { sendToAgent, useWritableAgents } from '../terminal/agentInput.js';
import type { AgentActions } from '../views/agentActions.js';
import type { AgentView } from '../views/agentViews.js';
import { clock } from './dictation.js';
import type { useFleetingNote } from './heardNote.js';
import { JarvisAsk } from './JarvisAsk.js';
import { JarvisBar } from './JarvisBar.js';
import type { JarvisChatState } from './jarvisChatState.js';
import type { EarsState } from './jarvisEars.js';
import { dismissJarvisNotice } from './jarvisNotice.js';
import { JarvisRing } from './JarvisRing.js';
import { type AskedPermission, jarvisLine } from './jarvisRules.js';
import { JarvisTeToca } from './JarvisTeToca.js';
import { setJarvisMuted } from './jarvisVoice.js';
import { clearReply, type ReplyTarget, replyText, useReplyTarget } from './replyTo.js';
import { talkToJarvis } from './talk.js';
import { waitingNow } from './teTocaRules.js';

const NO_MEETINGS: Meeting[] = [];

/** How long it has been listening, «0:42». */
function ListenClock({ since }: { since: number | undefined }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);
  return <span className="tabular-nums">{clock(Math.max(0, now - (since ?? now)))}</span>;
}

/** The notice about its voice and what its ears are doing. */
export function JarvisStatusLines({ state }: { state: JarvisChatState }) {
  const { notice, earsLine, ears } = state;
  return (
    <>
      {notice && (
        <div className="flex items-start gap-8" role="status">
          <p className="m-0 flex-1 min-w-0 text-2xs text-warning">{notice}</p>
          <Button size="sm" variant="ghost" onClick={dismissJarvisNotice}>
            Entendido
          </Button>
        </div>
      )}
      {earsLine && (
        <p
          className={`m-0 text-2xs ${ears.error && ears.phase === 'idle' ? 'text-danger' : 'text-text-2'}`}
          role="status"
        >
          {earsLine}
        </p>
      )}
    </>
  );
}

/** What it heard, for a moment: hovering holds it, a tap closes it. */
export function HeardNote({
  text,
  note,
  boxed,
}: {
  text: string;
  note: ReturnType<typeof useFleetingNote>;
  /** Beside the bubble (a box of its own) or a line in the chat's status row. */
  boxed: boolean;
}) {
  return (
    <div className="anim-float-up" role="status">
      <button
        type="button"
        title="Tocá para cerrarlo"
        onClick={note.dismiss}
        onMouseEnter={() => note.hold(true)}
        onMouseLeave={() => note.hold(false)}
        className={`w-full text-left border-0 cursor-pointer transition-opacity duration-500 motion-reduce:transition-none ${
          note.phase === 'fading' ? 'opacity-0' : 'opacity-100'
        } ${boxed ? 'soft-panel px-12 py-8' : 'bg-transparent p-0'}`}
      >
        <span className="block text-2xs text-text-2 line-clamp-3">{text}</span>
      </button>
    </div>
  );
}

/** Talk to it: press to start, again to finish and send (also Alt+J). A
 *  small icon in the box's row; listening, a red pill with the time and stop. */
function MicButton({ jarvisId, ears }: { jarvisId: number; ears: EarsState }) {
  if (ears.phase === 'listening') {
    return (
      <Button
        size="sm"
        aria-pressed
        aria-label="Escuchando: terminar y mandárselo a Jarvis (Alt+J)"
        title="Terminar y mandar (Alt+J)"
        className="h-32 shrink-0 flex items-center gap-6 bg-danger! border-danger! text-white! hover:opacity-90"
        onClick={() => talkToJarvis(jarvisId)}
      >
        <span className="w-8 h-8 rounded-full bg-white soft-pulse" aria-hidden="true" />
        <ListenClock since={ears.since} />
        <span className="material-symbols-sharp text-lg leading-none" aria-hidden="true">
          stop
        </span>
      </Button>
    );
  }
  return (
    <Button
      size="icon"
      variant="ghost"
      className="w-32! h-32! shrink-0 text-text-2"
      aria-label="Hablarle a Jarvis (Alt+J)"
      title="Hablarle (Alt+J): apretá para empezar y otra vez para terminar"
      disabled={ears.phase === 'transcribing' || ears.phase === 'preparing'}
      onClick={() => talkToJarvis(jarvisId)}
    >
      <span className="material-symbols-sharp text-lg leading-none" aria-hidden="true">
        mic
      </span>
    </Button>
  );
}

/** What waits on Valentín now, as «Hilos» lists it (teTocaRules). */
function useWaitingAsks() {
  const list = usePendingAsks();
  const now = useNow();
  const meetingsMsg = useUpcomingMeetings();
  const meetings = meetingsMsg?.connected ? meetingsMsg.meetings : NO_MEETINGS;
  return waitingNow(list?.open ?? [], now, meetings);
}

/** The ask you are answering, quoted above the box; ✕ drops it. */
function ReplyQuote({ reply }: { reply: ReplyTarget }) {
  return (
    <div className="flex items-start gap-8 rounded-lg bg-bg-thumb pl-12 pr-4 py-6">
      <span className="flex-1 min-w-0 flex flex-col gap-2">
        <span className="text-2xs text-text-2">
          <span className="font-mono">{reply.id}</span> Respondés a{' '}
          {reply.from === 'Jarvis' ? 'Jarvis' : `«${reply.from}»`}
        </span>
        <span className="text-sm text-text line-clamp-2" title={reply.text}>
          {reply.text}
        </span>
      </span>
      <Button
        size="icon"
        variant="ghost"
        className="w-28! h-28! shrink-0"
        aria-label="No responder a ese pendiente"
        title="Escribir sin citarlo"
        onClick={clearReply}
      >
        <span className="material-symbols-sharp text-base leading-none" aria-hidden="true">
          close
        </span>
      </Button>
    </div>
  );
}

/** Its sphere, name and what it does, for a host that does not show him. */
function JarvisHeader({
  jarvis,
  state,
  mute,
  headerButtons,
}: {
  jarvis: AgentView | undefined;
  state: JarvisChatState;
  mute: ReactNode;
  headerButtons?: ReactNode;
}) {
  const line = jarvis ? jarvisLine(jarvis) : undefined;
  return (
    <header className="shrink-0 flex items-start gap-10 px-14 py-10 border-b border-border bg-bg-dark">
      <JarvisRing mood={state.mood} size={30} />
      <div className="flex-1 min-w-0">
        <div className="text-sm font-medium text-text">Jarvis</div>
        <p className="m-0 text-xs leading-snug text-text-2 line-clamp-2" title={line}>
          {line ?? 'No está en la oficina.'}
        </p>
      </div>
      <div className="shrink-0 flex items-center gap-2 -mr-6">
        {mute}
        {headerButtons}
      </div>
    </header>
  );
}

/** Silence it / let it talk. */
function MuteButton({ muted }: { muted: boolean }) {
  return (
    <Button
      size="icon"
      className="w-32! h-32! text-text-2"
      variant="ghost"
      aria-pressed={muted}
      aria-label={muted ? 'Que Jarvis hable' : 'Silenciar a Jarvis'}
      title={muted ? 'Que hable' : 'Silenciarlo'}
      onClick={() => setJarvisMuted(!muted)}
    >
      <span className="material-symbols-sharp text-lg leading-none" aria-hidden="true">
        {muted ? 'volume_off' : 'volume_up'}
      </span>
    </Button>
  );
}

/** Right above the box, in the reading column: never over what you write.
 *  Capped, so a phone's cards never push the box off the screen. */
function AboveBox({ children }: { children: ReactNode }) {
  return (
    // 10 + 4 px: the same column as the box, with room for the shadows.
    <div className="shrink-0 px-10">
      <div className="mx-auto max-w-[calc(46em+8px)] px-4 pt-8 pb-2 flex flex-col gap-8 max-h-[45vh] overflow-y-auto thin-scrollbar empty:hidden">
        {children}
      </div>
    </div>
  );
}

export function JarvisChat({
  jarvis,
  actions,
  state,
  onSummon,
  composerFocus,
  headerButtons,
  asked,
  aboveBox,
  permissionsOnly = false,
  shapeText,
  bare = false,
  onShowAsks,
}: {
  jarvis: AgentView | undefined;
  actions: AgentActions;
  state: JarvisChatState;
  /** Opens the launch dialog for a Jarvis (absent: this office cannot launch). */
  onSummon?: () => void;
  /** Changes when something wants the box to write to it focused. */
  composerFocus: number;
  /** The host's own buttons in the header (the bubble's grow and minimize). */
  headerButtons?: ReactNode;
  /** Another agent's permission Jarvis asks you about. */
  asked?: AskedPermission;
  /** The host's own strip right above the box (the Asistente's decision cards). */
  aboveBox?: ReactNode;
  /** Its «Te toca:» is already a card elsewhere: above the box, only permissions. */
  permissionsOnly?: boolean;
  /** What you write, as it goes (a meeting's note). */
  shapeText?: (text: string) => string;
  /** The office header already shows him (the sphere, his name, what he
   *  does): one thin row keeps only his buttons. */
  bare?: boolean;
  /** Shows the whole «Te toca» list (the office's «Hilos»). */
  onShowAsks?: () => void;
}) {
  const { voice, notice, earsLine, noteText, note, speaks, ears } = state;
  const reply = useReplyTarget();
  const onlyMessages = useChatFilter() === 'mensajes';
  const waiting = useWaitingAsks();
  const writable = useWritableAgents();
  // Answering an ask: its id, who asked and what, go with your words.
  const send = (id: number, typed: string, images?: readonly string[]) => {
    const text = shapeText ? shapeText(typed) : typed;
    return sendToAgent(id, reply ? replyText(reply, text) : text, images).then((sent) => {
      if (sent && reply) clearReply();
      return sent;
    });
  };
  const mute = jarvis && speaks && <MuteButton muted={voice.muted} />;
  return (
    <>
      {!bare && (
        <JarvisHeader jarvis={jarvis} state={state} mute={mute} headerButtons={headerButtons} />
      )}
      {jarvis && (
        // It has no card: what a card offers (terminal, Editar, ✕) lives here.
        <JarvisBar
          jarvis={jarvis}
          actions={actions}
          mute={bare ? mute : undefined}
          waiting={waiting.length}
          onShowAsks={onShowAsks}
        />
      )}
      {(notice || earsLine || noteText) && (
        <div className="shrink-0 flex flex-col gap-4 px-14 py-6 border-b border-border">
          <JarvisStatusLines state={state} />
          {noteText && <HeardNote text={noteText} note={note} boxed={false} />}
        </div>
      )}
      {jarvis ? (
        <div className="relative flex-1 min-h-0">
          <ChatPane
            view={jarvis}
            actions={actions}
            onSend={(text, images) => send(jarvis.id, text, images)}
            onShowTerminal={() => actions.onOpenTerminal?.(jarvis.id)}
            onlyMessages={onlyMessages}
            fontControl={false}
            composerLeading={<MicButton jarvisId={jarvis.id} ears={ears} />}
            composerTop={
              <AboveBox>
                {aboveBox}
                <JarvisAsk
                  jarvis={jarvis}
                  asked={asked}
                  actions={actions}
                  variant="docked"
                  permissionsOnly={permissionsOnly}
                />
                <JarvisTeToca
                  asks={waiting}
                  jarvis={{ id: jarvis.id, writable: writable.has(jarvis.id) }}
                  onShowAsks={onShowAsks}
                />
                {reply && <ReplyQuote reply={reply} />}
              </AboveBox>
            }
            focusSignal={composerFocus}
          />
        </div>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center gap-12 px-24 text-center">
          <JarvisRing mood="away" size={48} />
          <p className="m-0 text-sm text-text-2">Jarvis no está en la oficina.</p>
          {onSummon && (
            <Button size="md" variant="accent" onClick={onSummon}>
              Llamar a Jarvis
            </Button>
          )}
        </div>
      )}
    </>
  );
}
