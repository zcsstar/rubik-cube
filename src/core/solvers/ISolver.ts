import type { ICube, CubeSize } from '../cube/ICube';
import type { Move } from '../cube/moves';

export interface ISolver {
  readonly size: CubeSize;
  /** Optional one-time setup (e.g., loading pruning tables). Idempotent. */
  init?(): Promise<void>;
  /**
   * Returns a sequence of moves that solves the given cube state. Rejects with
   * a SolveError when it can't.
   */
  solve(cube: ICube): Promise<Move[]>;
}

/** Why there is no solution. The UI has its own words for each. */
export class SolveError extends Error {
  constructor(
    readonly code: 'unsolvable' | 'timeout' | 'failed',
    message: string,
  ) {
    super(message);
    this.name = 'SolveError';
  }
}
