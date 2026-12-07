import { Lock } from 'lucide-react';
import { type FormEvent, type ReactNode, type RefObject, useState } from 'react';
import { PUZZLE_META } from '../data/puzzles';
import { depthMetres, type AnswerCorrection, type DiveState, type PromptResult } from '../lib/game';
import { formatMetres } from '../lib/share';
import { isGold, tierFor } from '../lib/tiers';
import { MAX_DEPTH, zoneFor } from '../lib/zones';
import { TierIcon } from './TierIcon';

export interface Reveal {
  result: PromptResult;
}

const tierText = (score: number) => {
  return tierFor(score).color;
};

export function DepthGauge({ metres }: { metres: number }) {
  return (
    <section aria-label="Dive depth" className="dive-readout" title={zoneFor(metres).name}>
      <span>Depth</span>
      <strong className="tabular">{formatMetres(metres)}</strong>
    </section>
  );
}

const RULER_INTERVAL = 10;
const RULER_SPAN = 330;

export function DepthRuler({ metres, atEmptyLanding }: { metres: number; atEmptyLanding: boolean }) {
  const origin = Math.max(0, Math.min(MAX_DEPTH - RULER_SPAN, metres - 110));
  const firstTick = Math.ceil(origin / RULER_INTERVAL) * RULER_INTERVAL;
  const ticks = Array.from({ length: Math.floor((origin + RULER_SPAN - firstTick) / RULER_INTERVAL) + 1 },
    (_, index) => firstTick + index * RULER_INTERVAL);
  const position = (depth: number) => `${(depth - origin) / RULER_SPAN * 100}%`;
  return (
    <aside className="dive-ruler" aria-hidden="true" style={{ top: `${atEmptyLanding ? 33 : Math.max(12, 22.5 - metres / 35)}vh` }}>
      {ticks.map((depth) => (
        <div key={depth} className={`dive-ruler-tick ${depth % 100 === 0 ? 'is-major' : depth % 50 === 0 ? 'is-mid' : ''}`} style={{ top: position(depth) }}>
          {depth % 100 === 0 && depth !== 0 && <span>−{depth.toLocaleString('en-GB')}m</span>}
        </div>
      ))}
      <div className="dive-ruler-marker" style={{ top: position(metres) }}><span>You</span></div>
    </aside>
  );
}

export function PromptPips({ dive, index, descending = false }: { dive: DiveState; index: number; descending?: boolean }) {
  const label = index < 0 ? `All ${dive.puzzleIds.length} prompts complete` : `Prompt ${index + 1} of ${dive.puzzleIds.length}`;
  return (
    <ol className="dive-pips" aria-label={label}>
      {dive.puzzleIds.map((id, i) => {
        const r = descending && i === index ? undefined : dive.results[i];
        const tone = r
          ? r.score > 0
            ? isGold(r.score)
              ? 'bg-gold'
              : 'bg-mint'
            : 'bg-strike/70'
          : i === index
            ? 'bg-strike'
            : 'bg-ink';
        return <li key={`${id}-${i}`} className={tone} />;
      })}
    </ol>
  );
}

export function TimerBar({ remainingMs, totalSeconds }: { remainingMs: number; totalSeconds: number }) {
  const secs = Math.max(0, Math.ceil(remainingMs / 1000));
  const frac = Math.max(0, Math.min(1, remainingMs / (totalSeconds * 1000)));
  const color = secs <= 3 ? 'bg-strike' : 'bg-mint';
  return (
    <div className="dive-timer">
      <span role="timer" aria-live="off" aria-label="Time remaining" className={`dive-clock tabular ${secs <= 3 ? 'text-strike' : 'text-mint'}`}>
        <span className="dive-clock-sweep" aria-hidden="true" />
        <span className="dive-clock-number">{secs}<span className="sr-only">s</span></span>
      </span>
      <div className="dive-timer-track" aria-hidden="true">
        <div className={`h-full w-full origin-left ${color} transition-transform duration-100 ease-linear will-change-transform`} style={{ transform: `scaleX(${frac})` }} />
      </div>
    </div>
  );
}

export function AnswerForm({
  value,
  feedback,
  pending = false,
  correction,
  onChange,
  onSubmit,
  inputRef,
}: {
  value: string;
  feedback: string;
  pending?: boolean;
  correction: AnswerCorrection | null;
  onChange: (v: string) => void;
  onSubmit: () => boolean;
  inputRef: RefObject<HTMLInputElement | null>;
}) {
  const [shaking, setShaking] = useState(false);
  const handle = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!onSubmit()) setShaking(true);
    inputRef.current?.focus();
  };
  return (
    <form onSubmit={handle} noValidate className="dive-answer" aria-busy={pending}>
      <label htmlFor="guess" className="sr-only">
        Your answer
      </label>
      {correction && (
        <div id="guess-correction" className="guess-correction" role="status" aria-atomic="true">
          <p className="guess-correction-line">
            <span>“{correction.input}”</span>
            <span aria-hidden="true">→</span>
            <strong>“{correction.canonical}”</strong>
          </p>
          <p>Press Enter again to confirm · or edit</p>
        </div>
      )}
      <div className={`flex gap-2 ${shaking ? 'animate-shake' : ''}`} onAnimationEnd={() => setShaking(false)}>
        <input
          ref={inputRef}
          id="guess"
          aria-invalid={Boolean(feedback)}
          aria-describedby={feedback ? 'guess-feedback' : correction ? 'guess-correction' : undefined}
          name="guess"
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="send"
          maxLength={240}
          readOnly={pending}
          placeholder="type one answer…"
          className="dive-answer-input"
        />
        <button
          type="submit"
          className="dive-submit"
          aria-label={correction ? 'Confirm answer' : 'Submit answer'}
          disabled={pending}
        >
          {pending ? 'Checking…' : correction ? 'Confirm' : 'Dive'}
        </button>
      </div>
      {feedback && <p id="guess-feedback" className="dive-retry">{feedback}</p>}
    </form>
  );
}

export function RevealPanel({ reveal, presentation = 'card' }: { reveal: Reveal; presentation?: 'card' | 'stage' }) {
  const { result } = reveal;
  const hit = result.outcome === 'hit';
  const gold = hit && isGold(result.score);
  const tier = tierFor(result.score);
  const missText =
    result.outcome === 'timeout'
      ? result.input
        ? `“${result.input}” didn't match before time ran out. No depth gained.`
        : 'No answer in time. No depth gained.'
      : `“${result.input}” doesn't count here. No depth gained.`;
  if (presentation === 'stage' && !hit) {
    return (
      <div className="dive-outcome dive-outcome-empty animate-reveal">
        <h3 className="dive-outcome-tier">Nothing landed</h3>
        <p className="dive-outcome-name" aria-hidden="true">–</p>
        <p className="dive-outcome-points">+0 pts</p>
        <p className="dive-outcome-note">{result.outcome === 'timeout' ? 'The clock beat you to it.' : 'No depth gained.'}</p>
      </div>
    );
  }
  if (presentation === 'stage') {
    return (
      <div className="dive-outcome animate-reveal" style={{ color: tier.color }}>
        <div className="dive-outcome-emblem" aria-hidden="true">
          <TierIcon tier={tier.id} />
        </div>
        <p className="dive-outcome-tier">{tier.name}</p>
        <p className="dive-outcome-name">“{result.canonical}”</p>
        <p className="dive-outcome-points">
          <span>+{result.score}</span> pts · sink {formatMetres(depthMetres(result.score))}
        </p>
        {result.corrected && <p className="dive-outcome-note">You typed “{result.input}”, close enough to count.</p>}
        {result.fact && <p className="dive-outcome-note">{result.fact}</p>}
      </div>
    );
  }
  return (
    <div
      className={`animate-reveal mt-4 rounded-xl border p-4 ${
        gold ? 'gold-slot is-fresh border-gold/70 bg-raised' : hit ? 'border-line-strong bg-raised' : 'border-strike/40 bg-strike/[0.06]'
      }`}
    >
      {hit ? (
        <>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className={`break-words text-lg font-semibold leading-tight ${gold ? 'text-[#fcd34d]' : 'text-text'}`}>{result.canonical}</p>
              <p className="mt-1 flex items-center gap-1 text-xs font-semibold uppercase tracking-[0.1em]" style={{ color: tierText(result.score) }}>
                <TierIcon tier={tier.id} />
                {tier.name}
              </p>
            </div>
            <p className={`tabular shrink-0 text-2xl font-bold ${gold ? 'text-gold' : 'text-text'}`}>+{result.score}</p>
          </div>
          {result.corrected && <p className="mt-2 text-sm text-muted">You typed “{result.input}”, close enough to count.</p>}
          {result.fact && <p className="mt-2 text-sm text-muted">{result.fact}</p>}
        </>
      ) : (
        <>
          <p className="text-lg font-semibold text-[#fda4af]">
            {result.outcome === 'timeout' ? "Time's up" : 'Not on the list'}
          </p>
          <p className="mt-1 break-words text-sm text-muted">{missText}</p>
        </>
      )}
    </div>
  );
}

export function LogRow({ index, result }: { index: number; result: PromptResult }) {
  const hit = result.outcome === 'hit';
  const gold = hit && isGold(result.score);
  const tier = tierFor(result.score);
  return (
    <li
      className={`relative flex min-h-12 items-center gap-3 overflow-hidden rounded-xl border bg-raised/80 px-3.5 py-2 ${
        gold ? 'gold-slot border-gold/70' : 'border-line-strong'
      }`}
    >
      <span className="absolute inset-y-0 left-0 w-1" style={{ backgroundColor: hit ? tier.color : '#f43f5e' }} aria-hidden="true" />
      <span className="tabular w-4 text-xs font-semibold text-faint">{index + 1}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs text-muted">{PUZZLE_META[result.puzzleId]?.short ?? 'Prompt'}</span>
        <span className={`block break-words text-[15px] font-semibold leading-tight ${gold ? 'text-[#fcd34d]' : hit ? 'text-text' : 'text-[#fda4af]'}`}>
          {hit ? result.canonical : result.outcome === 'timeout' ? "Time's up" : 'Missed'}
        </span>
      </span>
      <span className={`tabular shrink-0 font-bold ${gold ? 'text-gold' : hit ? 'text-text' : 'text-faint'}`}>{hit ? `+${result.score}` : '0'}</span>
    </li>
  );
}

export function LockedPanel({
  summary,
  onViewResults,
  viewResultsRef,
  countdown,
}: {
  summary: string;
  onViewResults: () => void;
  viewResultsRef: RefObject<HTMLButtonElement | null>;
  countdown?: ReactNode;
}) {
  return (
    <div className="mt-4 rounded-xl border border-line bg-ink/60 p-4">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-mint/10 text-mint">
          <Lock size={16} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-text">Dive complete</p>
          <p className="text-sm text-muted">{summary}</p>
          {countdown}
        </div>
      </div>
      <button
        ref={viewResultsRef}
        type="button"
        onClick={onViewResults}
        className="mt-4 flex h-11 w-full items-center justify-center rounded-xl bg-mint text-[15px] font-semibold text-ink transition-colors hover:bg-[#a3f0d7]"
      >
        View results
      </button>
    </div>
  );
}

export function Switch({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-3 rounded-xl border border-line px-3.5 py-2.5 text-left transition-colors hover:border-line-strong"
    >
      <span>
        <span className="block text-sm font-semibold text-text">{label}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
      <span className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${checked ? 'bg-mint' : 'bg-line-strong'}`} aria-hidden="true">
        <span className={`absolute top-0.5 size-5 rounded-full bg-ink transition-[left] ${checked ? 'left-[18px]' : 'left-0.5'}`} />
      </span>
    </button>
  );
}
