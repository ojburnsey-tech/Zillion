const APOSTROPHES = /['‘’ʼ`´]/g;
const LEADING_ARTICLE = /^(?:the|a|an) (.+)$/;

export function normalize(raw: string): string {
  const folded = raw
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(APOSTROPHES, '')
    .replace(/\./g, '')
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  const article = LEADING_ARTICLE.exec(folded);
  return article ? article[1] : folded;
}

export const letterCount = (normalized: string): number => [...normalized].filter((character) => /\p{L}/u.test(character)).length;

export const wordCount = (normalized: string): number => (normalized ? normalized.split(' ').length : 0);

export const isShortCode = (alias: string): boolean => /^[A-Z](?:\.?[A-Z]){1,3}\.?$/.test(alias.trim());
