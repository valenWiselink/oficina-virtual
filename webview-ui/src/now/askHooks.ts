import { useState } from 'react';

import { sendToAgent } from '../terminal/agentInput.js';
import type { JarvisLink } from './AskActions.js';

/** Sí / No / Hecho that also tell Jarvis, written as if you typed it. */
export function useTellJarvis(jarvis: JarvisLink | undefined) {
  const [failed, setFailed] = useState(false);
  const tell = (text: string, then?: () => void) => {
    if (!jarvis?.writable) return;
    void sendToAgent(jarvis.id, text).then((ok) => {
      setFailed(!ok);
      if (ok) then?.();
    });
  };
  return { tell, failed, can: jarvis?.writable === true };
}
