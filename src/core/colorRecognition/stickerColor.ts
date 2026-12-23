import type { FaceLetter } from '../cube/colors';
import { URFDLB } from '../cube/ICube';

/**
 * Telling sticker colours apart in a phone photo.
 *
 * Brightness says little: the same red reads (218, 56, 41) by a window and
 * (106, 26, 19) in shade, and that dark red sits closer to a dark orange than
 * to the bright red in RGB. Hue and saturation hold still, so colours are
 * compared by those alone. Reflections add white, which lowers saturation but
 * leaves the hue where it was, so hue counts for more.
 */

export interface RGB {
  r: number;
  g: number;
  b: number;
}

/** What is left of a colour once brightness is taken out. */
export interface Tint {
  /** Radians, 0 = red. Means nothing for greys. */
  hue: number;
  /** 0 (grey, white) to 1. */
  sat: number;
}

export function tintOf({ r, g, b }: RGB): Tint {
  const max = Math.max(r, g, b);
  const delta = max - Math.min(r, g, b);
  if (delta === 0) return { hue: 0, sat: 0 };
  let sixth: number;
  if (max === r) sixth = (g - b) / delta;
  else if (max === g) sixth = 2 + (b - r) / delta;
  else sixth = 4 + (r - g) / delta;
  return { hue: (sixth * Math.PI) / 3, sat: delta / max };
}

/** Usual spread among stickers of one colour: saturation, and hue as arc length (radius = saturation). */
const SAT_SPREAD = 0.12;
const HUE_SPREAD = 0.035;

/** Signed difference between two hues, in (-π, π]. */
function hueDifference(a: number, b: number): number {
  const d = (a - b) % (2 * Math.PI);
  return d > Math.PI ? d - 2 * Math.PI : d <= -Math.PI ? d + 2 * Math.PI : d;
}

/**
 * How unlike two tints are: the squared distance in units of the usual spread
 * among stickers of one colour, so about 1 for two stickers of the same colour
 * and above 10 for red against orange, the closest pair.
 */
export function tintDistance(a: Tint, b: Tint): number {
  const ds = (a.sat - b.sat) / SAT_SPREAD;
  const dh = (hueDifference(a.hue, b.hue) * Math.min(a.sat, b.sat)) / HUE_SPREAD;
  return ds * ds + dh * dh;
}

const degrees = (hue: number, sat: number): Tint => ({ hue: (hue * Math.PI) / 180, sat });

/**
 * The six colours as phone cameras see them indoors, from photos of a real
 * cube on an iPhone and an iPad. (The WCA hex values would put the line between
 * red and orange at 13°, and a real orange sticker can read 12°.)
 */
export const CAMERA_TINTS: Readonly<Record<FaceLetter, Tint>> = {
  U: degrees(0, 0.06),
  R: degrees(4, 0.79),
  F: degrees(125, 0.62),
  D: degrees(53, 0.82),
  L: degrees(15, 0.86),
  B: degrees(212, 0.85),
};

/** The colour closest to a sticker, judged on its own. */
export function nearestColor(
  rgb: RGB,
  tints: Readonly<Record<FaceLetter, Tint>> = CAMERA_TINTS,
): FaceLetter {
  const tint = tintOf(rgb);
  let best: FaceLetter = 'U';
  for (const letter of URFDLB) {
    if (tintDistance(tint, tints[letter]) < tintDistance(tint, tints[best])) best = letter;
  }
  return best;
}

/** The typical tint of a group of stickers: medians, so a stray one doesn't pull it. */
export function typicalTint(tints: readonly Tint[]): Tint {
  let x = 0;
  let y = 0;
  for (const t of tints) {
    x += t.sat * Math.cos(t.hue);
    y += t.sat * Math.sin(t.hue);
  }
  const mean = Math.atan2(y, x);
  return {
    hue: mean + median(tints.map((t) => hueDifference(t.hue, mean))),
    sat: median(tints.map((t) => t.sat)),
  };
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/**
 * The colour of one sticker in a square RGBA image: the median of each channel
 * over a window around (cx, cy). A median ignores what covers less than half
 * the window — the black edge of a cube held off-centre, a reflection, part of
 * a logo — where an average would mix it in.
 */
export function sampleSticker(
  data: Uint8ClampedArray,
  width: number,
  cx: number,
  cy: number,
  radius: number,
): RGB {
  const x0 = Math.max(0, Math.round(cx - radius));
  const x1 = Math.min(width - 1, Math.round(cx + radius));
  const y0 = Math.max(0, Math.round(cy - radius));
  const y1 = Math.min(data.length / 4 / width - 1, Math.round(cy + radius));
  const channels: [number[], number[], number[]] = [[], [], []];
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = (y * width + x) * 4;
      channels[0].push(data[i]!);
      channels[1].push(data[i + 1]!);
      channels[2].push(data[i + 2]!);
    }
  }
  if (channels[0].length === 0) return { r: 0, g: 0, b: 0 };
  return { r: median(channels[0]), g: median(channels[1]), b: median(channels[2]) };
}
