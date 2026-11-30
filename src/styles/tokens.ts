// The colours of the Deep Aegean design (frontend-design-direction.md section 2). tokens.css holds the same hex values for
// the style sheet; tests/unit/theme.test.ts checks that the two files agree and that every pair meets its contrast target.
export const PALETTE = {
  nightNavy: '#0B1B33',
  deepWater: '#0F3156',
  seaBlue: '#1F5F8B',
  fleeceGold: '#E6B530',
  seaFoam: '#EEF2EC',
  // A pale warm stone: the sea cells are mid blue, so a darker slate would be only 2.0:1 against them.
  rockStone: '#C9C3B2',
  mist: '#A9BCCB',
  stormSignal: '#F07A6A',
};

const HEX_RADIX = 16;
// "#RRGGBB": a "#", then two hex digits for each of red, green and blue.
const HASH_LENGTH = 1;
const DIGITS_PER_CHANNEL = 2;
const RED_POSITION = 0;
const GREEN_POSITION = 1;
const BLUE_POSITION = 2;
const MAX_CHANNEL = 255;
// WCAG 2.x relative luminance: the sRGB curve (threshold, divisor, offset, exponent) and the channel weights.
const LINEAR_THRESHOLD = 0.03928;
const LINEAR_DIVISOR = 12.92;
const CURVE_OFFSET = 0.055;
const CURVE_DIVISOR = 1.055;
const CURVE_EXPONENT = 2.4;
const RED_WEIGHT = 0.2126;
const GREEN_WEIGHT = 0.7152;
const BLUE_WEIGHT = 0.0722;
// WCAG adds this to both luminances so that black on black is 1, not a division by zero.
const FLARE = 0.05;

/** One colour channel (0 to 255) after the sRGB curve is undone. */
function linearChannel(value: number): number {
  const fraction = value / MAX_CHANNEL;
  if (fraction <= LINEAR_THRESHOLD) {
    return fraction / LINEAR_DIVISOR;
  }
  return Math.pow((fraction + CURVE_OFFSET) / CURVE_DIVISOR, CURVE_EXPONENT);
}

/** One channel (0 to 255) of a "#RRGGBB" colour. */
function channelOf(hex: string, position: number): number {
  const start = HASH_LENGTH + position * DIGITS_PER_CHANNEL;
  return parseInt(hex.slice(start, start + DIGITS_PER_CHANNEL), HEX_RADIX);
}

/** How bright a "#RRGGBB" colour looks, from 0 (black) to 1 (white). */
function luminance(hex: string): number {
  const red = linearChannel(channelOf(hex, RED_POSITION));
  const green = linearChannel(channelOf(hex, GREEN_POSITION));
  const blue = linearChannel(channelOf(hex, BLUE_POSITION));
  return RED_WEIGHT * red + GREEN_WEIGHT * green + BLUE_WEIGHT * blue;
}

/** The WCAG contrast ratio of two "#RRGGBB" colours: 1 (same) to 21 (black on white). Order does not matter. */
export function contrastRatio(firstHex: string, secondHex: string): number {
  const first = luminance(firstHex);
  const second = luminance(secondHex);
  const lighter = Math.max(first, second);
  const darker = Math.min(first, second);
  return (lighter + FLARE) / (darker + FLARE);
}
