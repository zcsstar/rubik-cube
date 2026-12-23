import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { onTaskComplete } from '@/review/onTaskComplete';
import { Shuffle, Sparkles, Brush, Camera, Loader2, RotateCcw } from 'lucide-react';
import type { CubeSize, ICube } from '@core/cube/ICube';
import { CubeViewer3D } from '@ui/components/CubeViewer3D/CubeViewer3D';
import { StepViewer } from '@ui/components/StepViewer/StepViewer';
import { MobileStepBar } from '@ui/components/StepViewer/MobileStepBar';
import { ColorInputNet } from '@ui/components/ColorInputNet/ColorInputNet';
import { CameraCapture } from '@ui/components/CameraCapture/CameraCapture';
import { SizeSelector } from '@ui/components/SizeSelector/SizeSelector';
import { useSolveSession } from '@ui/hooks/useSolveSession';
import { analyzeSolutionPhases } from '@core/solvers/analyzePhases';
import { SHORT_SOLUTION } from '@core/solvers/shortSolve';
import type { SolverFlavour } from '@core/solvers/SolverFactory';
import type { ScannedCube } from '@core/cameraIntake/decodeScan';
import { Cube2x2 } from '@core/cube/Cube2x2';
import { Cube3x3 } from '@core/cube/Cube3x3';
import { canonicalize3x3 } from '@core/cube/canonicalize';
import { useI18n } from '@ui/i18n/I18nProvider';

interface SolvePageProps {
  size: CubeSize;
}

export function SolvePage({ size }: SolvePageProps) {
  const { t } = useI18n();

  if (size === 4) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-3 px-4 py-12 text-center">
        <SizeSelector section="solve" sizes={[2, 3, 4]} />
        <h1 className="mt-4 text-2xl font-semibold text-slate-900 dark:text-slate-50">
          {t('solve.page4.title')}
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">{t('solve.page4.description')}</p>
      </div>
    );
  }

  // Key on `size` so the body (and its useSolveSession state) is remounted
  // when the user switches between 2×2 and 3×3. Without this, React reconciles
  // the two route elements as the same component instance, and useState's
  // initializer (which seeds the initial cube based on `size`) never re-runs —
  // a 2×2 state ends up displayed on the 3×3 page and vice versa.
  return <SolveBody key={size} size={size} />;
}

function SolveBody({ size }: { size: 2 | 3 }) {
  const { t } = useI18n();
  const session = useSolveSession(size);

  type Mode = 'idle' | 'paint' | 'camera';
  const [mode, setMode] = useState<Mode>('idle');
  /** A cube on the sticker net for the user to check. Null when they are painting one. */
  const [toCheck, setToCheck] = useState<ScannedCube | null>(null);
  /**
   * The user's own cube, by camera or by hand, as long as it is the one on
   * screen. With the stickers the camera wasn't sure of.
   */
  const [own, setOwn] = useState<{ cube: ICube; unsure: number[] } | null>(null);

  // Refs + intent flags drive the auto-scroll affordances on mobile:
  //   1. Opening the sticker net → scroll down to it.
  //   2. Closing it (or the camera, with a cube) → scroll back up to the cube.
  // We only fire on intentional transitions (flag set in the handler) so
  // unrelated re-renders or initial mount don't yank the viewport.
  const cubeSectionRef = useRef<HTMLElement | null>(null);
  const reviewSectionRef = useRef<HTMLElement | null>(null);
  const nextMoveRef = useRef<HTMLDivElement | null>(null);
  const scrollToReviewNext = useRef(false);
  const scrollToCubeNext = useRef(false);

  useEffect(() => {
    if (mode === 'paint' && scrollToReviewNext.current) {
      scrollToReviewNext.current = false;
      reviewSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (mode === 'idle' && scrollToCubeNext.current) {
      scrollToCubeNext.current = false;
      cubeSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [mode]);

  // On a small phone the first move doesn't fit below the cube: bring it up.
  useEffect(() => {
    nextMoveRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [session.solution]);

  const phases = useMemo(
    () =>
      // The two steps are how the long search works; the shortest way has none.
      session.solution.length > SHORT_SOLUTION
        ? analyzeSolutionPhases(session.initial, session.solution)
        : [],
    [session.initial, session.solution],
  );
  const phaseSpecs = phases.map((p) => ({
    start: p.start,
    name: t(`solve.phase.${p.id}`),
    hint: t(`solve.phase.${p.id}.hint`),
  }));

  const openNet = (cube: ScannedCube | null) => {
    setToCheck(cube);
    setMode('paint');
    scrollToReviewNext.current = true;
  };
  const closeNet = () => {
    setToCheck(null);
    setMode('idle');
    scrollToCubeNext.current = true;
  };
  const solveOwn = ({ facelets, unsure }: ScannedCube) => {
    // The cube may have been painted any way up (say, blue on top). The 3×3
    // solvers want it with white on top and green in front, the way the camera
    // gives it. Solver2x2Optimal takes a cube as it is held.
    const cube =
      size === 2
        ? Cube2x2.fromFacelets(facelets)
        : Cube3x3.fromFacelets(canonicalize3x3(facelets) ?? facelets);
    setOwn({ cube, unsure });
    session.solveCube(cube);
    closeNet();
  };
  const fixColours = () =>
    openNet({
      facelets: session.settled.toFaceletString(),
      unsure: session.settled === own?.cube ? own.unsure : [],
    });

  const isScrambled = !session.cube.isSolved() || session.solution.length > 0;
  const hasSolution = session.solution.length > 0;
  const facelets = session.cube.toFaceletString();

  // The user finished stepping through a solution: the store rating prompt
  // (when due) or a capped interstitial. Native-only; the ad module enforces
  // "first solve is free" + a 5-minute cooldown so this fires sparingly.
  const solveComplete =
    session.solution.length > 0 && session.step === session.solution.length;
  useEffect(() => {
    if (solveComplete) void onTaskComplete();
  }, [solveComplete]);

  const titleKey = size === 2 ? 'solve.page2.title' : 'solve.page3.title';
  const descKey = size === 2 ? 'solve.page2.description' : 'solve.page3.description';

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 pb-24 pt-4 sm:gap-6 sm:pb-6 sm:pt-6 lg:py-10">
      <header className="flex flex-col gap-2">
        <SizeSelector section="solve" sizes={[2, 3, 4]} />
        <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 sm:text-2xl">{t(titleKey)}</h1>
        <p className="hidden text-sm text-slate-500 dark:text-slate-400 sm:block">{t(descKey)}</p>
      </header>

      <div className="grid gap-3 sm:gap-6 lg:grid-cols-2">
        <section ref={cubeSectionRef} className="flex flex-col gap-2 sm:gap-3">
          <div className="relative rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 to-white p-0 shadow-sm dark:border-slate-800 dark:from-slate-900 dark:to-slate-950 sm:p-3">
            <CubeViewer3D
              facelets={facelets}
              size={size}
              animation={session.animating}
              onAnimationEnd={session.finishAnimation}
              // On phones, cap the cube to ~38vh so the cube + controls + the
              // start of the step viewer fit on one screen. Combined with the
              // tighter camera framing in CubeViewer3D, this leaves enough
              // visual size for the cube to read clearly. Desktop unchanged.
              className="mx-auto aspect-square w-full max-w-[38vh] lg:max-w-none"
            />
            {own && mode === 'idle' && (
              // In a corner the cube leaves free, so it takes no room on a phone.
              <div className="absolute bottom-2 right-2">
                <button
                  type="button"
                  onClick={fixColours}
                  className="tap flex h-8 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <Brush size={12} />
                  {t('solve.btn.fixColours')}
                </button>
              </div>
            )}
          </div>

          {size === 3 && (
            // Compact on mobile (just two pill buttons), labelled card on
            // desktop. Drops a ~50px band from the top of the phone layout.
            // On mobile it moves into the toolbar below once there is a
            // solution, to keep the cube and the next move on one screen.
            <div
              className={
                'flex-wrap items-center gap-2 text-xs sm:rounded-md sm:border sm:border-slate-200 sm:bg-slate-50 sm:px-3 sm:py-2 sm:dark:border-slate-800 sm:dark:bg-slate-950/60 ' +
                (hasSolution ? 'hidden sm:flex' : 'flex')
              }
            >
              <span className="hidden font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 sm:inline">
                {t('solve.flavour.label')}
              </span>
              <FlavourSwitch flavour={session.flavour} onChange={session.setFlavour} />
            </div>
          )}

          {/* Secondary action buttons collapse to icon-only on mobile (text
              still in DOM for screen readers); Solve keeps its label as the
              primary action so it doesn't read as just an "indigo dot". */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setOwn(null);
                session.scramble();
              }}
              aria-label={t('solve.btn.scramble')}
              className="tap flex h-9 items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 sm:px-3"
            >
              <Shuffle size={14} />
              <span className="sr-only sm:not-sr-only">{t('solve.btn.scramble')}</span>
            </button>
            <button
              type="button"
              onClick={() => (mode === 'paint' ? closeNet() : openNet(null))}
              aria-label={t('solve.btn.paint')}
              className={
                'tap flex h-9 items-center justify-center gap-2 rounded-md border px-2.5 text-sm font-medium shadow-sm transition sm:px-3 ' +
                (mode === 'paint'
                  ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-500 dark:bg-indigo-950 dark:text-indigo-200'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800')
              }
            >
              <Brush size={14} />
              <span className="sr-only sm:not-sr-only">{t('solve.btn.paint')}</span>
            </button>
            <button
              type="button"
              onClick={() => setMode((m) => (m === 'camera' ? 'idle' : 'camera'))}
              aria-label={t('solve.btn.camera')}
              className={
                'tap flex h-9 items-center justify-center gap-2 rounded-md border px-2.5 text-sm font-medium shadow-sm transition sm:px-3 ' +
                (mode === 'camera'
                  ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-500 dark:bg-indigo-950 dark:text-indigo-200'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800')
              }
            >
              <Camera size={14} />
              <span className="sr-only sm:not-sr-only">{t('solve.btn.camera')}</span>
            </button>
            {hasSolution && size === 3 && (
              // Switching solves again, so on a phone it takes the place of Solve.
              <div className="flex h-9 text-xs sm:hidden">
                <FlavourSwitch flavour={session.flavour} onChange={session.setFlavour} short />
              </div>
            )}
            <button
              type="button"
              onClick={session.solve}
              disabled={session.status === 'solving' || !isScrambled || mode !== 'idle'}
              className={
                'tap h-9 items-center gap-2 rounded-md bg-indigo-500 px-3 text-sm font-medium text-white shadow-sm enabled:hover:bg-indigo-600 disabled:opacity-50 ' +
                (hasSolution && size === 3 ? 'hidden sm:flex' : 'flex')
              }
            >
              {session.status === 'solving' ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Sparkles size={14} />
              )}
              {t(session.status === 'solving' ? 'solve.btn.solving' : 'solve.btn.solve')}
            </button>
            <button
              type="button"
              onClick={() => {
                setOwn(null);
                session.resetToSolved();
              }}
              aria-label={t('solve.btn.reset')}
              className="tap ml-auto flex h-9 items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 sm:px-3"
            >
              <RotateCcw size={14} />
              <span className="sr-only sm:not-sr-only">{t('solve.btn.reset')}</span>
            </button>
          </div>

          {session.error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
              {t(`solve.error.${session.error}`)}
            </div>
          )}

          {own?.cube.isSolved() && (
            <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
              {t('solve.alreadySolved')}
            </div>
          )}
        </section>

        <section ref={reviewSectionRef} className="flex flex-col gap-4">
          {mode === 'camera' ? (
            <CameraCapture
              size={size}
              onComplete={solveOwn}
              onCheck={openNet}
              onCancel={() => setMode('idle')}
              onPaint={() => openNet(null)}
            />
          ) : mode === 'paint' ? (
            <ColorInputNet
              size={size}
              initial={toCheck?.facelets ?? session.initial.toFaceletString()}
              unsure={toCheck?.unsure}
              onSubmit={(facelets) => solveOwn({ facelets, unsure: [] })}
              onCancel={closeNet}
            />
          ) : session.solution.length > 0 ? (
            <StepViewer
              moves={session.solution}
              currentStep={session.step}
              playing={session.playing}
              landingStep={session.animating?.targetStep ?? null}
              phases={phaseSpecs}
              note={t(`solve.hold${size}`)}
              nextMoveRef={nextMoveRef}
              cubeSize={size}
              onStepChange={session.requestStep}
              onPlayingChange={session.setPlaying}
            />
          ) : (
            <div className="flex flex-col gap-3">
              {/* Not in the moment between the user's own cube and its solution. */}
              {!(own && session.status === 'solving') && (
                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                  <h2 className="mb-2 text-sm font-semibold tracking-wide text-slate-700 dark:text-slate-200">
                    {t('solve.howItWorks')}
                  </h2>
                  <ol className="list-decimal space-y-1.5 pl-5 text-sm text-slate-600 dark:text-slate-300">
                    <li>
                      {renderWithSlots(t('solve.step1'), {
                        camera: (
                          <InlineBtn icon={<Camera size={12} />} label={t('solve.btn.camera')} />
                        ),
                        paint: (
                          <InlineBtn icon={<Brush size={12} />} label={t('solve.btn.paint')} />
                        ),
                      })}
                    </li>
                    <li>
                      {renderWithSlots(t('solve.step2'), {
                        scramble: (
                          <InlineBtn icon={<Shuffle size={12} />} label={t('solve.btn.scramble')} />
                        ),
                        solve: (
                          <InlineBtn icon={<Sparkles size={12} />} label={t('solve.btn.solve')} />
                        ),
                      })}
                    </li>
                    <li>{t('solve.step3')}</li>
                  </ol>
                </div>
              )}
              <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-200 bg-white p-6 text-center text-sm text-slate-400 dark:border-slate-800 dark:bg-slate-900">
                {(session.status === 'solving' || session.solverInit === 'preparing') && (
                  <Loader2 size={14} className="animate-spin" />
                )}
                {session.status === 'solving'
                  ? t('solve.prompt.solving')
                  : session.solverInit === 'preparing'
                    ? t('solve.prompt.preparing')
                    : t('solve.prompt.initial')}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Mobile-only fixed-bottom step bar — keeps play/prev/next reachable
          without scrolling past the move-chip list. Only renders when a
          solution is active and the user is in the step-viewer mode (not
          painting or capturing). */}
      {hasSolution && mode === 'idle' && (
        <MobileStepBar
          totalSteps={session.solution.length}
          currentStep={session.step}
          landingStep={session.animating?.targetStep ?? null}
          playing={session.playing}
          onStepChange={session.requestStep}
          onPlayingChange={session.setPlaying}
        />
      )}
    </div>
  );
}

function FlavourSwitch({
  flavour,
  onChange,
  short = false,
}: {
  flavour: SolverFlavour;
  onChange: (flavour: SolverFlavour) => void;
  /** Leave out the name of the method. */
  short?: boolean;
}) {
  const { t } = useI18n();
  return (
    <div
      role="group"
      aria-label={t('solve.flavour.label')}
      className="flex rounded-md border border-slate-200 bg-white p-0.5 shadow-sm dark:border-slate-700 dark:bg-slate-900 sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none"
    >
      {(['fast', 'beginner'] as const).map((f) => (
        <button
          key={f}
          type="button"
          aria-pressed={f === flavour}
          onClick={() => onChange(f)}
          className={
            'tap rounded py-1 transition ' +
            (short ? 'px-2.5 ' : 'px-2 ') +
            (f === flavour
              ? 'bg-indigo-500 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800')
          }
        >
          {t(`solve.flavour.${f}${short ? '.short' : ''}`)}
        </button>
      ))}
    </div>
  );
}

/**
 * Inline "button chip" used inside the How-it-works prose: icon + bold label
 * matching the actual toolbar button, so users can map the description to
 * the on-screen control at a glance.
 */
function InlineBtn({ icon, label }: { icon: ReactNode; label: string }) {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 align-baseline text-[0.8em] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
      {icon}
      {label}
    </span>
  );
}

/**
 * Lightweight templating: replace `{name}` placeholders in `template` with
 * React nodes supplied via `slots`. Used so translated prose can keep its
 * grammar while embedding interactive-looking elements (icon + label chips).
 */
function renderWithSlots(template: string, slots: Record<string, ReactNode>): ReactNode {
  const parts = template.split(/(\{[^}]+\})/g);
  return parts.map((part, i) => {
    const m = /^\{([^}]+)\}$/.exec(part);
    if (m && slots[m[1]!] !== undefined) {
      return <Fragment key={i}>{slots[m[1]!]}</Fragment>;
    }
    return <Fragment key={i}>{part}</Fragment>;
  });
}
