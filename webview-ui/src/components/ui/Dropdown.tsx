import type { ReactNode } from 'react';
import { useLayoutEffect, useRef, useState } from 'react';

import { DROPDOWN_VIEWPORT_MARGIN_PX } from '../../constants.js';

interface DropdownProps {
  isOpen: boolean;
  children: ReactNode;
  className?: string;
  /**
   * Cap the panel's height at the room between its anchor and the bottom of
   * the viewport. The panel opens downward from the header and the app hides
   * overflow, so content taller than that room would otherwise be cut off. The
   * panel becomes a flex column: give the child that should scroll
   * `min-h-0 overflow-y-auto` and pin the rest with `shrink-0`.
   */
  fitViewport?: boolean;
}

export function Dropdown({ isOpen, children, className = '', fitViewport = false }: DropdownProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [maxHeight, setMaxHeight] = useState<number | undefined>(undefined);

  // Measured rather than expressed in CSS: only the anchor's live position
  // (and a software keyboard) says how much room is left below it. The
  // panel's top edge is pinned to the anchor, whatever height it has.
  useLayoutEffect(() => {
    if (!isOpen || !fitViewport) return;
    const measure = () => {
      const panel = panelRef.current;
      if (!panel) return;
      const bottom = window.visualViewport?.height ?? window.innerHeight;
      const room = bottom - panel.getBoundingClientRect().top - DROPDOWN_VIEWPORT_MARGIN_PX;
      setMaxHeight(Math.max(0, Math.floor(room)));
    };
    measure();
    window.addEventListener('resize', measure);
    window.visualViewport?.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('resize', measure);
      window.visualViewport?.removeEventListener('resize', measure);
    };
  }, [isOpen, fitViewport]);

  if (!isOpen) return null;

  return (
    <div className="absolute top-full right-0 pt-8 z-30">
      <div
        ref={panelRef}
        style={fitViewport ? { maxHeight } : undefined}
        className={`bg-bg border border-border rounded-xl shadow-soft p-4 ${
          fitViewport ? 'flex flex-col' : ''
        } ${className}`}
      >
        {children}
      </div>
    </div>
  );
}

interface DropdownItemProps {
  onClick: () => void;
  children: ReactNode;
  className?: string;
}

export function DropdownItem({ onClick, children, className = '' }: DropdownItemProps) {
  return (
    <button
      onClick={onClick}
      className={`block w-full text-left py-6 px-10 bg-transparent border-none rounded-lg cursor-pointer whitespace-nowrap hover:bg-btn-bg ${className}`}
    >
      {children}
    </button>
  );
}
