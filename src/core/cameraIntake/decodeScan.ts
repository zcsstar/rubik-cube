import type { FaceLetter } from '../cube/colors';
import { URFDLB } from '../cube/ICube';
import {
  CORNER_COLORS,
  EDGE_COLORS,
  EDGE_STICKERS,
  cornerStickers,
  permutationParity,
  reachabilityProblem,
  type PlacedPiece,
  type ReachabilityProblem,
} from '../cube/pieces';
import {
  CAMERA_TINTS,
  tintDistance,
  tintOf,
  typicalTint,
  type RGB,
  type Tint,
} from '../colorRecognition/stickerColor';

/**
 * Six photos of a cube's faces → the cube.
 *
 * The user shoots the faces in any order and holds each one any way up, in
 * whatever light there is. So three things are unknown: which photo belongs on
 * which side, how far each is turned, and — red against orange above all —
 * some of the colours. They are settled together: of all the ways to put the
 * photos on a cube, take the one where the 8 corners and 12 edges of a real
 * cube, each used once and in an arrangement that turning can solve, explain
 * the measured colours best.
 *
 * That makes the cube its own proofreader. Two different solvable cubes differ
 * in at least three stickers, so one that was misread doesn't fit any cube and
 * is put right, instead of failing the whole scan.
 */

/** What one photo of a face gave us. */
export interface ScannedFace {
  /** The colour measured on each sticker, row-major, the way up it was shot. */
  readonly rgbs: readonly RGB[];
  /** Colours the user set by hand (position → letter). Taken as certain. */
  readonly fixed?: ReadonlyMap<number, FaceLetter>;
}

export interface ScannedCube {
  /**
   * URFDLB facelets of the cube held with white up and green in front. A 2×2
   * has no centres to go by: it is held with its white-red-green corner at the
   * top right front, white up.
   */
  facelets: string;
  /** Indexes into `facelets` that the camera read differently or wasn't sure of. */
  unsure: number[];
}

/**
 * Whether a cube can be solved without the user checking it first. One or two
 * stickers read differently (a reflection, a logo) leave no doubt: the rest of
 * the cube settles them, as cubes differ in at least three.
 */
export const isCertain = (cube: ScannedCube): boolean => cube.unsure.length < 3;

export type ScanResult =
  | {
      ok: true;
      /**
       * Every cube the photos fit. Mostly one. A cube a few turns from solved
       * has faces that fit more than one way (after one turn of the right side,
       * the same six photos also show a turned left side), and no retake can
       * tell those apart; only the user can.
       */
      cubes: ScannedCube[];
    }
  | {
      ok: false;
      reason: 'same_face' | 'misread' | ReachabilityProblem;
      /** The photos to look at first (indexes into the input). */
      faces: number[];
      /** What the camera read, with the photos turned the way they fit best. */
      facelets: string;
    };

/** One sticker can't count against a cube by more than this (five times the usual spread). */
const MAX_COST = 25;
/** Cost of going against a colour the user set. */
const FIXED_COST = 1e4;
/**
 * How far the best cube may go against the colours as read: about two stickers
 * read as a completely different colour, or several close calls. Beyond that
 * it would be a guess.
 */
const MAX_COST_OF_CUBE = 55;
/** At this cost or less, nothing but a close call or two was read differently. */
const CLEAN_READING = 6;
/** Cubes this close in cost can't be told apart by the photos: let the user say. */
const CLOSE_CALL = 6;

export function decodeScan(n: 2 | 3, faces: readonly ScannedFace[]): ScanResult {
  const scan = readScan(n, faces);
  const { fits, loose, cost } = decodeWithin(MAX_COST_OF_CUBE, n, scan);

  // Every sticker fits a real piece, each piece is there once, and still no
  // sequence of turns solves it: the cube itself was put together wrong.
  if (loose?.problem && loose.cost <= CLEAN_READING) {
    if (fits.length === 0 || fits[0]!.cost > loose.cost + CLOSE_CALL) {
      return { ok: false, reason: loose.problem, faces: [], facelets: loose.facelets };
    }
  }
  return fits.length > 0 ? accepted(n, scan, fits, cost) : rejected(n, scan);
}

// ---------------------------------------------------------------------------
// The photos as numbers. Stickers are numbered photo by photo, colours are
// indexes into URFDLB.

interface Scan {
  tints: Tint[];
  /** By sticker: the colour the user set, or -1. */
  fixed: number[];
}

function readScan(n: number, faces: readonly ScannedFace[]): Scan {
  if (faces.length !== 6 || faces.some((f) => f.rgbs.length !== n * n)) {
    throw new Error(`decodeScan needs six faces of ${n * n} stickers`);
  }
  return {
    tints: faces.flatMap((f) => f.rgbs.map(tintOf)),
    fixed: faces.flatMap((f) =>
      f.rgbs.map((_, p) => (f.fixed?.has(p) ? URFDLB.indexOf(f.fixed.get(p)!) : -1)),
    ),
  };
}

type Tints = readonly Tint[]; // by colour index
const TYPICAL: Tints = URFDLB.map((f) => CAMERA_TINTS[f]);

/** cost[sticker * 6 + colour]: how much less a sticker looks like that colour than like its nearest. */
function costsFor(scan: Scan, tints: Tints, most = MAX_COST): Float64Array {
  const cost = new Float64Array(scan.tints.length * 6);
  scan.tints.forEach((tint, s) => {
    let least = Infinity;
    for (let c = 0; c < 6; c++) {
      const d =
        scan.fixed[s] === -1
          ? Math.min(most, tintDistance(tint, tints[c]!))
          : scan.fixed[s] === c
            ? 0
            : FIXED_COST;
      cost[s * 6 + c] = d;
      least = Math.min(least, d);
    }
    for (let c = 0; c < 6; c++) cost[s * 6 + c]! -= least;
  });
  return cost;
}

function nearestColors(cost: Float64Array): number[] {
  return Array.from({ length: cost.length / 6 }, (_, s) => cost.subarray(s * 6, s * 6 + 6).indexOf(0));
}

/**
 * What the six colours look like in this light, going by nothing but that each
 * covers as many stickers as the others. (Centres alone are a poor guide: one
 * may have a logo or a reflection on it.)
 */
function groupTints(scan: Scan): Tints {
  let tints = TYPICAL;
  for (let round = 0; round < 4; round++) {
    tints = tintsOf(scan, evenColors(costsFor(scan, tints, Infinity)), tints);
  }
  return tints;
}

/** By sticker: its colour, when each colour is to have as many as the others. */
function evenColors(cost: Float64Array): number[] {
  const stickers = cost.length / 6;
  const count = stickers / 6;
  // One column per sticker of each colour, so a plain matching keeps the counts.
  const slots = Array.from({ length: stickers }, (_, s) =>
    Array.from({ length: stickers }, (_, i) => cost[s * 6 + Math.floor(i / count)]!),
  );
  return assign(slots).map((i) => Math.floor(i / count));
}

function tintsOf(scan: Scan, letters: readonly number[], previous: Tints): Tints {
  return previous.map((tint, c) => {
    const members = scan.tints.filter((_, s) => letters[s] === c);
    return members.length > 0 ? typicalTint(members) : tint;
  });
}

// ---------------------------------------------------------------------------
// Decoding

interface Attempt {
  /** The solvable cubes that fit about equally well, best first. Empty if none is within the limit. */
  fits: Fit[];
  loose: Loose | null;
  cost: Float64Array;
}

/** The best fit of real pieces without asking whether turning can solve it. */
interface Loose {
  cost: number;
  facelets: string;
  problem: ReachabilityProblem | null;
}

/** Fit, take the colours from the fit, and fit again until nothing changes. */
function decodeWithin(limit: number, n: 2 | 3, scan: Scan): Attempt {
  let tints = groupTints(scan);
  let letters = '';
  for (let round = 0; ; round++) {
    const cost = costsFor(scan, tints);
    // The first idea of the colours may be a bit off, so the first fit gets some room.
    const attempt = { cost, ...fitCube(n, cost, round === 0 ? limit + 30 : limit) };
    const best = attempt.fits[0];
    if (!best) return attempt;
    tints = tintsOf(scan, best.letters, tints);
    if (round === 3 || best.letters.join() === letters) {
      return makesSense(tints) ? attempt : { cost, fits: [], loose: null };
    }
    letters = best.letters.join();
  }
}

/**
 * Whether the colours of a fit are what they are called. The photos of a cube a
 * few turns from solved also fit its mirror image, with two opposite colours
 * swapped. But whatever the light does to them, white stays the palest and the
 * others come in rainbow order.
 */
function makesSense(tints: Tints): boolean {
  const [white, red, green, yellow, orange, blue] = tints as [Tint, Tint, Tint, Tint, Tint, Tint];
  const rainbow = [red, orange, yellow, green, blue];
  // Counted from pink, so that red doesn't wrap around.
  const hues = rainbow.map((t) => (t.hue + Math.PI / 3 + 2 * Math.PI) % (2 * Math.PI));
  return (
    hues.every((hue, i) => i === 0 || hue > hues[i - 1]!) && rainbow.every((t) => t.sat > white.sat)
  );
}

/** Nobody finds their cube among more than this. */
const MOST_CHOICES = 8;

function accepted(n: 2 | 3, scan: Scan, fits: Fit[], cost: Float64Array): ScanResult {
  // With every colour certain, the photos of a cube a few turns from solved go
  // together in a handful of ways. More than that come from poor light, where
  // several stickers could be another colour: then go by the likeliest colours.
  const [likeliest] = fits;
  const choices =
    fits.length > MOST_CHOICES
      ? fits.filter((fit) => fit.letters.every((letter, s) => letter === likeliest!.letters[s]))
      : fits;
  const cubes = choices.map(({ facelets, letters, at }) => {
    const close = letters.map((letter, s) => {
      if (scan.fixed[s] !== -1) return false;
      return URFDLB.some((_, c) => c !== letter && cost[s * 6 + c]! - cost[s * 6 + letter]! < 2);
    });
    // One or two close calls are settled by the rest of the cube, as cubes
    // differ in at least three stickers. With more, it could be another cube.
    const doubt = close.filter(Boolean).length >= 3;
    const unsure = at.flatMap((s, i) =>
      cost[s * 6 + letters[s]!]! > 0 || (doubt && close[s]) ? [i] : [],
    );
    return { facelets, unsure };
  });
  return { ok: true, cubes: n === 2 ? heldAlike(cubes) : cubes };
}

/** Too much is off to trust any cube: hand back what was read, and say which photos to look at. */
function rejected(n: 2 | 3, scan: Scan): ScanResult {
  // The stickers don't add up, so take each for what it looks most like.
  let tints = TYPICAL;
  for (let round = 0; round < 3; round++) {
    tints = tintsOf(scan, nearestColors(costsFor(scan, tints, Infinity)), tints);
  }
  const cost = costsFor(scan, tints);
  const nearest = nearestColors(cost);
  const { letters, at } = fitCube(n, cost, Infinity, GUESS).fits[0]!;
  const isCentre = (i: number) => n === 3 && i % 9 === 4;
  const facelets = at.map((s, i) => URFDLB[isCentre(i) ? letters[s]! : nearest[s]!]).join('');

  const twins = sameFaceTwice(n, scan, nearest);
  if (twins) return { ok: false, reason: 'same_face', faces: twins, facelets };

  const misread = [0, 0, 0, 0, 0, 0];
  letters.forEach((letter, s) => {
    if (letter !== nearest[s]) misread[Math.floor(s / (n * n))]!++;
  });
  const faces = [0, 1, 2, 3, 4, 5]
    .filter((f) => misread[f]! > 0)
    .sort((a, b) => misread[b]! - misread[a]!)
    .slice(0, 3);
  return { ok: false, reason: 'misread', faces, facelets };
}

/** Two photos with the same stickers, up to a turn: one face shot twice. */
function sameFaceTwice(n: 2 | 3, scan: Scan, nearest: readonly number[]): [number, number] | null {
  const nn = n * n;
  const looksLike = (a: number, b: number) =>
    TURNED[n].some((turned) =>
      turned.every((from, p) => tintDistance(scan.tints[a * nn + p]!, scan.tints[b * nn + from]!) < 8),
    );
  // A 2×2 can have faces that really are alike. The one shot twice is made of
  // the colours there are too many of.
  const crowd = nearest.map((color) => nearest.filter((c) => c === color).length);
  let twins: [number, number] | null = null;
  let most = 0;
  for (let a = 0; a < 6; a++) {
    const crowded = crowd.slice(a * nn, (a + 1) * nn).reduce((sum, x) => sum + x, 0);
    for (let b = a + 1; b < 6; b++) {
      if (crowded > most && looksLike(a, b)) [twins, most] = [[a, b], crowded];
    }
  }
  return twins;
}

// ---------------------------------------------------------------------------
// Fitting a real cube onto the photos

interface Fit {
  cost: number;
  facelets: string;
  /** By facelet index: the sticker that is there. */
  at: number[];
  /** By sticker: its colour in this fit. */
  letters: number[];
}

/** TURNED[n][k][p]: the sticker that shows at position p once a photo is turned k quarter turns clockwise. */
const TURNED: Readonly<Record<2 | 3, readonly (readonly number[])[]>> = { 2: turned(2), 3: turned(3) };
function turned(n: number): number[][] {
  const quarter = Array.from({ length: n * n }, (_, p) => (n - 1 - (p % n)) * n + Math.floor(p / n));
  const out = [Array.from({ length: n * n }, (_, p) => p)];
  for (let k = 1; k < 4; k++) out.push(quarter.map((p) => out[k - 1]![p]!));
  return out;
}

const letterIndex = (f: FaceLetter) => URFDLB.indexOf(f);
/** The colours a corner shows, by piece * 3 + twist; an edge, by piece * 2 + flip. */
const CORNER_LETTERS = CORNER_COLORS.flatMap((colors) =>
  [0, 1, 2].map((turn) => [0, 1, 2].map((i) => letterIndex(colors[(i - turn + 3) % 3]!))),
);
const EDGE_LETTERS = EDGE_COLORS.flatMap(([a, b]) => [
  [letterIndex(a), letterIndex(b)],
  [letterIndex(b), letterIndex(a)],
]);

/** Sides are filled in this order, so that corners and edges complete early and bad starts are dropped. */
const FILL_ORDER = [0, 1, 2, 4, 5, 3];

interface Spot {
  /** Facelet indexes of the piece's stickers. */
  at: number[];
  letters: readonly (readonly number[])[];
}

/** By n, then by how many sides are filled: the spots completed by the last one. */
const SPOTS: Readonly<Record<2 | 3, { corners: Spot[]; edges: Spot[]; completedBy: Spot[][] }>> = {
  2: spots(2),
  3: spots(3),
};
function spots(n: 2 | 3) {
  const toSpot = (letters: Spot['letters']) => (stickers: readonly (readonly [number, number])[]) => ({
    at: stickers.map(([f, p]) => f * n * n + p),
    letters,
  });
  const corners = cornerStickers(n).map(toSpot(CORNER_LETTERS));
  const edges = n === 3 ? EDGE_STICKERS.map(toSpot(EDGE_LETTERS)) : [];
  const completedBy: Spot[][] = FILL_ORDER.map(() => []);
  for (const spot of [...corners, ...edges]) {
    const last = Math.max(...spot.at.map((i) => FILL_ORDER.indexOf(Math.floor(i / (n * n)))));
    completedBy[last]!.push(spot);
  }
  return { corners, edges, completedBy };
}

/** All the solvable cubes that go with the photos about as well as the best one does. */
function fitCube(
  n: 2 | 3,
  cost: Float64Array,
  limit: number,
  effort = THOROUGH,
): Omit<Attempt, 'cost'> {
  // A cube has as much of each colour as of the others. When that alone costs
  // too much (say, a face was shot twice), there is no need to look any further.
  const even = evenColors(cost).reduce((sum, color, s) => sum + cost[s * 6 + color]!, 0);
  if (even > limit) return { fits: [], loose: null };

  // A photo that looks the same after a turn needs only one of the two. The
  // faces of a nearly solved cube are like that, and trying every turn of them
  // all would take seconds. It misses a cube only if a clear sticker was read
  // wrong and left such a pattern, so look again if nothing fits.
  const turns = differentTurns(n, cost);
  const quick = search(n, cost, limit, turns, effort);
  return quick.fits.length > 0 || turns.every((t) => t === 4)
    ? quick
    : search(n, cost, limit, [4, 4, 4, 4, 4, 4], effort);
}

/** By photo: how many of its four turns look different (all, if any sticker is in doubt). */
function differentTurns(n: 2 | 3, cost: Float64Array): number[] {
  const nn = n * n;
  const nearest = nearestColors(cost);
  const isClear = (s: number) =>
    URFDLB.every((_, c) => c === nearest[s] || cost[s * 6 + c]! > CLEAN_READING + CLOSE_CALL);
  return [0, 1, 2, 3, 4, 5].map((photo) => {
    const first = photo * nn;
    const looksSame = (turn: number) =>
      TURNED[n][turn]!.every((from, p) => nearest[first + from] === nearest[first + p]);
    if (!TURNED[n][0]!.every((p) => isClear(first + p))) return 4;
    return looksSame(1) ? 1 : looksSame(2) ? 2 : 4;
  });
}

/**
 * Photos that show no cube at all can go together in millions of ways, so stop
 * somewhere. With photos of a real cube, even in poor light, it is found well
 * before this.
 */
const THOROUGH = { steps: 40_000, tries: 4000 };
/** When there is no cube to be found: enough for a fair idea of what goes where. */
const GUESS = { steps: 5000, tries: 300 };

function search(
  n: 2 | 3,
  cost: Float64Array,
  limit: number,
  turns: readonly number[],
  effort: typeof THOROUGH,
): Omit<Attempt, 'cost'> {
  const nn = n * n;
  const { corners, edges, completedBy } = SPOTS[n];
  const at = new Array<number>(6 * nn).fill(0);
  const costsAt = spotCosts(n, cost);
  const toCome = centresToCome(n, cost);
  const fits = new Map<string, Fit>();
  let loose: Loose | null = null;
  let tries = 0;
  let steps = 0;
  /** Anything above this is out: the limit, or a close call above the best so far. */
  let ceiling = limit;

  /** With all six sides filled, give every spot a piece of its own. */
  const placePieces = (centres: number) => {
    const cornerCosts = corners.map((spot) => costsAt(at, spot));
    const c = cheapestPieces(cornerCosts);
    if (centres + c.cost > ceiling) return;
    const edgeCosts = edges.map((spot) => costsAt(at, spot));
    const e = cheapestPieces(edgeCosts);
    const least = centres + c.cost + e.cost;
    if (least > ceiling) return;
    if (!loose || least < loose.cost) {
      loose = {
        cost: least,
        facelets: paint(n, corners, edges, c.pieces, e.pieces),
        problem: reachabilityProblem(c.pieces, e.pieces),
      };
    }
    const solvable = makeSolvable(cornerCosts, edgeCosts, c, e);
    const total = centres + solvable.cost;
    if (total > ceiling) return;
    ceiling = Math.min(ceiling, total + CLOSE_CALL);
    const facelets = paint(n, corners, edges, solvable.corners, solvable.edges);
    if (total >= (fits.get(facelets)?.cost ?? Infinity)) return;
    const letters = new Array<number>(6 * nn);
    at.forEach((s, i) => (letters[s] = letterIndex(facelets[i] as FaceLetter)));
    fits.set(facelets, { cost: total, facelets, at: [...at], letters });
  };

  const put = (side: number, photo: number, turn: number) => {
    const from = TURNED[n][turn]!;
    for (let p = 0; p < nn; p++) at[side * nn + p] = photo * nn + from[p]!;
  };
  /** `used` has a bit for every photo that is already on the cube. */
  const fill = (depth: number, used: number, centres: number, soFar: number) => {
    steps++;
    if (depth === 6) {
      tries++;
      placePieces(centres);
      return;
    }
    const side = FILL_ORDER[depth]!;
    const options: { photo: number; turn: number; centre: number; total: number }[] = [];
    // How the whole cube is held makes no difference to a 2×2, so its first
    // photo can stay on top, the way it was shot.
    const held = n === 2 && depth === 0;
    for (let photo = 0; photo < (held ? 1 : 6); photo++) {
      if (used & (1 << photo)) continue;
      const centre = n === 3 ? cost[(photo * nn + 4) * 6 + side]! : 0;
      for (let turn = 0; turn < (held ? 1 : turns[photo]!); turn++) {
        put(side, photo, turn);
        let total = soFar + centre;
        for (const spot of completedBy[depth]!) total += costsAt(at, spot).least;
        options.push({ photo, turn, centre, total });
      }
    }
    const atLeast = (o: (typeof options)[number]) => o.total + toCome[used | (1 << o.photo)]!;
    options.sort((a, b) => atLeast(a) - atLeast(b));
    for (const option of options) {
      if (atLeast(option) > ceiling || tries >= effort.tries || steps >= effort.steps) break;
      put(side, option.photo, option.turn);
      fill(depth + 1, used | (1 << option.photo), centres + option.centre, option.total);
    }
  };
  fill(0, 0, 0, 0);

  return {
    fits: [...fits.values()].filter((f) => f.cost <= ceiling).sort((a, b) => a.cost - b.cost),
    loose,
  };
}

interface SpotCosts {
  /** By piece, then turn: what it would cost to have it on this spot. */
  of: number[][];
  /** By piece: the same, turned the way it fits best. */
  byPiece: number[];
  /** For the best piece, whichever other spots want it. */
  least: number;
}

/** The search asks about the same few stickers over and over, so remember what they cost. */
function spotCosts(n: 2 | 3, cost: Float64Array) {
  // The stickers on corners are numbered 0–23, those on edges too. (3×3: a face
  // has its corners at 0 2 6 8 and its edges at 1 3 5 7.)
  const numberOf = Array.from({ length: cost.length / 6 }, (_, s) =>
    n === 2 ? s : Math.floor(s / 9) * 4 + [0, 0, 1, 1, 0, 2, 2, 3, 3][s % 9]!,
  );
  const known = new Array<SpotCosts | undefined>(24 ** 3 + 24 ** 2);
  return (at: readonly number[], spot: Spot): SpotCosts => {
    const turns = spot.at.length;
    let key = turns === 3 ? 0 : 24;
    for (let i = 0; i < turns; i++) key = key * 24 + numberOf[at[spot.at[i]!]!]!;
    const before = known[key];
    if (before) return before;
    const of: number[][] = [];
    spot.letters.forEach((letters, i) => {
      let sum = 0;
      for (let j = 0; j < turns; j++) sum += cost[at[spot.at[j]!]! * 6 + letters[j]!]!;
      if (i % turns === 0) of.push([]);
      of.at(-1)!.push(sum);
    });
    const byPiece = of.map((byTurn) => Math.min(...byTurn));
    return (known[key] = { of, byPiece, least: Math.min(...byPiece) });
  };
}

/** By which photos are on the cube (a bit each): the least that the centres of the others can cost. */
function centresToCome(n: 2 | 3, cost: Float64Array): number[] {
  const out = new Array<number>(64).fill(0);
  if (n === 2) return out;
  const photos = [0, 1, 2, 3, 4, 5];
  for (let used = 62; used >= 0; used--) {
    const side = FILL_ORDER[photos.filter((p) => used & (1 << p)).length]!;
    const left = photos.filter((p) => !(used & (1 << p)));
    out[used] = Math.min(...left.map((p) => cost[(p * 9 + 4) * 6 + side]! + out[used | (1 << p)]!));
  }
  return out;
}

interface Pieces {
  cost: number;
  pieces: PlacedPiece[];
}

/** One piece per spot, each used once, at the least total cost; turns as they fit best. */
function cheapestPieces(costs: readonly SpotCosts[]): Pieces {
  if (costs.length === 0) return { cost: 0, pieces: [] };
  let cost = 0;
  const pieces = assign(costs.map((spot) => spot.byPiece)).map((piece, i) => {
    const { of, byPiece } = costs[i]!;
    cost += byPiece[piece]!;
    return { piece, turn: of[piece]!.indexOf(byPiece[piece]!) };
  });
  return { cost, pieces };
}

/**
 * The cheapest change that makes an arrangement solvable: turns that add up,
 * and one more swap of two corners or two edges when their parities differ.
 */
function makeSolvable(
  cornerCosts: readonly SpotCosts[],
  edgeCosts: readonly SpotCosts[],
  c: Pieces,
  e: Pieces,
): { cost: number; corners: PlacedPiece[]; edges: PlacedPiece[] } {
  if (!reachabilityProblem(c.pieces, e.pieces)) {
    return { cost: c.cost + e.cost, corners: c.pieces, edges: e.pieces };
  }
  const cp = c.pieces.map((p) => p.piece);
  const ep = e.pieces.map((p) => p.piece);
  const corners = turnsAddingUp(cornerCosts, cp, 3);
  const edges = turnsAddingUp(edgeCosts, ep, 2);
  if (ep.length === 0 || permutationParity(cp) === permutationParity(ep)) {
    return { cost: corners.cost + edges.cost, corners: corners.pieces, edges: edges.pieces };
  }
  const otherCorners = cheapestSwap(cornerCosts, cp, 3);
  const otherEdges = cheapestSwap(edgeCosts, ep, 2);
  return otherCorners.cost + edges.cost < corners.cost + otherEdges.cost
    ? { cost: otherCorners.cost + edges.cost, corners: otherCorners.pieces, edges: edges.pieces }
    : { cost: corners.cost + otherEdges.cost, corners: corners.pieces, edges: otherEdges.pieces };
}

/** The cheapest arrangement that is one swap of two pieces away. */
function cheapestSwap(costs: readonly SpotCosts[], perm: readonly number[], turns: number): Pieces {
  const least = (spot: number, piece: number) => costs[spot]!.byPiece[piece]!;
  const now = perm.map((piece, i) => least(i, piece));
  const total = now.reduce((sum, c) => sum + c, 0);
  let best: Pieces = { cost: Infinity, pieces: [] };
  for (let i = 0; i < perm.length; i++) {
    for (let j = i + 1; j < perm.length; j++) {
      // What it costs before the turns have to add up; mostly that rules it out.
      const swapped = total - now[i]! - now[j]! + least(i, perm[j]!) + least(j, perm[i]!);
      if (swapped >= best.cost) continue;
      const other = [...perm];
      [other[i], other[j]] = [other[j]!, other[i]!];
      const option = turnsAddingUp(costs, other, turns);
      if (option.cost < best.cost) best = option;
    }
  }
  return best;
}

/** The cheapest turns for pieces already placed whose total is a multiple of `turns`. */
function turnsAddingUp(costs: readonly SpotCosts[], perm: readonly number[], turns: number): Pieces {
  // totals[r]: the cheapest choice so far whose turns add up to r.
  let totals: { cost: number; chosen: number[] }[] = Array.from({ length: turns }, (_, r) => ({
    cost: r === 0 ? 0 : Infinity,
    chosen: [],
  }));
  perm.forEach((piece, i) => {
    totals = totals.map((_, r) => {
      let best = { cost: Infinity, chosen: [] as number[] };
      for (let t = 0; t < turns; t++) {
        const from = totals[(r - t + turns) % turns]!;
        const cost = from.cost + costs[i]!.of[piece]![t]!;
        if (cost < best.cost) best = { cost, chosen: [...from.chosen, t] };
      }
      return best;
    });
  });
  const { cost, chosen } = totals[0]!;
  return { cost, pieces: perm.map((piece, i) => ({ piece, turn: chosen[i]! })) };
}

function paint(
  n: 2 | 3,
  corners: readonly Spot[],
  edges: readonly Spot[],
  cornerPieces: readonly PlacedPiece[],
  edgePieces: readonly PlacedPiece[],
): string {
  const out = URFDLB.flatMap((f) => new Array<string>(n * n).fill(f));
  const put = (spots: readonly Spot[], pieces: readonly PlacedPiece[], turns: number) =>
    spots.forEach((spot, i) => {
      const letters = spot.letters[pieces[i]!.piece * turns + pieces[i]!.turn]!;
      spot.at.forEach((where, j) => (out[where] = URFDLB[letters[j]!]!));
    });
  put(corners, cornerPieces, 3);
  put(edges, edgePieces, 2);
  return out.join('');
}

/**
 * Minimum-cost matching of rows to columns (Hungarian algorithm with
 * potentials); returns the column for each row. Rows ≤ columns.
 */
function assign(cost: readonly (readonly number[])[]): number[] {
  const rows = cost.length;
  const cols = cost[0]!.length;
  // Mostly every row's cheapest column is a different one, and that's the answer.
  const greedy = cost.map((row) => row.indexOf(Math.min(...row)));
  if (new Set(greedy).size === rows) return greedy;

  const u = new Array<number>(rows + 1).fill(0);
  const v = new Array<number>(cols + 1).fill(0);
  const rowOf = new Array<number>(cols + 1).fill(0);
  const way = new Array<number>(cols + 1).fill(0);
  for (let i = 1; i <= rows; i++) {
    rowOf[0] = i;
    let j0 = 0;
    const slack = new Array<number>(cols + 1).fill(Infinity);
    const seen = new Array<boolean>(cols + 1).fill(false);
    do {
      seen[j0] = true;
      const i0 = rowOf[j0]!;
      let delta = Infinity;
      let j1 = 0;
      for (let j = 1; j <= cols; j++) {
        if (seen[j]) continue;
        const reduced = cost[i0 - 1]![j - 1]! - u[i0]! - v[j]!;
        if (reduced < slack[j]!) {
          slack[j] = reduced;
          way[j] = j0;
        }
        if (slack[j]! < delta) {
          delta = slack[j]!;
          j1 = j;
        }
      }
      for (let j = 0; j <= cols; j++) {
        if (seen[j]) {
          u[rowOf[j]!]! += delta;
          v[j]! -= delta;
        } else {
          slack[j]! -= delta;
        }
      }
      j0 = j1;
    } while (rowOf[j0] !== 0);
    do {
      const j1 = way[j0]!;
      rowOf[j0] = rowOf[j1]!;
      j0 = j1;
    } while (j0);
  }
  const out = new Array<number>(rows).fill(-1);
  for (let j = 1; j <= cols; j++) if (rowOf[j]! > 0) out[rowOf[j]! - 1] = j - 1;
  return out;
}

// ---------------------------------------------------------------------------
// 2×2: the same cube held another way is not another answer

/** Turn every 2×2 so that its white-red-green corner sits at the top right front, and drop repeats. */
function heldAlike(cubes: ScannedCube[]): ScannedCube[] {
  const out = new Map<string, ScannedCube>();
  for (const { facelets, unsure } of cubes) {
    const held = HELD_2X2.find(
      (from) => facelets[from[3]!] === 'U' && facelets[from[4]!] === 'R' && facelets[from[9]!] === 'F',
    )!;
    const upright = held.map((i) => facelets[i]).join('');
    if (!out.has(upright)) {
      out.set(upright, { facelets: upright, unsure: held.flatMap((from, i) => (unsure.includes(from) ? [i] : [])) });
    }
  }
  return [...out.values()];
}

/** The 24 ways to hold a 2×2: for each, the facelet that shows at every index. */
const HELD_2X2: readonly (readonly number[])[] = (() => {
  const face = (f: number, order: readonly number[]) => order.map((p) => f * 4 + p);
  const [same, cw, ccw, half] = [[0, 1, 2, 3], [2, 0, 3, 1], [1, 3, 0, 2], [3, 2, 1, 0]] as const;
  const [U, R, F, D, L, B] = [0, 1, 2, 3, 4, 5] as const;
  // The whole cube turned like R, and like U; listed in URFDLB order.
  const x = [face(F, same), face(R, cw), face(D, same), face(B, half), face(L, ccw), face(U, half)].flat();
  const y = [face(U, cw), face(B, same), face(R, same), face(D, ccw), face(F, same), face(L, same)].flat();
  const held = [Array.from({ length: 24 }, (_, i) => i)];
  const seen = new Set([held[0]!.join()]);
  for (const from of held) {
    for (const turn of [x, y]) {
      const next = turn.map((i) => from[i]!);
      if (!seen.has(next.join())) held.push(next);
      seen.add(next.join());
    }
  }
  return held;
})();
