import { describe, expect, it } from 'vitest';
import { bloomFilter } from './bloomFilter';
import { LINE } from './bloomMath';
import type { InputError } from '../core/parse';
import type { BloomView, Step } from '../core/types';

type Raw = Partial<Record<'m' | 'k' | 'add' | 'check', string>>;
const run = (raw: Raw = {}) => {
  const d = Object.fromEntries(bloomFilter.fields.map((f) => [f.key, f.defaultValue]));
  return bloomFilter.run(bloomFilter.parse({ ...d, ...raw }));
};
const presetRun = (label: string) => run(bloomFilter.presets!.find((p) => p.label === label)!.values);
const view = (s: Step) => s.view as BloomView;
const verdicts = (steps: Step[]) => steps.map((s) => view(s).verdict).filter(Boolean);
const fieldOf = (raw: Raw) => {
  try {
    run(raw);
  } catch (e) {
    return (e as InputError).field;
  }
};

describe('bloom filter', () => {
  it('one start step, one per added word, one per check, one done step', () => {
    const steps = run({ add: 'a, b', check: 'a, c, d' });
    expect(steps.map((s) => view(s).phase)).toEqual(['start', 'add', 'add', 'check', 'check', 'check', 'done']);
  });

  it('an added word is always "maybe", never a false "no"', () => {
    for (const m of ['8', '13', '64'])
      for (const k of ['1', '3', '8']) {
        const add = 'apple, fig, kiwi, pear, plum';
        expect(verdicts(run({ m, k, add, check: add }))).toEqual(Array(5).fill('maybe'));
      }
  });

  it('a "no" points at a bit that is 0', () => {
    const noes = run({ m: '64' }).filter((s) => view(s).verdict === 'no');
    expect(noes.length).toBeGreaterThan(0);
    for (const s of noes) {
      const v = view(s);
      const zero = Object.entries(v.states).find(([, st]) => st === 'dim')!;
      expect(v.bits[Number(zero[0])]).toBe(0);
    }
  });

  it('a false positive marks every one of its bits, all set', () => {
    const fp = run().find((s) => view(s).verdict === 'false-positive')!;
    const v = view(fp);
    for (const i of v.indexes) {
      expect(v.bits[i]).toBe(1);
      expect(v.states[i]).toBe('window');
    }
  });

  it('the default run shows at least one false positive', () => {
    expect(verdicts(run())).toContain('false-positive');
  });

  it('presets tell their stories', () => {
    expect(verdicts(presetRun('Roomy'))).not.toContain('false-positive');
    const crowded = verdicts(presetRun('Crowded')).filter((v) => v === 'false-positive').length;
    const many = verdicts(presetRun('Too many hashes')).filter((v) => v === 'false-positive').length;
    expect(crowded).toBeGreaterThan(0);
    expect(many).toBeGreaterThan(crowded);
  });

  it('repeats do not count towards n; the tally adds up', () => {
    const end = view(run({ add: 'a, b, a', check: 'a, x, y' }).at(-1)!);
    expect(end.marker).toBe(2);
    expect(end.added).toEqual(['a', 'b']);
    expect(end.tally.no + end.tally.maybe + end.tally.falsePositive).toBe(3);
  });

  it('shared bits keep every hash label', () => {
    const labelled = run({ m: '8', k: '8' }).flatMap((s) => Object.values(view(s).labels));
    expect(labelled.some((l) => l!.length > 1)).toBe(true);
  });

  it('rejects bad input on the right field', () => {
    expect(fieldOf({ m: '7' })).toBe('m');
    expect(fieldOf({ k: '9' })).toBe('k');
    expect(fieldOf({ add: ' , ,' })).toBe('add');
    expect(fieldOf({ check: 'café' })).toBe('check');
    expect(fieldOf({ add: 'x'.repeat(21) })).toBe('add');
    expect(fieldOf({ add: Array(31).fill('w').join(',') })).toBe('add');
    expect(fieldOf({ check: Array(21).fill('w').join(',') })).toBe('check');
  });

  it('messy lists are cleaned', () => {
    expect(bloomFilter.parse({ m: '32', k: '3', add: 'apple,, kiwi ,', check: 'fig' }).add).toEqual(['apple', 'kiwi']);
  });

  it('step lines follow the code panel', () => {
    const steps = run({ add: 'a', check: 'a, zz' });
    expect(steps[0].line).toBe(LINE.start);
    expect(steps[1].line).toBe(LINE.add);
    expect(steps[2].line).toBe(LINE.maybe);
    expect(steps.at(-1)!.line).toBe(LINE.done);
  });

  it('the curve is the same every step and the marker follows distinct adds', () => {
    const steps = run();
    expect(new Set(steps.map((s) => view(s).curve)).size).toBe(1);
    expect(steps.map((s) => view(s).marker)).toEqual([...steps.map((s) => view(s).added.length)]);
  });
});
