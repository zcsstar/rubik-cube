import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react';
import { useEffect, type Ref } from 'react';
import type { Move } from '@core/cube/moves';
import type { CubeSize } from '@core/cube/ICube';
import { MoveCard } from '@ui/components/MoveCard/MoveCard';
import { useI18n } from '@ui/i18n/I18nProvider';

export interface PhaseSpec {
  /** Move index where this phase starts (inclusive). */
  start: number;
  /** Display name (e.g., "White cross"). */
  name: string;
  /** Optional one-line plain-English explanation. */
  hint?: string;
}

export interface StepViewerProps {
  moves: readonly Move[];
  /** Current visible step (= number of moves applied). 0 = before first move. */
  currentStep: number;
  /** Whether playback is auto-advancing. */
  playing: boolean;
  /** The step a slice rotation in progress ends on; null when there is none. Pauses auto-advance. */
  landingStep: number | null;
  /** Optional phase markers — must be sorted by `start`. */
  phases?: readonly PhaseSpec[];
  /** Translation key for the panel title. Defaults to 'player.title'. */
  titleKey?: string;
  /** A line under the title, e.g. how to hold the cube. */
  note?: string;
  /** The part that shows the next move, for scrolling it into view. */
  nextMoveRef?: Ref<HTMLDivElement>;
  onStepChange: (step: number) => void;
  onPlayingChange: (playing: boolean) => void;
  /** Pause between auto-advanced moves in ms (in addition to animation time). */
  pauseMs?: number;
  /**
   * Render the prev/play/next/reset controls on mobile too. Default false:
   * SolvePage hides them and supplies its own fixed-bottom `MobileStepBar`
   * because its move lists (Kociemba solutions) can run 20+ chips and would
   * push the inline controls off-screen. TutorialPage's algorithms are
   * short — set this to `true` so users can play the last move without
   * an external bar.
   */
  inlineMobileControls?: boolean;
  /** Cube the moves belong to, for the move icons. Default 3. */
  cubeSize?: CubeSize;
}

function findPhase(phases: readonly PhaseSpec[] | undefined, step: number): PhaseSpec | undefined {
  if (!phases || phases.length === 0) return undefined;
  let cur: PhaseSpec | undefined;
  for (const p of phases) {
    if (p.start <= step) cur = p;
    else break;
  }
  return cur;
}

export function StepViewer({
  moves,
  currentStep,
  playing,
  landingStep,
  phases,
  titleKey = 'player.title',
  note,
  nextMoveRef,
  onStepChange,
  onPlayingChange,
  pauseMs = 250,
  inlineMobileControls = false,
  cubeSize = 3,
}: StepViewerProps) {
  const { t } = useI18n();
  const totalSteps = moves.length;

  // Auto-advance: while playing and not animating, after pauseMs, advance one step.
  const animating = landingStep !== null;
  useEffect(() => {
    if (!playing) return;
    if (animating) return; // wait for the current rotation to settle
    if (currentStep >= totalSteps) {
      onPlayingChange(false);
      return;
    }
    const id = window.setTimeout(() => {
      onStepChange(currentStep + 1);
    }, pauseMs);
    return () => window.clearTimeout(id);
  }, [playing, animating, currentStep, totalSteps, pauseMs, onStepChange, onPlayingChange]);

  // The buttons count from where the cube is about to be, so quick taps add up.
  const from = landingStep ?? currentStep;
  const atStart = from <= 0;
  const atEnd = from >= totalSteps;

  const upcomingMove = moves[currentStep]; // the move that NEXT will play
  const phase = findPhase(phases, currentStep);

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-4">
      <div>
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold tracking-wide text-slate-700 dark:text-slate-200">{t(titleKey)}</h3>
          <span className="font-mono text-xs text-slate-500">
            {currentStep} / {totalSteps}
          </span>
        </div>
        {note && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{note}</p>}
      </div>

      {phase && (
        <div className="hidden rounded-md bg-indigo-50 px-3 py-2 text-sm dark:bg-indigo-950/50 sm:block">
          <div className="font-medium text-indigo-700 dark:text-indigo-200">{t('player.step')}: {phase.name}</div>
          {phase.hint && (
            <div className="text-xs text-indigo-600/80 dark:text-indigo-300/80">{phase.hint}</div>
          )}
        </div>
      )}

      {upcomingMove ? (
        // Scrolled into view, it stops above MobileStepBar.
        <div ref={nextMoveRef} className="scroll-mb-[4.5rem] sm:scroll-mb-4">
          <div className="mb-1 flex justify-between gap-2 text-xs font-medium tracking-wider text-slate-400">
            <span className="uppercase">{t('player.nextMove')}</span>
            {/* On a phone the move itself has to fit above the fixed step bar. */}
            {phase && <span className="text-indigo-600 dark:text-indigo-300 sm:hidden">{phase.name}</span>}
          </div>
          <MoveCard move={upcomingMove} variant="large" cubeSize={cubeSize} />
        </div>
      ) : (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-3 text-center text-sm font-medium text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
          {t('player.solved')}
        </div>
      )}

      {moves.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {moves.map((move, i) => (
            <MoveCard
              key={i}
              move={move}
              variant="small"
              cubeSize={cubeSize}
              done={i < currentStep}
              active={i === currentStep}
              onClick={() => onStepChange(i)}
            />
          ))}
        </div>
      )}

      {/* Step controls — sized for touch (~44pt min). Hidden on mobile by
          default because SolvePage uses a fixed-bottom step bar to stay
          reachable past long Kociemba move lists. Set `inlineMobileControls`
          on callers (e.g. TutorialPage) whose move lists are short enough
          that the inline row works on phones. */}
      <div
        className={
          'items-center gap-2 ' + (inlineMobileControls ? 'flex' : 'hidden sm:flex')
        }
      >
        <button
          type="button"
          onClick={() => onStepChange(0)}
          disabled={atStart && !playing}
          aria-label={t('player.aria.reset')}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-slate-200 text-slate-600 enabled:hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:enabled:hover:bg-slate-800"
        >
          <RotateCcw size={20} />
        </button>
        <button
          type="button"
          onClick={() => onStepChange(from - 1)}
          disabled={atStart}
          aria-label={t('player.aria.prev')}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-slate-200 text-slate-600 enabled:hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:enabled:hover:bg-slate-800"
        >
          <ChevronLeft size={22} />
        </button>
        <button
          type="button"
          onClick={() => onPlayingChange(!playing)}
          disabled={atEnd && !playing}
          className="flex h-11 flex-1 items-center justify-center gap-2 rounded-md bg-indigo-500 px-3 text-sm font-medium text-white shadow-sm enabled:hover:bg-indigo-600 disabled:opacity-40"
        >
          {playing ? <Pause size={18} /> : <Play size={18} />}
          {playing ? t('player.btn.pause') : atEnd ? t('player.btn.finished') : t('player.btn.play')}
        </button>
        <button
          type="button"
          onClick={() => onStepChange(from + 1)}
          disabled={atEnd}
          aria-label={t('player.aria.next')}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-slate-200 text-slate-600 enabled:hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:enabled:hover:bg-slate-800"
        >
          <ChevronRight size={22} />
        </button>
      </div>
    </div>
  );
}
