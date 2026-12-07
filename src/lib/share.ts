import { depthMetres, diveScore, missCount, type DiveState } from './game';
import { THEORETICAL_MAX, tierFor } from './tiers';

export type Mode = 'daily' | 'practice';

const PRIVATE_HOST = [
  /^localhost$/i,
  /\.localhost$/i,
  /\.local$/i,
  /\.test$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^0\.0\.0\.0$/,
  /^\[?::1\]?$/,
];

export function publicAppUrl(loc: Pick<Location, 'protocol' | 'hostname' | 'origin' | 'pathname'> | undefined): string | null {
  if (!loc) return null;
  if (loc.protocol !== 'https:' && loc.protocol !== 'http:') return null;
  if (!loc.hostname || PRIVATE_HOST.some((re) => re.test(loc.hostname))) return null;
  return `${loc.origin}${loc.pathname}`;
}

export const formatMetres = (metres: number): string => `${metres.toLocaleString('en-GB')} m`;

export function buildShareText(options: { mode: Mode; dateKey: string; dive: DiveState; url?: string | null }): string {
  const { mode, dateKey, dive, url } = options;
  const heading = mode === 'daily' ? `ZILLION · ${dateKey}` : 'ZILLION · Practice dive';
  const score = diveScore(dive);
  const slots = dive.puzzleIds
    .map((_, i) => {
      const r = dive.results[i];
      return r && r.score > 0 ? `${tierFor(r.score).emoji}${r.score}` : '▫️';
    })
    .join(' ');
  const lines = [
    heading,
    `${score}/${THEORETICAL_MAX} · ${formatMetres(depthMetres(score))} deep`,
    slots,
    `Misses: ${missCount(dive)}/${dive.puzzleIds.length}`,
  ];
  if (url) lines.push(url);
  return lines.join('\n');
}
