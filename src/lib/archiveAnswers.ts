import { PUZZLES, type AnswerEntry } from '../data/puzzles';
import { derivedAliases, promptWords } from './aliases';

export type StoredAnswer = [canonical: string, score: number, fact?: string];

export interface StaticAnswerFile {
  g: [score: number, names: string[]][];
  f?: Record<string, string>;
}

let knownForms: Map<string, string[]> | null = null;

function knownFormsFor(canonical: string): string[] | undefined {
  if (!knownForms) {
    knownForms = new Map();
    for (const puzzle of PUZZLES) {
      for (const { canonical: name, aliases } of puzzle.answers) {
        if (aliases.length === 0) continue;
        const forms = [name, ...aliases];
        for (const form of forms) {
          const key = form.toLowerCase();
          knownForms.set(key, [...new Set([...(knownForms.get(key) ?? []), ...forms])]);
        }
      }
    }
  }
  return knownForms.get(canonical.toLowerCase());
}

export function buildArchiveAnswers(prompt: string, rows: readonly StoredAnswer[]): AnswerEntry[] {
  const context = promptWords(prompt);
  return rows.map(([canonical, score, fact]) => {
    const aliases = derivedAliases(canonical, context, knownFormsFor(canonical));
    return fact ? { canonical, score, aliases, fact } : { canonical, score, aliases };
  });
}

export function rowsFromStaticFile(file: StaticAnswerFile): StoredAnswer[] {
  const rows: StoredAnswer[] = [];
  for (const [score, names] of file.g) for (const name of names) rows.push([name, score]);
  for (const [index, fact] of Object.entries(file.f ?? {})) {
    const row = rows[Number(index)];
    if (row) row[2] = fact;
  }
  return rows;
}
