import { ArrowLeft, CalendarDays, ChartColumn, Clock, Gamepad2, HelpCircle, RotateCcw, Settings2, Share2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { getPuzzle, PUZZLE_META, type DailyPuzzle } from '../data/puzzles';
import { getReview, hostedScoring, staticArchive } from '../lib/backend';
import { loadArchivePuzzle } from '../lib/staticBank';
import { formatCountdown, msUntilNextReset } from '../lib/dates';
import { depthMetres, DIVE_LENGTH, diveScore, EXTRA_TIME_SECONDS, missCount, STANDARD_SECONDS, type DiveState } from '../lib/game';
import { formatMetres, type Mode } from '../lib/share';
import type { Stats } from '../lib/stats';
import { GOLD_THRESHOLD, RANKS, rankFor, THEORETICAL_MAX, TIERS } from '../lib/tiers';
import { ZONES, zoneFor } from '../lib/zones';
import { AnswerExplorer } from './AnswerExplorer';
import { LogRow, Switch } from './Board';
import { DiveProfile, ScoreCurve } from './DiveProfile';
import { TierIcon } from './TierIcon';
import { Modal, Toggle } from './Modal';

export function Countdown({ className = '' }: { className?: string }) {
  const [ms, setMs] = useState(() => msUntilNextReset());
  useEffect(() => {
    const tick = () => setMs(msUntilNextReset());
    const timer = window.setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  return (
    <p className={`flex items-center gap-1.5 text-sm text-muted ${className}`}>
      <Clock size={14} aria-hidden="true" />
      <span>
        Next daily dive in <time className="tabular font-semibold text-text">{formatCountdown(ms)}</time>
      </span>
    </p>
  );
}

type ShareState = { kind: 'idle' } | { kind: 'copied' } | { kind: 'fallback'; text: string };

interface ResultsProps {
  dive: DiveState;
  isDaily: boolean;
  shareText: string;
  history: number[];
  onKeepDiving: () => void;
}

export function ResultsDialog({
  open,
  onClose,
  returnFocusRef,
  ...rest
}: ResultsProps & { open: boolean; onClose: () => void; returnFocusRef: RefObject<HTMLElement | null> }) {
  return (
    <Modal open={open} onClose={onClose} title="Dive results" returnFocusRef={returnFocusRef} variant="results">
      <ResultsBody {...rest} />
    </Modal>
  );
}

function ResultsBody({ dive, isDaily, shareText, history, onKeepDiving }: ResultsProps) {
  const [view, setView] = useState<'summary' | 'explore'>('summary');
  const [share, setShare] = useState<ShareState>({ kind: 'idle' });
  const [explorerIndex, setExplorerIndex] = useState(0);
  const [review, setReview] = useState<DailyPuzzle[] | null>(null);
  const [reviewError, setReviewError] = useState(false);
  const [reviewAttempt, setReviewAttempt] = useState(0);
  const fallbackRef = useRef<HTMLTextAreaElement>(null);
  const exploreButtonRef = useRef<HTMLButtonElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (share.kind === 'fallback') {
      fallbackRef.current?.focus();
      fallbackRef.current?.select();
    }
    if (share.kind !== 'copied') return;
    const t = window.setTimeout(() => setShare({ kind: 'idle' }), 2500);
    return () => window.clearTimeout(t);
  }, [share]);

  const handleCopy = async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(shareText);
      setShare({ kind: 'copied' });
    } catch {
      setShare({ kind: 'fallback', text: shareText });
    }
  };

  const handleShare = async () => {
    if (typeof navigator.share !== 'function') {
      await handleCopy();
      return;
    }
    try {
      await navigator.share({ title: 'Zillion dive results', text: shareText });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) await handleCopy();
    }
  };

  const switchView = (next: 'summary' | 'explore') => {
    setView(next);
    window.setTimeout(() => (next === 'explore' ? backRef : exploreButtonRef).current?.focus(), 0);
  };

  const puzzles = useMemo(() => dive.puzzleIds.map(getPuzzle).filter((p): p is DailyPuzzle => p !== undefined), [dive.puzzleIds]);
  useEffect(() => {
    if (view !== 'explore' || review) return;
    if (staticArchive) {
      let live = true;
      void Promise.all(dive.puzzleIds.map((id) => loadArchivePuzzle(id) ?? Promise.resolve(getPuzzle(id)!)))
        .then((rows) => { if (live) setReview(rows); })
        .catch(() => { if (live) setReviewError(true); });
      return () => {
        live = false;
      };
    }
    if (!hostedScoring) return;
    const request = new AbortController();
    const timeout = window.setTimeout(() => request.abort('timeout'), 30_000);
    void getReview(dive, request.signal)
      .then((rows) => { if (!request.signal.aborted) setReview(rows); })
      .catch(() => { if (request.signal.reason !== 'closed') setReviewError(true); })
      .finally(() => window.clearTimeout(timeout));
    return () => {
      window.clearTimeout(timeout);
      request.abort('closed');
    };
  }, [view, dive, review, reviewAttempt]);

  const score = diveScore(dive);
  const metres = depthMetres(score);
  const rank = rankFor(score);
  const misses = missCount(dive);
  const selected = (review ?? puzzles)[explorerIndex];
  const selectedResult = dive.results[explorerIndex];

  if (view === 'explore' && selected) {
    return (
      <div>
        <button
          ref={backRef}
          type="button"
          onClick={() => switchView('summary')}
          className="-ml-1 mb-3 flex items-center gap-1.5 rounded-lg px-1 py-1 text-sm font-semibold text-muted hover:text-text"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          Back to results
        </button>
        <h3 className="font-serif text-lg font-semibold text-text">Explore answers</h3>
        <div role="group" aria-label="Choose a prompt" className="-mx-5 mt-3 flex gap-1.5 overflow-x-auto px-5 pb-1">
          {puzzles.map((p, i) => (
            <Toggle key={p.id} active={i === explorerIndex} onClick={() => setExplorerIndex(i)}>
              {i + 1}. {PUZZLE_META[p.id]?.short ?? p.prompt}
            </Toggle>
          ))}
        </div>
        <p className="mt-3 font-serif text-base text-text">{selected.prompt}</p>
        <p className="mb-3 text-sm text-muted">
          {selectedResult?.outcome === 'hit' ? `You said ${selectedResult.canonical} (+${selectedResult.score}).` : 'You scored nothing on this one.'}
        </p>
        {!(hostedScoring || staticArchive) || review ? (
          <AnswerExplorer
            key={selected.id}
            puzzle={selected}
            foundIndices={selectedResult?.outcome === 'hit' && selectedResult.answerIndex !== undefined ? [selectedResult.answerIndex] : []}
          />
        ) : reviewError ? (
          <button type="button" className="result-action" onClick={() => { setReviewError(false); setReviewAttempt((attempt) => attempt + 1); }}>Retry loading answers</button>
        ) : <p role="status">Loading answers…</p>}
      </div>
    );
  }

  return (
    <div>
      <div className="result-surface-readout">
        <div>
          <p className="result-run-label">{isDaily ? 'Daily dive' : 'Practice dive'}</p>
          <p className="result-total tabular" aria-label={`${score} of ${THEORETICAL_MAX} points`}>
            <strong>{score}</strong><small>/{THEORETICAL_MAX}</small>
          </p>
          <p className="result-depth-line">
            <strong className="tabular">{formatMetres(metres)}</strong> · {zoneFor(metres).name}
          </p>
        </div>
        <div className="result-rank">
          <TierIcon tier={rank.tier} />
          <span>{rank.name}</span>
        </div>
      </div>

      <ScoreCurve puzzles={puzzles} previous={isDaily ? history : []} current={score} />
      <DiveProfile results={dive.results} />
      <p className="mt-3 text-sm text-muted">
        {misses} {misses === 1 ? 'miss' : 'misses'} out of {dive.puzzleIds.length}
      </p>

      <h3 className="dive-bearing-label">The bearing</h3>
      <ul className="dive-bearing">
        {RANKS.map((band) => (
          <li key={band.tier} aria-current={band === rank ? 'true' : undefined}>
            <TierIcon tier={band.tier} />
            <span className="tabular">{band.min}–{band.max}</span>
            <span>{band.name}</span>
          </li>
        ))}
      </ul>

      <div className="result-actions">
        <button type="button" onClick={handleCopy} className="result-action result-action-copy">
          {share.kind === 'copied' ? 'Copied' : 'Copy result'}
        </button>
        <button type="button" onClick={handleShare} className="result-action" aria-label="Share result">
          <Share2 size={14} aria-hidden="true" /> Share
        </button>
        <button type="button" onClick={onKeepDiving} className="result-action result-action-continue">Keep diving</button>
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {share.kind === 'copied' ? 'Result copied to clipboard' : share.kind === 'fallback' ? 'Copy failed. Share text is selected below.' : ''}
      </p>
      {share.kind === 'fallback' && (
        <div className="mt-3">
          <label htmlFor="share-fallback" className="text-sm text-muted">
            Couldn't reach the clipboard. Copy this text instead:
          </label>
          <textarea
            id="share-fallback"
            ref={fallbackRef}
            readOnly
            value={share.text}
            rows={share.text.split('\n').length}
            onFocus={(e) => e.currentTarget.select()}
            className="mt-1.5 w-full resize-none rounded-xl border border-line-strong bg-ink p-3 font-mono text-sm text-text"
          />
        </div>
      )}
      <button
        ref={exploreButtonRef}
        type="button"
        onClick={() => switchView('explore')}
        className="result-action mt-3 w-full"
      >
        Explore answers
      </button>
      <details className="result-log">
        <summary>Prompt-by-prompt results</summary>
        <ol className="mt-2 flex flex-col gap-1.5">
          {dive.results.map((r, i) => (
            <LogRow key={`${r.puzzleId}-${i}`} index={i} result={r} />
          ))}
        </ol>
      </details>
      {isDaily && <Countdown className="mt-5 justify-center" />}
    </div>
  );
}

interface DiveMenuProps {
  open: boolean;
  onClose: () => void;
  onMode: (mode: Mode) => void;
  onHelp: () => void;
  onStats: () => void;
  onSettings: () => void;
  onResetDaily?: () => void;
  onRestoreDaily?: () => void;
  returnFocusRef: RefObject<HTMLButtonElement | null>;
}

export function DiveMenuDialog({ open, onClose, onMode, onHelp, onStats, onSettings, onResetDaily, onRestoreDaily, returnFocusRef }: DiveMenuProps) {
  const items = [
    { label: 'Daily dive', Icon: CalendarDays, onClick: () => onMode('daily') },
    { label: 'Practice dive', Icon: Gamepad2, onClick: () => onMode('practice') },
    { label: 'How to play', Icon: HelpCircle, onClick: onHelp },
    { label: 'My Zillion', Icon: ChartColumn, onClick: onStats },
    { label: 'Settings', Icon: Settings2, onClick: onSettings },
    ...(onResetDaily ? [{ label: 'Reset today’s dive', Icon: RotateCcw, onClick: onResetDaily }] : []),
    ...(onRestoreDaily ? [{ label: 'Restore today’s saved dive', Icon: RotateCcw, onClick: onRestoreDaily }] : []),
  ];

  return (
    <Modal open={open} onClose={onClose} title="Zillion menu" returnFocusRef={returnFocusRef}>
      <div className="dive-menu-grid">
        {items.map(({ label, Icon, onClick }) => (
          <button key={label} type="button" className="dive-menu-tile" onClick={onClick}>
            <Icon size={19} aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>
    </Modal>
  );
}

interface SettingsProps {
  open: boolean;
  onClose: () => void;
  muted: boolean;
  extraTime: boolean;
  reduceMotion: boolean;
  onSound: (value: boolean) => void;
  onExtraTime: (value: boolean) => void;
  onReduceMotion: (value: boolean) => void;
}

export function SettingsDialog({ open, onClose, muted, extraTime, reduceMotion, onSound, onExtraTime, onReduceMotion }: SettingsProps) {
  return (
    <Modal open={open} onClose={onClose} title="Settings">
      <div className="space-y-3">
        <Switch checked={!muted} onChange={onSound} label="Sound effects" />
        <Switch checked={extraTime} onChange={onExtraTime} label="Extra time" hint={`${EXTRA_TIME_SECONDS} seconds from the next prompt`} />
        <Switch checked={!reduceMotion} onChange={(value) => onReduceMotion(!value)} label="Dive animation" hint="Sink through the ocean after each answer" />
      </div>
    </Modal>
  );
}

export function StatsDialog({ open, onClose, stats, persistent }: { open: boolean; onClose: () => void; stats: Stats; persistent: boolean }) {
  const items: [string, number | string][] = [
    ['Played', stats.played],
    ['Current streak', stats.currentStreak],
    ['Longest streak', stats.longestStreak],
    ['Average score', stats.played ? stats.averageScore : '–'],
    ['Best score', stats.played ? stats.bestScore : '–'],
    [`${GOLD_THRESHOLD}-point answers found`, stats.goldFound],
  ];
  return (
    <Modal open={open} onClose={onClose} title="Statistics">
      <dl className="grid grid-cols-2 gap-2 min-[380px]:grid-cols-3">
        {items.map(([label, value]) => (
          <div key={label} className="flex flex-col-reverse rounded-xl border border-line bg-ink/60 px-3 py-3">
            <dt className="mt-1 text-xs leading-tight text-muted">{label}</dt>
            <dd className="tabular text-2xl font-bold text-text">{value}</dd>
          </div>
        ))}
      </dl>
      {stats.played > 0 && (
        <p className="mt-3 text-sm text-text">
          Deepest dive: <span className="tabular font-semibold">{formatMetres(depthMetres(stats.bestScore))}</span>
        </p>
      )}
      <p className="mt-3 text-sm text-muted">
        {stats.played === 0 ? 'Finish a daily dive to start your stats. ' : ''}
        Stats count completed daily dives only, once per date. Practice never counts.
      </p>
      {!persistent && (
        <p className="mt-2 text-sm text-gold">This browser isn't letting ZILLION save, so stats will reset when you close the tab.</p>
      )}
      <Countdown className="mt-4" />
    </Modal>
  );
}

export function HowToPlayDialog({
  open,
  onClose,
  extraTime,
  onExtraTime,
}: {
  open: boolean;
  onClose: () => void;
  extraTime: boolean;
  onExtraTime: (v: boolean) => void;
}) {
  return (
    <Modal open={open} onClose={onClose} title="How to play" wide>
      <div className="space-y-5 text-[15px] leading-relaxed text-muted">
        <p className="text-text">
          Each Daily Dive has {DIVE_LENGTH} prompts. Find an accepted answer before the timer runs out. Rarer answers take you deeper.
        </p>
        <ul className="list-disc space-y-1.5 pl-5 marker:text-faint">
          <li>
            Read the prompt during the three-second descent. You then have {STANDARD_SECONDS} seconds to answer.
          </li>
          <li>Keep trying after a wrong guess. The first accepted answer locks in your points. The prompt scores zero if time runs out without a match.</li>
          <li>If time runs out while you're typing, what you've typed still counts if it's right. The clock pauses while a menu is open.</li>
          <li>If a guess is close, press Enter again to confirm the suggested answer or edit your guess. Very short answers and codes like UK or NY must be exact.</li>
          <li>Every point takes you 10 m deeper. A perfect dive is {THEORETICAL_MAX} points, or {formatMetres(depthMetres(THEORETICAL_MAX))}.</li>
        </ul>

        <Switch
          checked={extraTime}
          onChange={onExtraTime}
          label="Extra time"
          hint={`${EXTRA_TIME_SECONDS} seconds per prompt instead of ${STANDARD_SECONDS}. Applies from the next prompt.`}
        />

        <section>
          <h3 className="text-3xl leading-none text-text">The six rarity tiers</h3>
          <p className="mt-1">Each accepted answer has a fixed score set in advance. Too Clever earns points for a familiar trick answer.</p>
          <ol className="tier-key">
            {TIERS.map((tier) => (
              <li className="tier-key-row" key={tier.id}>
                <TierIcon tier={tier.id} />
                <strong>{tier.name}</strong>
                <span style={{ color: tier.color }}>{tier.points} pts</span>
                <span className="tier-key-track" aria-hidden="true">
                  <span style={{ width: `${tier.points}%`, backgroundColor: tier.color }} />
                </span>
              </li>
            ))}
          </ol>
        </section>

        <section>
          <h3 className="font-serif text-base font-semibold text-text">Ranks and depth</h3>
          <ul className="mt-2 grid grid-cols-2 gap-1.5 text-sm">
            {RANKS.map((r) => (
              <li key={r.name} className="rounded-lg border border-line px-3 py-1.5">
                <span className="font-semibold text-text">{r.name}</span>{' '}
                <span className="tabular text-faint">
                  {r.min}–{r.max}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3">
            On the way down you pass through the ocean's real zones:{' '}
            {ZONES.map((z, i) => (
              <span key={z.name}>
                {z.name.replace(' zone', '').toLowerCase()} ({z.from.toLocaleString('en-GB')} m)
                {i < ZONES.length - 1 ? ', ' : '.'}
              </span>
            ))}
          </p>
        </section>

        <section>
          <h3 className="font-serif text-base font-semibold text-text">Daily and Practice</h3>
          <p className="mt-1">
            A new daily dive arrives at midnight US Eastern time. Practice dives pick {DIVE_LENGTH} random prompts whenever you like and
            never affect your stats.
          </p>
        </section>
      </div>
    </Modal>
  );
}
