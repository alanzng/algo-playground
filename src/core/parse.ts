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
