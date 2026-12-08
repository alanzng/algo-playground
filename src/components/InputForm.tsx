import { useEffect, useState, type FormEvent } from 'react';
import type { Algorithm } from '../core/types';

interface Props {
  algo: Algorithm;
  values: Record<string, string>;
  onApply: (values: Record<string, string>) => void;
  onReset: () => void;
}

/** Edit the input. Applies only when valid, so the visualization never breaks. */
export function InputForm({ algo, values, onApply, onReset }: Props) {
  const [draft, setDraft] = useState(values);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(values);
    setError(null);
  }, [values]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    try {
      algo.parse(draft);
      setError(null);
      onApply(draft);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <form className="input-form" onSubmit={submit} noValidate>
      {algo.fields.map((f) => {
        const id = `field-${algo.id}-${f.key}`;
        const hintId = f.hint ? `${id}-hint` : undefined;
        const describedBy = [hintId, error ? `${algo.id}-error` : undefined].filter(Boolean).join(' ') || undefined;
        const common = {
          id,
          value: draft[f.key] ?? '',
          'aria-describedby': describedBy,
          'aria-invalid': error ? true : undefined,
          spellCheck: false,
          onChange: (e: { target: { value: string } }) => setDraft((d) => ({ ...d, [f.key]: e.target.value })),
        };
        return (
          <div key={f.key} className={`field${f.multiline ? ' field--multiline' : ''}`}>
            <label htmlFor={id}>{f.label}</label>
            {f.multiline ? (
              <textarea {...common} rows={f.defaultValue.split('\n').length} />
            ) : (
              <input {...common} type="text" inputMode={f.key === 'nums' ? 'text' : 'numeric'} />
            )}
            {f.hint && (
              <small id={hintId} className="hint">
                {f.hint}
              </small>
            )}
          </div>
        );
      })}
      <div className="form-actions">
        <button type="submit" className="btn primary">
          Run
        </button>
        <button type="button" className="btn ghost" onClick={onReset}>
          Use example
        </button>
      </div>
      {error && (
        <p id={`${algo.id}-error`} className="form-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
