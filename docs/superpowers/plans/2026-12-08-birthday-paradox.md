# Birthday Paradox Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a "Birthday Paradox" page that steps through drawing random slots until two collide, with a live P(match) curve, plus one-click presets for real collision cases.

**Architecture:** A new `Algorithm` (`birthdayParadox.ts`) records `Step`s over a new `SlotsView` kind. The math (exact curve, 50% point, slot labels) and a seeded PRNG are pure modules. A new `SlotsStage` component draws the slots (a calendar or a dense grid) beside an inline-SVG curve. A new optional `presets` field on `Algorithm` is rendered as always-visible chips by `AlgorithmPage`.

**Tech Stack:** React 19, TypeScript, Vite, Vitest. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-08-birthday-paradox-design.md`

## Global Constraints

- No new runtime dependencies. The chart is inline SVG.
- The same `{slots, seed}` must always give identical steps (no `Math.random`).
- `slots` is a whole number from 2 to 65,536. `seed` is a whole number. Bad input throws `InputError(message, fieldKey)`.
- One plain sentence per caption. `Step` gets no new fields.
- No state shown by colour alone: a match shows ✓ (`STATE_MARK.found`).
- The stage height stays fixed while stepping (mobile-first).
- New category name: `'Probability'`.
- Python code shown, verbatim (line numbers used below):
  ```
  1 def first_shared(slots, rng):
  2     seen = set()
  3     p_distinct = 1.0
  4     while True:
  5         b = rng.randrange(slots)
  6         if b in seen:
  7             return len(seen) + 1, b
  8         p_distinct *= (slots - len(seen)) / slots
  9         seen.add(b)
  ```
- Presets (label → slots, 50% point): `Birthdays` 365 → 23 · `Hash table, 1,000 buckets` 1000 → 38 · `4-digit PINs` 10000 → 119 · `16-bit IDs` 65536 → 302.
- Big-space table (in `idea`, one bullet each): 32-bit hash ≈ 77,000 · 7-char git short hash (2²⁸) ≈ 19,000 commits · 64-bit hash ≈ 5 billion · UUID v4 (2¹²²) ≈ 2.7 × 10¹⁸.

## Review Focus

1. **Tiny space (`slots` = 2 or 3):** the run ends by person 3 or 4 at most, the curve has a few points, and the grid draws 2 or 3 cells without collapsing. Test in Task 2.
2. **`seed` = 0, negative or huge (> 2³²):** each still gives a valid, varied run. A mulberry32 seeded with 0 must not get stuck. Test in Task 1.
3. **`slots` typed as "65,536" or "65 536":** accepted as 65536, since the preset labels show commas. Test in Task 2.
4. **A late run that goes past the curve's 99% point:** the curve extends to the run's last person, so the marker never falls off the chart. Test in Task 2.
5. **Clicking a preset mid-playback:** the player stops and goes back to step 1. `useStepPlayer` already resets when `steps` changes. Check by hand in Task 4.

---

### Task 1: Seeded RNG and birthday math

**Files:**
- Create: `src/core/random.ts`
- Create: `src/algorithms/birthdayMath.ts`
- Test: `src/algorithms/birthdayMath.test.ts`

**Interfaces:**
- Produces:
  - `makeRng(seed: number): { randrange(n: number): number }`. Mulberry32 over `seed >>> 0`. `randrange` returns an integer in `[0, n)`.
  - `matchCurve(slots: number, upTo: number): { n: number; p: number }[]`. Points for n = 0…upTo, with p = 1 − ∏_{k<n}(slots−k)/slots (p = 1 when n > slots).
  - `peopleFor(slots: number, target: number): number`. The smallest n with P(match) ≥ target.
  - `slotLabel(slots: number, slot: number): string`.
  - `BIG_SPACES: { label: string; approx: string }[]`. The four big-space rows from Global Constraints.

- [ ] **Step 1: Write the failing tests**

```ts
describe('birthday math', () => {
  it('P(23 of 365) ≈ 0.5073', () => expect(matchCurve(365, 23)[23].p).toBeCloseTo(0.5073, 4));
  it('curve is monotonic and starts at 0', () => { const c = matchCurve(1000, 95); expect(c[0].p).toBe(0); c.slice(1).forEach((pt, i) => expect(pt.p).toBeGreaterThanOrEqual(c[i].p)); });
  it('50% points', () => expect([365, 1000, 10000, 65536].map((s) => peopleFor(s, 0.5))).toEqual([23, 38, 119, 302]));
  it('99% point for birthdays', () => expect(peopleFor(365, 0.99)).toBe(57));
  it('p is 1 past the pigeonhole', () => expect(matchCurve(2, 3)[3].p).toBe(1));
  it('labels', () => {
    expect(slotLabel(365, 0)).toBe('Jan 1');
    expect(slotLabel(365, 154)).toBe('Jun 4');
    expect(slotLabel(365, 364)).toBe('Dec 31');
    expect(slotLabel(1000, 417)).toBe('bucket 417');
    expect(slotLabel(10000, 42)).toBe('PIN 0042');
    expect(slotLabel(65536, 0x1a2f)).toBe('ID 0x1A2F');
    expect(slotLabel(50, 7)).toBe('slot 7');
  });
  it('rng is deterministic, in range, and works for seed 0, negative and huge', () => {
    for (const seed of [0, -5, 2 ** 40, 7]) {
      const a = makeRng(seed), b = makeRng(seed);
      const xs = Array.from({ length: 50 }, () => a.randrange(365));
      expect(xs).toEqual(Array.from({ length: 50 }, () => b.randrange(365)));
      expect(xs.every((x) => Number.isInteger(x) && x >= 0 && x < 365)).toBe(true);
      expect(new Set(xs).size).toBeGreaterThan(30);
    }
  });
});
```

- [ ] **Step 2:** Run `npx vitest run src/algorithms/birthdayMath.test.ts`. Expected: FAIL, modules not found.
- [ ] **Step 3:** Implement both modules. For a seed beyond 32 bits, reduce with `Math.trunc(seed) % 2**32` before `>>> 0`. 365 uses a non-leap year (31,28,31,30,31,30,31,31,30,31,30,31).
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit: `git add src/core/random.ts src/algorithms/birthdayMath.ts src/algorithms/birthdayMath.test.ts && git commit -m "Add seeded RNG and birthday paradox maths"`

---

### Task 2: Types, the algorithm, registry

**Files:**
- Modify: `src/core/types.ts` (add `SlotsView`, `Preset`, the `'Probability'` category, `presets?` on `Algorithm`)
- Create: `src/algorithms/birthdayParadox.ts`
- Modify: `src/algorithms/index.ts` (register, add `'Probability'` to `categories` last)
- Modify: `src/components/AlgorithmPage.tsx` (make the stage switch explicit: `'table'` → `TableStage`, `'slots'` → `null` until Task 3)
- Modify: `src/components/Legend.tsx` (`usedStates`: for `'slots'`, add `'sorted'` when `occupied` is non-empty, plus the keys in `states`)
- Modify: `README.md` (table row: `Probability | Birthday Paradox (Hash Set) | O(√N) expected`)
- Test: `src/algorithms/algorithms.test.ts`

**Interfaces:**
- Consumes: everything from Task 1.
- Produces:
  ```ts
  interface SlotsView {
    kind: 'slots';
    size: number;
    layout: 'calendar' | 'grid';          // 'calendar' iff size === 365
    occupied: number[];                   // slots in `seen`, excluding the current draw
    states: Partial<Record<number, CellState>>; // current draw 'active'; on a match both 'found'
    curve: { n: number; p: number }[];    // same array object for every step of a run
    marker: number;                       // people drawn so far, including the current one
    halfPoint: number;                    // peopleFor(size, 0.5)
  }
  interface Preset { label: string; values: Record<string, string> }
  // Algorithm gains: presets?: Preset[]
  export const birthdayParadox: Algorithm<{ slots: number; seed: number }>
  ```
  id `'birthday-paradox'`, name `'Birthday Paradox'`, difficulty Easy, complexity `{ time: 'O(√N) expected', space: 'O(√N)' }`. Legend overrides: `sorted: 'Taken'`, `active: 'Just drawn'`, `found: 'Shared!'`.

Step recording (the `line` values come from the code in Global Constraints):
- One opening step on line 3: empty, marker 0.
- `slots ≤ 1000`, per non-matching person: line 5 (draw, `active`), line 6 (check; caption names the pairs, "Person 15 could match any of the 14 before: 105 pairs so far."), line 9 (added; caption gives the new P(match)).
- `slots > 1000`, per non-matching person: one line-6 step.
- Match: a line-6 step with both slots `found` (caption names both people and the slot label), then a line-7 step. The line-7 caption says whether the run was early or late against `halfPoint` and ends with a nod to the big-space bullets.
- The first step whose marker reaches `halfPoint` adds one sentence to its caption saying P just passed 50%.
- `curve = matchCurve(slots, max(peopleFor(slots, 0.99), finalPeople))`.
- vars: `people`, `pairs`, `P(match so far)` (percentage, 1 decimal place), `slots`, plus `b` as its slot label once drawn.

`fields`: `slots` (default `'365'`, hint `'2 to 65,536'`) and `seed` (default: the Birthdays preset seed). `parse` strips commas, spaces and underscores from `slots` before `parseInteger`. `presets`: the four from Global Constraints, each with its own `seed`. Pick each seed (by a throwaway script) so the run's matching person count is within ±25% of that preset's 50% point. `idea`: 3 intuition bullets (pairs, not people; each newcomer has more chances; ≈ 1.18·√N), then one bullet per `BIG_SPACES` row.

- [ ] **Step 1: Write the failing tests** in `algorithms.test.ts` (`describe('birthday paradox')`):

```ts
const run = (slots: string, seed: string) => birthdayParadox.run(birthdayParadox.parse({ slots, seed }));
const view = (s: Step) => s.view as SlotsView;
it('same seed, same steps; different seed, different run', () => {
  expect(run('365', '7')).toEqual(run('365', '7'));
  expect(run('365', '7')).not.toEqual(run('365', '8'));
});
it('ends on a real match', () => {
  const steps = run('365', '7');
  const end = last(steps); expect(end.line).toBe(7);
  const found = Object.entries(view(end).states).filter(([, s]) => s === 'found').map(([k]) => Number(k));
  expect(found).toHaveLength(1);                       // one shared slot, marked found
  expect(view(end).occupied).toContain(found[0]);      // an earlier person really drew it
});
it('P var matches the closed form at every step', () => {
  for (const s of run('365', '7')) {
    const v = view(s); if (v.marker === 0) continue;
    expect(s.vars['P(match so far)']).toBe(`${(v.curve[v.marker - (s.line === 5 || s.line === 6 ? 1 : 0)].p * 100).toFixed(1)}%`);
  }
});
it('each preset collides within ±25% of its 50% point', () => {
  for (const p of birthdayParadox.presets!) {
    const v = view(last(birthdayParadox.run(birthdayParadox.parse(p.values))));
    expect(Math.abs(v.marker - v.halfPoint)).toBeLessThanOrEqual(Math.ceil(v.halfPoint * 0.25));
  }
});
it('large spaces use one step per person', () => {
  const steps = run('65536', birthdayParadox.presets![3].values.seed);
  expect(steps.length).toBeLessThan(view(last(steps)).marker + 5);
});
it('tiny space works', () => { const v = view(last(run('2', '1'))); expect(v.marker).toBeLessThanOrEqual(3); });
it('curve covers a late run', () => { for (let seed = 0; seed < 40; seed++) { const v = view(last(run('365', String(seed)))); expect(v.curve.length).toBeGreaterThan(v.marker); } });
it('accepts "65,536"', () => expect(birthdayParadox.parse({ slots: '65,536', seed: '1' }).slots).toBe(65536));
it('rejects bad slots with the field named', () => {
  for (const slots of ['1', '65537', '3.5', 'abc']) expect(() => birthdayParadox.parse({ slots, seed: '1' })).toThrow(expect.objectContaining({ field: 'slots' }));
});
```

(The P-var test: on lines 5 and 6 the newcomer isn't added yet, so P is still for `marker − 1` people. On lines 9, 6-match and 7 it's for `marker`. Adjust the index rule if your step order differs, but keep the closed-form check.)

- [ ] **Step 2:** Run `npx vitest run src/algorithms/algorithms.test.ts`. Expected: FAIL, `birthdayParadox` not found.
- [ ] **Step 3:** Implement the type changes, the algorithm, the registry, the `AlgorithmPage` and `Legend` switches, and the README row.
- [ ] **Step 4:** Run `npm test && npm run typecheck`. Expected: all pass, including the "every algorithm" test, and no type errors.
- [ ] **Step 5:** Commit: `git add -A src README.md && git commit -m "Add birthday paradox algorithm and SlotsView type"`

---

### Task 3: `SlotsStage` with the curve

**Files:**
- Create: `src/components/SlotsStage.tsx`
- Modify: `src/components/AlgorithmPage.tsx` (render `<SlotsStage view={step.view} />` for `'slots'`)
- Modify: `src/styles.css` (a `/* ---------- Slots ---------- */` section using existing tokens only: `--st-active`, `--st-found`, `--st-sorted`, `--surface-2`, `--border`)

**Interfaces:**
- Consumes: `SlotsView` (Task 2), `slotLabel` (Task 1), `STATE_MARK` (`Legend.tsx`).
- Produces: `export function SlotsStage({ view }: { view: SlotsView }): JSX.Element`

What it must do:
- Calendar (365): 12 rows labelled Jan to Dec, with 28 to 31 cells per row.
- Grid: ⌈√size⌉ columns. Up to 1,000 slots, use DOM cells. Above that, use one `<canvas>` sized to the stage that paints taken, active and found pixels each step, enlarging the active and found ones to at least 6px dots so they stay visible.
- Found slots show ✓ (DOM) or a ✓-marked callout with the slot label (canvas).
- Curve: an SVG with a fixed viewBox. It has axes labelled "people" and "chance of a match", a dashed 50% line labelled `50% at {halfPoint}`, the polyline from `curve`, and a dot at `marker`. On screens 900px and wider the curve sits beside the slots; below that it stacks under them. The total stage height must not change between steps of one run.
- `role="img"` with an `aria-label`: `"{size} slots, {occupied.length} taken, chance of a match so far {P}%"`, plus `"; shared slot {label}"` on a match.

- [ ] **Step 1:** Implement the component, the branch and the styles.
- [ ] **Step 2:** Run `npm run typecheck && npm test && npm run build`. Expected: no errors.
- [ ] **Step 3:** Check it in the running app (`npm run dev`, then use the `run` skill to screenshot) at 1280px and 390px wide, for 365, 1,000 and 65,536 slots. Expected: the calendar shows dates, dots appear per draw, the marker moves along the curve and passes the 50% line at 23, the ✓ shows on the match, and nothing jumps in height while stepping.
- [ ] **Step 4:** Commit: `git add src/components/SlotsStage.tsx src/components/AlgorithmPage.tsx src/styles.css && git commit -m "Add slots stage with probability curve"`

---

### Task 4: Preset chips

**Files:**
- Modify: `src/components/AlgorithmPage.tsx` (render chips between `</header>` and the "The idea" disclosure when `algo.presets` exists)
- Modify: `src/styles.css` (chip row style, reusing `.chip`/`.btn` look; wraps on phones)

**Interfaces:**
- Consumes: `Preset`, `Algorithm.presets` (Task 2).
- Produces: nothing new.

Behaviour: a `<div className="presets" role="group" aria-label="Real-world examples">` of `<button>`s. The current preset (its `values` equal `raw`) has `aria-pressed="true"`. Clicking sets `raw` to `{ ...defaultsOf(algo), ...preset.values }`. The input form already re-syncs its draft from `values`, and the player already resets to step 1 because `steps` changes.

- [ ] **Step 1:** Implement the chips.
- [ ] **Step 2:** Run `npm run typecheck && npm test && npm run build`. Expected: no errors.
- [ ] **Step 3:** Check by hand at 390px: the chips are visible with the form folded. Click "4-digit PINs" mid-playback: playback stops, the view is back at step 1, the form shows 10000 and the PIN seed, and slot labels read "PIN 0042"-style. Other algorithms show no chip row.
- [ ] **Step 4:** Commit: `git add src/components/AlgorithmPage.tsx src/styles.css && git commit -m "Add preset chips for real-world collision examples"`
