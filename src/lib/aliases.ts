const NO_ALIASES: string[] = [];

const SWAPS: [RegExp, string][] = [
  [/\bSaint\b/g, 'St'],
  [/\bSt\b\.?/g, 'Saint'],
  [/\bMount\b/g, 'Mt'],
  [/\bMt\b\.?/g, 'Mount'],
  [/\bFort\b/g, 'Ft'],
];

const LEADING_TITLES = new Set(['mount', 'mt', 'lake', 'river', 'isle']);

const singular = (word: string): string => (word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word);

export function promptWords(prompt: string): ReadonlySet<string> {
  return new Set(
    prompt
      .split(/[^\p{L}]+/u)
      .filter((word) => word.length >= 3 && word === word.toLowerCase())
      .map(singular),
  );
}

export function derivedAliases(canonical: string, context?: ReadonlySet<string>, known?: readonly string[]): string[] {
  const forms = new Set<string>();
  const bare = canonical.replace(/\s*\([^()]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  if (bare && bare !== canonical) forms.add(bare);
  for (const base of [canonical, ...forms]) {
    const words = base.split(' ');
    if (words.length < 2) continue;
    const first = words[0].toLowerCase().replace(/\.$/, '');
    if (LEADING_TITLES.has(first) && (first === 'mount' || first === 'mt' || context?.has(first))) forms.add(words.slice(1).join(' '));
    const last = singular(words[words.length - 1].toLowerCase());
    const rest = words.slice(0, -1).join(' ');
    if (context?.has(last) && !/['’]s$/i.test(rest)) forms.add(rest);
  }
  for (const form of [canonical, ...forms]) {
    for (const [pattern, replacement] of SWAPS) {
      pattern.lastIndex = 0;
      if (!pattern.test(form)) continue;
      pattern.lastIndex = 0;
      forms.add(form.replace(pattern, replacement));
    }
  }
  if (known) for (const form of known) forms.add(form);
  forms.delete(canonical);
  for (const form of forms) if (!form.trim()) forms.delete(form);
  return forms.size > 0 ? [...forms] : NO_ALIASES;
}
