import { RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnswerForm, DepthGauge, DepthRuler, LockedPanel, PromptPips, RevealPanel, Switch, TimerBar, type Reveal } from './components/Board';
import { DescentOverlay } from './components/DescentOverlay';
import { Countdown, DiveMenuDialog, HowToPlayDialog, ResultsDialog, SettingsDialog, StatsDialog } from './components/Dialogs';
import { Header, ModeButtons } from './components/Header';
import { Ocean } from './components/Ocean';
import { ConfirmDialog } from './components/Modal';
import { getPuzzle, PUZZLE_META } from './data/puzzles';
import { useToday } from './hooks/useToday';
import { playSound } from './lib/audio';
import { hostedScoring, scoreWithServer, staticArchive } from './lib/backend';
import { isLoaded, loadArchivePuzzle } from './lib/staticBank';
import { diveForDate, drawQuestionRound, formatDisplayDate } from './lib/dates';
import { descentDuration, sampleDescent, type Descent } from './lib/descent';
import {
  currentIndex,
  currentPuzzleId,
  depthMetres,
  DIVE_LENGTH,
  diveScore,
  EXTRA_TIME_SECONDS,
  expirePrompt,
  missCount,
  newDive,
  openPrompt,
  pausePrompt,
  PREVIEW_MS,
  queuePrompt,
  remainingMs,
  resumePrompt,
  STANDARD_SECONDS,
  submitAnswer,
  type AnswerCorrection,
  type AnswerOutcome,
  type DiveState,
} from './lib/game';
import { buildShareText, formatMetres, publicAppUrl, type Mode } from './lib/share';
import { computeStats } from './lib/stats';
import { createStore, diveFor, isConsistent, recordDailyResult, type ProgressData, type ResultsData } from './lib/storage';
import { THEORETICAL_MAX, tierFor } from './lib/tiers';

function shareUrl(): string | null {
  const configured = import.meta.env.VITE_SHARE_URL;
  if (configured !== undefined) return configured.trim() || null;
  return publicAppUrl(typeof window === 'undefined' ? undefined : window.location);
}

function reconcileResults(progress: ProgressData, results: ResultsData): ResultsData {
  let next = results;
  for (const [date, dive] of Object.entries(progress.daily)) {
    if (dive.status === 'complete' && isConsistent(dive)) next = recordDailyResult(next, date, dive);
  }
  return next;
}

function useNow(active: boolean, interval = 200): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const tick = () => setNow(Date.now());
    tick();
    let frame = 0;
    const everyFrame = () => {
      tick();
      frame = window.requestAnimationFrame(everyFrame);
    };
    const timer = interval > 0 ? window.setInterval(tick, interval) : 0;
    if (interval === 0) frame = window.requestAnimationFrame(everyFrame);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(timer);
      window.cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [active, interval]);
  return now;
}

function describe(outcome: AnswerOutcome, dive: DiveState): string {
  const total = `Depth ${formatMetres(depthMetres(diveScore(dive)))}.`;
  switch (outcome.type) {
    case 'hit':
      return `${outcome.gold ? 'One in a Zillion! ' : ''}${outcome.result.canonical}, ${outcome.result.score} points. ${total}`;
    case 'miss':
      return outcome.reason === 'ambiguous' ? 'Too close to call. Try a fuller name.' : 'Not on the list. Keep guessing.';
    case 'timeout':
      return `Time's up. No points. ${total}`;
    default:
      return '';
  }
}

export default function App() {
  const store = useMemo(() => createStore(), []);
  const [progress, setProgress] = useState<ProgressData>(() => store.loadProgress());
  const [results, setResults] = useState<ResultsData>(() => reconcileResults(store.loadProgress(), store.loadResults()));
  const [settings, setSettings] = useState(() => store.loadSettings());
  const today = useToday();
  const [mode, setMode] = useState<Mode>('daily');
  const [answer, setAnswer] = useState('');
  const [correction, setCorrection] = useState<AnswerCorrection | null>(null);
  const [failedAttempt, setFailedAttempt] = useState('');
  const [serverError, setServerError] = useState(false);
  const [checking, setChecking] = useState(false);
  const requestRef = useRef<AbortController | null>(null);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [descent, setDescent] = useState<(Descent & { date: string }) | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const announceCounter = useRef(0);
  const descentTimer = useRef(0);
  const warned = useRef('');
  const pauseContext = useRef('');
  const inputRef = useRef<HTMLInputElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const startRef = useRef<HTMLButtonElement>(null);
  const viewResultsRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLButtonElement>(null);

  const dailyIds = useMemo(() => diveForDate(today), [today]);
  const savedDaily = progress.daily[today];
  const dailyDive = useMemo(() => {
    const ids = savedDaily?.puzzleIds;
    return ids?.length === DIVE_LENGTH && new Set(ids).size === DIVE_LENGTH
      ? diveFor(savedDaily, ids, dailyIds)
      : diveFor(undefined, dailyIds);
  }, [savedDaily, dailyIds]);
  const [dialog, setDialog] = useState<'none' | 'menu' | 'help' | 'stats' | 'settings' | 'results' | 'newPractice' | 'resetDaily'>(
    () => dailyDive.status === 'complete' ? 'results' : 'none',
  );
  const practiceDive = useMemo(
    () => (progress.practice && progress.practice.puzzleIds.length === DIVE_LENGTH && isConsistent(progress.practice) ? diveFor(progress.practice, progress.practice.puzzleIds) : null),
    [progress.practice],
  );
  const dive = mode === 'daily' ? dailyDive : practiceDive;
  const status = dive?.status ?? 'ready';
  const index = dive ? currentIndex(dive) : 0;
  const puzzleId = dive ? currentPuzzleId(dive) : undefined;
  const puzzle = puzzleId !== undefined ? getPuzzle(puzzleId) : undefined;
  const voyage = descent?.date === today ? descent : null;
  const paused = dive?.pausedAt !== undefined;
  const now = useNow(Boolean(voyage) || (!paused && (status === 'previewing' || status === 'answering')), voyage ? 0 : 100);
  const clockNow = dive?.pausedAt ?? now;
  const previewSeconds = Math.max(1, Math.ceil(Math.min(PREVIEW_MS, (dive?.startedAt ?? clockNow) - clockNow) / 1000));
  const remaining = dive ? remainingMs(dive, now) : 0;
  const score = dive ? diveScore(dive) : 0;
  const metres = depthMetres(score);
  const sampledDescent = voyage ? sampleDescent(voyage, now) : null;
  const shownMetres = sampledDescent ? Math.round(sampledDescent.depth) : metres;
  const lastResult = dive && dive.results.length > 0 ? dive.results[dive.results.length - 1] : null;
  const stats = useMemo(() => computeStats(results, today), [results, today]);
  const seconds = settings.extraTime ? EXTRA_TIME_SECONDS : STANDARD_SECONDS;
  const shownReveal: Reveal | null =
    (status === 'reviewing' || status === 'complete') && lastResult
      ? reveal && reveal.result === lastResult
        ? reveal
        : { result: lastResult }
      : null;

  const [bankState, setBankState] = useState<'ready' | 'loading' | 'failed'>('ready');
  const [bankAttempt, setBankAttempt] = useState(0);
  const wantedIds = staticArchive && dive ? dive.puzzleIds.slice(index, index + 2).join(',') : '';
  useEffect(() => {
    if (!wantedIds) return;
    const ids = wantedIds.split(',').map(Number).filter((id) => !isLoaded(id));
    if (ids.length === 0) return;
    let live = true;
    setBankState('loading');
    void Promise.all(ids.map((id) => loadArchivePuzzle(id)))
      .then(() => { if (live) setBankState('ready'); })
      .catch(() => { if (live) setBankState('failed'); });
    return () => {
      live = false;
    };
  }, [wantedIds, bankAttempt]);
  const answersReady = !staticArchive || puzzleId === undefined || isLoaded(puzzleId);

  useEffect(() => void store.saveProgress(progress), [store, progress]);
  useEffect(() => void store.saveResults(results), [store, results]);
  useEffect(() => void store.saveSettings(settings), [store, settings]);
  useEffect(() => {
    document.documentElement.classList.toggle('reduce-motion', settings.reduceMotion);
  }, [settings.reduceMotion]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (!event.key?.startsWith('zillion.v2.')) return;
      const nextProgress = store.loadProgress();
      setProgress(nextProgress);
      setResults(reconcileResults(nextProgress, store.loadResults()));
      setSettings(store.loadSettings());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [store]);

  const announce = useCallback((text: string) => {
    announceCounter.current += 1;
    setAnnouncement(`${text}${announceCounter.current % 2 ? '' : ' '}`);
  }, []);

  const clearTransition = useCallback(() => {
    window.clearTimeout(descentTimer.current);
    requestRef.current?.abort();
    requestRef.current = null;
  }, []);

  useEffect(() => clearTransition, [clearTransition, today]);

  const commit = useCallback(
    (next: DiveState) => {
      if (mode === 'daily') {
        setProgress((p) => ({ ...p, daily: { ...p.daily, [today]: next } }));
        if (next.status === 'complete') setResults((r) => recordDailyResult(r, today, next));
      } else {
        setProgress((p) => ({ ...p, practice: next }));
      }
    },
    [mode, today],
  );

  const showResults = () => {
    if (!settings.muted) playSound('surface');
    setDialog('results');
  };

  useEffect(() => {
    const menuOpen = dialog !== 'none' && dialog !== 'results';
    const context = `${mode}:${today}:${menuOpen}`;
    if (!dive || pauseContext.current === context) return;
    pauseContext.current = context;
    const next = menuOpen ? pausePrompt(dive, Date.now()) : resumePrompt(dive, Date.now());
    if (next !== dive) commit(next);
  }, [commit, dialog, dive, mode, today]);

  const afterOutcome = useCallback(
    (next: DiveState, outcome: AnswerOutcome) => {
      if (outcome.type === 'ignored') return;
      if (outcome.type === 'correction') {
        setFailedAttempt('');
        setCorrection(outcome.correction);
        return;
      }
      setCorrection(null);
      setAnswer('');
      if (outcome.type === 'miss') {
        const feedback = describe(outcome, next);
        setFailedAttempt(feedback);
        announce(feedback);
        if (!settings.muted) playSound('strike');
        return;
      }
      setFailedAttempt('');
      commit(next);
      const settle = () => {
        setDescent(null);
        setReveal({ result: outcome.result });
        if (!settings.muted) playSound(outcome.type === 'hit' ? (outcome.gold ? 'gold' : outcome.result.score >= 30 ? 'land' : 'pop') : 'timeout');
        let spoken = describe(outcome, next);
        if (next.status === 'complete') {
          spoken += ` Dive complete. Final score ${diveScore(next)} of ${THEORETICAL_MAX}.`;
        }
        announce(spoken);
      };
      if (outcome.type === 'hit' && !settings.reduceMotion) {
        const gain = depthMetres(outcome.result.score);
        const to = depthMetres(diveScore(next));
        const tier = tierFor(outcome.result.score).id;
        const duration = descentDuration(tier);
        if (!settings.muted) playSound('drop');
        setDescent({ from: to - gain, to, answer: outcome.result.canonical ?? outcome.result.input, duration, tier, startedAt: Date.now(), date: today });
        announce(`Answer accepted. Descending to ${formatMetres(to)}.`);
        descentTimer.current = window.setTimeout(settle, duration);
      } else {
        settle();
      }
    },
    [announce, commit, settings.muted, settings.reduceMotion, today],
  );

  const gradeRemotely = useCallback((active: DiveState, id: number, input: string, auto: boolean, confirmed?: string) => {
    if (requestRef.current) return;
    const request = new AbortController();
    const timeout = window.setTimeout(() => request.abort(), 5_000);
    requestRef.current = request;
    setServerError(false);
    setChecking(true);
    const submittedAt = Date.now();
    void scoreWithServer(active, id, input, submittedAt, auto, request.signal, confirmed)
      .then((graded) => {
        if (requestRef.current === request) afterOutcome(graded.dive, graded.outcome);
      })
      .catch(() => {
        if (requestRef.current === request) {
          setServerError(true);
          setFailedAttempt('Could not reach the scoring service. Press Dive to retry.');
        }
      })
      .finally(() => {
        window.clearTimeout(timeout);
        if (requestRef.current === request) {
          requestRef.current = null;
          setChecking(false);
        }
      });
  }, [afterOutcome]);

  useEffect(() => {
    if (!dive || !puzzle || dive.status !== 'answering' || paused || checking) return;
    const secs = Math.ceil(remaining / 1000);
    const warnKey = `${index}:${secs}`;
    if (secs >= 1 && secs <= 3 && warned.current !== warnKey) {
      warned.current = warnKey;
      if (!settings.muted) playSound('tick');
      announce(`${secs} seconds left`);
    }
    if (remaining > 0 || serverError || !answersReady) return;
    if (hostedScoring && answer.trim()) {
      gradeRemotely(dive, puzzle.id, answer, true);
      return;
    }
    const { dive: next, outcome } = expirePrompt(dive, puzzle, Date.now(), answer);
    afterOutcome(next, outcome);
  }, [dive, puzzle, paused, checking, serverError, answersReady, remaining, index, answer, afterOutcome, announce, settings.muted, gradeRemotely]);

  useEffect(() => {
    if (!dive || dive.status !== 'previewing' || dialog !== 'none') return;
    const next = openPrompt(dive, now);
    if (next === dive) return;
    commit(next);
    announce(`${next.seconds} seconds. Dive when ready.`);
  }, [dive, now, commit, announce, dialog]);

  useEffect(() => {
    if (status !== 'answering' || dialog !== 'none' || checking) return;
    const timer = window.setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 30);
    return () => window.clearTimeout(timer);
  }, [status, dialog, checking]);

  useEffect(() => {
    if (voyage || !reveal || dialog !== 'none') return;
    const control = status === 'complete' ? viewResultsRef : nextRef;
    control.current?.focus({ preventScroll: true });
  }, [status, voyage, reveal, dialog]);

  const beginPrompt = () => {
    if (!dive) return;
    const next = queuePrompt(dive, Date.now(), seconds);
    if (next === dive) return;
    warned.current = '';
    if (!settings.muted) playSound('begin');
    setReveal(null);
    setCorrection(null);
    setAnswer('');
    setFailedAttempt('');
    setServerError(false);
    commit(next);
    const nextPuzzle = getPuzzle(next.puzzleIds[next.results.length]);
    announce(`Prompt ${next.results.length + 1} of ${next.puzzleIds.length}. ${nextPuzzle?.prompt ?? ''}. Clock starts in three seconds.`);
  };

  const startPracticeDive = () => {
    clearTransition();
    setChecking(false);
    setServerError(false);
    setDescent(null);
    const lastPractice = progress.practice?.puzzleIds ?? [];
    const { ids, seen } = drawQuestionRound(
      Math.floor(Math.random() * 2 ** 31),
      progress.practiceSeen ?? lastPractice,
      [...lastPractice, ...dailyDive.puzzleIds],
    );
    const next = queuePrompt(newDive(ids), Date.now(), seconds);
    warned.current = '';
    if (!settings.muted) playSound('begin');
    setReveal(null);
    setCorrection(null);
    setAnswer('');
    setFailedAttempt('');
    setDialog('none');
    setProgress((p) => ({ ...p, practice: next, practiceSeen: seen }));
    announce(`Practice dive. Prompt 1 of ${DIVE_LENGTH}. ${getPuzzle(ids[0])?.prompt ?? ''}. Clock starts in three seconds.`);
  };

  const handleSubmit = (): boolean => {
    if (!dive || !puzzle || paused || checking) return false;
    if (!answersReady) {
      if (bankState === 'failed') setBankAttempt((attempt) => attempt + 1);
      setFailedAttempt(bankState === 'failed' ? 'Could not load the answers. Trying again…' : 'Loading the answers for this prompt…');
      return false;
    }
    if (hostedScoring && answer.trim()) {
      gradeRemotely(dive, puzzle.id, answer, remainingMs(dive, Date.now()) <= 0 && serverError, correction?.canonical);
      return true;
    }
    const { dive: next, outcome } = submitAnswer(dive, puzzle, answer, Date.now(), correction?.canonical);
    if (outcome.type === 'ignored') return false;
    afterOutcome(next, outcome);
    return outcome.type !== 'miss';
  };

  const switchMode = (next: Mode) => {
    if (next === mode) return;
    clearTransition();
    setChecking(false);
    setServerError(false);
    setDescent(null);
    setReveal(null);
    setCorrection(null);
    setAnswer('');
    setFailedAttempt('');
    setMode(next);
    if (document.scrollingElement) document.scrollingElement.scrollTop = 0;
    announce(next === 'daily' ? 'Daily dive' : 'Practice dive');
  };

  const resetDailyDive = () => {
    clearTransition();
    setDescent(null);
    setReveal(null);
    setCorrection(null);
    setAnswer('');
    setChecking(false);
    setServerError(false);
    setFailedAttempt('');
    setMode('daily');
    setDialog('none');
    setProgress((current) => {
      const daily = { ...current.daily };
      delete daily[today];
      return { ...current, daily, resetBackup: { date: today, dive: dailyDive } };
    });
    setResults((current) => {
      const next = { ...current };
      delete next[today];
      return next;
    });
    announce('Daily dive reset. Ready to start.');
  };

  const restoreDailyDive = () => {
    const backup = progress.resetBackup;
    if (backup?.date !== today || dailyDive.status !== 'ready') return;
    const restored = resumePrompt(backup.dive, Date.now());
    setProgress((current) => ({
      ...current, daily: { ...current.daily, [today]: restored }, resetBackup: undefined,
    }));
    setResults((current) => recordDailyResult(current, today, restored));
    switchMode('daily');
    setDialog('none');
    announce('Restored today’s saved dive.');
  };

  const practiceInProgress = practiceDive !== null && practiceDive.status !== 'complete';
  const isDaily = mode === 'daily';
  const meta = puzzle ? PUZZLE_META[puzzle.id] : undefined;
  const shareText = dive && dive.status === 'complete' ? buildShareText({ mode, dateKey: today, dive, url: shareUrl() }) : '';

  const atSurface = status === 'ready';
  const showingResults = dialog === 'results';
  const closeDialog = () => setDialog('none');

  return (
    <div className={`dive-world ${atSurface ? 'is-surface' : 'is-submerged'}`}>
      <Ocean atSurface={atSurface || showingResults} metres={metres} descent={voyage} emptyLanding={shownReveal?.result.outcome === 'timeout'} reduceMotion={settings.reduceMotion} />
      {showingResults && (
        <div className="surface-title surface-results-title" aria-hidden="true">
          <div className="surface-wordmark">ZILLION</div>
          <p className="surface-subtitle">{isDaily ? 'The Daily Dive' : 'Practice Dive'}</p>
        </div>
      )}
      <div className="scanlines" aria-hidden="true" />
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:bg-mint focus:px-3 focus:py-2 focus:text-ink"
      >
        Skip to game
      </a>
      <Header
        muted={settings.muted}
        onMenu={() => setDialog('menu')}
        onSettings={() => setDialog('settings')}
        onStats={() => setDialog('stats')}
        onToggleMute={() => setSettings((s) => ({ ...s, muted: !s.muted }))}
        menuRef={menuRef}
      />

      <main id="main" className="dive-main">
        {!store.persistent && (
          <p className="dive-storage">Saving is blocked in this browser. Progress lasts only while this tab is open.</p>
        )}

        {atSurface ? (
          <div className="dive-stage surface-stage">
            <div className="surface-title">
              <h1 className="surface-wordmark">ZILLION</h1>
              <h2 className="surface-subtitle">{isDaily ? 'The Daily Dive' : 'Practice Dive'}</h2>
              <p>{DIVE_LENGTH} prompts · {seconds} seconds each · rarer answers score more</p>
            </div>
            <div className="surface-controls">
              <button type="button" className="surface-help" onClick={() => setDialog('help')}>
                <span aria-hidden="true">▸</span> How to play
              </button>
              <div className="surface-setting">
                <Switch
                  checked={settings.extraTime}
                  onChange={(v) => setSettings((s) => ({ ...s, extraTime: v }))}
                  label="Extra time"
                  hint={`${EXTRA_TIME_SECONDS} seconds per prompt`}
                />
              </div>
              <button
                ref={startRef}
                type="button"
                onClick={isDaily ? beginPrompt : startPracticeDive}
                className="dive-start"
                aria-label={isDaily ? 'Start dive · Begin descent' : 'Start practice dive · Begin descent'}
              >
                <span aria-hidden="true">▼</span> Begin descent <span aria-hidden="true">▼</span>
              </button>
              <div className="dive-footer">
                <time dateTime={today}>{formatDisplayDate(today)}</time>
                <ModeButtons mode={mode} onMode={switchMode} />
              </div>
            </div>
          </div>
        ) : dive ? (
          <>
            <h1 className="sr-only">ZILLION</h1>
            <div className={`dive-stage submerged-stage ${status === 'answering' && !paused && remaining <= 3_000 ? 'timer-urgent' : ''}`} style={showingResults ? { visibility: 'hidden' } : undefined}>
              <div className="dive-hud">
                <DepthGauge metres={shownMetres} />
                <div className="dive-hud-progress">
                  <PromptPips dive={dive} index={status === 'complete' && !voyage ? -1 : index} descending={Boolean(voyage)} />
                  <span className="dive-kicker">{voyage ? 'Descending' : status === 'complete' ? 'Dive complete' : `Prompt ${index + 1} / ${dive.puzzleIds.length}`}</span>
                </div>
                <div className="dive-readout dive-score">
                  <span>Score</span>
                  <strong className="tabular">{Math.floor(shownMetres / depthMetres(1))}<small> / {THEORETICAL_MAX}</small></strong>
                </div>
              </div>

              <DepthRuler metres={shownMetres} atEmptyLanding={metres === 0 && shownReveal?.result.outcome === 'timeout'} />

              {voyage ? (
                <DescentOverlay descent={voyage} />
              ) : (
              <section aria-labelledby="card-heading" className={status === 'reviewing' || (status === 'complete' && reveal) ? 'dive-review' : 'dive-prompt'}>
                {status === 'complete' && reveal && shownReveal ? (
                  <>
                    <h2 id="card-heading" className="sr-only">The final landing</h2>
                    <RevealPanel reveal={shownReveal} presentation="stage" />
                  </>
                ) : status === 'complete' ? (
                  <>
                    <p className="dive-kicker">{isDaily ? "Today's dive" : 'Practice dive'}</p>
                    <h2 id="card-heading">You reached {formatMetres(metres)}</h2>
                    <LockedPanel
                      summary={`${score} points · ${missCount(dive)} ${missCount(dive) === 1 ? 'miss' : 'misses'}`}
                      onViewResults={showResults}
                      viewResultsRef={viewResultsRef}
                      countdown={isDaily ? <Countdown className="mt-2" /> : undefined}
                    />
                  </>
                ) : puzzle ? (
                  <>
                    <div className={status === 'reviewing' ? 'sr-only' : undefined}>
                      <p className="dive-kicker">Prompt {index + 1} of {dive.puzzleIds.length}</p>
                      <h2 id="card-heading">{puzzle.prompt}</h2>
                      {meta?.note && <p className="dive-prompt-note">{meta.note}</p>}
                      <p className="dive-prompt-count">
                        {(puzzle.answerCount ?? puzzle.answers.length).toLocaleString()} valid {(puzzle.answerCount ?? puzzle.answers.length) === 1 ? 'answer' : 'answers'}
                      </p>
                    </div>
                    {status === 'reviewing' && shownReveal && <RevealPanel reveal={shownReveal} presentation="stage" />}
                  </>
                ) : null}
              </section>
              )}

              <div className="dive-navigation">
                {status === 'complete' && reveal && !voyage && (
                  <button ref={viewResultsRef} type="button" onClick={showResults} className="dive-next">
                    Surface <span aria-hidden="true">▲</span>
                  </button>
                )}
                {status === 'reviewing' && !voyage && (
                  <button ref={nextRef} type="button" onClick={beginPrompt} className="dive-next" aria-label="Next prompt">
                    Descend <span aria-hidden="true">▼</span>
                  </button>
                )}
                {paused && dialog === 'none' && (
                  <button type="button" className="dive-next" onClick={() => commit(resumePrompt(dive, Date.now()))}>Resume dive</button>
                )}
                {!paused && status === 'previewing' && (
                  <p className="dive-preview">Descending <span aria-hidden="true">·</span> Clock starts in <strong>{previewSeconds}</strong></p>
                )}
                {!paused && status === 'answering' && (
                  <div className="dive-console">
                    <TimerBar remainingMs={remaining} totalSeconds={dive.seconds} />
                    <AnswerForm
                      value={answer}
                      feedback={failedAttempt}
                      pending={checking}
                      correction={correction}
                      onChange={(value) => {
                        if (remainingMs(dive, Date.now()) <= 0) return;
                        setAnswer(value);
                        setCorrection(null);
                        setFailedAttempt('');
                      }}
                      onSubmit={handleSubmit}
                      inputRef={inputRef}
                    />
                  </div>
                )}
                <div className="dive-footer">
                  <time dateTime={today}>{formatDisplayDate(today)}</time>
                  <ModeButtons mode={mode} onMode={switchMode} />
                </div>
                {!isDaily && practiceDive && (
                  <button
                    type="button"
                    onClick={() => (practiceInProgress ? setDialog('newPractice') : startPracticeDive())}
                    className="dive-restart"
                  >
                    <RotateCcw size={14} aria-hidden="true" /> New practice dive
                  </button>
                )}
              </div>
            </div>
          </>
        ) : null}
      </main>

      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      <DiveMenuDialog
        open={dialog === 'menu'}
        onClose={closeDialog}
        onMode={(value) => {
          switchMode(value);
          closeDialog();
        }}
        onHelp={() => setDialog('help')}
        onStats={() => setDialog('stats')}
        onSettings={() => setDialog('settings')}
        onResetDaily={dailyDive.status === 'ready' ? undefined : () => setDialog('resetDaily')}
        onRestoreDaily={dailyDive.status === 'ready' && progress.resetBackup?.date === today ? restoreDailyDive : undefined}
        returnFocusRef={menuRef}
      />
      <SettingsDialog
        open={dialog === 'settings'}
        onClose={closeDialog}
        muted={settings.muted}
        extraTime={settings.extraTime}
        onSound={(value) => setSettings((s) => ({ ...s, muted: !value }))}
        onExtraTime={(value) => setSettings((s) => ({ ...s, extraTime: value }))}
        reduceMotion={settings.reduceMotion}
        onReduceMotion={(value) => setSettings((s) => ({ ...s, reduceMotion: value }))}
      />
      <HowToPlayDialog
        open={dialog === 'help'}
        onClose={() => setDialog('none')}
        extraTime={settings.extraTime}
        onExtraTime={(v) => setSettings((s) => ({ ...s, extraTime: v }))}
      />
      <StatsDialog open={dialog === 'stats'} onClose={() => setDialog('none')} stats={stats} persistent={store.persistent} />
      {dive && dive.status === 'complete' && (
        <ResultsDialog
          open={dialog === 'results'}
          onClose={() => {
            closeDialog();
            setReveal(null);
          }}
          dive={dive}
          isDaily={isDaily}
          shareText={shareText}
          onKeepDiving={() => {
            switchMode('practice');
            if (practiceInProgress) closeDialog();
            else startPracticeDive();
          }}
          history={Object.values(results).filter((result) => result.date < today && result.puzzleIds.length === DIVE_LENGTH).map((result) => result.score)}
          returnFocusRef={viewResultsRef}
        />
      )}
      <ConfirmDialog
        open={dialog === 'resetDaily'}
        title="Reset today’s dive?"
        message="Start again from prompt one. You can restore the previous dive from the menu before starting again."
        confirmLabel="Reset today’s dive"
        onConfirm={resetDailyDive}
        onCancel={() => setDialog('menu')}
        returnFocusRef={startRef}
      />
      <ConfirmDialog
        open={dialog === 'newPractice'}
        title="Start a new practice dive?"
        message="Your current practice dive will be thrown away. Daily progress and stats aren't affected."
        confirmLabel="New dive"
        onConfirm={startPracticeDive}
        onCancel={() => setDialog('none')}
        returnFocusRef={startRef}
      />
    </div>
  );
}
