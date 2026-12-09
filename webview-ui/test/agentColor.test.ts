import { describe, expect, it } from 'vitest';

import { CLAWD_BODY_COLORS } from '../src/constants.js';
import { agentColor, rotateHue } from '../src/views/agentColor.js';

describe('agentColor', () => {
  it('is the palette colour with no hue shift', () => {
    expect(agentColor(4)).toBe(CLAWD_BODY_COLORS[4]);
    expect(agentColor(4 + CLAWD_BODY_COLORS.length)).toBe(CLAWD_BODY_COLORS[4]);
  });

  it('tells two agents of the same palette apart by their hue shift', () => {
    expect(agentColor(4, 90)).not.toBe(agentColor(4, 0));
  });

  it('turns the hue and comes back after a full turn', () => {
    const red = 'ff' + '0000';
    const green = '00' + 'ff00';
    expect(rotateHue('#' + red, 120)).toBe('#' + green);
    expect(rotateHue(CLAWD_BODY_COLORS[2], 360)).toBe(CLAWD_BODY_COLORS[2].toLowerCase());
  });
});
