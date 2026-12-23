import { useEffect, useRef } from 'react';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';

/**
 * Android's back button, or the swipe from the edge. Left alone it goes back a
 * page, out from under whatever is open on top of it (a half-finished scan,
 * say), and on the first page it does nothing at all.
 */

/** What closes the things that are open on the page, the one on top last. */
const layers: (() => void)[] = [];

export function initBackButton(): void {
  if (Capacitor.getPlatform() !== 'android') return;
  void App.addListener('backButton', ({ canGoBack }) => {
    const close = layers.at(-1);
    if (close) close();
    else if (canGoBack) window.history.back();
    else void App.minimizeApp();
  });
}

/** While the component is on screen, back does this and the page stays. */
export function useBackButton(close: () => void): void {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    const layer = () => latest.current();
    layers.push(layer);
    return () => {
      layers.splice(layers.indexOf(layer), 1);
    };
  }, []);
}
