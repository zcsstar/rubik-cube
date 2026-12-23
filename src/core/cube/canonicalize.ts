import CubeJS from 'cubejs';
import type { FaceLetter } from './colors';
import { URFDLB } from './ICube';

/**
 * The 24 whole-cube orientations expressed as cubejs move strings. Each is a
 * combination of "bring face X to the top" and "rotate around U axis k times".
 * Empty string = identity. Tried in turn until centres line up canonically.
 */
const ROTATION_CANDIDATES: readonly string[] = (() => {
  // Move that brings each canonical face to the U position.
  const TO_U: readonly string[] = ['', "x'", 'x2', 'x', "z'", 'z'];
  const Y_ROT: readonly string[] = ['', 'y', 'y2', "y'"];
  const out: string[] = [];
  for (const a of TO_U) {
    for (const b of Y_ROT) {
      out.push([a, b].filter(Boolean).join(' '));
    }
  }
  return out;
})();

const CENTER_INDICES: readonly number[] = URFDLB.map((_, i) => i * 9 + 4);

function centersAreCanonical(s: string): boolean {
  for (let i = 0; i < URFDLB.length; i++) {
    if (s[CENTER_INDICES[i]!] !== URFDLB[i]) return false;
  }
  return true;
}

/** Which way each colour's centre points when the cube is held white up, green front. */
const DIRECTION: Record<FaceLetter, readonly [number, number, number]> = {
  U: [0, 1, 0],
  R: [1, 0, 0],
  F: [0, 0, 1],
  D: [0, -1, 0],
  L: [-1, 0, 0],
  B: [0, 0, -1],
};

/**
 * Whether the six centre stickers of `facelets` are placed as on a real cube
 * held in one of its 24 orientations: opposite centres are opposite colours
 * (white/yellow, green/blue, orange/red), and the order around a corner is the
 * right one. Swapping just the red and orange centres keeps the pairs but
 * gives a mirror image, which no real cube shows.
 */
export function hasValidCenterArrangement(facelets: string): boolean {
  const at = CENTER_INDICES.map((i) => DIRECTION[facelets[i] as FaceLetter]);
  if (at.some((v) => v === undefined)) return false;
  const [u, r, f, d, l, b] = at as [Vec, Vec, Vec, Vec, Vec, Vec];
  const opposite = (v: Vec, w: Vec) => v.every((x, i) => x === -w[i]! || (x === 0 && w[i] === 0));
  // Right × Up = Front for every way of holding the cube, and never for a mirror image.
  const cross = [
    r[1] * u[2] - r[2] * u[1],
    r[2] * u[0] - r[0] * u[2],
    r[0] * u[1] - r[1] * u[0],
  ];
  return opposite(u, d) && opposite(r, l) && opposite(f, b) && cross.every((x, i) => x === f[i]);
}
type Vec = readonly [number, number, number];

/**
 * Re-orient a 3x3 facelet string so that its centres match the canonical
 * URFDLB positions (U=white at top, R=red on right, etc.). The user can paint
 * a cube in any of the 24 valid orientations — this rotates that input into
 * the form the solver expects.
 *
 * Returns null if no whole-cube rotation produces canonical centres (i.e. the
 * input has a physically-impossible centre arrangement).
 *
 * Only for cubes whose corners and edges are all real pieces (see
 * validateFacelets): cubejs replaces any it can't read with solved ones.
 */
export function canonicalize3x3(facelets: string): string | null {
  if (facelets.length !== 54) return null;
  if (!hasValidCenterArrangement(facelets)) return null;
  for (const moves of ROTATION_CANDIDATES) {
    const c = CubeJS.fromString(facelets);
    if (moves) c.move(moves);
    const out = c.asString();
    if (centersAreCanonical(out)) return out;
  }
  return null;
}
