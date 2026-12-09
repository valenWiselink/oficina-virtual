import type { JarvisMood } from './jarvisRules.js';

/** Jarvis's only body: a ring in its own colour (white on its bubble). The
 *  dashed arc turns while it works; grey when it is not in the office.
 *  Decorative (its bubble and panel say it). */
export function JarvisRing({
  mood,
  size = 34,
  onColor = false,
}: {
  mood: JarvisMood;
  size?: number;
  /** Drawn on Jarvis's colour (its bubble): white. */
  onColor?: boolean;
}) {
  const tone = onColor ? 'text-white' : mood === 'away' ? 'text-border-strong' : 'text-jarvis';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 34 34"
      aria-hidden="true"
      className={`shrink-0 ${tone}`}
    >
      <circle
        cx="17"
        cy="17"
        r="15"
        fill="none"
        stroke="currentColor"
        strokeWidth={mood === 'needs' ? 2.5 : 1.5}
        opacity={mood === 'needs' ? 0.6 : 0.35}
      />
      <g className={mood === 'busy' ? 'jarvis-turn' : undefined}>
        <circle
          cx="17"
          cy="17"
          r="10"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeDasharray="40 12"
          strokeLinecap="round"
        />
      </g>
      <circle cx="17" cy="17" r="3.5" fill="currentColor" />
    </svg>
  );
}
