import { useEffect, useRef } from 'react';

/**
 * What the compact chat asks of the office's big window (both are pages of
 * the same office, so a BroadcastChannel joins them; agent ids are the same):
 * open an agent («Ver su chat» in Jarvis's lines), or Jarvis's terminal (what
 * only answers there: a question with options, the first login).
 */
type OfficeRequest = { type: 'abrir'; id: number } | { type: 'terminal'; id: number };

const CHANNEL = 'oficina.ventanas';
const channel = typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel(CHANNEL);

/** From the compact chat: the office opens this agent's chat or terminal. */
export function askOffice(request: OfficeRequest): void {
  channel?.postMessage(request);
}

/** In the office: do what the compact chat asks. */
export function useOfficeRequests(open: (id: number) => void, terminal: (id: number) => void) {
  const handlers = useRef({ open, terminal });
  handlers.current = { open, terminal };
  useEffect(() => {
    if (!channel) return;
    const onMessage = (e: MessageEvent<OfficeRequest>) => {
      const { type, id } = e.data ?? {};
      if (typeof id !== 'number') return;
      if (type === 'abrir') handlers.current.open(id);
      else if (type === 'terminal') handlers.current.terminal(id);
    };
    channel.addEventListener('message', onMessage);
    return () => channel.removeEventListener('message', onMessage);
  }, []);
}
