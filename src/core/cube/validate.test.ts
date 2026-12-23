import { describe, expect, it } from 'vitest';
import CubeJS from 'cubejs';
import { Cube2x2 } from './Cube2x2';
import { hasValidCenterArrangement } from './canonicalize';
import { CORNER_INDEXES, EDGE_INDEXES } from './pieces';
import { isSolvable, validateFacelets } from './validate';
import { parseMoves } from './moves';

const SOLVED = 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB';
const TO_U = ['', "x'", 'x2', 'x', "z'", 'z'];
const Y_ROT = ['', 'y', 'y2', "y'"];

/** Put the stickers at `from[i]` where `to[i]` was. */
function move(facelets: string, from: readonly number[], to: readonly number[]): string {
  const out = facelets.split('');
  from.forEach((f, i) => (out[to[i]!] = facelets[f]!));
  return out.join('');
}
const codes = (size: 2 | 3, s: string) => validateFacelets(size, s).map((e) => e.code);

describe('validateFacelets, 3×3', () => {
  it('accepts random cubes held in any of the 24 orientations', () => {
    for (let i = 0; i < 40; i++) {
      const c = CubeJS.random();
      for (const a of TO_U) {
        for (const b of Y_ROT) {
          const held = CubeJS.fromString(c.asString());
          if (a || b) held.move(`${a} ${b}`.trim());
          expect(validateFacelets(3, held.asString())).toEqual([]);
        }
      }
    }
  });

  it('names the colours whose count is off', () => {
    const errors = validateFacelets(3, 'R' + SOLVED.slice(1));
    expect(errors.find((e) => e.code === 'bad_count')!.counts).toEqual([
      { color: 'U', got: 8 },
      { color: 'R', got: 10 },
    ]);
  });

  it('points at the pieces whose colours never meet', () => {
    // The owner's report: white and red swapped on one corner and white on two
    // sides of an edge, with every colour still there nine times.
    const c = CubeJS.random().asString();
    const [corner, edge] = [CORNER_INDEXES[3][3]!, EDGE_INDEXES[9]!];
    let bad = move(c, [corner[0]!, corner[2]!], [corner[2]!, corner[0]!]);
    expect(codes(3, bad)).toEqual(['impossible_pieces']);
    expect(validateFacelets(3, bad)[0]!.stickers).toEqual([...corner]);

    // An edge with the same colour on both sides (swap with a second edge).
    const two = EDGE_INDEXES.find(
      (e) => e !== edge && e.some((i) => c[i] === c[edge[0]!] && c[i] !== c[edge[1]!]),
    )!;
    const same = two.find((i) => c[i] === c[edge[0]!])!;
    bad = move(c, [same, edge[1]!], [edge[1]!, same]);
    const errors = validateFacelets(3, bad);
    expect(errors[0]!.code).toBe('impossible_pieces');
    expect(errors[0]!.stickers).toEqual(expect.arrayContaining([...edge]));
  });

  it('points at a piece that is there twice', () => {
    // Recolour UF's front sticker red and UR's side sticker red: two white-red
    // edges, and the count kept by making DR's red sticker green.
    const s = SOLVED.split('');
    s[19] = 'R'; // UF, front side
    s[16] = 'F'; // DR, right side: now yellow-green like DF
    const errors = validateFacelets(3, s.join(''));
    expect(errors.map((e) => e.code)).toEqual(['duplicate_pieces']);
    expect([...errors[0]!.stickers!].sort((a, b) => a - b)).toEqual([5, 7, 10, 16, 19, 25, 28, 32]);
  });

  it('tells a twisted corner, a flipped edge and two swapped pieces apart', () => {
    for (let i = 0; i < 30; i++) {
      const c = CubeJS.random().asString();
      const corner = CORNER_INDEXES[3][i % 8]!;
      const edge = EDGE_INDEXES[i % 12]!;
      const other = EDGE_INDEXES[(i + 5) % 12]!;
      expect(codes(3, move(c, corner, [corner[1]!, corner[2]!, corner[0]!]))).toEqual(['twisted_corner']);
      expect(codes(3, move(c, corner, [corner[2]!, corner[0]!, corner[1]!]))).toEqual(['twisted_corner']);
      expect(codes(3, move(c, edge, [edge[1]!, edge[0]!]))).toEqual(['flipped_edge']);
      expect(codes(3, move(c, [...edge, ...other], [...other, ...edge]))).toEqual(['swapped_pieces']);
    }
  });

  it('rejects centres that are doubled, mispaired or mirrored', () => {
    const swap = (a: number, b: number) => move(SOLVED, [a, b], [b, a]);
    expect(hasValidCenterArrangement(SOLVED)).toBe(true);
    expect(codes(3, swap(4, 22))).toContain('bad_centers'); // white and green
    expect(hasValidCenterArrangement(swap(13, 40))).toBe(false); // red and orange: a mirror image
    expect(codes(3, swap(13, 40))).toEqual(['bad_centers']);
  });
});

describe('validateFacelets, 2×2', () => {
  it('accepts scrambled cubes, however they are held', () => {
    let cube = Cube2x2.solved();
    for (const m of parseMoves("R U2 F' R' U F2 R U' R L' U D' F B' D2 L B' U R2")) {
      cube = cube.apply(m);
      expect(validateFacelets(2, cube.toFaceletString())).toEqual([]);
    }
  });

  it('rejects impossible, doubled and twisted corners', () => {
    const c = Cube2x2.solved().applyAll(parseMoves("R U2 F' R' U")).toFaceletString();
    const corner = CORNER_INDEXES[2][0]!;
    expect(codes(2, move(c, corner, [corner[1]!, corner[2]!, corner[0]!]))).toEqual(['twisted_corner']);
    const mirrored = move(c, [corner[0]!, corner[1]!], [corner[1]!, corner[0]!]);
    expect(codes(2, mirrored)).toEqual(['impossible_pieces']);
    expect(isSolvable(2, c)).toBe(true);
    expect(isSolvable(2, mirrored)).toBe(false);
  });
});

describe('validateFacelets, 4×4', () => {
  it('still only counts colours', () => {
    const solved = [...'URFDLB'].map((f) => f.repeat(16)).join('');
    expect(validateFacelets(4, solved)).toEqual([]);
    expect(validateFacelets(4, 'R' + solved.slice(1)).map((e) => e.code)).toEqual(['bad_count']);
  });
});
