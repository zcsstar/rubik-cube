/**
 * Resolves once what was just rendered is on screen. Wait for it before work
 * that blocks the main thread, or the "Solving…" that explains the wait only
 * shows up after it.
 */
export function nextPaint(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
}
