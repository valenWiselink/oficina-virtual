import { type ComponentProps, useCallback, useEffect, useRef, useState } from 'react';

import type { Directory } from '../hooks/useExtensionMessages.js';
import { markWelcomeDone, welcomeDone } from './onboardingStore.js';
import { Tour } from './Tour.js';
import { Welcome } from './Welcome.js';

/** Agents and folders arrive just after the first state: wait this long before
 *  deciding that the office is empty. */
const SETTLE_MS = 1200;
/** Once the first agent's terminal is up, let it draw before the tour starts. */
const TOUR_DELAY_MS = 900;
/** Start the tour anyway if the terminal never shows (claude failed to start). */
const TOUR_FALLBACK_MS = 8000;

interface OnboardingOptions {
  /** The office can host agents here and is fully loaded. */
  ready: boolean;
  agents: number[];
  directories: Directory[];
  terminalAgentIds: number[];
  welcome: Omit<ComponentProps<typeof Welcome>, 'onLaunched' | 'onSkip'>;
}

/**
 * First run: the welcome for an office with no agents and no folders, then
 * the guided tour once the first agent's terminal is up. The tour can be
 * asked for again (Ajustes → Ayuda).
 */
export function useOnboarding(options: OnboardingOptions) {
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const [tourPending, setTourPending] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const decided = useRef(false);
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });

  const { ready } = options;
  useEffect(() => {
    if (!ready || decided.current) return;
    if (welcomeDone()) {
      decided.current = true;
      return;
    }
    const timer = setTimeout(() => {
      decided.current = true;
      const { agents, directories } = latest.current;
      if (agents.length === 0 && !directories.some((d) => d.source === 'user')) {
        // A brand-new office.
        setWelcomeOpen(true);
      } else {
        // Someone already using the office: no welcome, now or later.
        markWelcomeDone();
      }
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [ready]);

  const hasTerminal = options.terminalAgentIds.length > 0;
  useEffect(() => {
    if (!tourPending) return;
    const timer = setTimeout(
      () => {
        setTourPending(false);
        setTourOpen(true);
      },
      hasTerminal ? TOUR_DELAY_MS : TOUR_FALLBACK_MS,
    );
    return () => clearTimeout(timer);
  }, [tourPending, hasTerminal]);

  const closeTour = useCallback(() => setTourOpen(false), []);
  const showTour = useCallback(() => setTourOpen(true), []);

  const element = (
    <>
      {welcomeOpen && (
        <Welcome
          {...options.welcome}
          onLaunched={() => {
            setWelcomeOpen(false);
            setTourPending(true);
          }}
          onSkip={() => setWelcomeOpen(false)}
        />
      )}
      {tourOpen && <Tour onClose={closeTour} />}
    </>
  );

  return { element, showTour };
}
