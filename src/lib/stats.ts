import { addDays } from './dates';
import type { ResultsData } from './storage';

export interface Stats {
  played: number;
  currentStreak: number;
  longestStreak: number;
  averageScore: number;
  bestScore: number;
  goldFound: number;
}

export function computeStats(results: ResultsData, todayKey: string): Stats {
  const dates = Object.keys(results).sort();
  const played = dates.length;
  if (played === 0) {
    return { played: 0, currentStreak: 0, longestStreak: 0, averageScore: 0, bestScore: 0, goldFound: 0 };
  }

  const scores = dates.map((d) => results[d].score);
  const averageScore = Math.round(scores.reduce((a, b) => a + b, 0) / played);
  const bestScore = Math.max(...scores);
  const goldFound = dates.reduce((sum, d) => sum + results[d].goldCount, 0);

  let longestStreak = 0;
  let run = 0;
  let previous: string | null = null;
  for (const date of dates) {
    run = previous !== null && addDays(previous, 1) === date ? run + 1 : 1;
    longestStreak = Math.max(longestStreak, run);
    previous = date;
  }

  let cursor = results[todayKey] ? todayKey : addDays(todayKey, -1);
  let currentStreak = 0;
  while (results[cursor]) {
    currentStreak += 1;
    cursor = addDays(cursor, -1);
  }

  return { played, currentStreak, longestStreak, averageScore, bestScore, goldFound };
}
