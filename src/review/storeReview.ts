// Store rating prompt: the system's own (AppStore.requestReview /
// SKStoreReviewController on iOS, Play In-App Review on Android) via
// @capacitor-community/in-app-review. No-op on web.
//
// Asked only at a happy moment — a task just completed — and only as the
// policy in reviewPolicy.ts allows: never in the first day, never before the
// third success, at most once per 120 days. Only the system prompt is used, no
// "rate us" screen of our own and nothing in return (App Store guideline
// 5.6.1). The OS has the last word: iOS shows it at most three times a year,
// Play has its own quota, and neither says whether it was shown.

import { Capacitor } from '@capacitor/core';
import { InAppReview } from '@capacitor-community/in-app-review';
import { parseReviewState, reviewDue, type ReviewState } from './reviewPolicy';

const isNative = Capacitor.isNativePlatform();
const STORAGE_KEY = 'cubist.storeReview';
const PROMPT_DELAY_MS = 700;

function load(now: number): ReviewState {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    // storage blocked: behave as a fresh install
  }
  return parseReviewState(raw, now);
}

function save(s: ReviewState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    // storage blocked: the prompt just waits longer
  }
}

/** Records the first run, so "never in the first day" counts from launch. */
export function initStoreReview(): void {
  if (!isNative) return;
  save(load(Date.now()));
}

/**
 * Counts a completed task and, when the policy says so, asks for a rating.
 * Returns true when the prompt was requested — the caller then leaves this
 * moment to it (no interstitial on top).
 */
export async function maybeRequestReview(): Promise<boolean> {
  if (!isNative) return false;
  const now = Date.now();
  const s = load(now);
  s.tasksCompleted += 1;
  const due = reviewDue(s, now);
  if (due) s.lastAskedAt = now;
  save(s);
  if (!due) return false;
  // Let the solved cube land on screen (the last move's animation) first.
  await new Promise((r) => setTimeout(r, PROMPT_DELAY_MS));
  try {
    await InAppReview.requestReview();
    return true;
  } catch (err) {
    // e.g. an Android build not installed from Play. Not retried before the gap.
    console.warn('[review] requestReview failed', err);
    return false;
  }
}
