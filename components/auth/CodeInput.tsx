"use client";

import { useEffect, useRef, useState } from "react";

const digits = 6;
const normalize = (value: string) => value.replace(/\D/g, "").slice(0, digits);

export function CodeInput({ id, label, code, onChange, error, disabled, focusOnMount }: {
  id: string;
  label: string;
  code: string;
  onChange: (value: string) => void;
  error?: string;
  disabled?: boolean;
  focusOnMount?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [selection, setSelection] = useState({ start: 0, end: 0 });

  useEffect(() => {
    if (focusOnMount && window.matchMedia("(pointer: fine)").matches) input.current?.focus();
  }, [focusOnMount]);

  return <div className="auth-field">
    <label htmlFor={id}>{label}</label>
    <div className="auth-code-entry">
      <input ref={input} id={id} className="auth-code" name="code" inputMode="numeric"
        autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={digits} value={code}
        onChange={(event) => onChange(normalize(event.target.value))}
        onSelect={(event) => {
          const field = event.currentTarget;
          setSelection({ start: field.selectionStart ?? 0, end: field.selectionEnd ?? 0 });
        }}
        onPaste={(event) => {
          event.preventDefault();
          const pasted = normalize(event.clipboardData.getData("text"));
          if (pasted) {
            onChange(pasted);
            setSelection({ start: pasted.length, end: pasted.length });
          }
        }}
        required disabled={disabled} aria-invalid={error ? true : undefined}
        aria-describedby={error ? id + "-error" : undefined} />
      <div className="auth-code-slots" aria-hidden="true">
        {Array.from({ length: digits }, (_, index) => <span key={index}
          data-active={code.length === 0 ? index === 0 : selection.start === selection.end ?
            index === Math.min(selection.start, digits - 1) : index >= selection.start && index < selection.end}>
          {code[index] ?? ""}
        </span>)}
      </div>
    </div>
    {error && <p id={id + "-error"} className="auth-error" role="alert">{error}</p>}
  </div>;
}
