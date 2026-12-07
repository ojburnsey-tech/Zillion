import { Check, Search } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { PUZZLE_META, type DailyPuzzle } from '../data/puzzles';
import { groupAnswers } from '../lib/explorer';
import { TIERS, type TierId } from '../lib/tiers';
import { Toggle } from './Modal';

const PAGE_SIZE = 150;

export function AnswerExplorer({ puzzle, foundIndices }: { puzzle: DailyPuzzle; foundIndices: number[] }) {
  const [query, setQuery] = useState('');
  const [tierFilter, setTierFilter] = useState<TierId | 'all'>('all');
  const [limits, setLimits] = useState<Partial<Record<TierId, number>>>({});
  const searchId = useId();
  const found = useMemo(() => new Set(foundIndices), [foundIndices]);
  const groups = useMemo(() => groupAnswers(puzzle, query, tierFilter), [puzzle, query, tierFilter]);
  const shown = groups.reduce((n, g) => n + g.items.length, 0);
  const source = PUZZLE_META[puzzle.id]?.source;

  return (
    <div>
      <label htmlFor={searchId} className="sr-only">
        Search answers
      </label>
      <div className="relative">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" aria-hidden="true" />
        <input
          id={searchId}
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimits({});
          }}
          placeholder="Search answers"
          autoComplete="off"
          spellCheck={false}
          className="h-11 w-full rounded-xl border border-line-strong bg-ink pl-9 pr-3 text-[15px] text-text placeholder:text-faint focus:border-mint/70"
        />
      </div>
      <div role="group" aria-label="Filter by tier" className="-mx-5 mt-3 flex gap-1.5 overflow-x-auto px-5 pb-1">
        <Toggle active={tierFilter === 'all'} onClick={() => { setTierFilter('all'); setLimits({}); }}>
          All
        </Toggle>
        {[...TIERS].reverse().map((tier) => (
          <Toggle key={tier.id} active={tierFilter === tier.id} onClick={() => { setTierFilter(tier.id); setLimits({}); }}>
            <span aria-hidden="true">{tier.emoji} </span>
            {tier.name}
          </Toggle>
        ))}
      </div>
      <p className="mt-3 text-xs text-faint" role="status">
        Showing {shown.toLocaleString()} of {puzzle.answers.length.toLocaleString()} answers
        {source && (
          <a href={source} target="_blank" rel="noreferrer" className="ml-3 text-mint underline">
            Question source
          </a>
        )}
      </p>
      {groups.length === 0 && <p className="mt-6 text-center text-sm text-muted">No answers match that search.</p>}
      <div className="mt-2 space-y-5">
        {groups.map(({ tier, items }) => {
          const limit = limits[tier.id] ?? PAGE_SIZE;
          const visible = items.slice(0, limit);
          const pinned = items.length > limit ? items.slice(limit).filter((item) => found.has(item.index)) : [];
          const hidden = items.length - visible.length - pinned.length;
          return (
          <section key={tier.id} aria-labelledby={`tier-${tier.id}`}>
            <h3
              id={`tier-${tier.id}`}
              className="sticky top-[-1rem] z-10 -mx-5 flex items-center justify-between bg-card/95 px-5 py-2 text-xs font-semibold uppercase tracking-[0.12em] backdrop-blur"
              style={{ color: tier.color }}
            >
              <span>
                <span aria-hidden="true">{tier.emoji} </span>
                {tier.name}
              </span>
              <span className="tabular text-faint">
                {tier.points} pts · {items.length}
              </span>
            </h3>
            <ul className="space-y-1">
              {[...pinned, ...visible].map((item) => {
                const mine = found.has(item.index);
                return (
                  <li
                    key={item.index}
                    className={`flex items-center gap-3 rounded-lg px-3 py-2 ${
                      mine ? 'border border-mint/50 bg-mint/[0.07]' : 'border border-transparent'
                    }`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className={`block text-[15px] ${mine ? 'font-semibold text-text' : 'text-text/90'}`}>
                        {item.canonical}
                        {item.sourceUrl && (
                          <a href={item.sourceUrl} target="_blank" rel="noreferrer" className="ml-2 text-xs text-mint underline" aria-label={`Source for ${item.canonical}`}>
                            Source
                          </a>
                        )}
                        {mine && (
                          <span className="ml-2 inline-flex items-center gap-1 align-middle text-[11px] font-semibold uppercase tracking-wider text-mint">
                            <Check size={12} strokeWidth={3} aria-hidden="true" />
                            Yours
                          </span>
                        )}
                      </span>
                      {item.aliases.length > 0 && (
                        <span className="block truncate text-xs text-faint">Also: {item.aliases.join(', ')}</span>
                      )}
                      {item.fact && <span className="block text-xs text-muted">{item.fact}</span>}
                    </span>
                    <span className="tabular shrink-0 text-sm font-bold" style={{ color: tier.color }}>
                      {item.score}
                    </span>
                  </li>
                );
              })}
            </ul>
            {hidden > 0 && (
              <button
                type="button"
                onClick={() => setLimits((current) => ({ ...current, [tier.id]: limit + PAGE_SIZE * 4 }))}
                className="mt-2 w-full rounded-lg border border-line-strong px-3 py-2 text-sm font-semibold text-muted hover:text-text"
              >
                Show more ({hidden.toLocaleString()} hidden)
              </button>
            )}
          </section>
          );
        })}
      </div>
    </div>
  );
}
