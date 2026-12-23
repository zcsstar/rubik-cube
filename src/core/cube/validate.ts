import type { CubeSize } from './ICube';
import { stickersPerFace, totalStickers, URFDLB } from './ICube';
import type { FaceLetter } from './colors';
import { canonicalize3x3, hasValidCenterArrangement } from './canonicalize';
import {
  CORNER_INDEXES,
  EDGE_INDEXES,
  reachabilityProblem,
  readPieces,
  type PlacedPiece,
  type ReachabilityProblem,
} from './pieces';

export interface ValidationError {
  code:
    | 'wrong_length'
    | 'unknown_char'
    | 'bad_count'
    | 'bad_centers'
    | 'impossible_pieces'
    | 'duplicate_pieces'
    | ReachabilityProblem;
  /** Translation key, e.g. 'validate.wrongLength'. */
  key: string;
  /** Substitution params for placeholders in the translation. */
  params?: Record<string, string | number>;
  /** The colours a bad_count is about, with how many there are; the UI adds them as {list}. */
  counts?: { color: FaceLetter; got: number }[];
  /** Facelet indexes to point out on the net, when it is known which ones. */
  stickers?: number[];
  /** English fallback message; useful for tests / debug. */
  message: string;
}

/**
 * Everything that has to be true of a 2×2 / 3×3 before a solver sees it: the
 * colours add up, every corner and edge is a piece that exists and is there
 * once, and turning alone can solve it. An empty list means the cube can be
 * solved. The solvers rely on this: on a cube that can't be solved the 3×3
 * search never ends, and cubejs quietly swaps pieces it can't read for solved
 * ones, so the problem has to be caught (and shown) on the painted stickers.
 *
 * A 3×3 may be held in any of the 24 orientations. A 4×4 only gets the colour
 * counts, as nothing solves one yet.
 */
export function validateFacelets(size: CubeSize, facelets: string): ValidationError[] {
  const errors: ValidationError[] = [];
  const expected = totalStickers(size);
  if (facelets.length !== expected) {
    errors.push({
      code: 'wrong_length',
      key: 'validate.wrongLength',
      params: { expected, got: facelets.length },
      message: `Expected ${expected} stickers, got ${facelets.length}.`,
    });
    return errors;
  }

  const unknown = [...facelets].find((ch) => !URFDLB.includes(ch as FaceLetter));
  if (unknown !== undefined) {
    errors.push({
      code: 'unknown_char',
      key: 'validate.unknownChar',
      params: { ch: unknown },
      message: `Unknown sticker color "${unknown}".`,
    });
    return errors;
  }
  const perFace = stickersPerFace(size);
  const counts = URFDLB.map((color) => ({ color, got: facelets.split(color).length - 1 })).filter(
    ({ got }) => got !== perFace,
  );
  if (counts.length > 0) {
    errors.push({
      code: 'bad_count',
      key: 'validate.badCount',
      params: { expected: perFace },
      counts,
      message: `Each color should appear ${perFace} times: ${counts.map((c) => `${c.color} ${c.got}`).join(', ')}.`,
    });
  }
  if (size === 4) return errors;

  // The centres of a 3×3 fix which colour belongs on which side.
  if (size === 3 && !hasValidCenterArrangement(facelets)) {
    errors.push({
      code: 'bad_centers',
      key: 'validate.badCenters',
      stickers: URFDLB.map((_, i) => i * 9 + 4),
      message:
        'Centres must be six different colours, placed as on a real cube: white↔yellow, green↔blue, orange↔red, and red on the right with white on top and green in front.',
    });
  }

  const { corners, edges } = readPieces(size, facelets);
  const placed = [
    ...corners.map((p, i) => ({ id: p && `corner ${p.piece}`, stickers: CORNER_INDEXES[size][i]! })),
    ...edges.map((p, i) => ({ id: p && `edge ${p.piece}`, stickers: EDGE_INDEXES[i]! })),
  ];
  const impossible = placed.filter((p) => p.id === null);
  if (impossible.length > 0) {
    errors.push({
      code: 'impossible_pieces',
      key: 'validate.impossiblePieces',
      stickers: impossible.flatMap((p) => [...p.stickers]),
      message: `${impossible.length} piece(s) with colours that never share a piece on a real cube.`,
    });
  }
  // Often a piece is only there twice because another was painted wrong, so
  // first things first.
  const duplicates = placed.filter((p) => placed.filter((other) => other.id === p.id).length > 1);
  if (impossible.length === 0 && duplicates.length > 0) {
    errors.push({
      code: 'duplicate_pieces',
      key: 'validate.duplicatePieces',
      stickers: duplicates.flatMap((p) => [...p.stickers]),
      message: 'The same piece appears more than once.',
    });
  }
  if (errors.length > 0) return errors;

  // Every piece is real and there once, so turning the whole cube to its usual
  // orientation loses nothing, and twists and flips can be added up.
  const upright = size === 3 ? canonicalize3x3(facelets)! : facelets;
  const pieces = readPieces(size, upright);
  const problem = reachabilityProblem(pieces.corners as PlacedPiece[], pieces.edges as PlacedPiece[]);
  if (problem) errors.push({ code: problem, ...REACHABILITY_MESSAGES[problem] });
  return errors;
}

const REACHABILITY_MESSAGES: Record<ReachabilityProblem, { key: string; message: string }> = {
  twisted_corner: {
    key: 'validate.twistedCorner',
    message: 'One corner is twisted in place; no sequence of turns can solve this cube.',
  },
  flipped_edge: {
    key: 'validate.flippedEdge',
    message: 'One edge is flipped in place; no sequence of turns can solve this cube.',
  },
  swapped_pieces: {
    key: 'validate.swappedPieces',
    message: 'Two pieces are swapped; no sequence of turns can solve this cube.',
  },
};

/** Whether turning alone can solve this 2×2 / 3×3. */
export function isSolvable(size: 2 | 3, facelets: string): boolean {
  return validateFacelets(size, facelets).length === 0;
}
