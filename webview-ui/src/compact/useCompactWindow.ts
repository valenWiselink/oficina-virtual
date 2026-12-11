import { useEffect, useState } from 'react';

import { compactBridge, type CompactPageState } from './compactBridge.js';

/** The compact window as the app has it (above the others, its shortcut). */
export function useCompactWindow(): CompactPageState | undefined {
  const [state, setState] = useState<CompactPageState>();
  useEffect(() => {
    const bridge = compactBridge();
    if (!bridge) return;
    let live = true;
    void bridge.state().then((s) => live && setState(s));
    const off = bridge.onChange(setState);
    return () => {
      live = false;
      off();
    };
  }, []);
  return state;
}

/** «Ctrl+Alt+J» as the app writes it («Control+Alt+J»). */
export const shortcutText = (accelerator: string | undefined): string | undefined =>
  accelerator?.replace('Control', 'Ctrl');
