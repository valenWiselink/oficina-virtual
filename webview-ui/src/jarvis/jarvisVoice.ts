import { useSyncExternalStore } from 'react';

import type { JarvisVoiceStatus } from '../../../core/src/messages.js';
import { onStorageChange } from '../storageSync.js';
import { transport } from '../transport/index.js';
import {
  arrived,
  emptyQueue,
  expiresAt,
  failed,
  finished,
  inLine,
  nextUp,
  queued,
  type SpeechQueue,
  type Utterance,
} from './speechQueue.js';

/**
 * Jarvis's mouth, in the office: its voice settings as the office has them,
 * whether you silenced it here, and what it is saying right now. The audio is
 * made by the office (server/src/voice/) and played in this window, one
 * answer after the other (speechQueue.ts).
 */

export interface JarvisVoiceState {
  /** As the office has it set (Ajustes); undefined until it answers. */
  status?: JarvisVoiceStatus;
  /** Silenced in this window (its panel's speaker button). */
  muted: boolean;
  /** Quiet for a while (a meeting under way): «muted» stays as you set it. */
  hushed?: boolean;
  /** How fast it speaks in this window (the player's rate, same pitch). */
  speed: number;
  /** What it is saying now, for the subtitles. */
  speaking?: { key: string; text: string };
  /** Why the last attempt said nothing (shown in Ajustes). */
  error?: string;
}

const MUTED_KEY = 'oficina.jarvis.mudo';
const SPEED_KEY = 'oficina.jarvis.velocidad';

/** Faster than the engines speak (asked 2026-10-22: «habla muy lento»). */
export const DEFAULT_SPEED = 1.2;
export const SPEEDS = [1, 1.1, 1.2, 1.35, 1.5] as const;

function readSpeed(): number {
  try {
    const saved = Number(localStorage.getItem(SPEED_KEY));
    return saved >= 0.5 && saved <= 2 ? saved : DEFAULT_SPEED;
  } catch {
    return DEFAULT_SPEED;
  }
}

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTED_KEY) === 'si';
  } catch {
    return false;
  }
}

let state: JarvisVoiceState = { muted: readMuted(), speed: readSpeed() };
const listeners = new Set<() => void>();
let audio: HTMLAudioElement | undefined;
let line: SpeechQueue = emptyQueue();
let expiry: ReturnType<typeof setTimeout> | undefined;
let seq = 0;

function set(change: Partial<JarvisVoiceState>): void {
  state = { ...state, ...change };
  for (const l of listeners) l();
}

/**
 * The office's other window (the desktop app's compact chat, or the big one):
 * only the window that asked plays the audio, so «Callar» (Esc, talking to
 * him) is said to every window, and the one that plays says what it is
 * saying (his ring turns in both).
 */
type VoiceNews = { type: 'callar' } | { type: 'hablando'; speaking?: JarvisVoiceState['speaking'] };
const otherWindows =
  typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel('oficina.jarvis.voz');
otherWindows?.addEventListener('message', (e: MessageEvent<VoiceNews>) => {
  if (e.data?.type === 'callar') quietHere();
  else if (e.data?.type === 'hablando' && !audio) set({ speaking: e.data.speaking });
});

function setSpeaking(speaking: JarvisVoiceState['speaking']): void {
  set({ speaking });
  otherWindows?.postMessage({ type: 'hablando', speaking } satisfies VoiceNews);
}

// Silenced or sped up in the other window.
onStorageChange(MUTED_KEY, () => {
  const muted = readMuted();
  if (muted === state.muted) return;
  if (muted) quietHere();
  set({ muted });
});
onStorageChange(SPEED_KEY, () => {
  const speed = readSpeed();
  if (audio) paced(audio, speed);
  set({ speed });
});

transport.onMessage((msg) => {
  if (msg.type === 'jarvisVoiceStatus') {
    set({ status: msg, error: msg.error });
  } else if (msg.type === 'jarvisVoice') {
    line = arrived(line, msg.key, `data:${msg.mime};base64,${msg.audio}`, msg.text);
    next();
  } else if (msg.type === 'jarvisVoiceFailed') {
    if (!inLine(line, msg.key)) return;
    line = failed(line, msg.key);
    set({ error: msg.reason });
    next();
  }
});

/** Say what comes next in line, if its turn came; true when it started. */
function next(): boolean {
  clearTimeout(expiry);
  const { queue, play: u } = nextUp(line, Date.now());
  line = queue;
  if (u) play(u);
  // The first in line may never get its audio: let it go when it is too old.
  const until = expiresAt(line);
  if (until !== undefined) expiry = setTimeout(next, Math.max(0, until - Date.now()) + 50);
  return !!u;
}

/** Faster or slower without changing the voice's pitch (works for any engine). */
function paced(a: HTMLAudioElement, speed: number): void {
  a.preservesPitch = true;
  a.defaultPlaybackRate = speed;
  a.playbackRate = speed;
}

function play(u: Utterance): void {
  const a = new Audio(u.src);
  paced(a, state.speed);
  audio = a;
  set({ error: undefined });
  setSpeaking({ key: u.key, text: u.text ?? '' });
  const done = () => {
    if (audio !== a) return;
    audio = undefined;
    line = finished(line, u.key);
    // Straight into the next one, without the subtitles blinking in between.
    if (!next()) setSpeaking(undefined);
  };
  a.onended = done;
  a.onerror = done;
  void a.play().catch(() => {
    done();
    set({
      error: 'La ventana no dejó reproducir el audio: hacé un clic en la oficina y probá de nuevo.',
    });
  });
}

function ask(key: string, what: { id: number } | { text: string }): void {
  line = queued(line, { key, at: Date.now() });
  transport.send({ type: 'jarvisSay', key, ...what });
}

/** It speaks if a voice is set and you did not silence it here. */
export function voiceOn(s: JarvisVoiceState = state): boolean {
  return !!s.status && s.status.engine !== 'off' && !s.muted && !s.hushed;
}

/** Say Jarvis's latest answer (agent `id`), after what it is saying now. */
export function sayLatest(id: number): void {
  if (!voiceOn()) return;
  ask(`respuesta-${id}-${++seq}`, { id });
}

/** Say a test phrase (Ajustes → Probar) right away, muted or not. */
export function sayTest(text: string): void {
  stopJarvis();
  ask(`prueba-${++seq}`, { text });
}

/** Quiet now: what it was saying stops and nothing in line is said (Esc,
 *  «Callar», talking to it), in this window and the office's other one. */
export function stopJarvis(): void {
  quietHere();
  otherWindows?.postMessage({ type: 'callar' } satisfies VoiceNews);
}

function quietHere(): void {
  line = emptyQueue();
  clearTimeout(expiry);
  const playing = !!audio;
  if (audio) {
    const a = audio;
    audio = undefined;
    a.pause();
  }
  if (playing) setSpeaking(undefined);
  else if (state.speaking) set({ speaking: undefined });
}

export function setJarvisMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTED_KEY, muted ? 'si' : 'no');
  } catch {
    // Not kept: it applies to this window until it reloads.
  }
  if (muted) quietHere();
  set({ muted });
}

/** How fast it speaks from now on, also what it is saying now. */
export function setJarvisSpeed(speed: number): void {
  try {
    localStorage.setItem(SPEED_KEY, String(speed));
  } catch {
    // Not kept: it applies to this window until it reloads.
  }
  if (audio) paced(audio, speed);
  set({ speed });
}

/** Ask the office for its voice settings (once per window). */
let asked = false;
export function requestJarvisVoice(): void {
  if (asked) return;
  asked = true;
  transport.send({ type: 'requestJarvisVoice' });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useJarvisVoice(): JarvisVoiceState {
  return useSyncExternalStore(subscribe, () => state);
}
