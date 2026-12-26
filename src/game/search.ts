import { catalog } from './catalog.ts';

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const index = catalog.map((label) => ({ label, text: normalize(label) }));

export function searchSongs(query: string, exclude: readonly (string | null)[], limit = 6): string[] {
  const words = normalize(query).split(' ').filter(Boolean);
  if (words.length === 0) return [];
  return index
    .filter(({ label, text }) => !exclude.includes(label) && words.every((word) => text.includes(word)))
    .sort((a, b) => Number(b.text.startsWith(words[0])) - Number(a.text.startsWith(words[0])))
    .slice(0, limit)
    .map(({ label }) => label);
}
