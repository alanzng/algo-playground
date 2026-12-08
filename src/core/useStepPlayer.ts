import { useCallback, useEffect, useState } from 'react';

export const SPEEDS = [0.5, 1, 2, 4] as const;
const BASE_DELAY_MS = 1000;

/** Moves an index over a fixed number of steps, with play/pause and keyboard shortcuts. */
export function useStepPlayer(total: number, resetKey: unknown) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<number>(1);

  const lastIndex = Math.max(0, total - 1);
  const atEnd = index >= lastIndex;

  // New steps (new algorithm or input): start over.
  useEffect(() => {
    setIndex(0);
    setPlaying(false);
  }, [resetKey]);

  useEffect(() => {
    if (!playing) return;
    if (atEnd) {
      setPlaying(false);
      return;
    }
    const t = window.setTimeout(() => setIndex((i) => Math.min(i + 1, lastIndex)), BASE_DELAY_MS / speed);
    return () => window.clearTimeout(t);
  }, [playing, index, atEnd, speed, lastIndex]);

  const next = useCallback(() => setIndex((i) => Math.min(i + 1, lastIndex)), [lastIndex]);
  const prev = useCallback(() => setIndex((i) => Math.max(i - 1, 0)), []);
  const first = useCallback(() => {
    setPlaying(false);
    setIndex(0);
  }, []);
  const end = useCallback(() => {
    setPlaying(false);
    setIndex(lastIndex);
  }, [lastIndex]);
  const toggle = useCallback(() => {
    setPlaying((p) => {
      // Pressing play at the end replays from the start.
      if (!p && atEnd) setIndex(0);
      return !p;
    });
  }, [atEnd]);
  const seek = useCallback(
    (i: number) => {
      setPlaying(false);
      setIndex(Math.max(0, Math.min(i, lastIndex)));
    },
    [lastIndex],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest('input, textarea, select, [contenteditable]') || e.metaKey || e.ctrlKey || e.altKey) return;
      const actions: Record<string, () => void> = {
        ArrowRight: () => {
          setPlaying(false);
          next();
        },
        ArrowLeft: () => {
          setPlaying(false);
          prev();
        },
        ' ': toggle,
        Home: first,
        End: end,
      };
      const action = actions[e.key];
      if (!action) return;
      // Let Space activate a focused button normally (it calls toggle itself if it is the play button).
      if (e.key === ' ' && el.closest('button')) return;
      e.preventDefault();
      action();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [next, prev, toggle, first, end]);

  return { index, playing, speed, setSpeed, next, prev, first, end, toggle, seek, atEnd, lastIndex };
}

export type StepPlayer = ReturnType<typeof useStepPlayer>;
