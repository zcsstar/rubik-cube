import { describe, expect, it } from 'vitest';
import { videoBehind, type Box } from './videoBehind';

const centred = (view: Box, side: number): Box => ({
  left: view.left + (view.width - side) / 2,
  top: view.top + (view.height - side) / 2,
  width: side,
  height: side,
});

describe('videoBehind', () => {
  it('finds the guide in an upright phone video cut off at the top and bottom', () => {
    // iPhone 12 Pro Max: the video area below the notch, a guide 70% as wide as the screen.
    const view = { left: 0, top: 100, width: 428, height: 560 };
    const crop = videoBehind(centred(view, 0.7 * 428), view, { width: 720, height: 1280 });
    expect(crop.width).toBeCloseTo(504); // 70% of the video's width, not all of it
    expect(crop.height).toBeCloseTo(504);
    expect(crop.left).toBeCloseTo(108);
    expect(crop.top).toBeCloseTo((1280 - 504) / 2);
  });

  it('finds it in a wide video cut off at the sides', () => {
    const view = { left: 0, top: 0, width: 400, height: 600 };
    const crop = videoBehind(centred(view, 300), view, { width: 1280, height: 720 });
    expect(crop.width).toBeCloseTo(360); // 600 px of screen show all 720 px of height
    expect(crop.left).toBeCloseTo((1280 - 360) / 2);
    expect(crop.top).toBeCloseTo((720 - 360) / 2);
  });

  it('follows a guide that is off-centre', () => {
    const view = { left: 10, top: 20, width: 360, height: 640 };
    const crop = videoBehind({ left: 10, top: 20, width: 90, height: 90 }, view, {
      width: 720,
      height: 1280,
    });
    expect(crop).toEqual({ left: 0, top: 0, width: 180, height: 180 });
  });
});
