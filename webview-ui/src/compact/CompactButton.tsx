import { Button } from '../components/ui/Button.js';
import { compactBridge, compactView } from './compactBridge.js';
import { shortcutText, useCompactWindow } from './useCompactWindow.js';

/** In Jarvis's bar: his chat alone in a small window above every app (the
 *  office steps aside). Only in the desktop app, and not in that window. */
export function CompactButton() {
  const bridge = compactBridge();
  const state = useCompactWindow();
  if (!bridge || compactView) return null;
  const keys = shortcutText(state?.shortcut);
  return (
    <Button
      size="icon"
      variant="ghost"
      className="w-32! h-32! text-text-2"
      aria-label="Chat compacto: sólo Jarvis, en una ventana chica encima de todo"
      title={`Chat compacto: sólo Jarvis, encima de todo${keys ? ` (${keys})` : ''}`}
      onClick={() => bridge.open()}
    >
      <span className="material-symbols-sharp text-lg leading-none" aria-hidden="true">
        picture_in_picture_alt
      </span>
    </Button>
  );
}
