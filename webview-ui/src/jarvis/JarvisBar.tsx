import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';

import { setChatFilter, useChatFilter } from '../chat/chatFilter.js';
import {
  CHAT_FONT_MAX_PX,
  CHAT_FONT_MIN_PX,
  useChatFontSize,
  zoomChatFont,
} from '../chat/chatFont.js';
import { Button } from '../components/ui/Button.js';
import { Dropdown } from '../components/ui/Dropdown.js';
import type { AgentActions } from '../views/agentActions.js';
import type { AgentView } from '../views/agentViews.js';
import { tocaCountText } from './teTocaRules.js';

const ICON_BUTTON = 'w-32! h-32! text-text-2';
const MENU_ITEM =
  'block w-full text-left py-6 px-10 text-sm text-text bg-transparent border-0 rounded-lg cursor-pointer whitespace-nowrap hover:bg-btn-bg outline-none focus-visible:ring-2 focus-visible:ring-accent/40';

function Icon({ name }: { name: string }) {
  return (
    <span className="material-symbols-sharp text-lg leading-none" aria-hidden="true">
      {name}
    </span>
  );
}

/** A small menu's open state: a press outside or Escape closes it, and
 *  Escape gives the focus back to its button. */
function useMenu() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useEffect(() => {
    if (!open) return;
    const onPress = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // Only the menu closes, not what holds the chat.
      e.stopPropagation();
      close();
      // Its button is the box's first.
      box.current?.querySelector('button')?.focus({ preventScroll: true });
    };
    document.addEventListener('pointerdown', onPress);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onPress);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [open, close]);
  return { open, setOpen, close, box };
}

/** «Todo / Sólo mensajes»: with or without the lines of what Jarvis did. */
function FilterToggle() {
  const filter = useChatFilter();
  const option = (value: 'todo' | 'mensajes', label: string) => (
    <button
      type="button"
      aria-pressed={filter === value}
      onClick={() => setChatFilter(value)}
      className={`border-0 rounded-md px-10 py-3 text-xs cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
        filter === value
          ? 'bg-bg text-text shadow-soft'
          : 'bg-transparent text-text-2 hover:text-text'
      }`}
    >
      {label}
    </button>
  );
  return (
    <div
      role="group"
      aria-label="Qué mostrar en el chat"
      className="flex rounded-lg bg-bg-thumb p-2"
    >
      {option('todo', 'Todo')}
      {option('mensajes', 'Sólo mensajes')}
    </div>
  );
}

/** «Aa»: the chat's text size, A− / size / A+ (also Ctrl + wheel). */
function FontMenu() {
  const px = useChatFontSize();
  const menu = useMenu();
  return (
    <div ref={menu.box} className="relative">
      <Button
        size="sm"
        variant="ghost"
        className="h-32 px-8! text-sm! text-text-2"
        aria-expanded={menu.open}
        aria-label={`Tamaño de letra del chat, ${px} px`}
        title="Tamaño de letra"
        onClick={() => menu.setOpen((v) => !v)}
      >
        Aa
      </Button>
      <Dropdown isOpen={menu.open} className="w-max">
        <div className="flex items-center gap-4">
          <Button
            size="sm"
            variant="ghost"
            aria-label="Letra del chat más chica"
            title="Más chica (Ctrl −)"
            disabled={px <= CHAT_FONT_MIN_PX}
            onClick={() => zoomChatFont(-1)}
          >
            A−
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="tabular-nums text-text!"
            title="Tamaño normal (Ctrl 0)"
            onClick={() => zoomChatFont(0)}
          >
            {px} px
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label="Letra del chat más grande"
            title="Más grande (Ctrl +)"
            disabled={px >= CHAT_FONT_MAX_PX}
            onClick={() => zoomChatFont(1)}
          >
            A+
          </Button>
        </div>
        <p className="m-0 px-10 pt-2 pb-4 text-2xs text-text-2">También con Ctrl + rueda</p>
      </Dropdown>
    </div>
  );
}

/** «Más»: Editar (relaunch it with its role) and Cerrar a Jarvis. */
function MoreMenu({ jarvis, actions }: { jarvis: AgentView; actions: AgentActions }) {
  const menu = useMenu();
  if (!actions.onEdit && !actions.onClose) return null;
  const pick = (run: () => void) => () => {
    menu.close();
    run();
  };
  return (
    <div ref={menu.box} className="relative">
      <Button
        size="icon"
        variant="ghost"
        className={ICON_BUTTON}
        aria-expanded={menu.open}
        aria-label="Más: Editar, Cerrar a Jarvis"
        title="Más"
        onClick={() => menu.setOpen((v) => !v)}
      >
        <Icon name="more_horiz" />
      </Button>
      <Dropdown isOpen={menu.open} className="w-[180px]">
        {actions.onEdit && (
          <button
            type="button"
            className={MENU_ITEM}
            onClick={pick(() => actions.onEdit?.(jarvis.id))}
          >
            Editar
          </button>
        )}
        {actions.onClose && (
          <button
            type="button"
            className={MENU_ITEM}
            onClick={pick(() => actions.onClose?.(jarvis.id))}
          >
            Cerrar a Jarvis
          </button>
        )}
      </Dropdown>
    </div>
  );
}

/** «1 te toca»: what waits on him, in «Hilos». */
function TocaCount({ count, onShow }: { count: number; onShow?: () => void }) {
  const text = tocaCountText(count);
  const look = 'flex items-center gap-4 text-xs text-status-permission-text';
  if (!onShow) {
    return (
      <span className={look}>
        <Icon name="person" />
        {text}
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={onShow}
      title="Verlos en Hilos"
      className={`${look} border-0 bg-transparent rounded-md px-6 py-4 cursor-pointer hover:bg-status-permission-bg outline-none focus-visible:ring-2 focus-visible:ring-accent/40`}
    >
      <Icon name="person" />
      {text}
    </button>
  );
}

/**
 * The bar over Jarvis's chat (design «Lectura», 2026-12-09): what it shows
 * (Todo / Sólo mensajes) and how many «Te toca» wait on you on the left; its
 * voice, its terminal, the text size and «Más» as icons on the right.
 */
export function JarvisBar({
  jarvis,
  actions,
  mute,
  waiting,
  onShowAsks,
  extra,
}: {
  jarvis: AgentView;
  actions: AgentActions;
  /** Silence it / let it talk (absent: it does not speak). */
  mute?: ReactNode;
  /** How many «Te toca» wait on him now. */
  waiting: number;
  onShowAsks?: () => void;
  /** The host's own icons, first on the right. */
  extra?: ReactNode;
}) {
  return (
    <div className="shrink-0 flex flex-wrap items-center gap-x-8 gap-y-4 px-10 py-6 border-b border-border">
      <FilterToggle />
      {waiting > 0 && <TocaCount count={waiting} onShow={onShowAsks} />}
      <span className="flex-1" />
      <div className="flex items-center gap-2">
        {extra}
        {mute}
        {actions.onOpenTerminal && (
          <Button
            size="icon"
            variant="ghost"
            className={ICON_BUTTON}
            aria-label="Ver su terminal"
            title="Ver su terminal"
            onClick={() => actions.onOpenTerminal?.(jarvis.id)}
          >
            <Icon name="terminal" />
          </Button>
        )}
        <FontMenu />
        <MoreMenu jarvis={jarvis} actions={actions} />
      </div>
    </div>
  );
}
