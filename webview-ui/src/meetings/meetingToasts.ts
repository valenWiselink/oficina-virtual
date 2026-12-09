import { useEffect } from 'react';

import type { Meeting } from '../../../core/src/messages.js';
import { meetingToast } from './meetingsView.js';

/** Toasts already sent this session (one per moment of each meeting). */
const toasted = new Set<string>();

/**
 * Windows' notice at 5 minutes and at the start, only with the office out of
 * view: there the meeting above «Te necesita» cannot be seen. Silent, whatever
 * the sound settings: nobody asked for a noise.
 */
function toastDue(meetings: readonly Meeting[], now: number): void {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  if (document.visibilityState === 'visible' && document.hasFocus()) return;
  for (const meeting of meetings) {
    const toast = meetingToast(meeting, now);
    if (!toast || toasted.has(toast.key)) continue;
    toasted.add(toast.key);
    try {
      const notice = new Notification(toast.title, {
        body: toast.body,
        tag: `oficina-reunion-${toast.key}`,
        silent: true,
      });
      notice.onclick = () => {
        window.focus();
        notice.close();
      };
    } catch {
      /* a blocked or unsupported toast must never break the office */
    }
  }
}

export function useMeetingToasts(meetings: readonly Meeting[], now: number): void {
  useEffect(() => toastDue(meetings, now), [meetings, now]);
}
