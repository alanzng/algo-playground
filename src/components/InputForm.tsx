import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Algorithm } from '../core/types';
import { InputError } from '../core/parse';

interface Props {
  algo: Algorithm;
  values: Record<string, string>;
  onApply: (values: Record<string, string>) => void;
  onReset: () => void;
}

interface FormError {
  field?: string;
  message: string;
}

/** Edit the input. Applies only when valid, so the visualization never breaks. */
export function InputForm({ algo, values, onApply, onReset }: Props) {
  const [draft, setDraft] = useState(values);
  const [error, setError] = useState<FormError | null>(null);
  const [status, setStatus] = useState('');
  const statusTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    setDraft(values);
    setError(null);
  }, [values]);

  useEffect(() => () => window.clearTimeout(statusTimer.current), []);

  const flash = (text: string) => {
    setStatus(text);
    window.clearTimeout(statusTimer.current);
    statusTimer.current = window.setTimeout(() => setStatus(''), 4000);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    try {
      algo.parse(draft);
      setError(null);
      onApply({ ...draft });
      flash('Done. Back at step 1 with your input.');
    } catch (err) {
      const field = err instanceof InputError ? err.field : undefined;
      setError({ field, message: err instanceof Error ? err.message : String(err) });
      setStatus('');
      // Put the cursor where the problem is.
      document.getElementById(`field-${algo.id}-${field ?? algo.fields[0].key}`)?.focus();
    }
  };

  const reset = () => {
    onReset();
    flash('Example input restored. Back at step 1.');
  };

  // An error with no field (unexpected) is shown under the first field.
  const errorField = error ? (error.field ?? algo.fields[0].key) : undefined;

  return (
    <form className="input-form" onSubmit={submit} noValidate>
      {algo.fields.map((f) => {
        const id = `field-${algo.id}-${f.key}`;
        const hintId = `${id}-hint`;
        const errorId = `${id}-error`;
        const invalid = errorField === f.key;
        const describedBy = [f.hint && hintId, invalid && errorId].filter(Boolean).join(' ') || undefined;
        const common = {
          id,
          value: draft[f.key] ?? '',
          'aria-describedby': describedBy,
          'aria-invalid': invalid || undefined,
          spellCheck: false,
          onChange: (e: { target: { value: string } }) => setDraft((d) => ({ ...d, [f.key]: e.target.value })),
        };
        return (
          <div key={f.key} className={`field${f.multiline ? ' field--multiline' : ''}`}>
            <label htmlFor={id}>
              {f.label}
              {f.hint && (
                <span id={hintId} className="hint">
                  {f.hint}
                </span>
              )}
            </label>
            {f.multiline ? (
              <textarea {...common} rows={f.defaultValue.split('\n').length} />
            ) : (
              <input {...common} type="text" inputMode={f.inputMode ?? (f.key === 'nums' ? 'text' : 'numeric')} />
            )}
            {invalid && (
              <p id={errorId} className="form-error" role="alert">
                {error?.message}
              </p>
            )}
          </div>
        );
      })}
      <div className="form-actions">
        <button type="submit" className="btn primary">
          Run
        </button>
        <button type="button" className="btn ghost" onClick={reset}>
          Use example
        </button>
      </div>
      <p className="form-status" role="status">
        {status}
      </p>
    </form>
  );
}
