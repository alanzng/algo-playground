import type { Algorithm, Step } from './types';

/** The code lines a step's `line` points into: its code tab if the algorithm has tabs, else `algo.code`. */
export function codeFor(algo: Algorithm, step: Step): string[] {
  return algo.codeTabs ? algo.codeTabs[step.tab ?? 0].code : algo.code;
}
