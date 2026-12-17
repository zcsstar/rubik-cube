import { describe, expect, it } from 'vitest';
import {
  MIN_AGE_MS,
  MIN_GAP_MS,
  MIN_TASKS,
  newReviewState,
  parseReviewState,
  reviewDue,
} from './reviewPolicy';

const T0 = 1_800_000_000_000;

describe('reviewDue', () => {
  it('waits for the third completed task', () => {
    const now = T0 + MIN_AGE_MS;
    const s = newReviewState(T0);
    expect(reviewDue({ ...s, tasksCompleted: MIN_TASKS - 1 }, now)).toBe(false);
    expect(reviewDue({ ...s, tasksCompleted: MIN_TASKS }, now)).toBe(true);
  });

  it('never asks on the first day', () => {
    const s = { ...newReviewState(T0), tasksCompleted: 10 };
    expect(reviewDue(s, T0 + MIN_AGE_MS - 1)).toBe(false);
    expect(reviewDue(s, T0 + MIN_AGE_MS)).toBe(true);
  });

  it('leaves the minimum gap between asks', () => {
    const asked = T0 + MIN_AGE_MS;
    const s = { firstSeenAt: T0, tasksCompleted: 10, lastAskedAt: asked };
    expect(reviewDue(s, asked + MIN_GAP_MS - 1)).toBe(false);
    expect(reviewDue(s, asked + MIN_GAP_MS)).toBe(true);
  });
});

describe('parseReviewState', () => {
  it('round-trips a stored state', () => {
    const s = { firstSeenAt: T0, tasksCompleted: 4, lastAskedAt: T0 + 5 };
    expect(parseReviewState(JSON.stringify(s), T0 + 99)).toEqual(s);
  });

  it('starts over on missing or malformed data', () => {
    const fresh = newReviewState(T0);
    expect(parseReviewState(null, T0)).toEqual(fresh);
    expect(parseReviewState('not json', T0)).toEqual(fresh);
    expect(parseReviewState('{"firstSeenAt":"x","tasksCompleted":1,"lastAskedAt":0}', T0)).toEqual(fresh);
    expect(parseReviewState('{"firstSeenAt":1,"tasksCompleted":-1,"lastAskedAt":0}', T0)).toEqual(fresh);
  });
});
