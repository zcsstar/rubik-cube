import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { setBottomBanner } from './admob';

/**
 * The ad banner on Home and Learn, and on no other page: Solve, Practice and
 * the camera have controls at the bottom (see admob.ts). It goes by the route,
 * so it stays put between Home and Learn instead of loading again. No-op on
 * the web build.
 */
export function useBottomBanner(): void {
  const { pathname } = useLocation();
  useEffect(() => {
    void setBottomBanner(pathname === '/' || pathname.startsWith('/learn/'));
  }, [pathname]);
}
