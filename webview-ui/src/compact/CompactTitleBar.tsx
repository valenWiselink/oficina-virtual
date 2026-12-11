import type { ReactNode } from 'react';

import { Button } from '../components/ui/Button.js';
import { JarvisRing } from '../jarvis/JarvisRing.js';
import type { JarvisMood } from '../jarvis/jarvisRules.js';
import type { CompactBridge } from './compactBridge.js';
import { shortcutText, useCompactWindow } from './useCompactWindow.js';

/** The window has no frame: this bar moves it (Electron's drag region),
 *  its buttons must not. */
const DRAG = '[-webkit-app-region:drag]';
const NO_DRAG = '[-webkit-app-region:no-drag]';

function WindowButton({
  icon,
  label,
  title,
  pressed,
  onClick,
}: {
  icon: string;
  label: string;
  title?: string;
  pressed?: boolean;
  onClick: () => void;
}): ReactNode {
  return (
    <Button
      size="icon"
      variant="ghost"
      className={`w-32! h-32! ${NO_DRAG} ${pressed ? 'text-accent' : 'text-text-2'}`}
      aria-label={label}
      aria-pressed={pressed}
      title={title ?? label}
      onClick={onClick}
    >
      <span className="material-symbols-sharp text-lg leading-none" aria-hidden="true">
        {icon}
      </span>
    </Button>
  );
}

/**
 * The compact chat's own title bar: Jarvis's ring, his name and what he is
 * doing; then «encima de todo», back to the office, fold into the round
 * button, and close (the app keeps running in the tray).
 */
export function CompactTitleBar({
  bridge,
  mood,
  line,
}: {
  bridge: CompactBridge | undefined;
  mood: JarvisMood;
  /** What he is doing («Te escribe», «Trabajando: …»). */
  line: string;
}) {
  const win = useCompactWindow();
  const onTop = win?.onTop ?? true;
  const keys = shortcutText(win?.shortcut);
  return (
    <header
      className={`${DRAG} shrink-0 h-48 flex items-center gap-10 pl-12 pr-6 border-b border-border bg-bg-dark select-none`}
    >
      <JarvisRing mood={mood} size={24} />
      <div className="flex-1 min-w-0 flex flex-col">
        <span className="text-sm font-medium text-text leading-tight">Jarvis</span>
        <span className="text-2xs text-text-2 leading-snug truncate" title={line}>
          {line}
        </span>
      </div>
      {bridge && (
        <div className="shrink-0 flex items-center gap-2">
          <WindowButton
            icon={onTop ? 'keep' : 'keep_off'}
            label="Siempre encima de las otras ventanas"
            title={onTop ? 'Encima de todo: apretá para soltarla' : 'Dejarla encima de todo'}
            pressed={onTop}
            onClick={() => bridge.setOnTop(!onTop)}
          />
          <WindowButton icon="open_in_new" label="Abrir la oficina" onClick={bridge.showOffice} />
          <WindowButton
            icon="remove"
            label="Achicar a un botón"
            title="Achicar a un botón redondo (queda flotando)"
            onClick={bridge.collapse}
          />
          <WindowButton
            icon="close"
            label="Cerrar el chat"
            title={`Cerrar el chat${keys ? ` (${keys} lo vuelve a abrir)` : ''}`}
            onClick={bridge.close}
          />
        </div>
      )}
    </header>
  );
}
