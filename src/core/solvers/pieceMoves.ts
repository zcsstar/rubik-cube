import { Cube3x3 } from '../cube/Cube3x3';
import { parseMoves } from '../cube/moves';
import { readPieces } from '../cube/pieces';

/**
 * A 3×3 as twenty small numbers, for searches that look at tens of thousands
 * of cubes: what sits at each of the 8 corners (piece * 3 + twist), then at
 * each of the 12 edges (piece * 2 + flip). Pieces and positions are numbered as
 * in pieces.ts.
 */
export type PieceState = Uint8Array;

/** The 18 face turns; a search refers to them by index. */
export const FACE_TURNS = parseMoves("U U2 U' R R2 R' F F2 F' D D2 D' L L2 L' B B2 B'");

/** Null unless the cube is made of real pieces and held with white up and green in front. */
export function readState(facelets: string): PieceState | null {
  const { corners, edges } = readPieces(3, facelets);
  const values = [
    ...corners.map((c) => (c ? c.piece * 3 + c.turn : -1)),
    ...edges.map((e) => (e ? e.piece * 2 + e.turn : -1)),
  ];
  const upright = [4, 13, 22, 31, 40, 49].every((centre, f) => facelets[centre] === 'URFDLB'[f]);
  return upright && !values.includes(-1) ? Uint8Array.from(values) : null;
}

export const SOLVED_STATE = readState(Cube3x3.solved().toFaceletString())!;

/** Each turn as what it does to a solved cube: which piece ends up where, and how it is turned. */
const EFFECT = FACE_TURNS.map((m) => readState(Cube3x3.solved().apply(m).toFaceletString())!);

export function turn(state: PieceState, move: number): PieceState {
  const effect = EFFECT[move]!;
  const out = new Uint8Array(20);
  for (let i = 0; i < 8; i++) {
    const piece = state[Math.floor(effect[i]! / 3)]!;
    out[i] = piece - (piece % 3) + ((piece + effect[i]!) % 3);
  }
  for (let i = 8; i < 20; i++) out[i] = state[8 + (effect[i]! >> 1)]! ^ (effect[i]! & 1);
  return out;
}

/**
 * EDGE_GOES[turn][place]: where a turn takes an edge, with places numbered
 * position * 2 + flip.
 */
export const EDGE_GOES: readonly Uint8Array[] = EFFECT.map((effect) => {
  const goes = new Uint8Array(24);
  for (let to = 0; to < 12; to++) {
    const from = effect[8 + to]!;
    goes[from] = to * 2;
    goes[from ^ 1] = to * 2 + 1;
  }
  return goes;
});
