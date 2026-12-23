import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ICube, CubeSize } from '@core/cube/ICube';
import type { Move } from '@core/cube/moves';
import { invertMove, movesToString } from '@core/cube/moves';
import { SolveError } from '@core/solvers/ISolver';
import { getSolver, type SolverFlavour } from '@core/solvers/SolverFactory';
import { Cube2x2 } from '@core/cube/Cube2x2';
import { Cube3x3 } from '@core/cube/Cube3x3';
import { nextPaint } from '@ui/nextPaint';

type SolveStatus = 'idle' | 'solving' | 'ready' | 'error';
/**
 * Lifecycle of the solver's first-time init (Kociemba pruning tables, etc.):
 *   idle       — nothing started yet
 *   preparing  — init is in flight (worker spinning up tables)
 *   ready      — init done, solves will be fast
 *   failed     — init errored; we'll still try a sync fallback when the user
 *                presses Solve, so this is informational only
 */
export type SolverInitState = 'idle' | 'preparing' | 'ready' | 'failed';

interface AnimationState {
  /** The move being visually animated. */
  move: Move;
  /** Step the session will land on when animation completes. */
  targetStep: number;
}

export interface SolveSession {
  cube: ICube;
  initial: ICube;
  size: CubeSize;
  solution: readonly Move[];
  step: number;
  playing: boolean;
  status: SolveStatus;
  /** Lifecycle of the solver's first-time init (background worker warm-up). */
  solverInit: SolverInitState;
  /** Why the last solve gave no solution; the UI has the words for it. */
  error: SolveError['code'] | null;
  /** Non-null while a slice rotation is mid-animation. */
  animating: AnimationState | null;
  /** `cube`, or what it will be once the running animation has ended. */
  settled: ICube;

  /** Currently selected solver flavour. */
  flavour: SolverFlavour;
  /** With a solution on screen, also replaces it with one in the new flavour. */
  setFlavour: (flavour: SolverFlavour) => void;
  /**
   * Request a step change. Single-step deltas animate; jumps (reset, scrubbing
   * to a non-adjacent move) snap immediately.
   */
  requestStep: (step: number) => void;
  /** Skip current animation immediately to its target step. */
  finishAnimation: () => void;
  setPlaying: (playing: boolean) => void;
  scramble: () => void;
  solve: () => void;
  resetToSolved: () => void;
  /** Put this cube on screen (e.g., the user's own) and solve it. */
  solveCube: (cube: ICube) => void;
}

function newSolved(size: CubeSize): ICube {
  if (size === 2) return Cube2x2.solved();
  if (size === 3) return Cube3x3.solved();
  throw new Error(`Unsupported size for solved(): ${size}`);
}

function newRandom(size: CubeSize): ICube {
  if (size === 3) return Cube3x3.random();
  // For 2x2, scramble by applying ~15 random moves to a solved cube.
  let c: ICube = newSolved(size);
  const FACES = ['U', 'R', 'F', 'D', 'L', 'B'] as const;
  let lastFace: string | null = null;
  for (let i = 0; i < 15; i++) {
    let face: (typeof FACES)[number];
    do {
      face = FACES[Math.floor(Math.random() * FACES.length)]!;
    } while (face === lastFace);
    lastFace = face;
    const mod = (['', "'", '2'] as const)[Math.floor(Math.random() * 3)]!;
    c = c.apply({ face, modifier: mod, width: 1 });
  }
  return c;
}

export function useSolveSession(size: CubeSize): SolveSession {
  const [initial, setInitialState] = useState<ICube>(() => newSolved(size));
  const [solution, setSolution] = useState<readonly Move[]>([]);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [status, setStatus] = useState<SolveStatus>('idle');
  const [error, setError] = useState<SolveError['code'] | null>(null);
  const [animating, setAnimating] = useState<AnimationState | null>(null);
  const [flavour, setFlavourState] = useState<SolverFlavour>('fast');
  const [solverInit, setSolverInit] = useState<SolverInitState>('idle');
  /** Goes up whenever the solution being worked out is no longer wanted. */
  const latest = useRef(0);

  // Kick off solver init as soon as a session for this size mounts. Init
  // is the slow part (worker warming up Kociemba tables); we want the spinner
  // to start as soon as the user is on the Solve page, not when they tap Solve.
  useEffect(() => {
    let cancelled = false;
    const solver = getSolver(size, flavour);
    if (!solver.init) {
      setSolverInit('ready');
      return;
    }
    setSolverInit('preparing');
    solver.init().then(
      () => {
        if (!cancelled) setSolverInit('ready');
      },
      () => {
        if (!cancelled) setSolverInit('failed');
      },
    );
    return () => {
      cancelled = true;
    };
  }, [size, flavour]);

  const cube = useMemo(() => {
    if (solution.length === 0) return initial;
    return initial.applyAll(solution.slice(0, step));
  }, [initial, solution, step]);
  const settled = useMemo(
    () => (animating ? initial.applyAll(solution.slice(0, animating.targetStep)) : cube),
    [animating, initial, solution, cube],
  );

  const finishAnimation = useCallback(() => {
    setAnimating((cur) => {
      if (cur) setStep(cur.targetStep);
      return null;
    });
  }, []);

  const requestStep = useCallback(
    (newStep: number) => {
      // Another solution is on its way, for the cube as it is now.
      if (status === 'solving') return;
      const clamped = Math.max(0, Math.min(solution.length, newStep));
      // If an animation is already running, finish it instantly to avoid a
      // backlog of half-played slice rotations.
      const baseStep = animating?.targetStep ?? step;
      setAnimating(null);
      if (Math.abs(clamped - baseStep) !== 1) {
        // Multi-step jump (or already there): snap, no animation.
        setStep(clamped);
        return;
      }
      const move =
        clamped > baseStep
          ? solution[baseStep]!
          : invertMove(solution[clamped]!);
      setStep(baseStep);
      setAnimating({ move, targetStep: clamped });
    },
    [step, solution, animating, status],
  );

  const setInitial = useCallback((c: ICube) => {
    latest.current++;
    setInitialState(c);
    setSolution([]);
    setStep(0);
    setPlaying(false);
    setStatus('idle');
    setError(null);
    setAnimating(null);
  }, []);
  const scramble = useCallback(() => setInitial(newRandom(size)), [setInitial, size]);
  const resetToSolved = useCallback(() => setInitial(newSolved(size)), [setInitial, size]);

  const run = useCallback(
    async (from: ICube, by: SolverFlavour) => {
      const id = ++latest.current;
      setStatus('solving');
      setError(null);
      setPlaying(false);
      setAnimating(null);
      // Not every solver has a worker to run in.
      await nextPaint();
      try {
        const moves = await getSolver(size, by).solve(from);
        if (id !== latest.current) return;
        // Together, so a solution on screen stays until there is another.
        setInitialState(from);
        setSolution(moves);
        setStep(0);
        setStatus('ready');
        // eslint-disable-next-line no-console
        console.debug('[solve]', size + 'x' + size, by, '→', movesToString(moves), `(${moves.length} moves)`);
      } catch (e) {
        if (id !== latest.current) return;
        // eslint-disable-next-line no-console
        console.error('[solve]', from.toFaceletString(), e);
        setStatus('error');
        setError(e instanceof SolveError ? e.code : 'failed');
      }
    },
    [size],
  );

  const solve = useCallback(() => void run(initial, flavour), [run, initial, flavour]);

  const solveCube = useCallback(
    (c: ICube) => {
      setInitial(c);
      if (!c.isSolved()) void run(c, flavour);
    },
    [setInitial, run, flavour],
  );

  const setFlavour = useCallback(
    (f: SolverFlavour) => {
      if (f === flavour) return;
      setFlavourState(f);
      if (status === 'idle') return;
      // Go on from the cube on screen: the user may be turning theirs along.
      if (animating) setStep(animating.targetStep);
      void run(settled.isSolved() ? initial : settled, f);
    },
    [flavour, status, animating, settled, initial, run],
  );

  return {
    cube,
    initial,
    size,
    solution,
    step,
    playing,
    status,
    solverInit,
    error,
    animating,
    settled,
    flavour,
    setFlavour,
    requestStep,
    finishAnimation,
    setPlaying,
    scramble,
    solve,
    resetToSolved,
    solveCube,
  };
}
