import type { Meeting } from '../../../core/src/messages.js';
import { useNow } from '../hooks/useNow.js';
import { useUpcomingMeetings } from '../meetings/meetingsStore.js';
import { usePendingAsks } from '../pendingAsks/pendingAsksStore.js';
import { waitingNow } from './teTocaRules.js';

const NO_MEETINGS: Meeting[] = [];

/** What waits on Valentín now, as «Hilos» lists it (teTocaRules). */
export function useWaitingAsks() {
  const list = usePendingAsks();
  const now = useNow();
  const meetingsMsg = useUpcomingMeetings();
  const meetings = meetingsMsg?.connected ? meetingsMsg.meetings : NO_MEETINGS;
  return waitingNow(list?.open ?? [], now, meetings);
}
