/** Offset bases for the two FNV-1a hashes: the standard one, and a second so h2 is independent of h1. */
export const SEED1 = 2166136261;
export const SEED2 = 2654435761;
const FNV_PRIME = 16777619;

/** 32-bit FNV-1a over character codes, starting from `seed`. Matches `fnv1a` in BLOOM_CODE. */
export function fnv1a(word: string, seed: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < word.length; i++) h = Math.imul(h ^ word.charCodeAt(i), FNV_PRIME) >>> 0;
  return h;
}

/**
 * The k bits a word maps to, in hash order (h1 first). Double hashing: the
 * step b is in 1..m-1, so it is never a multiple of m and the indexes never
 * all land on one bit.
 */
export function indexesFor(word: string, m: number, k: number): number[] {
  const a = fnv1a(word, SEED1);
  const b = 1 + (fnv1a(word, SEED2) % (m - 1));
  return Array.from({ length: k }, (_, i) => (a + i * b) % m);
}

/** Chance a never-added word finds all k bits set, after n distinct words in m bits. */
export function falsePositiveRate(m: number, k: number, n: number): number {
  return (1 - Math.exp((-k * n) / m)) ** k;
}

/** Names of the hashes pointing at one bit, e.g. "h2·h5". */
export const labelText = (hashes: string[]) => hashes.join('·');

export const BLOOM_CODE = [
  'def fnv1a(word, seed):',
  '    h = seed',
  '    for c in word:',
  '        h = ((h ^ ord(c)) * 16777619) % 2**32',
  '    return h',
  '',
  'def indexes(word, m, k):',
  '    a = fnv1a(word, 2166136261)',
  '    b = 1 + fnv1a(word, 2654435761) % (m - 1)',
  '    return [(a + i * b) % m for i in range(k)]',
  '',
  'def bloom(m, k, add, check):',
  '    bits = [0] * m',
  '    for w in add:',
  '        for i in indexes(w, m, k):',
  '            bits[i] = 1',
  '    for w in check:',
  '        if all(bits[i] for i in indexes(w, m, k)):',
  '            print(w, "maybe")',
  '        else:',
  '            print(w, "definitely not")',
];

/** Code lines each kind of step highlights (1-based). */
export const LINE = { start: 13, add: 16, done: 18, maybe: 19, no: 21 } as const;
