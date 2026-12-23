import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseMoves } from '../cube/moves';

/** A phone short of memory can stop a worker without telling the page. */
class SilentWorker {
  static all: SilentWorker[] = [];
  terminated = false;
  constructor() {
    SilentWorker.all.push(this);
  }
  postMessage() {}
  terminate() {
    this.terminated = true;
  }
}

const onMainThread = { prepareSearch: vi.fn(), findSolution: vi.fn() };

describe('Solver3x3Kociemba when its worker has died', () => {
  beforeEach(() => {
    SilentWorker.all = [];
    vi.useFakeTimers();
    vi.resetModules();
    vi.stubGlobal('Worker', SilentWorker);
    vi.doMock('./search3x3', () => onMainThread);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.doUnmock('./search3x3');
    vi.resetModules();
  });

  it('says it took too long, leaves the page alone, and has a new worker for the next try', async () => {
    const { Solver3x3Kociemba } = await import('./Solver3x3Kociemba');
    const { Cube3x3 } = await import('../cube/Cube3x3');
    const solver = new Solver3x3Kociemba();
    const cube = Cube3x3.solved().applyAll(parseMoves("R U F' L2"));

    const answer = solver.solve(cube).then(
      () => 'solved',
      (err: { code?: string }) => err.code,
    );
    await vi.advanceTimersByTimeAsync(30_000 + 15_000);
    expect(await answer).toBe('timeout');
    expect(SilentWorker.all.every((w) => w.terminated)).toBe(true);
    expect(onMainThread.prepareSearch).not.toHaveBeenCalled();
    expect(onMainThread.findSolution).not.toHaveBeenCalled();

    const before = SilentWorker.all.length;
    void solver.solve(cube).catch(() => {});
    await vi.advanceTimersByTimeAsync(0);
    expect(SilentWorker.all).toHaveLength(before + 1);
    await vi.advanceTimersByTimeAsync(30_000 + 15_000);
  });
});
