import type { FaceLetter } from './colors';

/**
 * The cube's pieces: where every corner and edge sits on a facelet string, and
 * which colours it carries.
 *
 * Order and orientation follow Kociemba (and so cubejs): corners URF, UFL, ULB,
 * UBR, DFR, DLF, DBL, DRB and edges UR, UF, UL, UB, DR, DF, DL, DB, FR, FL, BL,
 * BR. A corner lists its U/D sticker first, then the other two clockwise as
 * seen from outside the cube.
 */
export const CORNER_COLORS: readonly (readonly [FaceLetter, FaceLetter, FaceLetter])[] = [
  ['U', 'R', 'F'],
  ['U', 'F', 'L'],
  ['U', 'L', 'B'],
  ['U', 'B', 'R'],
  ['D', 'F', 'R'],
  ['D', 'L', 'F'],
  ['D', 'B', 'L'],
  ['D', 'R', 'B'],
];

export const EDGE_COLORS: readonly (readonly [FaceLetter, FaceLetter])[] = [
  ['U', 'R'],
  ['U', 'F'],
  ['U', 'L'],
  ['U', 'B'],
  ['D', 'R'],
  ['D', 'F'],
  ['D', 'L'],
  ['D', 'B'],
  ['F', 'R'],
  ['F', 'L'],
  ['B', 'L'],
  ['B', 'R'],
];

/** A sticker as [face, position]: face in URFDLB order, position row-major. */
type Sticker = readonly [number, number];

const [U, R, F, D, L, B] = [0, 1, 2, 3, 4, 5];

/** The stickers of each corner position on an n×n cube, in CORNER_COLORS order. */
export function cornerStickers(n: 2 | 3): readonly (readonly [Sticker, Sticker, Sticker])[] {
  // The four corners of one face: top-left, top-right, bottom-left, bottom-right.
  const [TL, TR, BL, BR] = [0, n - 1, n * (n - 1), n * n - 1] as const;
  return [
    [[U, BR], [R, TL], [F, TR]],
    [[U, BL], [F, TL], [L, TR]],
    [[U, TL], [L, TL], [B, TR]],
    [[U, TR], [B, TL], [R, TR]],
    [[D, TR], [F, BR], [R, BL]],
    [[D, TL], [L, BR], [F, BL]],
    [[D, BL], [B, BR], [L, BL]],
    [[D, BR], [R, BR], [B, BL]],
  ] as readonly (readonly [Sticker, Sticker, Sticker])[];
}

/** The stickers of each edge position on a 3×3, in EDGE_COLORS order. */
export const EDGE_STICKERS = [
  [[U, 5], [R, 1]],
  [[U, 7], [F, 1]],
  [[U, 3], [L, 1]],
  [[U, 1], [B, 1]],
  [[D, 5], [R, 7]],
  [[D, 1], [F, 7]],
  [[D, 3], [L, 7]],
  [[D, 7], [B, 7]],
  [[F, 5], [R, 3]],
  [[F, 3], [L, 5]],
  [[B, 5], [L, 3]],
  [[B, 3], [R, 5]],
] as readonly (readonly [Sticker, Sticker])[];

const absolute = (n: number, stickers: readonly Sticker[]) =>
  stickers.map(([face, pos]) => face * n * n + pos);

/** Facelet-string indexes of each corner / edge position. */
export const CORNER_INDEXES: Readonly<Record<2 | 3, readonly (readonly number[])[]>> = {
  2: cornerStickers(2).map((c) => absolute(2, c)),
  3: cornerStickers(3).map((c) => absolute(3, c)),
};
export const EDGE_INDEXES: readonly (readonly number[])[] = EDGE_STICKERS.map((e) =>
  absolute(3, e),
);

/** A piece found at some position: which one, and how far it is turned there. */
export interface PlacedPiece {
  /** Index into CORNER_COLORS / EDGE_COLORS. */
  piece: number;
  /** Corners 0–2 (clockwise twists), edges 0–1 (flipped). */
  turn: number;
}

// Every colour sequence a real corner / edge can show, e.g. "URF", "FUR", "RFU".
const CORNER_BY_COLORS = new Map<string, PlacedPiece>();
CORNER_COLORS.forEach((colors, piece) => {
  for (let turn = 0; turn < 3; turn++) {
    CORNER_BY_COLORS.set([0, 1, 2].map((i) => colors[(i - turn + 3) % 3]).join(''), { piece, turn });
  }
});
const EDGE_BY_COLORS = new Map<string, PlacedPiece>();
EDGE_COLORS.forEach(([a, b], piece) => {
  EDGE_BY_COLORS.set(a + b, { piece, turn: 0 });
  EDGE_BY_COLORS.set(b + a, { piece, turn: 1 });
});

export interface CubePieces {
  /** By position; null where the stickers can't belong to one real piece. */
  corners: (PlacedPiece | null)[];
  /** Empty for a 2×2. */
  edges: (PlacedPiece | null)[];
}

/**
 * Read the pieces off a facelet string. Which piece sits where doesn't depend
 * on how the whole cube is held; `turn` only means something once the centres
 * are in their usual places (always true for a 2×2, which has none).
 */
export function readPieces(n: 2 | 3, facelets: string): CubePieces {
  const at = (indexes: readonly number[]) => indexes.map((i) => facelets[i]).join('');
  return {
    corners: CORNER_INDEXES[n].map((c) => CORNER_BY_COLORS.get(at(c)) ?? null),
    edges: n === 3 ? EDGE_INDEXES.map((e) => EDGE_BY_COLORS.get(at(e)) ?? null) : [],
  };
}

/** 0 for an even permutation, 1 for an odd one. */
export function permutationParity(perm: readonly number[]): 0 | 1 {
  let odd = 0;
  for (let i = 0; i < perm.length; i++) {
    for (let j = i + 1; j < perm.length; j++) if (perm[i]! > perm[j]!) odd ^= 1;
  }
  return odd as 0 | 1;
}

export type ReachabilityProblem = 'twisted_corner' | 'flipped_edge' | 'swapped_pieces';

/**
 * With every piece real and used once, three totals decide whether turning
 * alone can solve the cube: corner twists add up to a multiple of three, edge
 * flips to an even number, and corners and edges are permuted with the same
 * parity (a 2×2 has corners only, and any arrangement of them can be reached).
 * Returns the first rule broken, or null for a cube that can be solved.
 */
export function reachabilityProblem(
  corners: readonly PlacedPiece[],
  edges: readonly PlacedPiece[],
): ReachabilityProblem | null {
  if (corners.reduce((sum, c) => sum + c.turn, 0) % 3 !== 0) return 'twisted_corner';
  if (edges.length === 0) return null;
  if (edges.reduce((sum, e) => sum + e.turn, 0) % 2 !== 0) return 'flipped_edge';
  if (permutationParity(corners.map((c) => c.piece)) !== permutationParity(edges.map((e) => e.piece))) {
    return 'swapped_pieces';
  }
  return null;
}
