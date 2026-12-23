import CubeJS from 'cubejs';
import { prepareShortSolve, shortSolve } from './shortSolve';

/**
 * The 3×3 search itself. Synchronous and CPU-bound: getting ready takes about a
 * second on a desktop and several on a phone, a solve up to a second. Runs in
 * solver3x3.worker.ts; Solver3x3Kociemba calls it directly only where there are
 * no workers.
 *
 * Only for cubes that turning can solve (see isSolvable): on any other the
 * two-phase search never ends.
 */

let ready = false;

export function prepareSearch(): void {
  if (ready) return;
  CubeJS.initSolver();
  prepareShortSolve();
  ready = true;
}

/** Moves that solve the cube, like "R U' F2": the fewest if up to 7 will do, else at most 22. */
export function findSolution(facelets: string): string {
  prepareSearch();
  return shortSolve(facelets) ?? CubeJS.fromString(facelets).solve();
}
