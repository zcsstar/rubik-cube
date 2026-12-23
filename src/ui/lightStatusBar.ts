import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';

/**
 * Light text on the phone's status bar, for a screen that is dark while the
 * rest of the app may not be: black on black, the clock and the battery are
 * gone. Returns the way back. Does nothing in a browser.
 */
export function lightStatusBar(): () => void {
  if (!Capacitor.isNativePlatform()) return () => {};
  const setStyle = (style: SystemBarsStyle) => {
    SystemBars.setStyle({ style }).catch(() => {});
  };
  setStyle(SystemBarsStyle.Dark);
  return () => setStyle(SystemBarsStyle.Default);
}
