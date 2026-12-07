import { useId, useMemo } from 'react';
import type { DailyPuzzle } from '../data/puzzles';
import { depthMetres, type PromptResult } from '../lib/game';
import { formatMetres } from '../lib/share';
import { GOLD_THRESHOLD, THEORETICAL_MAX, tierFor } from '../lib/tiers';
import { MAX_DEPTH } from '../lib/zones';
import { TierIcon } from './TierIcon';

const WIDTH = 440;
const SCORE_END = 427;
const SCORE_START = 13;
const SCORE_BASE = 76;
const SCORE_TOP = 8;
const DEPTH_TOP = 12;
const DEPTH_BASE = 176;
const DEPTH_HEIGHT = 202;
const DEPTH_START = 45;
const DEPTH_END = 429;

const scoreX = (score: number) => SCORE_START + (score / THEORETICAL_MAX) * (SCORE_END - SCORE_START);

function validAnswerTotals(puzzles: DailyPuzzle[]) {
  // Count each canonical answer once, so aliases do not change the benchmark.
  let totals = new Map([[0, 1]]);
  for (const { answers, answerCount, tierCounts } of puzzles) {
    const next = new Map<number, number>();
    const weights = tierCounts ?? answers.map(({ score }): [number, number] => [score, 1]);
    const size = answerCount ?? answers.length;
    if (size === 0) continue;
    for (const [sum, probability] of totals) {
      for (const [score, count] of weights) {
        next.set(sum + score, (next.get(sum + score) ?? 0) + probability * count / size);
      }
    }
    totals = next;
  }
  return totals;
}

export function ScoreCurve({ puzzles, previous, current }: { puzzles: DailyPuzzle[]; previous: number[]; current: number }) {
  const gradient = useId();
  const density = useMemo(() => {
    const totals = validAnswerTotals(puzzles);
    // Smooth the discrete score steps for display. The benchmark does not use player data.
    return Array.from({ length: THEORETICAL_MAX / 5 + 1 }, (_, index) => {
      const score = index * 5;
      let weight = 0;
      for (const [total, probability] of totals) weight += probability * Math.exp(-0.5 * ((score - total) / 15) ** 2);
      return { score, weight };
    });
  }, [puzzles]);
  const peak = Math.max(...density.map((point) => point.weight));
  const coords = density.map(({ score, weight }) => [scoreX(score), SCORE_BASE - weight / peak * (SCORE_BASE - SCORE_TOP)]);
  const line = coords.map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
  const markerX = scoreX(current);
  const markerY = coords[Math.min(coords.length - 1, Math.round(current / 5))][1];
  const beat = previous.filter((score) => current > score).length;

  return (
    <figure className="result-score-plot">
      <svg viewBox={`0 0 ${WIDTH} 100`} role="img" aria-label={`Score ${current} of ${THEORETICAL_MAX}, plotted against totals for random valid answers.`}>
        <defs>
          <linearGradient id={gradient} x2="0" y2="1">
            <stop stopColor="#75e8ff" stopOpacity=".37" />
            <stop offset="1" stopColor="#65d1ec" stopOpacity=".025" />
          </linearGradient>
        </defs>
        <path d={`${line} L${SCORE_END},${SCORE_BASE} H${SCORE_START} Z`} fill={`url(#${gradient})`} />
        <path d={line} stroke="#86def0" strokeWidth="1.1" fill="none" />
        <line x1={SCORE_START} x2={SCORE_END} y1={SCORE_BASE} y2={SCORE_BASE} stroke="#587f95" strokeWidth=".65" />
        <line x1={markerX} x2={markerX} y1={markerY} y2={SCORE_BASE} stroke="#ff779f" strokeWidth="1.2" />
        <circle cx={markerX} cy={markerY} r="2.45" fill="#ff87ae" />
        {[0, 100, 200, 300, 400, 500, 600, THEORETICAL_MAX].map((value) => (
          <text key={value} x={scoreX(value)} y="92" textAnchor="middle" fill="#adc6dc" fontSize="11">{value}</text>
        ))}
      </svg>
      <figcaption>Score benchmark for random valid answers</figcaption>
      {previous.length > 0 && <p>{beat} of {previous.length} earlier daily {previous.length === 1 ? 'dive' : 'dives'} scored lower.</p>}
    </figure>
  );
}

export function DiveProfile({ results }: { results: PromptResult[] }) {
  const gradient = useId();
  const observations = results.map((answer, index) => ({
    number: index + 1,
    answer: answer.canonical ?? 'No accepted answer',
    depth: depthMetres(answer.score),
    tier: answer.score ? tierFor(answer.score) : null,
    x: DEPTH_START + ((index + 0.5) / results.length) * (DEPTH_END - DEPTH_START),
  }));
  const depth = observations.reduce((total, point) => total + point.depth, 0);
  const maxPerPrompt = depthMetres(GOLD_THRESHOLD);
  const ticks = [0, 250, 500, 750, maxPerPrompt];
  const chartY = (metres: number) => DEPTH_TOP + (metres / maxPerPrompt) * (DEPTH_BASE - DEPTH_TOP);
  const depthLabel = `Depth gained by prompt. ${observations.map((p) => `Prompt ${p.number}: ${formatMetres(p.depth)}`).join('. ')}.`;

  return (
    <figure className="result-depth-plot">
      <figcaption>Dive log <span>{formatMetres(depth)} / {formatMetres(MAX_DEPTH)}</span></figcaption>
      <div className="result-depth-chart">
        <svg viewBox={`0 0 ${WIDTH} ${DEPTH_HEIGHT}`} role="img" aria-label={depthLabel}>
          <defs>
            <linearGradient id={gradient} x2="0" y2="1">
              <stop stopColor="#14324c" stopOpacity=".53" />
              <stop offset="1" stopColor="#020e1b" stopOpacity=".63" />
            </linearGradient>
          </defs>
          <rect x={DEPTH_START} y={DEPTH_TOP} width={DEPTH_END - DEPTH_START} height={DEPTH_BASE - DEPTH_TOP} fill={`url(#${gradient})`} />
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={DEPTH_START} x2={DEPTH_END} y1={chartY(tick)} y2={chartY(tick)} stroke="#5c8ca8" strokeOpacity=".31" strokeDasharray="2 4" />
              <text x={DEPTH_START - 5} y={chartY(tick) + 4} textAnchor="end" fill="#a4bfd5" fontSize="11">{tick.toLocaleString('en-GB')}m</text>
            </g>
          ))}
          {observations.map((point) => (
            <g key={point.number}>
              <title>{point.answer} · {formatMetres(point.depth)} gained</title>
              <line x1={point.x} x2={point.x} y1={DEPTH_TOP} y2={chartY(point.depth)} stroke={point.tier?.color ?? '#8395a8'} strokeOpacity=".65" strokeWidth=".85" />
              {!point.tier && <circle cx={point.x} cy={chartY(point.depth)} r="2.8" fill="#8395a8" />}
              <text x={point.x} y={DEPTH_BASE + 19} textAnchor="middle" fill="#bdd3e4" fontSize="13">{point.number}</text>
            </g>
          ))}
        </svg>
        {observations.map((point) => point.tier && (
          <span key={point.number} className="result-depth-sprite" style={{
            left: `${point.x / WIDTH * 100}%`,
            top: `${chartY(point.depth) / DEPTH_HEIGHT * 100}%`,
            color: point.tier.color,
          }}>
            <TierIcon tier={point.tier.id} />
          </span>
        ))}
      </div>
    </figure>
  );
}
