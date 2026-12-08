# Bloom Filter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a step-through Bloom Filter page (Probability category) where people add and check their own words and watch a false "maybe" happen.

**Architecture:** Pure hash/maths helpers in `bloomMath.ts`, the algorithm (parse, run → `Step[]`, presets) in `bloomFilter.ts`, and a new `BloomView` drawn by a new `BloomStage`, wired into the `AlgorithmPage` stage switch. Same shape as Monty Hall (`DoorsView`/`DoorsStage`).

**Tech Stack:** React 19, TypeScript, Vite, Vitest, inline SVG. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-08-bloom-filter-design.md`

## Global Constraints

- Bits m: integer 8 to 64, default 32. Hashes k: integer 1 to 8, default 3.
- Add: 1 to 30 words. Check: 1 to 20 words. Split on commas, trim, drop empties. Each word 1 to 20 characters, printable ASCII only (`/^[\x20-\x7E]+$/`). Case-sensitive. Errors are `InputError(message, field)`.
- No seed field. Output is deterministic for the same input.
- Hash: `h1 = fnv1a(word, 2166136261)`, `b = 1 + fnv1a(word, 2654435761) % (m − 1)`, `index_i = (h1 + i·b) % m` for `i = 0..k−1`. FNV-1a 32-bit, prime 16777619, over character codes. Hash `i` is labelled `h{i+1}`.
- Theoretical false-positive rate `(1 − e^(−k·n/m))^k`, n = distinct words added so far.
- Verdict copy: "definitely not", "maybe: correct", "maybe: false positive".
- Shared `STATE_MARK` in `Legend.tsx` is not changed. False-positive bits never use `found`.
- State mapping (decided here): bits being set `active`; checked bits that are 1 `compare`; the first 0 bit that answers "no" `dim`; all bits of a false positive `window`. Legend overrides: `active: 'Set by this word'`, `compare: 'Checked: 1'`, `dim: 'Checked: 0, so no'`, `window: 'False positive'`.
- Stage keeps a fixed height across steps. It switches to a column below 640px of stage width (container query). No horizontal scroll at 320px viewport.
- Commit messages: Conventional Commits, scope `probability`.

## Review Focus

- m that is not a power of two (9, 10, 63): every index is in `[0, m)` and `b % m !== 0`. Test in Task 1.
- k large against m (k=8, m=8): two hashes share a bit; both labels show, joined as `h2·h5`. Tests in Tasks 1 and 2.
- Messy lists (`"apple,, kiwi ,"`): empties dropped, and an all-empty list gives an error on that field. Test in Task 2.
- A word repeated in Add, or added words in Check: n counts distinct words, and checking an added word is always "maybe: correct". Test in Task 2.
- A full-size run (30 adds, 20 checks, m=64) at 320px: no horizontal scroll and the stage height stays the same. Browser check in Task 3.

---

### Task 1: Hash and rate helpers

**Files:**
- Create: `src/algorithms/bloomMath.ts`
- Test: `src/algorithms/bloomMath.test.ts`

**Interfaces:**
- Produces:
  - `fnv1a(word: string, seed: number): number` (unsigned 32-bit)
  - `indexesFor(word: string, m: number, k: number): number[]` (length k, hash order)
  - `falsePositiveRate(m: number, k: number, n: number): number`
  - `labelText(hashes: string[]): string` (joins with `·`)
  - `BLOOM_CODE: string[]` (the Python panel, exact text below)
  - `LINE = { start: 13, add: 16, maybe: 19, no: 21, done: 18 }`

- [ ] **Step 1: Write the failing tests**

```ts
describe('bloom math', () => {
  it('fnv1a matches the reference FNV-1a 32-bit values', () => {
    expect(fnv1a('', 2166136261)).toBe(2166136261);
    expect(fnv1a('a', 2166136261)).toBe(0xe40c292c);
    expect(fnv1a('foobar', 2166136261)).toBe(0xbf9cf968);
  });
  it('indexes are k long, in range, and the step is never a multiple of m', () => {
    for (let m = 8; m <= 64; m++)
      for (const w of ['apple', 'kiwi', 'x', 'a long-ish word']) {
        const ix = indexesFor(w, m, 8);
        expect(ix).toHaveLength(8);
        for (const i of ix) expect(i >= 0 && i < m).toBe(true);
        expect(new Set(ix).size).toBeGreaterThan(1);
      }
  });
  it('known words map to known indexes', () => {
    // Fill from the implementation once written, checked by hand against BLOOM_CODE's Python.
    expect(indexesFor('apple', 32, 3)).toEqual([/* pinned */]);
  });
  it('the rate follows (1 - e^(-kn/m))^k', () => {
    expect(falsePositiveRate(32, 3, 0)).toBe(0);
    expect(falsePositiveRate(32, 3, 8)).toBeCloseTo((1 - Math.exp(-24 / 32)) ** 3, 10);
  });
  it('labels on a shared bit are joined', () => {
    expect(labelText(['h1'])).toBe('h1');
    expect(labelText(['h2', 'h5'])).toBe('h2·h5');
  });
});
```

Pin the `apple` indexes by running the Python in `BLOOM_CODE` (`python3 -c`), not by copying the TS output.

- [ ] **Step 2: Run and see it fail.** `npx vitest run src/algorithms/bloomMath.test.ts`. Expected: FAIL, module not found.

- [ ] **Step 3: Implement `bloomMath.ts`.** Use `Math.imul(h ^ code, 16777619) >>> 0`. `BLOOM_CODE` is exactly:

```python
def fnv1a(word, seed):
    h = seed
    for c in word:
        h = ((h ^ ord(c)) * 16777619) % 2**32
    return h

def indexes(word, m, k):
    a = fnv1a(word, 2166136261)
    b = 1 + fnv1a(word, 2654435761) % (m - 1)
    return [(a + i * b) % m for i in range(k)]

def bloom(m, k, add, check):
    bits = [0] * m
    for w in add:
        for i in indexes(w, m, k):
            bits[i] = 1
    for w in check:
        if all(bits[i] for i in indexes(w, m, k)):
            print(w, "maybe")
        else:
            print(w, "definitely not")
```

- [ ] **Step 4: Run and see it pass.** Same command. Expected: PASS.

- [ ] **Step 5: Commit.** `feat(probability): add bloom filter hashing helpers`

### Task 2: The algorithm, view type and registration

**Files:**
- Modify: `src/core/types.ts` (add `BloomView`, add it to `View`)
- Create: `src/algorithms/bloomFilter.ts`
- Test: `src/algorithms/bloomFilter.test.ts`
- Modify: `src/algorithms/index.ts` (append `bloomFilter` after `montyHall`)
- Modify: `README.md` (table row `| Probability | Bloom Filter | O(k) per word |` after Monty Hall)

**Interfaces:**
- Consumes: everything Task 1 produces.
- Produces: `BloomView` exactly as in the spec's View section, with `labels: Partial<Record<number, string[]>>`, plus `m: number` and `k: number`. Also `bloomFilter: Algorithm<{ m: number; k: number; add: string[]; check: string[] }>`, with id `'bloom-filter'`, name `'Bloom Filter'`, category `'Probability'`, difficulty `'Easy'`, complexity `{ time: 'O(k) per word', space: 'O(m) bits' }`.
- Fields: `m` ("Bits", default `'32'`, hint `'8 to 64'`), `k` ("Hashes", `'3'`, `'1 to 8'`), `add` ("Add", hint `'Comma-separated, case-sensitive'`, `inputMode: 'text'`), `check` ("Check", same hint, `inputMode: 'text'`).
- Presets, all with the default Add and Check lists: `Roomy` (m 64, k 3), `Crowded` (m 16, k 3), `Too many hashes` (m 16, k 8).

- [ ] **Step 1: Write the failing tests**

```ts
const run = (raw: Partial<Record<'m' | 'k' | 'add' | 'check', string>> = {}) => {
  const d = Object.fromEntries(bloomFilter.fields.map((f) => [f.key, f.defaultValue]));
  return bloomFilter.run(bloomFilter.parse({ ...d, ...raw }));
};
const presetRun = (label: string) => run(bloomFilter.presets!.find((p) => p.label === label)!.values);
const verdicts = (steps: Step[]) => steps.map((s) => (s.view as BloomView).verdict).filter(Boolean);

it('one start step, one per added word, one per check, one done step', () => {
  const steps = run({ add: 'a, b', check: 'a, c, d' });
  expect(steps.map((s) => (s.view as BloomView).phase)).toEqual(['start', 'add', 'add', 'check', 'check', 'check', 'done']);
});
it('an added word is always "maybe", never a false "no"', () => {
  for (const m of ['8', '13', '64']) for (const k of ['1', '3', '8']) {
    const add = 'apple, fig, kiwi, pear, plum';
    expect(verdicts(run({ m, k, add, check: add }))).toEqual(Array(5).fill('maybe'));
  }
});
it('a "no" points at a bit that is 0', () => {
  for (const s of run({ m: '64' }).filter((s) => (s.view as BloomView).verdict === 'no')) {
    const v = s.view as BloomView;
    const zero = Object.entries(v.states).find(([, st]) => st === 'dim')!;
    expect(v.bits[Number(zero[0])]).toBe(0);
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
  const end = run({ add: 'a, b, a', check: 'a, x, y' }).at(-1)!.view as BloomView;
  expect(end.marker).toBe(2);
  expect(end.tally.no + end.tally.maybe + end.tally.falsePositive).toBe(3);
});
it('shared bits keep every hash label', () => {
  const labelled = run({ m: '8', k: '8' }).flatMap((s) => Object.values((s.view as BloomView).labels));
  expect(labelled.some((l) => l!.length > 1)).toBe(true);
});
const fieldOf = (raw: Partial<Record<'m' | 'k' | 'add' | 'check', string>>) => {
  try { run(raw); } catch (e) { return (e as InputError).field; }
};
it('rejects bad input on the right field', () => {
  expect(fieldOf({ m: '7' })).toBe('m');
  expect(fieldOf({ k: '9' })).toBe('k');
  expect(fieldOf({ add: ' , ,' })).toBe('add');
  expect(fieldOf({ check: 'café' })).toBe('check');
  expect(fieldOf({ add: 'x'.repeat(21) })).toBe('add');
  expect(fieldOf({ add: Array(31).fill('w').join(',') })).toBe('add');
});
it('messy lists are cleaned', () => {
  expect(bloomFilter.parse({ m: '32', k: '3', add: 'apple,, kiwi ,', check: 'fig' }).add).toEqual(['apple', 'kiwi']);
});
it('step lines follow the code panel', () => {
  const steps = run({ add: 'a', check: 'a, zz' });
  expect(steps[0].line).toBe(LINE.start);
  expect(steps[1].line).toBe(LINE.add);
  expect(steps.at(-1)!.line).toBe(LINE.done);
});
```

Pick the default Add (about 8 words) and Check lists (8 to 10 words, including 2 added ones) by trying candidates against the hash until the default, `Crowded` and `Too many hashes` show false positives and `Roomy` shows none. Use ordinary words like fruit names.

- [ ] **Step 2: Run and see it fail.** `npx vitest run src/algorithms/bloomFilter.test.ts`. Expected: FAIL, module not found.

- [ ] **Step 3: Add `BloomView` to `types.ts`, then implement `bloomFilter.ts`.**
  - `idea` should be 4 to 5 short paragraphs covering the three takeaways in the spec's Intent.
  - Steps follow spec section "Steps".
  - Add-step captions name any bits that were already 1.
  - A false-positive caption names the added words that set each of its bits.
  - The done-step caption gives: the tally, the measured share of never-added words that came back as false "maybe"s, the formula rate, `set of m` bits and `(set/m)^k`, and the closing line that a false "no" can't happen.
  - `vars`: `word`, `indexes` (`'5, 17, 29'`), `'bits set'` (`'12 of 32'`), `n`, `'false positives'`.
  - Legend overrides come from Global Constraints.

- [ ] **Step 4: Register in `index.ts`, add the README row, and run everything.** Run `npm test && npm run typecheck`. Expected: all pass, including `bloom-filter: runs on its default input with valid steps` in `algorithms.test.ts`. Typecheck will fail in `AlgorithmPage.tsx` until Task 3 if the stage switch's final `else` narrows to `DoorsView`. If it does, add a temporary `step.view.kind === 'doors'` branch that renders `null` for `'bloom'` in this task.

- [ ] **Step 5: Commit.** `feat(probability): add bloom filter algorithm and presets`

### Task 3: The stage

**Files:**
- Create: `src/components/BloomStage.tsx`
- Modify: `src/components/AlgorithmPage.tsx` (stage switch: `'bloom'` → `<BloomStage view={step.view} />`)
- Modify: `src/styles.css` (new `/* Bloom */` section next to the doors section)

**Interfaces:**
- Consumes: `BloomView` (Task 2) and `labelText`, `falsePositiveRate` (Task 1).
- Produces: `BloomStage({ view }: { view: BloomView })`.

**Layout:**
- `.bloom-stage` is a two-column flex layout, a column below 640px of stage width (copy the container-query pattern from `.doors-stage`).
- **Main column:**
  - Header line: `add "pear"` or `check "lime"`, then the `h1 → 5` chips. Keep it on screen with fixed height and `&nbsp;` when there is no word.
  - Bit grid: CSS grid, 16 columns, or 8 under the container query. Each cell has its index (small, above), the 0/1 digit (tabular numerals) and a label slot (below, `labelText(...)`, reserved height). The class is `bloom-bit bloom-bit--{state}`, using the same colour tokens as the other stages.
  - Verdict line: reserved height, in words.
- **Side column:**
  - "Added (n)" word list, wrapping.
  - Tally rows: "definitely not", "maybe: correct", "maybe: false positive".
  - Small SVG curve of `view.curve`, with x = words added, y = false-positive rate (0 to 100%). Show a marker at `view.marker`, and label the rate at the marker. Model it on `Rates` in `DoorsStage.tsx`.
- The root has `role="img"` and an `aria-label`: `"{m} bits, {set} set. {header}. {verdict}. Theoretical false-positive rate {pct}."`.

- [ ] **Step 1: Write `BloomStage.tsx`, the CSS and the switch branch. Remove any temporary branch from Task 2.**
- [ ] **Step 2: Run `npm test && npm run typecheck && npm run build`.** Expected: all pass.
- [ ] **Step 3: Check it in the browser.**
  - Start `npx vite --port 5199 --strictPort` in the background, then drive Chrome with playwright-core from the scratchpad.
  - Pages: `#/bloom-filter`, at 1280px and 320px wide, for the default, `Too many hashes`, and a full-size run (`m 64`, 30 adds, 20 checks).
  - Check the stage height is equal on every step.
  - Check `document.documentElement.scrollWidth <= innerWidth` at 320px.
  - Check that a shared-bit label (`m 8, k 8`) shows `h·h`.
  - Check the false-positive step shows `window` bits and the verdict in words.
  - Save screenshots to the scratchpad. Stop the server afterwards.
- [ ] **Step 4: Commit.** `feat(probability): draw the bloom filter stage`

### Task 4: Final verification

- [ ] **Step 1:** Run `npm test && npm run typecheck && npm run build`. All three must pass. The test count must be the 116 tests from before, plus the new ones.
- [ ] **Step 2:** Press ⌘K and type "bloom". The palette must list Bloom Filter, and opening it must work (browser check on port 5199).
