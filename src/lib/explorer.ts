import type { AnswerEntry, DailyPuzzle } from '../data/puzzles';
import { normalize } from './normalize';
import { TIERS, tierFor, type Tier, type TierId } from './tiers';

export interface ExplorerItem extends AnswerEntry {
  index: number;
  searchKeys: string[];
}

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });
const prepared = new WeakMap<DailyPuzzle, ExplorerItem[]>();

function itemsFor(puzzle: DailyPuzzle): ExplorerItem[] {
  const cached = prepared.get(puzzle);
  if (cached) return cached;
  const items = puzzle.answers.map((a, index) => ({
    ...a,
    index,
    searchKeys: [a.canonical, ...a.aliases].map(normalize),
  }));
  items.sort((a, b) => b.score - a.score || collator.compare(a.canonical, b.canonical));
  prepared.set(puzzle, items);
  return items;
}

export function groupAnswers(puzzle: DailyPuzzle, query: string, tierFilter: TierId | 'all'): { tier: Tier; items: ExplorerItem[] }[] {
  const q = normalize(query);
  const groups = new Map<TierId, ExplorerItem[]>();
  for (const item of itemsFor(puzzle)) {
    const tier = tierFor(item.score);
    if (tierFilter !== 'all' && tier.id !== tierFilter) continue;
    if (q && !item.searchKeys.some((k) => k.includes(q))) continue;
    const list = groups.get(tier.id);
    if (list) list.push(item);
    else groups.set(tier.id, [item]);
  }
  return [...TIERS]
    .reverse()
    .map((tier) => ({ tier, items: groups.get(tier.id) ?? [] }))
    .filter((group) => group.items.length > 0);
}
