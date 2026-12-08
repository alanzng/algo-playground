/**
 * A small seeded PRNG (mulberry32), so an algorithm that draws random values
 * still records the same steps every time for the same seed.
 */
export interface Rng {
  /** A whole number in [0, n), like Python's random.randrange(n). */
  randrange(n: number): number;
}

export function makeRng(seed: number): Rng {
  // Any whole number works: reduce to 32 bits first so huge seeds keep varying.
  let state = (Math.trunc(seed) % 2 ** 32) >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  return { randrange: (n) => Math.floor(next() * n) };
}
