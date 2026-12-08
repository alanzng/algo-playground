import { describe, expect, it } from 'vitest';
import { searchAlgorithms } from './search';
import { algorithms } from '../algorithms';

const ids = (q: string) => searchAlgorithms(q, algorithms).map((a) => a.id);

describe('searchAlgorithms', () => {
  it('returns everything, in sidebar order, for an empty query', () => {
    expect(ids('')).toEqual(algorithms.map((a) => a.id));
    expect(ids('   ')).toEqual(algorithms.map((a) => a.id));
  });

  it('matches names case-insensitively', () => {
    expect(ids('BIRTHDAY')).toEqual(['birthday-paradox']);
  });

  it('ranks a name that starts with the query above one that merely contains it', () => {
    const r = ids('sort');
    expect(r.slice(0, 4).sort()).toEqual(['bubble-sort', 'insertion-sort', 'merge-sort', 'quick-sort'].sort());
    expect(ids('quick')[0]).toBe('quick-sort');
  });

  it('matches by category and summary words too', () => {
    expect(ids('dynamic')).toEqual(expect.arrayContaining(['house-robber', 'lcs']));
    expect(ids('collide')).toContain('birthday-paradox');
  });

  it('needs every word to match somewhere', () => {
    expect(ids('sort merge')).toEqual(['merge-sort']);
    expect(ids('sort zebra')).toEqual([]);
  });

  it('ignores punctuation and matches initials-style prefixes of words', () => {
    expect(ids('two-sum')).toContain('two-pointers');
    expect(ids('bfs')).toContain('bfs-grid');
  });
});
