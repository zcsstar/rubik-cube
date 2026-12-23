import { SolveError, type ISolver } from './ISolver';
import type { ICube } from '../cube/ICube';
import { parseMoves } from '../cube/moves';
import { isSolvable } from '../cube/validate';
import { findSolution } from './search3x3';

/**
 * 3x3 solver: the shortest way for a cube up to 7 turns from solved, else
 * cubejs's Kociemba two-phase search (at most 22 moves). See search3x3.ts.
 *
 * Both the setup (building large tables) and a solve are synchronous and
 * CPU-bound — multi-second on mobile. We run them in a Web Worker so the main
 * thread stays responsive (page scrolls, Solve button stays clickable). Falls
 * back to running on the main thread when Worker isn't available (tests under
 * jsdom, exotic environments).
 *
 * Init takes ~1s on desktop, 2-6s on mobile, the first time only; subsequent
 * solves are 50-400ms.
 */

interface RpcInit { id: number; type: 'init' }
interface RpcSolve { id: number; type: 'solve'; facelets: string }
type RpcRequest = RpcInit | RpcSolve;

interface RpcResponse {
  id: number;
  ok: boolean;
  algorithm?: string | null;
  error?: string;
}

interface PendingResolver {
  resolve: (value: RpcResponse) => void;
  reject: (reason: Error) => void;
}

let worker: Worker | null = null;
let workerUnavailable = false;
const pending = new Map<number, PendingResolver>();
let nextId = 0;

// Per-message timeouts. Init builds Kociemba's pruning tables and can take
// several seconds on first run on a slow mobile CPU; solve is normally
// <500 ms. A worker can still die silently (WKWebView under memory pressure),
// so bound both: a stuck worker surfaces as a recoverable error and the next
// click re-spawns it.
const INIT_TIMEOUT_MS = 30_000;
const SOLVE_TIMEOUT_MS = 15_000;

function getWorker(): Worker | null {
  if (worker) return worker;
  if (workerUnavailable) return null;
  if (typeof Worker === 'undefined') {
    workerUnavailable = true;
    return null;
  }
  try {
    const w = new Worker(new URL('./solver3x3.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<RpcResponse>) => {
      const handler = pending.get(e.data.id);
      if (!handler) return;
      pending.delete(e.data.id);
      handler.resolve(e.data);
    };
    w.onerror = (e) => {
      // Worker is dead — drain pending and disable for future calls so we
      // fall back to sync. Don't try to resurrect.
      const err = new Error(`Solver worker error: ${e.message ?? 'unknown'}`);
      for (const h of pending.values()) h.reject(err);
      pending.clear();
      worker = null;
      workerUnavailable = true;
    };
    worker = w;
    return w;
  } catch {
    workerUnavailable = true;
    return null;
  }
}

/**
 * Tear down a stuck worker and reset module state so the next solve attempt
 * spawns a fresh one. Used by the RPC timeout path: if WKWebView silently
 * kills the worker under memory pressure, this is what unblocks the UI.
 */
function resetWorker(reason: string): void {
  const dead = worker;
  worker = null;
  initPromise = null;
  const err = new SolveError('timeout', reason);
  for (const h of pending.values()) h.reject(err);
  pending.clear();
  if (dead) {
    try { dead.terminate(); } catch { /* ignore */ }
  }
}

/**
 * Distributive Omit — preserves union members instead of collapsing them.
 * Plain `Omit<RpcInit | RpcSolve, 'id'>` would erase `facelets` because Omit
 * Pick's the intersection of keys. The `T extends T` form is the standard
 * trick to make a conditional type distribute over a union.
 */
type DistributiveOmit<T, K extends keyof T> = T extends T ? Omit<T, K> : never;
type RpcRequestPayload = DistributiveOmit<RpcRequest, 'id'>;

function rpc(message: RpcRequestPayload, timeoutMs: number): Promise<RpcResponse> | null {
  const w = getWorker();
  if (!w) return null;
  const id = nextId++;
  const fullMessage = { id, ...message } as RpcRequest;
  return new Promise<RpcResponse>((resolve, reject) => {
    const timer = setTimeout(() => {
      // Worker hasn't replied in time, most likely because it is dead
      // (WKWebView OOM-kill). Terminate it and let the caller fall back to
      // sync / surface an error.
      if (!pending.has(id)) return;
      resetWorker(`Solver ${message.type} timed out after ${timeoutMs} ms`);
    }, timeoutMs);
    pending.set(id, {
      resolve: (val) => { clearTimeout(timer); resolve(val); },
      reject: (err) => { clearTimeout(timer); reject(err); },
    });
    try {
      w.postMessage(fullMessage);
    } catch (err) {
      clearTimeout(timer);
      pending.delete(id);
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
}

let initPromise: Promise<void> | null = null;

async function initInWorker(): Promise<void> {
  try {
    await rpc({ type: 'init' }, INIT_TIMEOUT_MS);
  } catch {
    // The worker died or took too long. That can wait: a solve gets itself
    // ready when it has to, in a new worker. Doing it here instead would
    // freeze the page for seconds.
  }
}

async function solveInWorkerOrSync(facelets: string): Promise<string> {
  const promise = rpc({ type: 'solve', facelets }, SOLVE_TIMEOUT_MS);
  // A timeout rejects here and goes to the caller: the main thread would
  // freeze the whole UI if it had to do the search on such a slow device.
  const result = promise && (await promise);
  // No worker, or it reported an error (e.g. cubejs threw): try it here.
  return result?.ok && result.algorithm ? result.algorithm : findSolution(facelets);
}

export class Solver3x3Kociemba implements ISolver {
  readonly size = 3 as const;

  init(): Promise<void> {
    if (!initPromise) initPromise = initInWorker();
    return initPromise;
  }

  async solve(cube: ICube): Promise<ReturnType<typeof parseMoves>> {
    if (cube.size !== 3) throw new Error(`Solver3x3Kociemba called with size ${cube.size}`);
    if (cube.isSolved()) return [];
    const facelets = cube.toFaceletString();
    // The search never ends on a cube that turning can't solve.
    if (!isSolvable(3, facelets)) {
      throw new SolveError('unsolvable', '3x3 state is invalid: no sequence of turns can solve it.');
    }
    await this.init();
    return parseMoves(await solveInWorkerOrSync(facelets));
  }
}
