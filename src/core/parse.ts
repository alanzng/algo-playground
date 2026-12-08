export const MAX_ARRAY_LENGTH = 16;

/** Parse "5, 3, 8" (commas and/or spaces) into numbers. */
export function parseNumberList(text: string, label = 'Array'): number[] {
  const parts = text
    .split(/[\s,]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) throw new Error(`${label} is empty. Try something like 4, 1, 3.`);
  if (parts.length > MAX_ARRAY_LENGTH)
    throw new Error(`${label} has ${parts.length} numbers. Keep it to ${MAX_ARRAY_LENGTH} so it fits on screen.`);
  return parts.map((p) => {
    const n = Number(p);
    if (!Number.isInteger(n)) throw new Error(`"${p}" is not a whole number.`);
    if (Math.abs(n) > 999) throw new Error(`Keep numbers between -999 and 999 ("${p}" is too big).`);
    return n;
  });
}

export function parseInteger(text: string, label: string): number {
  const n = Number(text.trim());
  if (text.trim() === '' || !Number.isInteger(n)) throw new Error(`${label} must be a whole number.`);
  return n;
}
