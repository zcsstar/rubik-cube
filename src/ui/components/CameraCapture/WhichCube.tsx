import { useState } from 'react';
import type { ScannedCube } from '@core/cameraIntake/decodeScan';
import { faceOffset } from '@core/cube/ICube';
import { useI18n } from '@ui/i18n/I18nProvider';
import { CubeSketch, VISIBLE_FACES, type Viewpoint } from './CubeSketch';

export interface WhichCubeProps {
  size: 2 | 3;
  /** Two or more. */
  cubes: readonly ScannedCube[];
  onPick: (cube: ScannedCube) => void;
  onNone: () => void;
}

/**
 * The faces of a cube a few turns from solved can go together in more than one
 * way, and no photo of a single face tells which. A look at one corner of the
 * cube does, so show the candidates from there and let the user tap theirs.
 */
export function WhichCube({ size, cubes, onPick, onNone }: WhichCubeProps) {
  const { t } = useI18n();
  const [left, setLeft] = useState(cubes);

  // Ask about the corner that tells the most of them apart. If some still look
  // alike from there, the next question is about the opposite one.
  const [front, back] = [groupByLook(size, left, 'front'), groupByLook(size, left, 'back')];
  const from: Viewpoint = back.length > front.length ? 'back' : 'front';
  const groups = from === 'back' ? back : front;

  return (
    <div className="absolute inset-0 flex flex-col items-center gap-3 overflow-y-auto bg-slate-950 px-4 py-4 text-center">
      <div className="my-auto flex w-full max-w-md flex-col items-center gap-4">
        <div className="flex flex-col gap-1.5">
          <h2 className="text-lg font-semibold text-white">{t('camera.which.title')}</h2>
          <p className="text-sm text-white/70">{t('camera.which.why')}</p>
          <p className="text-sm font-medium text-white">{t(`camera.which.${from}${size}`)}</p>
        </div>
        <div className="grid w-full grid-cols-2 gap-3">
          {groups.map((group, i) => (
            <button
              key={group[0]!.facelets}
              type="button"
              onClick={() => (group.length === 1 ? onPick(group[0]!) : setLeft(group))}
              aria-label={t('camera.which.option', { n: i + 1 })}
              className="rounded-xl border border-white/15 bg-white/10 p-3 transition active:scale-[0.97] active:bg-white/20 enabled:hover:bg-white/15"
            >
              <CubeSketch size={size} facelets={group[0]!.facelets} from={from} className="mx-auto h-auto w-full max-w-40" />
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onNone}
          className="min-h-11 rounded-md border border-white/30 bg-white/10 px-4 text-sm font-medium text-white hover:bg-white/20"
        >
          {t('camera.which.none')}
        </button>
      </div>
    </div>
  );
}

/** Cubes that look the same from one corner go together. */
function groupByLook(size: 2 | 3, cubes: readonly ScannedCube[], from: Viewpoint): ScannedCube[][] {
  const groups = new Map<string, ScannedCube[]>();
  for (const cube of cubes) {
    const look = VISIBLE_FACES[from]
      .map((f) => cube.facelets.slice(faceOffset(size, f), faceOffset(size, f) + size * size))
      .join('');
    groups.set(look, [...(groups.get(look) ?? []), cube]);
  }
  return [...groups.values()];
}
