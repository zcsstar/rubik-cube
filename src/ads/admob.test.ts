import { beforeEach, describe, expect, it, vi } from 'vitest';

// A stand-in for the native side of the AdMob plugin's banner, with what sets
// the platforms apart: Android removes a banner that is still loading, iOS
// can't — its ad goes up when it arrives.
type Listener = (event: { width: number; height: number }) => void;
const native = {
  platform: 'android' as 'android' | 'ios',
  onScreen: false,
  loading: false,
  calls: [] as string[],
  listeners: new Map<string, Listener>(),
  /** Native calls answer only when the test lets them. */
  held: null as null | (() => void)[],
  fail: false,
};
const answer = () =>
  new Promise<void>((resolve) => (native.held ? native.held.push(resolve) : resolve()));
const emit = (name: string, height = 0) => native.listeners.get(name)?.({ width: 320, height });

const plugin = {
  initialize: async () => {},
  requestConsentInfo: async () => ({ isConsentFormAvailable: false, canRequestAds: true }),
  addListener: async (name: string, fn: Listener) => {
    native.listeners.set(name, fn);
  },
  showBanner: async () => {
    native.calls.push('show');
    if (native.fail) throw new Error('no network');
    native.loading = true;
    await answer();
  },
  removeBanner: async () => {
    native.calls.push('remove');
    native.onScreen = false;
    if (native.platform === 'android') native.loading = false;
    await answer();
  },
};
/** The ad arrives, or doesn't. */
const adArrives = () => {
  if (!native.loading) return;
  native.loading = false;
  native.onScreen = true;
  emit('bannerAdSizeChanged', 60);
};
const noAdCame = () => {
  native.loading = false;
  emit('bannerAdSizeChanged', 0);
  emit('bannerAdFailedToLoad');
};

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true, getPlatform: () => native.platform },
}));
vi.mock('@capacitor/app', () => ({ App: { addListener: async () => {} } }));
vi.mock('@capacitor-community/admob', () => ({
  AdMob: plugin,
  BannerAdPluginEvents: {
    SizeChanged: 'bannerAdSizeChanged',
    FailedToLoad: 'bannerAdFailedToLoad',
  },
  BannerAdPosition: { BOTTOM_CENTER: 'BOTTOM_CENTER' },
  BannerAdSize: { ADAPTIVE_BANNER: 'ADAPTIVE_BANNER' },
}));

const settle = () => new Promise((r) => setTimeout(r));
const reserved = () => document.documentElement.style.getPropertyValue('--ad-banner-h');

describe.each(['android', 'ios'] as const)('bottom banner on %s', (platform) => {
  let setBottomBanner: (wanted: boolean) => Promise<void>;

  beforeEach(async () => {
    Object.assign(native, { platform, onScreen: false, loading: false, held: null, fail: false });
    native.calls = [];
    native.listeners.clear();
    vi.resetModules();
    ({ setBottomBanner } = await import('./admob'));
  });

  it('shows on a page that has it and reserves its height', async () => {
    await setBottomBanner(true);
    expect(reserved()).toBe('90px');
    adArrives();
    expect(native.onScreen).toBe(true);
    expect(reserved()).toBe('60px');
  });

  it('stays put from one page with a banner to the next', async () => {
    await setBottomBanner(true);
    adArrives();
    await setBottomBanner(true);
    expect(native.calls).toEqual(['show']);
  });

  it('is there again on a page opened while the last removal is still running', async () => {
    await setBottomBanner(true);
    adArrives();
    native.held = [];
    void setBottomBanner(false);
    await settle();
    void setBottomBanner(true);
    native.held.splice(0).forEach((go) => go());
    native.held = null;
    await settle();
    adArrives();
    expect(native.calls).toEqual(['show', 'remove', 'show']);
    expect(native.onScreen).toBe(true);
    expect(reserved()).toBe('60px');
  });

  it('never stays on a page without one that was opened before the banner was up', async () => {
    native.held = [];
    void setBottomBanner(true);
    await settle();
    void setBottomBanner(false);
    native.held.splice(0).forEach((go) => go());
    native.held = null;
    await settle();
    adArrives();
    await settle();
    expect(native.onScreen).toBe(false);
    expect(reserved()).toBe('0px');
  });

  it('never stays there when the ad arrives after the page has changed', async () => {
    await setBottomBanner(true);
    await setBottomBanner(false);
    adArrives();
    await settle();
    expect(native.onScreen).toBe(false);
    expect(reserved()).toBe('0px');
  });

  it('reserves nothing when no ad came, and the next page asks again', async () => {
    await setBottomBanner(true);
    noAdCame();
    expect(reserved()).toBe('0px');
    await setBottomBanner(true);
    expect(native.calls).toEqual(['show', 'show']);
  });

  it('gives up quietly when asking fails, and the next page asks again', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    native.fail = true;
    await setBottomBanner(true);
    expect(native.calls).toEqual(['show']);
    expect(reserved()).toBe('0px');
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
    native.fail = false;
    await setBottomBanner(true);
    adArrives();
    expect(native.onScreen).toBe(true);
  });
});
