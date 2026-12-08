# Bloom Filter: design

Date: 2026-12-08
Status: approved 2026-12-08

## Intent

Add a Bloom Filter page to Algo Playground, in the **Probability** category next to Birthday Paradox and Monty Hall. Someone who finishes it should take away three things:

1. **"No" is always right, "yes" means maybe.** A word that was added always finds all its bits set. A word never added usually hits a 0 bit ("definitely not"), but sometimes every one of its bits was set by *other* words and the filter wrongly says "maybe". The page stops on that moment and points at it.
2. **Fuller means wronger.** Every added word sets more bits, so the chance of a false "maybe" climbs. A curve of the theoretical false-positive rate, with a marker at the current number of words, shows it.
3. **Size and hash count are the knobs.** Presets contrast a roomy filter, a crowded one, and one with too many hash functions.

## Goals

- Fit the app's step-through model: Python code panel, highlighted line, one plain caption per step, variables, play/step/scrub, editable input, preset chips.
- People type **their own words** to add and to check, so they can try to provoke a false positive.
- Every step shows *which* bits the current word maps to and which hash function chose each bit, even when two hashes land on the same bit.
- A running tally of check results: correct "no", correct "maybe", false "maybe". There is no false "no" column: the caption on the last step says why it can't happen.

## Non-goals

- No deletion, counting Bloom filters, or scalable variants.
- No Monte Carlo of thousands of random checks. The curve is the formula `(1 − e^(−k·n/m))^k`. The measured tally is only the handful of words the user checks.
- No real cryptographic hashes or Python's built-in `hash()` (it is randomised per process). The hash is a small, documented string hash so every number on screen can be reproduced by hand or in the code panel.
- No general chart view for other pages.

## Anti-goals (would be a failure even if it works)

- The default run shows no false positive. The default input must produce at least one, and a test pins it.
- A hash collision (two of a word's hashes on the same bit) hides one of them. Both labels must stay visible.
- A colour-only state. Each touched bit shows its digit (0/1) and its hash labels as text, and verdicts are written out in words ("definitely not", "maybe: correct", "maybe: false positive"); colour only adds to them. *(My call: the shared `STATE_MARK` stays as is, so other pages don't change. The false-positive bits must not use `found`, whose ✓ reads as "correct".)*
- The page feels like a different app.

## Constraints

- `Algorithm.run(input)` returns `Step[]` once and the player moves an index. Output must be deterministic for the same input (`src/core/types.ts`).
- `View` is a union switched on in `src/components/AlgorithmPage.tsx`. A new kind needs a new stage and a branch there. `Legend.usedStates` reads `view.states` for every non-grid view, so a new view with a `states` map works with it unchanged.
- The stage keeps a fixed height while stepping, and goes to a column below 640px of stage width through a container query, like `.slots-side` and the doors stage.
- No new runtime dependencies. Charts are inline SVG.
- Mobile-first: no horizontal scroll at 320px.

## Approaches considered

- **A. A dedicated `BloomView` and `BloomStage` (chosen).** Same route as Monty Hall's `DoorsView`. Room for the bit row with per-bit hash labels, the current word and its verdict, the tally and the curve. Most work, but the only option that shows everything the intent needs.
- **B. Reuse `ArrayView` cells with h1/h2/h3 pointers.** Cheapest, but pointers on the same bit overlap, and there is nowhere for the tally or curve; the captions would carry the whole story.
- **C. Reuse `SlotsView` (grid + curve).** The curve comes free, but the view is built around "a slot is taken → match" and can't show one word setting k bits at once.

The user picked A.

## Design

### Input

| Field | Default | Rule |
|---|---|---|
| Bits (m) | `32` | integer 8 to 64 |
| Hashes (k) | `3` | integer 1 to 8 |
| Add | comma-separated words, about 8 | 1 to 30 words |
| Check | comma-separated words, a mix of added and never-added | 1 to 20 words |

Words are split on commas, trimmed, and empty entries dropped. Words must be printable ASCII, so the Python panel's `ord(c)` gives exactly the same hash as the TypeScript code (otherwise an `InputError` on that field; *my call*). Matching is case-sensitive, exactly as the hash sees them, and the hint says so. A word longer than 20 characters is an input error. Adding a word twice is allowed: the second time every bit is already set, and the caption says so. A repeat does not count towards n (the curve marker and the theoretical rate use distinct words added; *my call*). Errors use `InputError(message, field)` like the other pages. The Add and Check fields use `inputMode: 'text'`.

No seed field: nothing on this page is random.

### Hashing

Double hashing, the standard trick: `index_i = (h1 + i·h2) mod m` for `i = 0..k−1`, where `h1` is 32-bit FNV-1a of the word's character codes and `h2` comes from a second FNV-1a variant (different offset basis), mapped into `1..m−1` as `1 + (raw2 mod (m − 1))`. *(My call: this keeps h2 mod m ≠ 0 for every m, so the k indices never all fall on one bit. Unlike forcing h2 odd with a power-of-two m, it still allows two of a word's hashes to share a bit when gcd(h2, m) > 1, so collision labels can occur on real input. No preset is required to show one: the stage's collision rendering is tested with a hand-built view.)* Both are written out in the Python code panel so the numbers can be checked. The exact constants are the builder's call. They must be documented in the code panel and pinned by a test that checks known words → known indices.

### Steps

1. **Start:** an empty filter, m bits all 0. The caption explains that the filter stores only bits, never the words.
2. **Add, one step per word:** the word's k indices are listed as `h1 → 5, h2 → 17, h3 → 29`. Those bits are highlighted and set. The caption notes any bit that was already 1, because that overlap is the seed of later false positives.
3. **Check, one step per word:** the k bits are highlighted.
   - **A 0 bit found:** the first 0 in hash order is marked as the reason, and the verdict is "definitely not". The code's `all(...)` stops at the first 0.
   - **All bits 1, word was added:** "maybe: correct".
   - **All bits 1, word never added:** "maybe: false positive". The caption names which added words set each of its bits.
4. **Verdict step:** tally totals, the measured false-positive share of the never-added words checked, and the theoretical rate from the formula `(1 − e^(−k·n/m))^k` with n distinct words added. The caption also states the actual fill (bits set of m) and the rate it implies, `(set/m)^k`, since at small m the two can differ. *(My call: the curve and marker use the formula; the fill-based number is a one-line aside.)* Then the closing line: a false "no" is impossible, because adding a word sets every bit it will ever check and nothing unsets a bit.

### View

```ts
export interface BloomView {
  kind: 'bloom';
  /** 1 or 0 per bit, after this step. */
  bits: number[];
  /** Bits this step touches: being set 'active', checked and 1 'compare', the 0 that answers "no" 'dim', false-positive bits something other than 'found' (its mark is ✓). Builder picks the exact mapping from existing states; legend overrides name them. */
  states: Partial<Record<number, CellState>>;
  /** Which hashes point at each touched bit, e.g. { 5: ['h1'], 17: ['h2', 'h3'] }. */
  labels: Partial<Record<number, string[]>>;
  phase: 'start' | 'add' | 'check' | 'done';
  word?: string;
  verdict?: 'no' | 'maybe' | 'false-positive';
  added: string[];
  tally: { no: number; maybe: number; falsePositive: number };
  /** Theoretical false-positive rate for n = 0..N words; the same array every step. */
  curve: { n: number; p: number }[];
  /** Words added so far. */
  marker: number;
}
```

### Stage layout

```
┌──────────────────────────────────────────────┬───────────────────┐
│ add  "pear"     h1→5  h2→17  h3→29           │ Added (4)         │
│                                              │ apple fig kiwi …  │
│  0 1 2 3 4 5 6 7 8 9 …                       │                   │
│ [0][1][0][0][1][■][0]…  (wraps, 16 per row)  │ Checks            │
│                 h1                           │ ✓ no      3       │
│                                              │ ✓ maybe   2       │
│ verdict: maybe: false positive               │ ✗ false   1       │
│                                              │ FP rate curve ●   │
└──────────────────────────────────────────────┴───────────────────┘
```

- The bit grid wraps at 16 per row on wide stages and 8 on narrow ones. Each cell shows 0/1 with its index above and its hash labels below. Several labels on one bit stack or join ("h2·h3").
- The side column holds the added words, the tally and a small SVG curve (x: words added, y: FP rate) with the marker. On a narrow stage it drops below the grid.
- Fixed stage height across steps: reserve the label row and the verdict line even when empty.

### Presets

All presets use the same words, so only the knobs change.

| Chip | m | k | Shows |
|---|---|---|---|
| Roomy | 64 | 3 | few bits set, checks all "no" except the added words |
| Crowded | 16 | 3 | false positives appear |
| Too many hashes | 16 | 8 | almost every bit is set, so almost every check says "maybe" |

The builder picks the word lists so each preset tells its story under the chosen hash. Tests pin the outcome of each preset (for example, Crowded has ≥1 false positive and Roomy has 0).

### Code panel (sketch)

```python
def bloom(m, k, add, check):
    bits = [0] * m
    def indexes(word):
        a, b = fnv1a(word), fnv1a2(word) | 1
        return [(a + i * b) % m for i in range(k)]
    for w in add:
        for i in indexes(w):
            bits[i] = 1
    for w in check:
        if all(bits[i] for i in indexes(w)):
            yield w, "maybe"
        else:
            yield w, "definitely not"
```

The `fnv1a` helpers appear as a few short lines; their exact text is the builder's call.

### Other touches

- Register in `src/algorithms/index.ts`. It appears in the ⌘K search through the registry.
- README: add a row to the algorithm table.
- Legend overrides name the states in Bloom terms ("Set by this word", "Checked: 1", "Checked: 0, so no", "False positive").

## Left to the builder

- Hash constants and the exact Python text for them.
- The precise `CellState` mapping, and whether a new state is warranted (prefer reusing existing ones).
- Exact preset word lists, chosen to tell each preset's story.
- Curve range and axis ticks.
- Wording of captions, within the intent above.
