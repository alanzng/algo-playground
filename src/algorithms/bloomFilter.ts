import type { Algorithm, BloomView, CellState, Step } from '../core/types';
import { InputError, parseInteger } from '../core/parse';
import { BLOOM_CODE, LINE, falsePositiveRate, indexesFor } from './bloomMath';

interface Input {
  m: number;
  k: number;
  add: string[];
  check: string[];
}

export const MAX_ADD = 30;
export const MAX_CHECK = 20;
export const MAX_WORD = 20;

/**
 * Picked against the hash so every preset tells its story: with these words
 * Roomy has no false positive, the default has one, Crowded several and
 * Too many hashes nearly all of them.
 */
const ADD = 'apple, banana, cherry, grape, lemon, mango, peach, plum';
const CHECK = 'kiwi, apple, pear, melon, date, plum, guava, quince, lychee';

const PRINTABLE_ASCII = /^[\x20-\x7E]+$/;

function parseWords(text: string, field: string, label: string, max: number): string[] {
  const words = text
    .split(',')
    .map((w) => w.trim())
    .filter((w) => w !== '');
  if (words.length === 0) throw new InputError(`${label} is empty. Try something like apple, fig, kiwi.`, field);
  if (words.length > max) throw new InputError(`${label} has ${words.length} words. Keep it to ${max}.`, field);
  for (const w of words) {
    if (!PRINTABLE_ASCII.test(w))
      throw new InputError(`"${w}" has a character outside plain ASCII. Use letters, digits and punctuation.`, field);
    if (w.length > MAX_WORD) throw new InputError(`"${w}" is longer than ${MAX_WORD} characters.`, field);
  }
  return words;
}

const pct = (p: number) => `${(p * 100).toFixed(1)}%`;
const quote = (w: string) => `"${w}"`;
const list = (items: string[]) =>
  items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
const hashName = (i: number) => `h${i + 1}`;

export const bloomFilter: Algorithm<Input> = {
  id: 'bloom-filter',
  name: 'Bloom Filter',
  category: 'Probability',
  difficulty: 'Easy',
  complexity: { time: 'O(k) per word', space: 'O(m) bits' },
  summary: 'A row of bits that answers "definitely not" or "maybe". It can be fooled into a false yes, never a false no.',
  idea: [
    'A Bloom filter stores only bits, never the words. Adding a word runs it through k hash functions and sets the k bits they point at.',
    'To check a word, look at its k bits. If any is 0, the word was definitely never added: adding it would have set that bit, and nothing clears a bit.',
    'If all k bits are 1, the answer is only "maybe". Other words may have set every one of them between them: that is a false positive.',
    'Every word added sets more bits, so the filter gets fuller and false positives get likelier. The curve shows the rate (1 − e^(−kn/m))^k for n words in m bits.',
    'Size and hash count are the knobs: more bits means fewer collisions, and too many hashes fills the bits up fast.',
  ],
  code: BLOOM_CODE,
  fields: [
    { key: 'm', label: 'Bits', defaultValue: '32', hint: '8 to 64' },
    { key: 'k', label: 'Hashes', defaultValue: '3', hint: '1 to 8' },
    { key: 'add', label: 'Add', defaultValue: ADD, hint: 'Comma-separated, case-sensitive', inputMode: 'text' },
    { key: 'check', label: 'Check', defaultValue: CHECK, hint: 'Comma-separated, case-sensitive', inputMode: 'text' },
  ],
  presets: [
    { label: 'Roomy', values: { m: '64', k: '3', add: ADD, check: CHECK } },
    { label: 'Crowded', values: { m: '16', k: '3', add: ADD, check: CHECK } },
    { label: 'Too many hashes', values: { m: '16', k: '8', add: ADD, check: CHECK } },
  ],
  legend: { active: 'Set by this word', compare: 'Checked: 1', dim: 'Checked: 0, so no', window: 'False positive' },
  parse: (raw) => {
    const m = parseInteger(raw.m, 'm', 'Bits');
    if (m < 8 || m > 64) throw new InputError('Bits must be from 8 to 64.', 'm');
    const k = parseInteger(raw.k, 'k', 'Hashes');
    if (k < 1 || k > 8) throw new InputError('Hashes must be from 1 to 8.', 'k');
    return {
      m,
      k,
      add: parseWords(raw.add, 'add', 'Add', MAX_ADD),
      check: parseWords(raw.check, 'check', 'Check', MAX_CHECK),
    };
  },
  run: ({ m, k, add, check }) => {
    const distinct = [...new Set(add)];
    const curve = Array.from({ length: distinct.length + 1 }, (_, n) => ({ n, p: falsePositiveRate(m, k, n) }));
    const bits: number[] = Array(m).fill(0);
    /** The distinct added words that set each bit, in the order they were added. */
    const setBy: string[][] = Array.from({ length: m }, () => []);
    const added: string[] = [];
    const tally = { no: 0, maybe: 0, falsePositive: 0 };
    const steps: Step[] = [];
    const bitsSet = () => bits.reduce((a, b) => a + b, 0);

    const push = (line: number, caption: string, extra: Partial<BloomView> & Pick<BloomView, 'phase'>) => {
      const view: BloomView = {
        kind: 'bloom',
        m,
        k,
        bits: [...bits],
        states: {},
        labels: {},
        indexes: [],
        added: [...added],
        allWords: distinct,
        tally: { ...tally },
        curve,
        marker: added.length,
        ...extra,
      };
      steps.push({
        view,
        line,
        caption,
        vars: {
          ...(view.word !== undefined ? { word: quote(view.word) } : {}),
          ...(view.indexes.length ? { indexes: view.indexes.join(', ') } : {}),
          'bits set': `${bitsSet()} of ${m}`,
          n: added.length,
          'false positives': tally.falsePositive,
        },
      });
    };

    /** Labels for the first `count` hashes of a word: which hash points at which bit. */
    const labelsOf = (ix: number[]) => {
      const labels: Partial<Record<number, string[]>> = {};
      ix.forEach((b, i) => (labels[b] ??= []).push(hashName(i)));
      return labels;
    };
    const arrows = (ix: number[]) => ix.map((b, i) => `${hashName(i)} → ${b}`).join(', ');

    push(
      LINE.start,
      `An empty filter: ${m} bits, all 0. It will store only bits, never the words. Each word goes through ${k} hash function${k === 1 ? '' : 's'}.`,
      { phase: 'start' },
    );

    for (const word of add) {
      const ix = indexesFor(word, m, k);
      const states: Record<number, CellState> = {};
      for (const b of ix) states[b] = 'active';
      const repeat = added.includes(word);
      let caption: string;
      if (repeat) {
        caption = `Add ${quote(word)} again: ${arrows(ix)}. Those bits are already 1, so nothing changes, and it doesn't count as a new word.`;
      } else {
        const before = [...new Set(ix)].filter((b) => bits[b] === 1);
        caption = `Add ${quote(word)}: ${arrows(ix)}. Set ${ix.length === 1 ? 'that bit' : 'those bits'} to 1.`;
        if (before.length)
          caption += ` ${before.length === 1 ? 'Bit' : 'Bits'} ${list(before.map((b) => `${b} (from ${list(setBy[b].map(quote))})`))} ${before.length === 1 ? 'was' : 'were'} already 1: overlaps like this are what later fool the filter.`;
        for (const b of ix) {
          bits[b] = 1;
          if (!setBy[b].includes(word)) setBy[b].push(word);
        }
        added.push(word);
      }
      push(LINE.add, caption, { phase: 'add', word, states, labels: labelsOf(ix), indexes: ix });
    }

    for (const word of check) {
      const all = indexesFor(word, m, k);
      const stop = all.findIndex((b) => bits[b] === 0);
      const ix = stop === -1 ? all : all.slice(0, stop + 1);
      const states: Record<number, CellState> = {};
      let verdict: BloomView['verdict'];
      let caption: string;
      let line: number;
      if (stop !== -1) {
        const zero = all[stop];
        for (const b of ix) states[b] = 'compare';
        states[zero] = 'dim';
        tally.no++;
        verdict = 'no';
        line = LINE.no;
        caption = `Check ${quote(word)}: ${arrows(ix)}. Bit ${zero} is 0, so ${quote(word)} was definitely never added: adding it would have set that bit.${stop < k - 1 ? ' No need to look further.' : ''}`;
      } else if (added.includes(word)) {
        for (const b of ix) states[b] = 'compare';
        tally.maybe++;
        verdict = 'maybe';
        line = LINE.maybe;
        caption = `Check ${quote(word)}: ${arrows(ix)}. All ${k === 1 ? 'of it is' : `${k} are`} 1, so "maybe". It was added, so this "maybe" is right.`;
      } else {
        for (const b of ix) states[b] = 'window';
        tally.falsePositive++;
        verdict = 'false-positive';
        line = LINE.maybe;
        const owners = [...new Set(ix)].map((b) => `bit ${b} by ${list(setBy[b].map(quote))}`);
        caption = `Check ${quote(word)}: ${arrows(ix)}. All 1, so the filter says "maybe", but ${quote(word)} was never added: a false positive. Other words set every one of its bits: ${list(owners)}.`;
      }
      push(line, caption, { phase: 'check', word, states, labels: labelsOf(ix), indexes: ix, verdict });
    }

    const checked = check.length;
    const strangers = check.filter((w) => !added.includes(w)).length;
    const set = bitsSet();
    const n = added.length;
    const share = strangers
      ? `Of the ${strangers} never-added word${strangers === 1 ? '' : 's'}, ${tally.falsePositive} (${pct(tally.falsePositive / strangers)}) fooled the filter`
      : 'Every word checked had been added, so none could fool the filter';
    push(
      LINE.done,
      `Checked ${checked} word${checked === 1 ? '' : 's'}: ${tally.no} definitely not, ${tally.maybe} correct maybe, ${tally.falsePositive} false positive${tally.falsePositive === 1 ? '' : 's'}. ` +
        `${share}; the formula predicts ${pct(falsePositiveRate(m, k, n))} for ${n} word${n === 1 ? '' : 's'} in ${m} bits with ${k} hash${k === 1 ? '' : 'es'} ` +
        `(${set} of ${m} bits are set, so (${set}/${m})^${k} = ${pct((set / m) ** k)}). ` +
        `No added word can ever get a "no": adding it set every bit it checks, and nothing clears a bit.`,
      { phase: 'done' },
    );
    return steps;
  },
};
