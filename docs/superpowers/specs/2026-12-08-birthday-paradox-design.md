# Birthday Paradox: design

Date: 2026-12-08
Status: approved 2026-12-08

## Intent

Add a Birthday Paradox page to Algo Playground. Someone who finishes it should:

1. **Feel why 23 people are enough** for a 50% chance that two share a birthday. The intuition: what grows is not the people but the *pairs* (23 people make 253 pairs), and each new person has one more chance to match than the person before.
2. **See where the same maths causes real collisions**: hash table buckets, PIN codes, 16-bit IDs, and (by extrapolation) 32-bit hashes, short git hashes and UUIDs. The takeaway: in a space of N values, a collision becomes likely after roughly √N draws, not N/2.

## Goals

- Fit the app's existing step-through model: Python code panel, highlighted line, one plain caption per step, variables, play/step/scrub, editable input.
- Show the probability **as it builds up**: a P(at least one match) curve whose marker moves with each new person and visibly crosses 50% at about 23.
- Show real collision cases by **re-running the same experiment on a different space size**, through one-click presets.

## Non-goals

- No Monte Carlo "run 1,000 rooms" simulation. The curve is the exact formula.
- No general-purpose charting library or chart view for other algorithms.
- No simulation of huge spaces (2³², git hashes, UUIDs). They appear as computed numbers only.

## Anti-goals (would be a failure even if it works)

- The curve and the experiment disagree, or the default run looks rigged. Captions must stay honest about luck: one run can collide early or late, and the curve gives the odds.
- The page feels like a different app: its own controls, no code panel, or no captions.
- A colour-only state, like a match shown only as red. The app marks every state with a symbol as well (see `STATE_MARK`).

## Constraints

- The existing model: `Algorithm.run(input)` returns `Step[]` once, and the player only moves an index. So randomness must be **seeded**, and the same seed must always give the same steps (`src/core/types.ts`, `README.md` "How it works").
- `View` is a union that each stage switches on in `src/components/AlgorithmPage.tsx`. A new kind needs a new stage component and a new branch there.
- **Uncommitted work in progress** already changes `types.ts`, `AlgorithmPage.tsx`, `Legend.tsx`, `styles.css`, `index.ts` and the tests. It adds a `TableView`, a "Dynamic Programming" category, DFS Islands, House Robber and LCS. Build on top of that work once it is committed. Don't overwrite or reformat it.
- Mobile-first layout. The stage must keep a fixed height while stepping (see `pointerRows` in `AlgorithmPage.tsx`).
- No new runtime dependencies. Draw the chart with inline SVG.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| A | A plain algorithm in the existing array view. Intuition comes only from captions and variables; applications are text bullets. | Least work, but you never *see* the probability build up. |
| B | A standalone explainer page outside the step model: slider, live curve, simulation, calculator cards. | Richest intuition, but it drops stepping, code and captions and feels like a different app. |
| **C (chosen)** | The step model plus one new **slots view** (calendar or grid of possible values, with a probability curve beside it). Real examples are **presets** that change the space size. | Needs a new view type and a small SVG chart. Keeps everything the app is good at, and the applications reuse the same picture. |

The user chose C.

## Design

### The algorithm (shown in the code panel)

```python
def first_shared(slots, rng):
    seen = set()
    p_distinct = 1.0
    while True:
        b = rng.randrange(slots)
        if b in seen:
            return len(seen) + 1, b
        p_distinct *= (slots - len(seen)) / slots
        seen.add(b)
```

This is a "contains duplicate with a hash set" loop: something interview-shaped that you can actually step through. `p_distinct` puts the probability maths in the code, so the curve is not magic.

### Steps per person

For spaces up to 1,000 slots, each person takes 2 to 3 steps:

1. Draw: line `b = rng.randrange(slots)`. The new dot appears as `active`.
2. Check: line `if b in seen`. The caption names the pairs: "Person 15 could match any of the 14 people before, so 105 pairs have been checked."
3. If there is no match: update `p_distinct`, then `seen.add`. The curve marker moves to n.

For spaces over 1,000 slots, each person takes **one step**: draw, check and add are merged on the `if b in seen` line, so the 16-bit preset stays at about 300 steps. The match still gets its own step. *(Builder-check call.)*

The final step is the match: both people's slot is marked `found` (✓), with the line `return`.

Variables to show: `people`, `pairs = n(n−1)/2`, `P(match so far) = 1 − p_distinct` as a percentage, `slots`, `b`.

### Captions

Captions say *why*, consistent with the README's tips:
- At the 50% crossing: "With 23 people there are 253 pairs. The chance of no match has dropped below 50%."
- At the match: "Person 19 shares day Jun 3 with person 7. This run got lucky early. The curve says 50% by 23 people." (Or "unlucky late" when it runs past 23.)

### New view: `SlotsView`

```ts
interface SlotsView {
  kind: 'slots';
  size: number;                 // N
  layout: 'calendar' | 'grid';  // calendar only when N = 365
  occupied: number[];           // slot ids already in `seen`
  states: Partial<Record<number, CellState>>; // active / found
  curve: { n: number; p: number }[]; // P(match) by people count, precomputed once per run
  marker: number;               // current people count on the curve
}
```

- **Calendar layout (N = 365):** 12 month rows of up to 31 cells, so a slot reads as a date ("Mar 14").
- **Grid layout:** a near-square grid of N cells. For large N (65,536) cells are a pixel or two, a dense dot field. It is meant to show how huge the space is next to how few draws collide. Rendering method (CSS grid, SVG or canvas) is the builder's call, as long as it stays smooth while stepping.
- **Curve panel:** inline SVG. X axis is people (0 to the n where P ≈ 99%), Y axis is 0 to 100%, with a dashed 50% line labelled with its n (23 for birthdays). The marker sits at the current n. Below about 900px wide it stacks under the slots.
- **Accessibility:** like the array stage, an `aria-label` summary such as "365 days, 18 taken, chance of a match so far 34.7%". A match shows ✓ as well as colour.

### Slot labels (inferred from `slots`, so typing 10000 by hand gets PIN wording too) *(builder-check call)*

| slots | A slot reads as |
|---|---|
| 365 | a date, e.g. "Jun 3" |
| 1,000 | "bucket 417" |
| 10,000 | a PIN, "4821" (zero-padded) |
| 65,536 | a hex ID, "0x1A2F" |
| anything else | "slot 417" |

### Inputs and presets

Fields:
- `slots`: the space size, a whole number from 2 to 65,536. Bounded so runs stay at a few hundred steps.
- `seed`: a whole number. A different seed gives different luck.

Presets: **a new optional `presets` list on `Algorithm`** (`{ label, values }`). Each preset fills **both** fields, its own `slots` and its own `seed`. They show as chips rendered by `AlgorithmPage` **outside** the "Try your own input" disclosure, between the header and the workspace, so phones see them even though the form starts folded. Clicking one applies the values and goes back to step 1. *(Builder-check call: half the page's intent lives in the presets, so they can't hide behind a folded form.)*

| Preset | slots | ~50% at | Real-world case (caption and idea text) |
|---|---|---|---|
| Birthdays (default) | 365 | 23 | the classic |
| Hash table, 1,000 buckets | 1,000 | 38 | why every hash map needs collision handling, even when mostly empty |
| 4-digit PINs | 10,000 | 119 | in a room of about 120 people, two probably share a PIN |
| 16-bit IDs | 65,536 | 302 | random 16-bit IDs or checksums collide after a few hundred |

Pick each preset's seed so its run collides within about ±25% of that preset's 50% point. For example, the birthday preset matches at around 20 to 28 people. The captions still say honestly whether a run was early or late. A typed seed can give any run.

### Spaces too big to simulate

These go in "The idea" bullets, one bullet per row. The last step's caption stays a single sentence and points to them, for example: "Same maths at 2³²: about 77,000 hashes." `Step` gets no new type. *(Builder-check call.)* Values are computed with `n ≈ 1.1774·√N`:

| Space | ~50% collision after |
|---|---|
| 32-bit hash (2³²) | ~77,000 items |
| 7-char git short hash (2²⁸) | ~19,000 commits |
| 64-bit hash (2⁶⁴) | ~5 billion items |
| UUID v4 (2¹²²) | ~2.7 × 10¹⁸ IDs |

### Placement

- New category **"Probability"** (the builder's call; "Hashing" was the alternative). Add it to `categories` and to the `category` union.
- Difficulty: Easy. Complexity chip: Time `O(√N) expected`, Space `O(√N)`.
- Register in `src/algorithms/index.ts`, and add a README table row.

### Tests

- Same seed gives the same steps. Different seeds give different runs.
- The run ends on a `found` step, and the matched slot was really drawn twice.
- The curve is exact: P(23 people, 365 slots) ≈ 0.5073, and P is monotonic.
- `p_distinct` in the variables matches the closed form at every step.
- Each preset's seed collides within ±25% of its 50% point.
- Slot labels match the table above for each `slots` value.
- `parse` rejects slots < 2, slots > 65,536 and non-integers, with an `InputError` naming the field.
- The existing "every algorithm" test passes.

## Decided by the user

- Purpose: first feel why 23 is enough, then see real collision examples.
- Approach C: step model plus a new slots view, with presets for real cases.

## Left to the builder

- Rendering technique for the dense grid, and exact colours and spacing within the existing theme tokens.
- The RNG (any small seeded PRNG such as mulberry32) and the default seed value, within the constraint above.
- Exact caption wording, within the tone above.
- How the curve panel and slots share space on phone and desktop, keeping a fixed stage height.
