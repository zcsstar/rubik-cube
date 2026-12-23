import { useMemo, useState } from 'react';
import type { CubeSize } from '@core/cube/ICube';
import { faceOffset, stickersPerFace, URFDLB } from '@core/cube/ICube';
import type { FaceLetter } from '@core/cube/colors';
import { FACE_COLORS } from '@core/cube/colors';
import { validateFacelets, type ValidationError } from '@core/cube/validate';
import { AlertTriangle, Check, X } from 'lucide-react';
import { useBackButton } from '@ui/backButton';
import { useI18n } from '@ui/i18n/I18nProvider';

export interface ColorInputNetProps {
  size: CubeSize;
  /** Initial facelet state. Defaults to solved. */
  initial?: string;
  /**
   * Set when `initial` comes from the camera: the stickers (facelet indexes)
   * it wasn't sure of, for the user to compare with the cube.
   */
  unsure?: readonly number[];
  /** Called when user confirms a valid state. */
  onSubmit: (facelets: string) => void;
  onCancel: () => void;
}

function solvedFacelets(size: CubeSize): string {
  return URFDLB.map((f) => f.repeat(stickersPerFace(size))).join('');
}

export function ColorInputNet({ size, initial, unsure, onSubmit, onCancel }: ColorInputNetProps) {
  const { t } = useI18n();
  const scanned = unsure !== undefined;
  const [facelets, setFacelets] = useState(() => initial ?? solvedFacelets(size));
  const [toCheck, setToCheck] = useState<readonly number[]>(unsure ?? []);
  const [paint, setPaint] = useState<FaceLetter>('U');
  useBackButton(onCancel);

  const errors = useMemo(() => {
    const all = validateFacelets(size, facelets);
    // Halfway through painting a cube, hardly a piece on it is a real one. That
    // is only worth pointing out once the colours add up, or on a scanned cube,
    // which is complete from the start.
    const miscounted = all.filter((err) => err.code === 'bad_count');
    return scanned || miscounted.length === 0 ? all : miscounted;
  }, [size, facelets, scanned]);
  const valid = errors.length === 0;
  const marked = new Set(valid ? toCheck : errors.flatMap((err) => err.stickers ?? []));

  const setSticker = (absIndex: number, letter: FaceLetter) => {
    setFacelets((s) => s.substring(0, absIndex) + letter + s.substring(absIndex + 1));
    setToCheck((all) => all.filter((i) => i !== absIndex));
  };

  const textOf = (err: ValidationError) => {
    const list = err.counts?.map(({ color, got }) => `${t(`color.${color}`)} ${got}`);
    return t(err.key, list ? { ...err.params, list: list.join(t('paint.listSeparator')) } : err.params);
  };

  const reset = () => {
    setFacelets(scanned && initial ? initial : solvedFacelets(size));
    setToCheck(unsure ?? []);
  };

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900 sm:p-4">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            {t(scanned ? 'paint.title.scanned' : 'paint.title')}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t(scanned ? `paint.instruction.scanned${size}` : 'paint.instruction')}{' '}
            {size === 3 && !scanned && t('paint.centersFixed')}
          </p>
        </div>
        <button
          type="button"
          onClick={reset}
          className="h-11 shrink-0 whitespace-nowrap rounded-md border border-slate-200 px-3 text-sm text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          {t('paint.btn.reset')}
        </button>
      </header>

      <div className="grid grid-cols-6 gap-1.5 sm:gap-2" role="radiogroup" aria-label={t('paint.palette')}>
        {URFDLB.map((f) => {
          const selected = paint === f;
          return (
            <button
              key={f}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => setPaint(f)}
              className={
                'flex h-11 items-center justify-center rounded-md border text-xs font-semibold text-slate-950 transition ' +
                (selected
                  ? 'border-slate-900 ring-2 ring-indigo-400 dark:border-slate-100'
                  : 'border-slate-300 dark:border-slate-700')
              }
              style={{ backgroundColor: FACE_COLORS[f] }}
            >
              {t(`color.${f}`)}
            </button>
          );
        })}
      </div>

      <NetLayout size={size} facelets={facelets} marked={marked} paint={paint} onPaint={setSticker} />

      {!valid ? (
        <ul className="flex flex-col gap-1 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/50 dark:text-red-200">
          {errors.map((err) => (
            <li key={err.code} className="flex items-start gap-2">
              <X size={14} className="mt-0.5 shrink-0" />
              <span>{textOf(err)}</span>
            </li>
          ))}
        </ul>
      ) : marked.size > 0 ? (
        <p className="flex items-start gap-2 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" /> {t('paint.unsure')}
        </p>
      ) : (
        <p className="flex items-center gap-2 rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200">
          <Check size={14} className="shrink-0" /> {t('paint.valid')}
        </p>
      )}

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onSubmit(facelets)}
          disabled={!valid}
          className="h-11 flex-1 rounded-md bg-indigo-500 px-3 text-sm font-medium text-white shadow-sm enabled:hover:bg-indigo-600 disabled:opacity-50"
        >
          {t('paint.btn.use')}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="h-11 rounded-md border border-slate-200 px-4 text-sm text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          {t('paint.btn.cancel')}
        </button>
      </div>
    </div>
  );
}

/**
 * Cross-net layout of the cube. Faces in a 4×3 grid:
 *
 *     . U . .
 *     L F R B
 *     . D . .
 */
function NetLayout({
  size,
  facelets,
  marked,
  paint,
  onPaint,
}: {
  size: CubeSize;
  facelets: string;
  /** Facelet indexes to point out. */
  marked: ReadonlySet<number>;
  paint: FaceLetter;
  onPaint: (absIndex: number, color: FaceLetter) => void;
}) {
  const { t } = useI18n();
  const renderFace = (face: FaceLetter) => {
    const off = faceOffset(size, face);
    return (
      <div
        className="grid gap-[3px] rounded-md p-0.5 sm:p-1"
        style={{ gridTemplateColumns: `repeat(${size}, 1fr)` }}
        role="group"
        aria-label={t(`move.face.${face}`)}
      >
        {Array.from({ length: size * size }, (_, i) => {
          const abs = off + i;
          const letter = facelets[abs] as FaceLetter;
          return (
            <button
              key={i}
              type="button"
              onClick={() => onPaint(abs, paint)}
              aria-label={`${i + 1}: ${t(`color.${letter}`)}`}
              style={{ backgroundColor: FACE_COLORS[letter] }}
              className={
                'flex aspect-square items-center justify-center rounded-sm border text-sm font-bold leading-none text-slate-950 transition hover:scale-105 hover:shadow-md ' +
                (marked.has(abs)
                  ? 'border-white ring-2 ring-slate-900 dark:border-slate-900 dark:ring-white'
                  : 'border-slate-300 dark:border-slate-700')
              }
            >
              {marked.has(abs) && '?'}
            </button>
          );
        })}
      </div>
    );
  };

  const facePos: Record<FaceLetter, string> = {
    U: 'col-start-2 row-start-1',
    L: 'col-start-1 row-start-2',
    F: 'col-start-2 row-start-2',
    R: 'col-start-3 row-start-2',
    B: 'col-start-4 row-start-2',
    D: 'col-start-2 row-start-3',
  };
  return (
    <div className="grid grid-cols-4 grid-rows-3 gap-1 rounded-lg bg-slate-100/50 p-1 dark:bg-slate-950/50 sm:p-2">
      {URFDLB.map((face) => (
        <div key={face} className={facePos[face]}>
          {renderFace(face)}
        </div>
      ))}
    </div>
  );
}
