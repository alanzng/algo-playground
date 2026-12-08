import type { Algorithm, CellState, Step } from '../core/types';
import { InputError } from '../core/parse';

interface Input {
  a: string;
  b: string;
}

const parseWord = (text: string, field: string, label: string) => {
  const w = text.trim();
  if (!w) throw new InputError(`${label} is empty.`, field);
  if (w.length > 8) throw new InputError(`Keep ${label.toLowerCase()} to 8 letters so the table fits.`, field);
  if (/\s/.test(w)) throw new InputError(`${label} cannot contain spaces.`, field);
  return w;
};

export const lcs: Algorithm<Input> = {
  id: 'lcs',
  name: 'Longest Common Subsequence (2D DP)',
  category: 'Dynamic Programming',
  difficulty: 'Medium',
  complexity: { time: 'O(m·n)', space: 'O(m·n)' },
  summary: 'Find the longest sequence of letters that appears in both words, in order (gaps allowed).',
  idea: [
    'dp[i][j] = the LCS length of the first i letters of a and the first j letters of b.',
    'If a[i-1] == b[j-1], that letter extends the answer for both words shorter by one: dp[i-1][j-1] + 1 (diagonal).',
    'Otherwise drop one letter from one of the words, and keep the better result: max(dp[i-1][j], dp[i][j-1]) (up or left).',
    'Fill the table row by row. Every cell only needs cells above or to the left, which are already filled.',
  ],
  code: [
    'def lcs(a, b):',
    '    m, n = len(a), len(b)',
    '    dp = [[0] * (n + 1) for _ in range(m + 1)]',
    '    for i in range(1, m + 1):',
    '        for j in range(1, n + 1):',
    '            if a[i - 1] == b[j - 1]:',
    '                dp[i][j] = dp[i - 1][j - 1] + 1',
    '            else:',
    '                dp[i][j] = max(dp[i - 1][j], dp[i][j - 1])',
    '    return dp[m][n]',
  ],
  fields: [
    { key: 'a', label: 'Word a (rows)', defaultValue: 'ABCBDA' },
    { key: 'b', label: 'Word b (columns)', defaultValue: 'BDCABA' },
  ],
  legend: {
    compare: 'Used to compute',
    active: 'Being filled',
    window: 'Letters compared',
    found: 'LCS path',
  },
  parse: (raw) => ({ a: parseWord(raw.a, 'a', 'Word a'), b: parseWord(raw.b, 'b', 'Word b') }),
  run: ({ a, b }) => {
    const m = a.length;
    const n = b.length;
    const steps: Step[] = [];
    const dp: (number | null)[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(null));

    // Table rows/cols include the empty prefix (row 0 / col 0).
    const push = (line: number, caption: string, vars: Step['vars'], marks: Record<string, CellState> = {}) => {
      steps.push({
        view: {
          kind: 'table',
          rowHeaders: ['ø', ...a],
          colHeaders: ['ø', ...b],
          cells: dp.map((row) => [...row]),
          states: { ...marks },
        },
        line,
        caption,
        vars,
      });
    };

    push(2, `a = "${a}" (m = ${m}), b = "${b}" (n = ${n}).`, { m, n });
    for (let i = 0; i <= m; i++) dp[i][0] = 0;
    for (let j = 0; j <= n; j++) dp[0][j] = 0;
    push(3, 'Row 0 and column 0 are 0: an empty word has nothing in common with anything.', { m, n });

    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        const ca = a[i - 1];
        const cb = b[j - 1];
        const head = { [`r${i}`]: 'window', [`c${j}`]: 'window' } as Record<string, CellState>;
        const vars = { i, j, 'a[i-1]': ca, 'b[j-1]': cb };
        if (ca === cb) {
          push(6, `a[${i - 1}] = ${ca} and b[${j - 1}] = ${cb} match.`, vars, { ...head, [`${i},${j}`]: 'active' });
          dp[i][j] = dp[i - 1][j - 1]! + 1;
          push(7, `Extend the diagonal: dp[${i}][${j}] = ${dp[i - 1][j - 1]} + 1 = ${dp[i][j]}.`, { ...vars, [`dp[${i}][${j}]`]: dp[i][j]! }, {
            ...head,
            [`${i - 1},${j - 1}`]: 'compare',
            [`${i},${j}`]: 'swap',
          });
        } else {
          push(6, `a[${i - 1}] = ${ca} and b[${j - 1}] = ${cb} differ.`, vars, { ...head, [`${i},${j}`]: 'active' });
          const up = dp[i - 1][j]!;
          const left = dp[i][j - 1]!;
          dp[i][j] = Math.max(up, left);
          push(
            9,
            `Take the better of up (${up}) and left (${left}): dp[${i}][${j}] = ${dp[i][j]}.`,
            { ...vars, [`dp[${i}][${j}]`]: dp[i][j]! },
            { ...head, [`${i - 1},${j}`]: 'compare', [`${i},${j - 1}`]: 'compare', [`${i},${j}`]: 'swap' },
          );
        }
      }
    }

    // Trace one LCS back from the bottom-right corner.
    const path: Record<string, CellState> = {};
    const letters: string[] = [];
    for (let i = m, j = n; i > 0 && j > 0; ) {
      if (a[i - 1] === b[j - 1]) {
        path[`${i},${j}`] = 'found';
        letters.unshift(a[i - 1]);
        i--;
        j--;
      } else if (dp[i - 1][j]! >= dp[i][j - 1]!) {
        i--;
      } else {
        j--;
      }
    }
    path[`${m},${n}`] = 'found';
    push(
      10,
      `The answer is dp[${m}][${n}] = ${dp[m][n]}. Tracing back through the matches gives "${letters.join('')}".`,
      { answer: dp[m][n]!, lcs: letters.join('') || '(none)' },
      path,
    );
    return steps;
  },
};
