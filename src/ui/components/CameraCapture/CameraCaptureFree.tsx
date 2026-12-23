import { useCallback, useEffect, useRef, useState, type Ref } from 'react';
import { Camera, RefreshCw, X, Check, AlertTriangle } from 'lucide-react';
import type { FaceLetter } from '@core/cube/colors';
import { FACE_COLORS } from '@core/cube/colors';
import { URFDLB } from '@core/cube/ICube';
import {
  decodeScan,
  isCertain,
  type ScannedCube,
  type ScannedFace,
  type ScanResult,
} from '@core/cameraIntake/decodeScan';
import { videoBehind } from '@core/cameraIntake/videoBehind';
import { nearestColor, sampleSticker, type RGB } from '@core/colorRecognition/stickerColor';
import { useBackButton } from '@ui/backButton';
import { useI18n } from '@ui/i18n/I18nProvider';
import { lightStatusBar } from '@ui/lightStatusBar';
import { nextPaint } from '@ui/nextPaint';
import { WhichCube } from './WhichCube';

/**
 * Camera capture for 2×2 / 3×3: the user shoots the six faces in any order,
 * any way up. Each photo lands in the next free slot of the net at the bottom
 * (or the one they tap); a slot says nothing about where the face belongs.
 *
 * Colours are read from the part of the picture inside the guide, which is what
 * the user lined the cube up with. A single photo is read sticker by sticker
 * for the preview, where a misread one can be fixed by tapping it. Once all six
 * are in, decodeScan works out the cube from all of them together. When they
 * fit more than one cube the user picks theirs (WhichCube).
 */

export interface CameraCaptureFreeProps {
  size: 2 | 3;
  onComplete: (cube: ScannedCube) => void;
  /** Instead of `onComplete`, for a cube the user should look over first. */
  onCheck: (cube: ScannedCube) => void;
  onCancel: () => void;
  /** Without a camera there is still painting the stickers by hand. */
  onPaint: () => void;
}

interface Photo extends ScannedFace {
  /** What the guide framed, to compare the colours with. */
  image: string;
  /** Colours the user corrected. */
  fixed: ReadonlyMap<number, FaceLetter>;
}

const colorsOf = (photo: Photo): FaceLetter[] =>
  photo.rgbs.map((rgb, p) => photo.fixed.get(p) ?? nearestColor(rgb));

/** Pixels per sticker when a photo is read. */
const STICKER_PX = 80;

/** Why there is no picture: the user said no, there is no camera, or it didn't start this time. */
type NoCamera = 'denied' | 'unsupported' | 'failed';
type Stage = 'init' | 'live' | 'preview' | 'resolving' | 'choose' | 'error' | NoCamera;

const NO_CAMERA_TEXT: Record<NoCamera, string> = {
  denied: 'camera.permissionDenied',
  unsupported: 'camera.unsupported',
  failed: 'camera.failed',
};
const isNoCamera = (stage: Stage): stage is NoCamera => stage in NO_CAMERA_TEXT;

/** One transparent pixel. */
const NOTHING = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

export function CameraCaptureFree({ size, onComplete, onCheck, onCancel, onPaint }: CameraCaptureFreeProps) {
  const { t } = useI18n();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const guideRef = useRef<HTMLDivElement>(null);

  const [stage, setStage] = useState<Stage>('init');
  const [photos, setPhotos] = useState<readonly (Photo | null)[]>(() => new Array(6).fill(null));
  /** Slot the next photo lands in; null when there is nothing left to shoot. */
  const [armedSlot, setArmedSlot] = useState<number | null>(0);
  /** Slot whose photo is on screen in the preview. */
  const [openSlot, setOpenSlot] = useState<number | null>(null);
  const [facing, setFacing] = useState<'environment' | 'user'>('environment');
  /** Goes up to start the camera again. */
  const [starts, setStarts] = useState(0);
  const [result, setResult] = useState<ScanResult | null>(null);

  const photoCount = photos.filter((p) => p !== null).length;
  const openPhoto = stage === 'preview' && openSlot !== null ? photos[openSlot] : null;
  // The controls are there while the camera starts, so nothing jumps once it has.
  const shooting = stage === 'init' || stage === 'live';

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  useEffect(lightStatusBar, []);

  const restart = useCallback(() => {
    setStarts((n) => n + 1);
    setStage((s) => (isNoCamera(s) ? 'init' : s));
  }, []);

  // A phone takes the camera away from an app in the background, and doesn't
  // always give it back. Or the user went to the settings to allow it.
  useEffect(() => {
    const onChange = () => {
      if (!document.hidden) restart();
    };
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, [restart]);

  useEffect(() => {
    let closed = false;
    let stream: MediaStream | null = null;
    const release = () => stream?.getTracks().forEach((track) => track.stop());
    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStage('unsupported');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        // Closed while the phone was still asking for permission: let go of
        // the camera, or it stays on with nothing on screen to turn it off.
        if (closed || !videoRef.current) {
          release();
          return;
        }
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        if (!closed) setStage((s) => (s === 'init' ? 'live' : s));
      } catch (err) {
        if (closed) return;
        // eslint-disable-next-line no-console
        console.warn('camera error', err);
        const { name } = err as DOMException;
        // Anything else: another app is using it, or it took too long.
        setStage(name === 'NotAllowedError' ? 'denied' : name === 'NotFoundError' ? 'unsupported' : 'failed');
      }
    };
    void start();
    return () => {
      closed = true;
      release();
    };
  }, [facing, starts]);

  /** Read the stickers inside the guide off the current video frame. */
  const readFace = (): Photo | null => {
    const video = videoRef.current;
    const guide = guideRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (!video?.videoWidth || !guide || !canvas || !ctx) return null;
    const crop = videoBehind(guide.getBoundingClientRect(), video.getBoundingClientRect(), {
      width: video.videoWidth,
      height: video.videoHeight,
    });
    const side = STICKER_PX * size;
    canvas.width = side;
    canvas.height = side;
    ctx.drawImage(video, crop.left, crop.top, crop.width, crop.height, 0, 0, side, side);
    const { data } = ctx.getImageData(0, 0, side, side);
    const rgbs: RGB[] = Array.from({ length: size * size }, (_, p) => {
      const [row, col] = [Math.floor(p / size), p % size];
      // The middle half of a sticker's cell: room for a cube held a bit off.
      return sampleSticker(data, side, (col + 0.5) * STICKER_PX, (row + 0.5) * STICKER_PX, STICKER_PX / 4);
    });
    return { rgbs, fixed: new Map(), image: canvas.toDataURL('image/jpeg', 0.85) };
  };

  const setPhoto = (slot: number, photo: Photo) =>
    setPhotos((prev) => prev.map((p, i) => (i === slot ? photo : p)));

  const openPreview = (slot: number) => {
    setOpenSlot(slot);
    setStage('preview');
  };

  const capture = () => {
    const photo = armedSlot === null ? null : readFace();
    if (!photo) return;
    setPhoto(armedSlot!, photo);
    openPreview(armedSlot!);
  };

  const cycleSticker = (position: number) => {
    if (!openPhoto) return;
    const now = URFDLB.indexOf(colorsOf(openPhoto)[position]!);
    const fixed = new Map(openPhoto.fixed).set(position, URFDLB[(now + 1) % 6]!);
    setPhoto(openSlot!, { ...openPhoto, fixed });
  };

  /** Shoot this slot again. Its photo stays until there is a new one. */
  const retake = () => {
    setArmedSlot(openSlot);
    setStage('live');
  };

  const confirmFace = () => {
    const next = [1, 2, 3, 4, 5].map((i) => (openSlot! + i) % 6).find((slot) => !photos[slot]);
    setArmedSlot(next ?? null);
    setStage('live');
  };

  // From a photo or a result back to the camera, from there out.
  useBackButton(() => {
    if (stage === 'preview') retake();
    else if (stage === 'choose' || stage === 'error') setStage('live');
    else onCancel();
  });

  const tapSlot = (slot: number) => {
    if (photos[slot]) {
      openPreview(slot);
    } else {
      setArmedSlot(slot);
      setStage((s) => (s === 'init' ? s : 'live'));
    }
  };

  const finish = useCallback(
    (cube: ScannedCube) => (isCertain(cube) ? onComplete(cube) : onCheck(cube)),
    [onComplete, onCheck],
  );

  useEffect(() => {
    if (stage !== 'resolving') return;
    let closed = false;
    void nextPaint().then(() => {
      if (closed) return;
      const scan = decodeScan(size, photos as readonly Photo[]);
      if (scan.ok && scan.cubes.length === 1) {
        finish(scan.cubes[0]!);
        return;
      }
      setResult(scan);
      setStage(scan.ok ? 'choose' : 'error');
    });
    return () => {
      closed = true;
    };
  }, [stage, size, photos, finish]);

  // ----- render -----

  if (isNoCamera(stage)) {
    return (
      <FullscreenShell>
        <div className="mx-auto flex w-full max-w-xs flex-1 flex-col justify-center gap-3 p-6 text-center">
          <p className="mb-2 text-sm text-balance">{t(NO_CAMERA_TEXT[stage])}</p>
          {stage === 'failed' && (
            <button
              type="button"
              onClick={restart}
              className="min-h-12 rounded-md bg-indigo-500 px-4 text-sm font-semibold text-white hover:bg-indigo-600"
            >
              {t('camera.btn.retry')}
            </button>
          )}
          <button
            type="button"
            onClick={onPaint}
            className={
              'min-h-12 rounded-md px-4 text-sm font-semibold text-white ' +
              (stage === 'failed'
                ? 'border border-white/20 bg-white/5 hover:bg-white/10'
                : 'bg-indigo-500 hover:bg-indigo-600')
            }
          >
            {t('solve.btn.paint')}
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="min-h-12 rounded-md px-4 text-sm font-medium text-white/70 hover:text-white"
          >
            {t('camera.btn.cancel')}
          </button>
        </div>
      </FullscreenShell>
    );
  }

  return (
    <FullscreenShell>
      <header className="flex items-center justify-between gap-3 px-4 py-1.5 text-white">
        <div className="flex flex-col leading-tight">
          <span className="text-[11px] uppercase tracking-wide text-white/70">
            {t('camera.free.title')}
          </span>
          <span className="text-sm font-semibold">{t('camera.free.progress', { n: photoCount })}</span>
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label={t('camera.btn.cancel')}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
        >
          <X size={20} />
        </button>
      </header>

      <div className="relative flex-1 overflow-hidden bg-black">
        <video
          ref={videoRef}
          // Or Android fills the screen with a play sign until there is a picture.
          poster={NOTHING}
          className="absolute inset-0 h-full w-full object-cover"
          playsInline
          muted
          style={{ transform: facing === 'user' ? 'scaleX(-1)' : undefined }}
        />
        <canvas ref={canvasRef} className="hidden" />

        {stage === 'init' && (
          // Usually there before this shows.
          <Busy text={t('camera.starting')} className="animate-[appear_0.2s_0.8s_both]" />
        )}

        {stage === 'live' && (
          <>
            <FramingOverlay gridRef={guideRef} size={size} />
            <p className="absolute inset-x-3 bottom-3 rounded-md bg-slate-950/70 px-3 py-1.5 text-center text-[13px] text-balance leading-snug text-white shadow-md backdrop-blur-sm">
              {armedSlot === null ? t('camera.free.allDone') : t('camera.free.armedHint')}
            </p>
          </>
        )}

        {openPhoto && <PreviewLayer size={size} photo={openPhoto} onCellTap={cycleSticker} />}

        {stage === 'resolving' && <Busy text={t('camera.free.resolving')} className="bg-slate-950/70" />}

        {stage === 'choose' && result?.ok && (
          <WhichCube
            size={size}
            cubes={result.cubes}
            onPick={finish}
            onNone={() => setStage('live')}
          />
        )}

        {stage === 'error' && result && !result.ok && (
          <ErrorLayer
            size={size}
            result={result}
            photos={photos}
            onOpen={openPreview}
            onEditManually={() => onCheck({ facelets: result.facelets, unsure: [] })}
          />
        )}
      </div>

      <div
        className="flex flex-col gap-2 bg-slate-950 px-4 pt-2 text-white"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 0.5rem)' }}
      >
        {(shooting || stage === 'preview') && (
          <CrossNet
            size={size}
            photos={photos}
            armedSlot={shooting ? armedSlot : null}
            openSlot={stage === 'preview' ? openSlot : null}
            onSlotTap={tapSlot}
          />
        )}

        <div className="flex items-center gap-2">
          {shooting && armedSlot !== null && (
            <>
              <button
                type="button"
                onClick={capture}
                disabled={stage === 'init'}
                className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-md bg-indigo-500 px-3 text-sm font-semibold text-white shadow-sm transition enabled:hover:bg-indigo-600 enabled:active:scale-[0.98] disabled:opacity-50"
              >
                <Camera size={18} /> {t('camera.btn.capture')}
              </button>
              <button
                type="button"
                onClick={() => setFacing((f) => (f === 'environment' ? 'user' : 'environment'))}
                aria-label={
                  facing === 'environment' ? t('camera.facing.environment') : t('camera.facing.user')
                }
                className="flex h-12 w-12 items-center justify-center rounded-md border border-white/15 bg-white/5 text-white hover:bg-white/10"
              >
                <RefreshCw size={18} />
              </button>
            </>
          )}

          {stage === 'live' && armedSlot === null && (
            <button
              type="button"
              onClick={() => setStage('resolving')}
              className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-md bg-emerald-500 px-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-600 active:scale-[0.98]"
            >
              <Check size={18} /> {t('camera.btn.done')}
            </button>
          )}

          {stage === 'preview' && (
            <>
              <button
                type="button"
                onClick={retake}
                className="flex min-h-12 items-center gap-2 rounded-md border border-white/20 bg-white/5 px-4 text-sm font-medium text-white hover:bg-white/10"
              >
                <RefreshCw size={16} /> {t('camera.btn.retake')}
              </button>
              <button
                type="button"
                onClick={confirmFace}
                className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-md bg-indigo-500 px-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-600 active:scale-[0.98]"
              >
                <Check size={18} /> {t('camera.free.useFace')}
              </button>
            </>
          )}
        </div>
      </div>
    </FullscreenShell>
  );
}

function FullscreenShell({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-950 text-white"
      style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
    >
      {children}
    </div>
  );
}

function Busy({ text, className }: { text: string; className: string }) {
  return (
    <div role="status" className={'absolute inset-0 flex items-center justify-center ' + className}>
      <div className="flex items-center gap-3 rounded-lg bg-slate-900 px-4 py-3 text-white shadow-lg">
        <div className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
        <span className="text-sm">{text}</span>
      </div>
    </div>
  );
}

/** The grid to line a face up with. Colours are read from exactly what is inside it. */
function FramingOverlay({ size, gridRef }: { size: 2 | 3; gridRef: Ref<HTMLDivElement> }) {
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
      <div
        ref={gridRef}
        className="grid"
        style={{
          gridTemplateColumns: `repeat(${size}, 1fr)`,
          gridTemplateRows: `repeat(${size}, 1fr)`,
          // On a tablet, not so large that the cube has to be held too close to focus.
          width: 'min(70vw, calc(100vh - 360px), 420px)',
          aspectRatio: '1 / 1',
        }}
      >
        {Array.from({ length: size * size }).map((_, i) => (
          <div key={i} className="border border-white/60" />
        ))}
      </div>
    </div>
  );
}

interface PreviewLayerProps {
  size: 2 | 3;
  photo: Photo;
  onCellTap: (position: number) => void;
}

/** The photo itself with a dot of the colour that was read on every sticker, so a wrong one stands out. */
function PreviewLayer({ size, photo, onCellTap }: PreviewLayerProps) {
  const { t } = useI18n();
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/80 px-4">
      <div
        className="grid overflow-hidden rounded-xl bg-cover shadow-2xl ring-1 ring-white/25"
        style={{
          gridTemplateColumns: `repeat(${size}, 1fr)`,
          width: 'min(75vw, 340px, 45vh)',
          aspectRatio: '1 / 1',
          backgroundImage: `url(${photo.image})`,
        }}
      >
        {colorsOf(photo).map((color, i) => (
          <button
            key={i}
            type="button"
            onClick={() => onCellTap(i)}
            className="flex items-center justify-center transition active:scale-90"
            aria-label={t('camera.free.sticker', { n: i + 1, color: t(`color.${color}`) })}
          >
            <span
              className="h-[46%] w-[46%] rounded-full border-2 border-white shadow-[0_0_0_2px_rgb(15_23_42/0.8)]"
              style={{ backgroundColor: FACE_COLORS[color] }}
            />
          </button>
        ))}
      </div>
      <p className="max-w-xs text-center text-[13px] text-balance leading-snug text-white">{t('camera.free.previewHint')}</p>
    </div>
  );
}

interface CrossNetProps {
  size: 2 | 3;
  photos: readonly (Photo | null)[];
  armedSlot: number | null;
  openSlot: number | null;
  onSlotTap: (slot: number) => void;
}

/** Cross-net layout positions, indexed by photo slot. The slot number is
 *  positional only — slot 0 sits at the top of the net, slot 2 in the middle
 *  (where F lives in a URFDLB net), etc. No colour identity is implied by the
 *  position. */
const SLOT_LAYOUT: readonly string[] = [
  'col-start-2 row-start-1', // 0 - top
  'col-start-3 row-start-2', // 1 - right
  'col-start-2 row-start-2', // 2 - middle (front)
  'col-start-2 row-start-3', // 3 - bottom
  'col-start-1 row-start-2', // 4 - left
  'col-start-4 row-start-2', // 5 - far right (back)
];

/**
 * Interactive cross-net. Empty slots are dashed boxes with no colour hint.
 * Tap an empty one to fill it next, a filled one to look at its photo again.
 * The slot being filled is ringed indigo.
 */
function CrossNet({ size, photos, armedSlot, openSlot, onSlotTap }: CrossNetProps) {
  const { t } = useI18n();
  return (
    <div className="grid grid-cols-4 grid-rows-3 gap-0.5 self-center">
      {SLOT_LAYOUT.map((place, slot) => {
        const photo = photos[slot] ?? null;
        return (
          <button
            key={slot}
            type="button"
            onClick={() => onSlotTap(slot)}
            aria-label={t(photo ? 'camera.free.slotFilled' : 'camera.free.slotEmpty', { n: slot + 1 })}
            className={
              place +
              ' relative rounded p-0.5 transition ' +
              (slot === armedSlot
                ? 'bg-indigo-500/15 ring-2 ring-indigo-300'
                : slot === openSlot
                  ? 'ring-2 ring-white/60'
                  : 'hover:ring-1 hover:ring-white/40')
            }
          >
            <MiniFace size={size} colors={photo && colorsOf(photo)} cell={size === 3 ? '0.75rem' : '1.1875rem'} />
          </button>
        );
      })}
    </div>
  );
}

function MiniFace({ size, colors, cell }: { size: 2 | 3; colors: FaceLetter[] | null; cell: string }) {
  return (
    <div className="grid gap-[2px]" style={{ gridTemplateColumns: `repeat(${size}, ${cell})` }}>
      {Array.from({ length: size * size }, (_, i) => (
        <div
          key={i}
          className={
            'aspect-square rounded-[2px] border ' +
            (colors ? 'border-black/30' : 'border-dashed border-white/30')
          }
          style={{ backgroundColor: colors ? FACE_COLORS[colors[i]!] : 'transparent' }}
        />
      ))}
    </div>
  );
}

interface ErrorLayerProps {
  size: 2 | 3;
  result: Extract<ScanResult, { ok: false }>;
  photos: readonly (Photo | null)[];
  onOpen: (slot: number) => void;
  onEditManually: () => void;
}

const ERROR_TEXT: Record<ErrorLayerProps['result']['reason'], string> = {
  same_face: 'camera.free.errorSameFace',
  misread: 'camera.free.errorMisread',
  twisted_corner: 'validate.twistedCorner',
  flipped_edge: 'validate.flippedEdge',
  swapped_pieces: 'validate.swappedPieces',
};

function ErrorLayer({ size, result, photos, onOpen, onEditManually }: ErrorLayerProps) {
  const { t } = useI18n();
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 overflow-y-auto bg-slate-950/90 px-6 text-center">
      <AlertTriangle size={28} className="shrink-0 text-amber-300" />
      <p className="max-w-sm text-sm text-balance text-white">{t(ERROR_TEXT[result.reason])}</p>
      <p className="text-xs text-white/70">
        {t(result.faces.length > 0 ? 'camera.free.errorActionMarked' : 'camera.free.errorAction')}
      </p>
      <div className="grid grid-cols-3 gap-2">
        {photos.map((photo, slot) => (
          <button
            key={slot}
            type="button"
            onClick={() => onOpen(slot)}
            aria-label={t('camera.free.slotFilled', { n: slot + 1 })}
            className={
              'rounded-lg p-2 transition active:scale-95 ' +
              (result.faces.includes(slot)
                ? 'bg-amber-300/15 ring-2 ring-amber-300'
                : 'bg-white/5 ring-1 ring-white/20')
            }
          >
            <MiniFace size={size} colors={photo && colorsOf(photo)} cell={size === 3 ? '1rem' : '1.5rem'} />
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={onEditManually}
        className="min-h-11 rounded-md border border-white/30 bg-white/10 px-4 text-sm font-medium text-white hover:bg-white/20"
      >
        {t('camera.free.editManually')}
      </button>
    </div>
  );
}
