import { describe, expect, it } from 'vitest';
import type { FaceLetter } from '../cube/colors';
import { nearestColor, sampleSticker, tintDistance, tintOf, typicalTint } from './stickerColor';

const rgb = (r: number, g: number, b: number) => ({ r, g, b });

describe('nearestColor', () => {
  it('reads stickers as they came out in photos of a real cube', () => {
    const photo: [FaceLetter, [number, number, number][]][] = [
      ['U', [[195, 195, 188], [187, 184, 178]]],
      ['R', [[165, 47, 41], [131, 37, 30], [106, 26, 19], [218, 56, 41], [208, 51, 34]]],
      ['F', [[48, 97, 45], [39, 78, 35]]],
      ['D', [[199, 187, 68], [193, 180, 63], [158, 153, 50], [177, 157, 2]]],
      ['L', [[177, 67, 40], [228, 79, 31], [235, 79, 21], [232, 82, 21]]],
      ['B', [[17, 72, 111]]],
    ];
    for (const [letter, colors] of photo) {
      for (const [r, g, b] of colors) expect(nearestColor(rgb(r, g, b)), `${r},${g},${b}`).toBe(letter);
    }
  });

  it('reads plain bright colours too', () => {
    expect(nearestColor(rgb(255, 255, 255))).toBe('U');
    expect(nearestColor(rgb(238, 0, 0))).toBe('R');
    expect(nearestColor(rgb(0, 176, 75))).toBe('F');
    expect(nearestColor(rgb(255, 213, 0))).toBe('D');
    expect(nearestColor(rgb(255, 111, 0))).toBe('L');
    expect(nearestColor(rgb(26, 102, 255))).toBe('B');
  });
});

describe('tints', () => {
  it('leave brightness out', () => {
    const [bright, dark] = [tintOf(rgb(200, 60, 40)), tintOf(rgb(100, 30, 20))];
    expect(tintDistance(bright, dark)).toBeCloseTo(0);
  });

  it('are averaged across the red end of the scale', () => {
    const { hue } = typicalTint([tintOf(rgb(200, 40, 50)), tintOf(rgb(200, 50, 40)), tintOf(rgb(200, 40, 40))]);
    expect(Math.sin(hue)).toBeCloseTo(0);
    expect(Math.cos(hue)).toBeGreaterThan(0.99);
  });
});

describe('sampleSticker', () => {
  it('ignores what covers less than half the window', () => {
    // A red sticker with a black edge on the left and a white glint on top.
    const size = 21;
    const data = new Uint8ClampedArray(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const c = x < 4 ? [10, 10, 10] : y < 4 ? [250, 250, 250] : [165, 47, 41];
        data.set([...c, 255], (y * size + x) * 4);
      }
    }
    expect(sampleSticker(data, size, 10, 10, 10)).toEqual(rgb(165, 47, 41));
  });

  it('stays inside the image', () => {
    const data = new Uint8ClampedArray(4 * 4 * 4).fill(80);
    expect(sampleSticker(data, 4, 0, 3, 5)).toEqual(rgb(80, 80, 80));
  });
});
