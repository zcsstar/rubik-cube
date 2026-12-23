/// <reference lib="webworker" />
import { findSolution, prepareSearch } from './search3x3';

/**
 * 3×3 solver Web Worker. Runs the search (and building its tables, which takes
 * seconds on mobile) off the main thread so the UI stays scrollable and the
 * Solve button stays responsive.
 *
 * Message protocol (all messages tagged with a numeric `id` for RPC pairing):
 *   in:  { id, type: 'init' }
 *   in:  { id, type: 'solve', facelets }
 *   out: { id, ok: true, algorithm? }       — success, algorithm only on solve
 *   out: { id, ok: false, error: string }   — failure
 */

type InMessage =
  | { id: number; type: 'init' }
  | { id: number; type: 'solve'; facelets: string };

self.onmessage = (e: MessageEvent<InMessage>) => {
  const msg = e.data;
  try {
    if (msg.type === 'init') {
      prepareSearch();
      (self as DedicatedWorkerGlobalScope).postMessage({ id: msg.id, ok: true });
      return;
    }
    if (msg.type === 'solve') {
      const algorithm = findSolution(msg.facelets);
      (self as DedicatedWorkerGlobalScope).postMessage({ id: msg.id, ok: true, algorithm });
      return;
    }
  } catch (err) {
    (self as DedicatedWorkerGlobalScope).postMessage({
      id: (msg as { id: number }).id,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }
};
