export const MAX_ARRAY_LENGTH = 16;

/** A bad input, tied to the field it came from so the form can mark that field. */
export class InputError extends Error {
  constructor(
    message: string,
    readonly field?: string,
  ) {
    super(message);
    this.name = 'InputError';
  }
}

/** Parse "5, 3, 8" (commas and/or spaces) into numbers. */
export function parseNumberList(text: string, field = 'nums', label = 'Array'): number[] {
  const parts = text
    .split(/[\s,]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) throw new InputError(`${label} is empty. Try something like 4, 1, 3.`, field);
  if (parts.length > MAX_ARRAY_LENGTH)
    throw new InputError(`${label} has ${parts.length} numbers. Keep it to ${MAX_ARRAY_LENGTH} so it fits on screen.`, field);
  return parts.map((p) => {
    const n = Number(p);
    if (!Number.isInteger(n)) throw new InputError(`"${p}" is not a whole number.`, field);
    if (Math.abs(n) > 999) throw new InputError(`Keep numbers between -999 and 999 ("${p}" is too big).`, field);
    return n;
  });
}

export function parseInteger(text: string, field: string, label: string): number {
  const n = Number(text.trim());
  if (text.trim() === '' || !Number.isInteger(n)) throw new InputError(`${label} must be a whole number.`, field);
  return n;
}

/** A whole number, allowing thousands separators only in groups of three: 65,536 / 65 536 / 10_000. */
export function parseGrouped(text: string, field: string, label: string): number {
  const t = text.trim();
  const plain = /^-?\d{1,3}([,\s_]\d{3})+$/.test(t) ? t.replace(/[,\s_]/g, '') : t;
  return parseInteger(plain, field, label);
}

/** A seed for makeRng: any whole number that a double holds exactly, so every seed gives its own run. */
export function parseSeed(text: string, field = 'seed'): number {
  const seed = parseGrouped(text, field, 'Random seed');
  if (!Number.isSafeInteger(seed))
    throw new InputError('Random seed is too big. Keep it within ±9 quadrillion so every seed gives its own run.', field);
  return seed;
}
