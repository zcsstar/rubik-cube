import { describe, expect, it } from 'vitest';
import CubeJS from 'cubejs';
import type { FaceLetter } from '../cube/colors';
import type { RGB } from '../colorRecognition/stickerColor';
import { Cube2x2 } from '../cube/Cube2x2';
import { URFDLB } from '../cube/ICube';
import { CORNER_INDEXES, EDGE_INDEXES } from '../cube/pieces';
import { parseMoves } from '../cube/moves';
import { isSolvable } from '../cube/validate';
import { decodeScan, isCertain, type ScannedFace } from './decodeScan';

const SOLVED = 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB';

/** Sticker colours measured in photos of a real cube (iPhone, indoors); blue from an iPad. */
const SEEN: Record<FaceLetter, RGB> = {
  U: { r: 195, g: 195, b: 188 },
  R: { r: 165, g: 47, b: 41 },
  F: { r: 48, g: 97, b: 45 },
  D: { r: 193, g: 180, b: 63 },
  L: { r: 177, g: 67, b: 40 },
  B: { r: 17, g: 72, b: 111 },
};

/** Same sequence of numbers on every run. */
function random(seed: number) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Shoot the faces in the order given by `order` (URFDLB indexes), each turned
 * by some quarter turns. `letters` says what a sticker is, `look` what it looks
 * like at a given photo and position.
 */
function shoot(
  facelets: string,
  { order = [3, 0, 5, 2, 1, 4], turns = [1, 0, 3, 2, 1, 2], look = (l: FaceLetter) => SEEN[l] }: {
    order?: number[];
    turns?: number[];
    look?: (letter: FaceLetter, photo: number, position: number) => RGB;
  } = {},
): ScannedFace[] {
  const nn = facelets.length / 6;
  const n = Math.sqrt(nn);
  return order.map((face, photo) => {
    let stickers = [...facelets.slice(face * nn, (face + 1) * nn)] as FaceLetter[];
    for (let k = 0; k < turns[photo]!; k++) {
      stickers = stickers.map((_, p) => stickers[(n - 1 - (p % n)) * n + Math.floor(p / n)]!);
    }
    return { rgbs: stickers.map((l, p) => look(l, photo, p)) };
  });
}

const scrambled = (moves: string) => {
  const c = CubeJS.fromString(SOLVED);
  c.move(moves);
  return c.asString();
};
const move = (s: string, from: readonly number[], to: readonly number[]) => {
  const out = [...s];
  from.forEach((f, i) => (out[to[i]!] = s[f]!));
  return out.join('');
};

describe('decodeScan, 3×3', () => {
  it('puts photos in any order, turned any way, back on the cube', () => {
    const rnd = random(1);
    for (let i = 0; i < 25; i++) {
      const facelets = CubeJS.random().asString();
      const order = [0, 1, 2, 3, 4, 5].sort(() => rnd() - 0.5);
      const turns = order.map(() => Math.floor(rnd() * 4));
      expect(decodeScan(3, shoot(facelets, { order, turns }))).toEqual({
        ok: true,
        cubes: [{ facelets, unsure: [] }],
      });
    }
  });

  it('copes with a different light on every photo', () => {
    const rnd = random(2);
    for (let i = 0; i < 25; i++) {
      const facelets = CubeJS.random().asString();
      const light = Array.from({ length: 6 }, () => {
        const gain = 0.6 + 0.7 * rnd();
        return [0, 1, 2].map(() => gain * (0.96 + 0.08 * rnd()));
      });
      const look = (l: FaceLetter, photo: number) => ({
        r: SEEN[l].r * light[photo]![0]!,
        g: SEEN[l].g * light[photo]![1]!,
        b: SEEN[l].b * light[photo]![2]!,
      });
      const result = decodeScan(3, shoot(facelets, { look }));
      expect(result.ok && result.cubes.map((c) => c.facelets)).toEqual([facelets]);
    }
  });

  it('puts a sticker right that was read wrong, and points it out', () => {
    const facelets = scrambled("R U R' U' F2 B' L U2 D' F R2 B L' D2");
    const orange = [...facelets].findIndex((l, i) => l === 'L' && i % 9 !== 4);
    // An orange sticker that looks red, a blue one washed out by a reflection.
    for (const [at, looksLike] of [
      [orange, SEEN.R],
      [[...facelets].findIndex((l, i) => l === 'B' && i % 9 !== 4), { r: 205, g: 212, b: 218 }],
    ] as const) {
      const faces = shoot(facelets, { order: [0, 1, 2, 3, 4, 5], turns: [0, 0, 0, 0, 0, 0] });
      (faces[Math.floor(at / 9)]!.rgbs as RGB[])[at % 9] = looksLike;
      expect(decodeScan(3, faces)).toEqual({ ok: true, cubes: [{ facelets, unsure: [at] }] });
    }
  });

  it('asks the user to check once three stickers were read wrong', () => {
    const facelets = scrambled("R U R' U' F2 B' L U2 D' F R2 B L' D2");
    const oranges = [...facelets].flatMap((l, i) => (l === 'L' && i % 9 !== 4 ? [i] : []));
    // A bit redder than orange stickers are, closer to the red ones.
    const reddish = { r: 170, g: 54, b: 41 };
    for (const misread of [1, 2, 3, 4]) {
      const faces = shoot(facelets, { order: [0, 1, 2, 3, 4, 5], turns: [0, 0, 0, 0, 0, 0] });
      const wrong = oranges.slice(0, misread);
      for (const at of wrong) (faces[Math.floor(at / 9)]!.rgbs as RGB[])[at % 9] = reddish;
      const result = decodeScan(3, faces);
      expect(result).toEqual({ ok: true, cubes: [{ facelets, unsure: wrong }] });
      expect(result.ok && isCertain(result.cubes[0]!), `${misread} wrong`).toBe(misread < 3);
    }
  });

  it('reads a cube with a logo on its white centre', () => {
    const facelets = scrambled("F2 L U' B R2 D F' U2 L' B2 R D'");
    const look = (l: FaceLetter, photo: number, p: number) =>
      photo === 1 && p === 4 ? { r: 120, g: 60, b: 150 } : SEEN[l]; // photo 1 is the white face
    const result = decodeScan(3, shoot(facelets, { look }));
    expect(result.ok && result.cubes.map((c) => c.facelets)).toEqual([facelets]);
    expect(result.ok && isCertain(result.cubes[0]!)).toBe(true);
  });

  it('knows a solved cube', () => {
    expect(decodeScan(3, shoot(SOLVED))).toEqual({ ok: true, cubes: [{ facelets: SOLVED, unsure: [] }] });
  });

  it('offers every cube the photos fit when it is a few turns from solved', () => {
    // One turn of the right side and one of the left give the same six photos.
    for (const turn of ['R', "R'", 'U', 'F2', "B'", 'D2', "R U'", 'L2 F', "U R' F"]) {
      const facelets = scrambled(turn);
      const result = decodeScan(3, shoot(facelets));
      expect(result.ok, turn).toBe(true);
      if (!result.ok) continue;
      expect(result.cubes.map((c) => c.facelets), turn).toContain(facelets);
      expect(result.cubes.every((c) => isSolvable(3, c.facelets)), turn).toBe(true);
      if (!turn.includes(' ')) expect(result.cubes, turn).toHaveLength(2);
    }
  });

  it('takes the colours the user set as certain', () => {
    const facelets = scrambled("R U R' U' F2 B' L U2 D' F R2 B L' D2");
    // All of one face lost in a reflection, then set by hand.
    const faces = shoot(facelets, {
      order: [0, 1, 2, 3, 4, 5],
      turns: [0, 0, 0, 0, 0, 0],
      look: (l, photo) => (photo === 2 ? { r: 250, g: 250, b: 250 } : SEEN[l]),
    });
    expect(decodeScan(3, faces).ok).toBe(false);
    const fixed = new Map([...facelets.slice(18, 27)].map((l, p) => [p, l as FaceLetter]));
    faces[2] = { ...faces[2]!, fixed };
    expect(decodeScan(3, faces)).toEqual({ ok: true, cubes: [{ facelets, unsure: [] }] });
  });

  it('notices a face shot twice', () => {
    const faces = shoot(scrambled("R U R' U' F2 B' L U2 D'"));
    faces[4] = { rgbs: [6, 3, 0, 7, 4, 1, 8, 5, 2].map((p) => faces[1]!.rgbs[p]!) };
    expect(decodeScan(3, faces)).toMatchObject({ ok: false, reason: 'same_face', faces: [1, 4] });
  });

  it('says so when the cube was put together wrong', () => {
    const facelets = scrambled("R U R' U' F2 B' L U2 D' F R2 B L' D2");
    const corner = CORNER_INDEXES[3][5]!;
    const [edge, other] = [EDGE_INDEXES[2]!, EDGE_INDEXES[9]!];
    const cases = [
      ['twisted_corner', move(facelets, corner, [corner[1]!, corner[2]!, corner[0]!])],
      ['flipped_edge', move(facelets, edge, [edge[1]!, edge[0]!])],
      ['swapped_pieces', move(facelets, [...edge, ...other], [...other, ...edge])],
    ] as const;
    for (const [reason, wrong] of cases) {
      expect(decodeScan(3, shoot(wrong))).toEqual({ ok: false, reason, faces: [], facelets: wrong });
    }
  });

  it('gives back what it read when too much is off, and says which photos to look at', () => {
    const facelets = scrambled("R U R' U' F2 B' L U2 D' F R2 B L' D2");
    const faces = shoot(facelets, {
      order: [0, 1, 2, 3, 4, 5],
      turns: [0, 0, 0, 0, 0, 0],
      look: (l, photo, p) => (photo === 3 && p !== 4 ? SEEN.F : SEEN[l]),
    });
    const result = decodeScan(3, faces);
    expect(result).toMatchObject({ ok: false, reason: 'misread' });
    if (!result.ok) {
      expect(result.faces[0]).toBe(3);
      expect(result.facelets).toHaveLength(54);
      expect([4, 13, 22, 31, 40, 49].map((i) => result.facelets[i]).join('')).toBe('URFDLB');
    }
  });

  it('answers quickly even for photos of no cube at all', () => {
    const rnd = random(3);
    const faces = Array.from({ length: 6 }, () => ({
      rgbs: Array.from({ length: 9 }, () => SEEN[URFDLB[Math.floor(rnd() * 6)]!]),
    }));
    const start = performance.now();
    expect(decodeScan(3, faces).ok).toBe(false);
    expect(performance.now() - start).toBeLessThan(5000);
  });
});

/** All 24 ways to hold a 2×2, by turning two opposite sides together. */
function heldAnyWay(facelets: string): Set<string> {
  const out = new Set([facelets]);
  for (const s of out) {
    for (const turn of ["R L'", "U D'"]) {
      out.add(Cube2x2.fromFacelets(s).applyAll(parseMoves(turn)).toFaceletString());
    }
  }
  return out;
}

describe('decodeScan, 2×2', () => {
  const cube = (moves: string) => Cube2x2.solved().applyAll(parseMoves(moves)).toFaceletString();

  it('finds the cube from photos in any order, turned any way', () => {
    const rnd = random(4);
    const names = [...'URFDLB'].flatMap((f) => [f, f + '2', f + "'"]);
    let single = 0;
    for (let i = 0; i < 40; i++) {
      const facelets = cube(Array.from({ length: 14 }, () => names[Math.floor(rnd() * 18)]).join(' '));
      const order = [0, 1, 2, 3, 4, 5].sort(() => rnd() - 0.5);
      const turns = order.map(() => Math.floor(rnd() * 4));
      const result = decodeScan(2, shoot(facelets, { order, turns }));
      expect(result.ok).toBe(true);
      if (!result.ok) continue;
      const ways = heldAnyWay(facelets);
      expect(ways.size).toBe(24);
      expect(result.cubes.filter((c) => ways.has(c.facelets))).toHaveLength(1);
      if (result.cubes.length === 1) single++;
      // Held with the white-red-green corner at the top right front.
      for (const c of result.cubes) expect(c.facelets[3]! + c.facelets[4]! + c.facelets[9]!).toBe('URF');
    }
    expect(single).toBeGreaterThan(30);
  });

  it('marks the right sticker after turning the cube upright', () => {
    const facelets = cube("R U2 F' R' U F2 R U' R L' U D'");
    const faces = shoot(facelets, { order: [2, 0, 1, 5, 4, 3], turns: [1, 0, 2, 3, 0, 1] });
    const at = faces[3]!.rgbs.findIndex((c) => c === SEEN.L || c === SEEN.B);
    (faces[3]!.rgbs as RGB[])[at] = { r: 210, g: 210, b: 205 };
    const result = decodeScan(2, faces);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const ways = heldAnyWay(facelets);
    const right = result.cubes.find((c) => ways.has(c.facelets))!;
    expect(right.unsure).toHaveLength(1);
    expect(['L', 'B']).toContain(right.facelets[right.unsure[0]!]);
  });

  it('tells the face that was shot twice from faces that are really alike', () => {
    // Here every face looks the same as the one opposite.
    const faces = shoot(cube('R2 F2'), { order: [0, 1, 2, 3, 4, 5], turns: [0, 1, 2, 3, 0, 1] });
    faces[2] = faces[1]!;
    expect(decodeScan(2, faces)).toMatchObject({ ok: false, reason: 'same_face', faces: [1, 2] });
  });

  it('knows a solved cube, and a twisted corner', () => {
    expect(decodeScan(2, shoot(cube('')))).toEqual({
      ok: true,
      cubes: [{ facelets: cube(''), unsure: [] }],
    });
    const corner = CORNER_INDEXES[2][6]!;
    const twisted = move(cube("R U2 F' R' U F2 R U' R"), corner, [corner[1]!, corner[2]!, corner[0]!]);
    expect(decodeScan(2, shoot(twisted))).toMatchObject({ ok: false, reason: 'twisted_corner' });
  });
});
