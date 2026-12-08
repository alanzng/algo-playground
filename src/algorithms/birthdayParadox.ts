import type { Algorithm, CellState, SlotsView, Step } from '../core/types';
import { InputError, parseInteger } from '../core/parse';
import { makeRng } from '../core/random';
import { BIG_SPACES, matchCurve, peopleFor, slotLabel } from './birthdayMath';

interface Input {
  slots: number;
  seed: number;
}

export const MAX_SLOTS = 65536;
/** Above this, one step per person keeps big runs to a few hundred steps. */
const DETAILED_UP_TO = 1000;

/** Seeds picked so each preset's run lands near its typical collision point. */
const SEEDS = { birthdays: '6', buckets: '31', pins: '37', ids: '19' };

const pct = (p: number) => `${(p * 100).toFixed(1)}%`;
const pairs = (k: number) => (k * (k - 1)) / 2;
const fmt = (n: number) => n.toLocaleString('en-US');
/** A whole number, allowing thousands separators only in groups of three: 65,536 / 65 536 / 10_000. */
function parseGrouped(text: string, field: string, label: string): number {
  const t = text.trim();
  const plain = /^-?\d{1,3}([,\s_]\d{3})+$/.test(t) ? t.replace(/[,\s_]/g, '') : t;
  return parseInteger(plain, field, label);
}

const capitalize = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export const birthdayParadox: Algorithm<Input> = {
  id: 'birthday-paradox',
  name: 'Birthday Paradox',
  category: 'Probability',
  difficulty: 'Easy',
  complexity: { time: 'O(√N) expected', space: 'O(√N)' },
  summary: 'Draw random values until two collide. With 365 days, a shared birthday is more likely than not after only 23 people.',
  idea: [
    'What grows is not the people but the pairs: 23 people make 253 pairs, and any one pair could share a day.',
    'Each newcomer has more chances to match than the last: person 23 can match any of 22 people already in the room.',
    'In a space of N values, a collision becomes likely after about 1.18·√N draws, not N/2.',
    ...BIG_SPACES.map((b) => `Same maths, bigger space: ${b.label}, a 50% chance of a collision after ${b.approx} items.`),
  ],
  code: [
    'def first_shared(slots, rng):',
    '    seen = set()',
    '    p_distinct = 1.0',
    '    while True:',
    '        b = rng.randrange(slots)',
    '        if b in seen:',
    '            return len(seen) + 1, b',
    '        p_distinct *= (slots - len(seen)) / slots',
    '        seen.add(b)',
  ],
  fields: [
    { key: 'slots', label: 'Possible values', defaultValue: '365', hint: '2 to 65,536' },
    { key: 'seed', label: 'Random seed', defaultValue: SEEDS.birthdays, hint: 'Change it for different luck', inputMode: 'text' },
  ],
  presets: [
    { label: 'Birthdays', values: { slots: '365', seed: SEEDS.birthdays } },
    { label: 'Hash table, 1,000 buckets', values: { slots: '1000', seed: SEEDS.buckets } },
    { label: '4-digit PINs', values: { slots: '10000', seed: SEEDS.pins } },
    { label: '16-bit IDs', values: { slots: '65536', seed: SEEDS.ids } },
  ],
  legend: { sorted: 'Taken', active: 'Just drawn', found: 'Shared!' },
  parse: (raw) => {
    const slots = parseGrouped(raw.slots, 'slots', 'Possible values');
    if (slots < 2 || slots > MAX_SLOTS)
      throw new InputError(`Possible values must be from 2 to ${fmt(MAX_SLOTS)}, so the run fits on screen.`, 'slots');
    const seed = parseGrouped(raw.seed, 'seed', 'Random seed');
    if (!Number.isSafeInteger(seed))
      throw new InputError('Random seed is too big. Keep it within ±9 quadrillion so every seed gives its own run.', 'seed');
    return { slots, seed };
  },
  run: ({ slots, seed }) => {
    // Draw first, so the curve can be sized to cover the whole run.
    const rng = makeRng(seed);
    const draws: number[] = [];
    const firstBy = new Map<number, number>(); // slot -> person number who took it
    let match = -1;
    while (match < 0) {
      const b = rng.randrange(slots);
      draws.push(b);
      if (firstBy.has(b)) match = b;
      else firstBy.set(b, draws.length);
    }
    const total = draws.length;
    const halfPoint = peopleFor(slots, 0.5);
    const curve = matchCurve(slots, Math.max(peopleFor(slots, 0.99), total));
    const detailed = slots <= DETAILED_UP_TO;
    const label = (b: number) => slotLabel(slots, b);

    const steps: Step[] = [];
    const occupied: number[] = [];
    const push = (line: number, caption: string, marker: number, checked: number, states: Record<number, CellState>, b?: number) => {
      const view: SlotsView = {
        kind: 'slots',
        size: slots,
        layout: slots === 365 ? 'calendar' : 'grid',
        occupied: [...occupied],
        states,
        curve,
        marker,
        checked,
        halfPoint,
      };
      steps.push({
        view,
        line,
        caption,
        vars: {
          slots,
          people: marker,
          pairs: pairs(checked),
          'P(match so far)': pct(curve[checked].p),
          ...(b !== undefined ? { b: label(b) } : {}),
        },
      });
    };

    const crossing = (k: number) =>
      k === halfPoint ? ` That passes 50%: only ${k} people, but ${fmt(pairs(k))} pairs.` : '';

    push(3, `${fmt(slots)} possible values and no one drawn yet, so the chance of a match starts at 0%.`, 0, 0, {});

    for (let i = 0; i < total; i++) {
      const k = i + 1;
      const b = draws[i];
      const isMatch = i === total - 1;

      if (isMatch) {
        const j = firstBy.get(b)!;
        push(
          6,
          `Person ${k} drew ${label(b)}, the same as person ${j}: a shared value, found among ${fmt(pairs(k))} pairs.${crossing(k)}`,
          k,
          k,
          { [b]: 'found' },
          b,
        );
        const near = Math.ceil(halfPoint * 0.25);
        const verdict =
          k === halfPoint
            ? `A match after ${k} people, right at the 50% point.`
            : Math.abs(k - halfPoint) <= near
              ? `A match after ${k} people, close to the 50% point at ${halfPoint}.`
              : k < halfPoint
                ? `A lucky early match after ${k} people; the 50% point is ${halfPoint}.`
                : `A late match after ${k} people: by then the chance of a match was ${pct(curve[k].p)}, against 50% at ${halfPoint}.`;
        push(7, `${verdict} The same maths gives a 32-bit hash a 50% chance of a collision after ~77,000 items.`, k, k, { [b]: 'found' }, b);
        break;
      }

      if (detailed) {
        push(5, `Person ${k} draws ${label(b)}.`, k, k - 1, { [b]: 'active' }, b);
        push(
          6,
          k === 1
            ? `Person 1 has no one to match yet.`
            : `Person ${k} could match any of the ${k - 1} before: ${fmt(pairs(k))} pairs so far, and none share ${label(b)}.${crossing(k)}`,
          k,
          k,
          { [b]: 'active' },
          b,
        );
        occupied.push(b);
        push(9, `${capitalize(label(b))} is taken now. With ${k} ${k === 1 ? 'person' : 'people'}, the chance of a match so far is ${pct(curve[k].p)}.`, k, k, {}, b);
      } else {
        push(
          6,
          `Person ${k} drew ${label(b)}: no match among ${fmt(pairs(k))} pairs, a ${pct(curve[k].p)} chance so far.${crossing(k)}`,
          k,
          k,
          { [b]: 'active' },
          b,
        );
        occupied.push(b);
      }
    }
    return steps;
  },
};
