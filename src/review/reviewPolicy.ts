// When to ask for a store rating. Pure: no storage, no platform calls, so it
// is unit-tested on its own (reviewPolicy.test.ts).

export interface ReviewState {
  /** When this install first ran a version with the prompt (ms epoch). */
  firstSeenAt: number;
  /** Tasks completed so far: solutions played to the end, Practice cases solved. */
  tasksCompleted: number;
  /** When the prompt was last requested (ms epoch), 0 = never. */
  lastAskedAt: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** The third success, not the first: the user has seen the app work. */
export const MIN_TASKS = 3;
/** Never on the first day — a first-launch prompt asks too early. */
export const MIN_AGE_MS = 1 * DAY_MS;
/** iOS shows the prompt at most 3 times a year anyway; ask at most that often. */
export const MIN_GAP_MS = 120 * DAY_MS;

export function newReviewState(now: number): ReviewState {
  return { firstSeenAt: now, tasksCompleted: 0, lastAskedAt: 0 };
}

/** Parses a stored state; anything malformed starts over from `now`. */
export function parseReviewState(raw: string | null, now: number): ReviewState {
  if (!raw) return newReviewState(now);
  try {
    const v = JSON.parse(raw) as Partial<ReviewState>;
    const ok = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;
    if (ok(v.firstSeenAt) && ok(v.tasksCompleted) && ok(v.lastAskedAt)) {
      return { firstSeenAt: v.firstSeenAt, tasksCompleted: v.tasksCompleted, lastAskedAt: v.lastAskedAt };
    }
  } catch {
    // fall through
  }
  return newReviewState(now);
}

/** Whether a task completion at `now` (already counted in `s`) should ask. */
export function reviewDue(s: ReviewState, now: number): boolean {
  return (
    s.tasksCompleted >= MIN_TASKS &&
    now - s.firstSeenAt >= MIN_AGE_MS &&
    (s.lastAskedAt === 0 || now - s.lastAskedAt >= MIN_GAP_MS)
  );
}
