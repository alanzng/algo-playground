# Algo Playground

Step through common coding-interview algorithms one line at a time.

Each step:
- shows the data (array, grid) with colours for what is being compared, moved or ruled out
- highlights the line of Python that is running
- lists the variables worth watching
- explains in one plain sentence what just happened and why

You control the pace: step forward and back, scrub, or press play. You can also type your own input.

## Algorithms

| Category  | Algorithm                          | Time          |
|-----------|------------------------------------|---------------|
| Searching | Binary Search                      | O(log n)      |
| Arrays    | Two Sum (Two Pointers)             | O(n)          |
| Arrays    | Max Sum Subarray (Sliding Window)  | O(n)          |
| Sorting   | Bubble Sort                        | O(n²)         |
| Sorting   | Insertion Sort                     | O(n²)         |
| Sorting   | Merge Sort                         | O(n log n)    |
| Sorting   | Quick Sort                         | O(n log n) avg, O(n²) worst |
| Graphs    | Shortest Path in a Grid (BFS)      | O(rows·cols)  |
| Graphs    | Number of Islands (DFS)            | O(rows·cols)  |
| Dynamic Programming | House Robber (1D DP)     | O(n)          |
| Dynamic Programming | Longest Common Subsequence (2D DP) | O(m·n) |
| Probability | Birthday Paradox (Hash Set)      | O(√N) expected |
| Probability | Monty Hall                       | O(games · doors) |
| Probability | Bloom Filter                     | O(k) per word |
| Databases | B-tree vs LSM-tree | B-tree O(log n) · LSM O(1) amortised write |
| Design    | LRU Cache (Hash Map + Doubly Linked List) | O(1) per get / put |
| Design    | LFU Cache (Hash Map + Frequency Buckets) | O(1) per get / put |
| Design    | Find Median from Data Stream (Two Heaps) | O(log n) per addNum, O(1) per findMedian |
| Design    | Sliding Window Median (Two Heaps + Lazy Deletion) | O(n log n) |
| Design    | IPO (Two Heaps, Greedy) | O((n + k) log n) |

## Run it

```bash
npm install
npm run dev       # http://localhost:5173
npm test          # algorithm tests
npm run build     # static site in dist/
```

Pushing to `main` deploys the site to GitHub Pages (`.github/workflows/deploy.yml`). One-time setup: in the repo's **Settings → Pages**, set **Source** to **GitHub Actions**.

Keyboard: `←` `→` step, `Space` play/pause, `Home` `End` jump to start/end, `⌘K` / `Ctrl K` or `/` to search problems.

On desktop the algorithm list folds into a thin rail on algorithm pages, so the visualization gets the width. Hover the rail or use its list button to slide the list out, or pin it open (the choice is remembered).

## How it works

An algorithm runs **once** on the input and records a list of `Step`s. The player only moves an index through that list, so stepping backwards is free and every frame is reproducible.

```ts
interface Step {
  view: ArrayView | GridView | TableView; // what to draw
  line: number;               // 1-based line in the code panel
  caption: string;            // one plain-language sentence
  vars: Record<string, string | number | boolean>;
}
```

```
src/
  core/types.ts           Step, View and Algorithm types
  core/useStepPlayer.ts   play / pause / step / keyboard
  algorithms/             one file per algorithm + tests
  components/             ArrayStage, GridStage, TableStage, CodePanel, Controls, ...
```

## Add an algorithm

1. Create `src/algorithms/myAlgo.ts` exporting an `Algorithm` (see `binarySearch.ts` for a short example):
   - `code`: the Python source, one string per line
   - `fields` + `parse`: the editable inputs; throw an `InputError(message, fieldKey)` on bad input so the form marks the right field
   - `legend` (optional): rename a colour in the key when the default word would mislead, e.g. insertion sort's `sorted` is "Sorted so far", not "Final spot"
   - `run`: execute the algorithm and `push` a `Step` at every line worth seeing
2. Register it in `src/algorithms/index.ts`.
3. Add a correctness test in `src/algorithms/algorithms.test.ts`. Every registered algorithm is also checked automatically for valid line numbers and captions.

Tips for steps that are easy to follow:
- Write captions that say **why**, not only what: "7 < 23, so everything left of mid is too small".
- Record a step *before* a decision (show the comparison) and *after* it (show the result).
- Use `ids` on array views when elements move, so they slide rather than jump.
