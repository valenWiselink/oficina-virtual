import { agentColor } from '../views/agentColor.js';

/** An agent's colour as a round swatch: where its pixel Clawd used to be
 *  (the launch colour picker, the welcome, the day's story). */
export function AgentSwatch({
  palette,
  hueShift = 0,
  size = 24,
}: {
  palette: number;
  hueShift?: number;
  /** Side in CSS px. */
  size?: number;
}) {
  return (
    <span
      aria-hidden="true"
      className="inline-block shrink-0 rounded-full ring-1 ring-border"
      style={{ width: size, height: size, background: agentColor(palette, hueShift) }}
    />
  );
}
