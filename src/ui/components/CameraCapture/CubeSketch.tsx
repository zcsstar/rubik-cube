import type { FaceLetter } from '@core/cube/colors';
import { FACE_COLORS } from '@core/cube/colors';
import { faceOffset } from '@core/cube/ICube';

/** The corner a cube is looked at from: the one between U, F and R, or the one opposite. */
export type Viewpoint = 'front' | 'back';

/** The three faces that show: on top, then left and right below it. */
export const VISIBLE_FACES: Record<Viewpoint, readonly [FaceLetter, FaceLetter, FaceLetter]> = {
  front: ['U', 'F', 'R'],
  back: ['D', 'L', 'B'],
};

type Point = readonly [number, number, number];

/** The top left corner of the sticker in row r, column c: x to the right, y up, z to the front. */
const CORNER: Record<FaceLetter, (n: number, r: number, c: number) => Point> = {
  U: (n, r, c) => [c, n, r],
  R: (n, r, c) => [n, n - r, n - c],
  F: (n, r, c) => [c, n - r, n],
  D: (n, r, c) => [c, 0, n - r],
  L: (n, r, c) => [0, n - r, c],
  B: (n, r, c) => [n - c, n - r, 0],
};

/** On paper: the front faces lean to the left and right, the top is a diamond. */
function project(n: number, from: Viewpoint, [x, y, z]: Point): string {
  // Seen from the back, D is on top, L on the left and B on the right.
  const [px, py, pz] = from === 'front' ? [x, y, z] : [n - z, n - y, n - x];
  return `${(px - pz) * 0.866},${(px + pz) * 0.5 - py}`;
}

export interface CubeSketchProps {
  size: 2 | 3;
  facelets: string;
  from: Viewpoint;
  className?: string;
}

/** A flat drawing of a cube as it looks from one corner. */
export function CubeSketch({ size: n, facelets, from, className }: CubeSketchProps) {
  const outline = ([[0, n, 0], [n, n, 0], [n, 0, 0], [n, 0, n], [0, 0, n], [0, n, n]] as Point[]).map(
    // The outline is the same from either side.
    (p) => project(n, 'front', p),
  );
  return (
    <svg
      viewBox={`${-0.866 * n - 0.1} ${-n - 0.1} ${1.732 * n + 0.2} ${2 * n + 0.2}`}
      className={className}
      aria-hidden
    >
      <polygon points={outline.join(' ')} fill="#0f172a" stroke="#0f172a" strokeWidth="0.16" strokeLinejoin="round" />
      {VISIBLE_FACES[from].flatMap((face) =>
        Array.from({ length: n * n }, (_, i) => {
          const [r, c] = [Math.floor(i / n), i % n];
          const gap = 0.09;
          const corners = [
            [r + gap, c + gap],
            [r + gap, c + 1 - gap],
            [r + 1 - gap, c + 1 - gap],
            [r + 1 - gap, c + gap],
          ].map(([row, col]) => project(n, from, CORNER[face](n, row!, col!)));
          const color = FACE_COLORS[facelets[faceOffset(n, face) + i] as FaceLetter];
          return (
            <polygon
              key={face + i}
              points={corners.join(' ')}
              fill={color}
              stroke={color}
              strokeWidth="0.08"
              strokeLinejoin="round"
            />
          );
        }),
      )}
    </svg>
  );
}
