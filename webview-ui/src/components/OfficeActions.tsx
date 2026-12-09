import { useEffect, useRef, useState } from 'react';

import type { Directory } from '../hooks/useExtensionMessages.js';
import { UsageLimitsMeter } from '../limits/UsageLimitsMeter.js';
import { isBrowserRuntime } from '../runtime.js';
import { LaunchDrawer } from './LaunchDrawer.js';
import { Button } from './ui/Button.js';

interface OfficeActionsProps {
  isSettingsOpen: boolean;
  onToggleSettings: () => void;
  /** Ctrl K: every other command. */
  onOpenPalette: () => void;
  directories: Directory[];
  /** Drawer's pinned `+ Directory` row — opens the Directory modal empty. */
  onAddDirectory: () => void;
  /** Pencil on a user-defined row — opens the modal pre-filled. */
  onEditDirectory: (directory: Directory) => void;
  /** Standalone: server has a working PTY, so agents can be launched here. */
  terminalAvailable: boolean;
  /** Why the terminal is off (shown on the disabled button's tooltip). */
  terminalUnavailableReason: string | null;
  /** Launch into a Directory (the office asks name and colour first). */
  onLaunch: (directory: Directory) => void;
  /** Bumped to open the launch drawer from elsewhere (Ctrl+K "Nuevo agente"). */
  launchSignal?: number;
}

/**
 * The header's right side (it replaced the bottom toolbar, 2026-12-08): the
 * plan's usage, «+ Agente» with its folders, Ctrl K and Ajustes. Historial
 * and Artifacts are tabs of the threads panel.
 */
export function OfficeActions({
  isSettingsOpen,
  onToggleSettings,
  onOpenPalette,
  directories,
  onAddDirectory,
  onEditDirectory,
  terminalAvailable,
  terminalUnavailableReason,
  onLaunch,
  launchSignal = 0,
}: OfficeActionsProps) {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [lastSignal, setLastSignal] = useState(launchSignal);
  // Adjusting state on a prop change during render (React's documented way).
  if (launchSignal !== lastSignal) {
    setLastSignal(launchSignal);
    setIsDrawerOpen(true);
  }
  const launchRef = useRef<HTMLDivElement>(null);

  // Close the launch drawer on outside press (the dropdown convention here).
  useEffect(() => {
    if (!isDrawerOpen) return;
    const handlePress = (e: PointerEvent) => {
      if (launchRef.current && !launchRef.current.contains(e.target as Node)) {
        setIsDrawerOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePress);
    return () => document.removeEventListener('pointerdown', handlePress);
  }, [isDrawerOpen]);

  // Standalone can launch agents whenever the server has a working PTY. When it
  // doesn't, the button stays, disabled, with the reason: a missing button
  // reads as a bug.
  const canLaunch = !isBrowserRuntime || terminalAvailable;
  const showUnavailable = isBrowserRuntime && !terminalAvailable;

  return (
    <div className="flex items-center gap-6 shrink-0">
      <span className="hidden @min-[1024px]:flex">
        <UsageLimitsMeter />
      </span>
      <Button
        variant="ghost"
        onClick={onOpenPalette}
        title="Todo lo demás (Ctrl K)"
        className="hidden @min-[760px]:flex items-center gap-4"
      >
        <kbd className="font-mono text-2xs text-text-2">Ctrl K</kbd>
      </Button>
      <Button
        variant={isSettingsOpen ? 'active' : 'ghost'}
        className="flex items-center gap-4"
        onClick={onToggleSettings}
        data-tour="ajustes"
        title="Ajustes"
        aria-label="Ajustes"
      >
        <Icon name="settings" />
        <span className="hidden @min-[760px]:inline">Ajustes</span>
      </Button>
      {showUnavailable && (
        <Button
          variant="disabled"
          disabled
          title={terminalUnavailableReason ?? 'La terminal no está disponible en este servidor.'}
        >
          + Agente
        </Button>
      )}
      {canLaunch && (
        <div
          ref={launchRef}
          className="relative"
          data-tour="agente"
          // Hover opens the folders without committing to a launch: only a pointer
          // that really moved, not one the layout slid under it (closing the
          // terminal leaves it right here).
          onPointerMove={(e) => {
            if (!isDrawerOpen && (e.movementX !== 0 || e.movementY !== 0)) setIsDrawerOpen(true);
          }}
          onMouseLeave={() => setIsDrawerOpen(false)}
        >
          <Button
            variant="accent"
            onClick={() => setIsDrawerOpen(true)}
            aria-label="Nuevo agente"
            className={`flex items-center gap-4 ${isDrawerOpen ? 'bg-accent-solid-hover!' : ''}`}
          >
            <Icon name="add" />
            <span className="hidden @min-[520px]:inline">Agente</span>
          </Button>
          <LaunchDrawer
            isOpen={isDrawerOpen}
            directories={directories}
            onSelect={(directory) => {
              setIsDrawerOpen(false);
              onLaunch(directory);
            }}
            onAddDirectory={() => {
              setIsDrawerOpen(false);
              onAddDirectory();
            }}
            onEditDirectory={(directory) => {
              setIsDrawerOpen(false);
              onEditDirectory(directory);
            }}
          />
        </div>
      )}
    </div>
  );
}

function Icon({ name }: { name: string }) {
  return (
    <span className="material-symbols-sharp text-base" aria-hidden="true">
      {name}
    </span>
  );
}
