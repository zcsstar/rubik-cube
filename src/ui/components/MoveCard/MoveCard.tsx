import type { Move } from '@core/cube/moves';
import { isFaceLetter, isRotationLetter, isSliceLetter, moveToString } from '@core/cube/moves';
import type { FaceLetter } from '@core/cube/colors';
import type { CubeSize } from '@core/cube/ICube';
import { FACE_COLORS } from '@core/cube/colors';
import type { TranslateFn } from '@core/i18n';
import { useI18n } from '@ui/i18n/I18nProvider';

export interface MoveCardProps {
  move: Move;
  /** Visual emphasis: 'large' for current move, 'small' for chip-list item. */
  variant?: 'large' | 'small';
  /** Whether the move has already been performed (chip-list only). */
  done?: boolean;
  /** Whether this is the currently-highlighted move in the chip list. */
  active?: boolean;
  onClick?: () => void;
  /** Cube the move belongs to; the face icon draws that many rows and columns. Default 3. */
  cubeSize?: CubeSize;
}

/**
 * Plain-English / plain-Chinese description for a turn. Picks one of three
 * sentence templates depending on whether the move targets an outer face,
 * a middle slice (M/E/S) or a whole-cube rotation (x/y/z).
 */
export function describeMove(move: Move, t: TranslateFn): string {
  const direction =
    move.modifier === '2'
      ? t('move.dir.half')
      : move.modifier === "'"
        ? t('move.dir.ccw')
        : t('move.dir.cw');
  if (isSliceLetter(move.face)) {
    return t('move.description.slice', { face: t(`move.slice.${move.face}`), direction });
  }
  if (isRotationLetter(move.face)) {
    return t('move.description.rotation', { face: t(`move.rotation.${move.face}`), direction });
  }
  return t('move.description', { face: t(`move.face.${move.face}`), direction });
}

/**
 * SVG glyph showing one cube face with a curved arrow indicating direction.
 * The arrow flips direction for prime moves, doubles for 180°.
 */
function FaceArrowIcon({
  target,
  modifier,
  cubeSize = 3,
  size = 56,
  className,
}: {
  target: Move['face'];
  modifier: Move['modifier'];
  cubeSize?: CubeSize;
  size?: number;
  className?: string;
}) {
  const color = isFaceLetter(target) ? FACE_COLORS[target as FaceLetter] : '#cbd5e1';
  const cw = modifier !== "'";
  const isDouble = modifier === '2';
  const stroke = '#0f172a';
  // Slice / rotation moves don't have a face to highlight; show their letter
  // in the centre of the icon instead of the face's grid lines.
  const showLetter = !isFaceLetter(target);
  // Grid lines between the face's rows and columns (the face spans 6–58).
  const gridLines = Array.from({ length: cubeSize - 1 }, (_, i) => 6 + (52 * (i + 1)) / cubeSize);
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect x="6" y="6" width="52" height="52" rx="8" fill={color} stroke={stroke} strokeWidth="2" />
      {!showLetter &&
        gridLines.map((p) => (
          <g key={p} stroke={stroke} strokeOpacity="0.25" strokeWidth="1">
            <line x1={p} y1="6" x2={p} y2="58" />
            <line x1="6" y1={p} x2="58" y2={p} />
          </g>
        ))}
      {showLetter && (
        <text
          x="32"
          y="40"
          textAnchor="middle"
          fontFamily="ui-monospace, monospace"
          fontSize="22"
          fontWeight="700"
          fill={stroke}
        >
          {target}
        </text>
      )}

      {/* Arrow */}
      {cw ? (
        <path
          d="M 22 17 A 16 16 0 0 1 47 17"
          stroke={stroke}
          strokeWidth="3.5"
          strokeLinecap="round"
          fill="none"
          markerEnd="url(#arrow-cw)"
        />
      ) : (
        <path
          d="M 47 17 A 16 16 0 0 0 22 17"
          stroke={stroke}
          strokeWidth="3.5"
          strokeLinecap="round"
          fill="none"
          markerEnd="url(#arrow-ccw)"
        />
      )}
      {isDouble && (
        <text
          x="32"
          y="48"
          textAnchor="middle"
          fontFamily="ui-sans-serif, system-ui"
          fontSize="14"
          fontWeight="700"
          fill={stroke}
        >
          ×2
        </text>
      )}
      <defs>
        <marker id="arrow-cw" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 Z" fill={stroke} />
        </marker>
        <marker id="arrow-ccw" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 Z" fill={stroke} />
        </marker>
      </defs>
    </svg>
  );
}

export function MoveCard({
  move,
  variant = 'small',
  done,
  active,
  onClick,
  cubeSize = 3,
}: MoveCardProps) {
  const { t } = useI18n();
  const notation = moveToString(move);
  if (variant === 'large') {
    return (
      <div className="flex items-center gap-4 rounded-xl border border-indigo-200 bg-gradient-to-br from-indigo-50 to-white p-4 shadow-sm dark:border-indigo-900 dark:from-indigo-950 dark:to-slate-900">
        <FaceArrowIcon target={move.face} modifier={move.modifier} cubeSize={cubeSize} size={68} />
        <div className="flex flex-col">
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold text-slate-900 dark:text-slate-50">
              {notation}
            </span>
            <span className="text-sm text-slate-500">
              {move.modifier === '2' ? t('move.turn180') : t('move.turn90')}
            </span>
          </div>
          <p className="text-sm text-slate-700 dark:text-slate-200">{describeMove(move, t)}</p>
        </div>
      </div>
    );
  }
  // small variant: a button-shaped chip with mini icon + notation
  return (
    <button
      type="button"
      onClick={onClick}
      title={describeMove(move, t)}
      className={
        'tap flex items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-sm transition ' +
        (done
          ? 'border-slate-200 bg-slate-100 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
          : active
            ? 'border-indigo-500 bg-indigo-500 text-white shadow-sm dark:bg-indigo-500'
            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800')
      }
    >
      <FaceArrowIcon
        target={move.face}
        modifier={move.modifier}
        cubeSize={cubeSize}
        size={20}
        className="shrink-0"
      />
      {notation}
    </button>
  );
}
