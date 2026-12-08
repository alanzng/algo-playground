/** Exact birthday-problem maths shared by the algorithm and its view. */

export interface CurvePoint {
  /** people drawn */
  n: number;
  /** chance that at least two of them share a slot */
  p: number;
}

/** P(at least one match) for n = 0 … upTo people in a space of `slots`. */
export function matchCurve(slots: number, upTo: number): CurvePoint[] {
  const points: CurvePoint[] = [];
  let distinct = 1;
  for (let n = 0; n <= upTo; n++) {
    points.push({ n, p: 1 - distinct });
    // The (n+1)th person must avoid the n slots already taken.
    distinct *= Math.max(0, slots - n) / slots;
  }
  return points;
}

/** The fewest people for which P(match) reaches `target`. */
export function peopleFor(slots: number, target: number): number {
  let distinct = 1;
  let n = 0;
  while (1 - distinct < target) {
    distinct *= Math.max(0, slots - n) / slots;
    n++;
  }
  return n;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** How a slot reads, from the size of the space: a date, a bucket, a PIN, an ID. */
export function slotLabel(slots: number, slot: number): string {
  if (slots === 365) {
    let day = slot;
    for (let m = 0; m < 12; m++) {
      if (day < MONTH_DAYS[m]) return `${MONTHS[m]} ${day + 1}`;
      day -= MONTH_DAYS[m];
    }
  }
  if (slots === 1000) return `bucket ${slot}`;
  if (slots === 10000) return `PIN ${String(slot).padStart(4, '0')}`;
  if (slots === 65536) return `ID 0x${slot.toString(16).toUpperCase().padStart(4, '0')}`;
  return `slot ${slot}`;
}

/** Spaces too big to simulate: roughly 1.1774·√N items for a 50% chance. */
export const BIG_SPACES: { label: string; approx: string }[] = [
  { label: '32-bit hash (2³² values)', approx: '~77,000' },
  { label: '7-character git short hash (2²⁸)', approx: '~19,000' },
  { label: '64-bit hash (2⁶⁴)', approx: '~5 billion' },
  { label: 'UUID v4 (2¹²² random bits)', approx: '~2.7 × 10¹⁸' },
];
