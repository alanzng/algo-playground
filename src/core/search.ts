import type { Algorithm } from './types';

/** Lowercase, punctuation to spaces, single spaces: "Two-Sum (Pointers)" → "two sum pointers". */
const normalize = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/**
 * Filter algorithms for the command palette. Every word of the query must
 * appear in the name, id, category or summary. Name matches rank first:
 * the name starts with the query, then every word starts a word of the name,
 * then the name merely contains every word, then other fields.
 * Ties keep the sidebar order.
 */
export function searchAlgorithms<A extends Algorithm>(query: string, list: A[]): A[] {
  const q = normalize(query);
  if (!q) return list;
  const tokens = q.split(' ');

  const ranked: { algo: A; score: number; order: number }[] = [];
  list.forEach((algo, order) => {
    const name = normalize(algo.name);
    const haystack = `${name} ${normalize(algo.id)} ${normalize(algo.category)} ${normalize(algo.summary)}`;
    if (!tokens.every((t) => haystack.includes(t))) return;
    const nameWords = name.split(' ');
    const score = name.startsWith(q)
      ? 0
      : tokens.every((t) => nameWords.some((w) => w.startsWith(t)))
        ? 1
        : tokens.every((t) => name.includes(t))
          ? 2
          : 3;
    ranked.push({ algo, score, order });
  });
  return ranked.sort((a, b) => a.score - b.score || a.order - b.order).map((r) => r.algo);
}
