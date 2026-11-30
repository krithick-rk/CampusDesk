import type { ReactNode } from 'react';

export interface FormFieldProps {
  id: string;
  label: string;
  required?: boolean;
  hint?: string | undefined;
  error?: string | undefined;
  children: ReactNode;
}

export function FormField({ id, label, required, hint, error, children }: FormFieldProps) {
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
        {required ? (
          <span className="required-mark" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="field-hint">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="field-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function describedByIds(
  id: string,
  hasHint: boolean,
  hasError: boolean,
): string | undefined {
  const parts: string[] = [];
  if (hasHint) {
    parts.push(`${id}-hint`);
  }
  if (hasError) {
    parts.push(`${id}-error`);
  }
  return parts.length > 0 ? parts.join(' ') : undefined;
}
