import { movesToString } from '../cube/moves';
import { FACE_TURNS, readState, SOLVED_STATE, turn, type PieceState } from './pieceMoves';

/**
 * The shortest solution of a 3×3 that is at most seven turns from solved.
 *
 * The two-phase search is content with anything up to 22 moves, and with a cube
 * that is nearly there it goes the long way round: one turn of the top comes
 * back as 15 moves. So look for a direct way first, from both ends: every cube
 * up to four turns from solved is in a table (47,000 of them), and up to three
 * turns are tried from the given one.
 */
export const SHORT_SOLUTION = 7;
const FROM_SOLVED = 4;

const faceOf = (move: number) => Math.floor(move / 3);
const undo = (move: number) => faceOf(move) * 3 + (2 - (move % 3));
const keyOf = (state: PieceState) => String.fromCharCode(...state);

/** Every cube a few turns from solved → the turn that brings it one closer. */
let wayBack: Map<string, number> | null = null;

export function prepareShortSolve(): Map<string, number> {
  if (wayBack) return wayBack;
  const table = new Map([[keyOf(SOLVED_STATE), -1]]);
  let frontier = [SOLVED_STATE];
  for (let depth = 0; depth < FROM_SOLVED; depth++) {
    const next: PieceState[] = [];
    for (const state of frontier) {
      for (let move = 0; move < FACE_TURNS.length; move++) {
        const turned = turn(state, move);
        const key = keyOf(turned);
        if (table.has(key)) continue;
        table.set(key, undo(move));
        next.push(turned);
      }
    }
    frontier = next;
  }
  wayBack = table;
  return table;
}

/** Moves like "R U' F2", or null when the cube is further from solved than that. */
export function shortSolve(facelets: string): string | null {
  const start = readState(facelets);
  if (!start) return null;
  const table = prepareShortSolve();
  let frontier: { state: PieceState; path: number[] }[] = [{ state: start, path: [] }];
  for (let depth = 0; ; depth++) {
    for (const { state, path } of frontier) {
      let back = table.get(keyOf(state));
      if (back === undefined) continue;
      // The rest of the way is in the table.
      for (let at = state; back !== -1; back = table.get(keyOf(at))) {
        path.push(back!);
        at = turn(at, back!);
      }
      return movesToString(path.map((move) => FACE_TURNS[move]!));
    }
    if (depth === SHORT_SOLUTION - FROM_SOLVED) return null;
    frontier = frontier.flatMap(({ state, path }) =>
      FACE_TURNS.flatMap((_, move) =>
        path.length > 0 && faceOf(move) === faceOf(path.at(-1)!)
          ? []
          : [{ state: turn(state, move), path: [...path, move] }],
      ),
    );
  }
}
