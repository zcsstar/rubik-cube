// A task is done — a solution played to the end or a Practice case solved.
// That moment gets at most one full-screen thing: the store rating prompt when
// it is due, otherwise the ad module's interstitial (with its own rules).

import { maybeShowTaskCompleteAd, noteFullScreenShown } from '@/ads/admob';
import { maybeRequestReview } from './storeReview';

export async function onTaskComplete(): Promise<void> {
  if (await maybeRequestReview()) {
    noteFullScreenShown();
    return;
  }
  await maybeShowTaskCompleteAd();
}
