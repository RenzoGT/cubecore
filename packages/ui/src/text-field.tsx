"use client";

import { useId, type ComponentPropsWithoutRef } from "react";

type TextFieldProps = ComponentPropsWithoutRef<"input"> & {
  label: string;
  hint?: string;
  error?: string;
};

export function TextField({
  label,
  hint,
  error,
  id,
  ...props
}: TextFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const message = error ?? hint;
  const describedBy = [
    props["aria-describedby"],
    message && `${inputId}-message`,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="cc-field">
      <label htmlFor={inputId}>{label}</label>
      <input
        {...props}
        id={inputId}
        aria-invalid={error ? true : props["aria-invalid"]}
        aria-describedby={describedBy || undefined}
      />
      {message && (
        <p
          id={`${inputId}-message`}
          className={error ? "cc-field-error" : undefined}
        >
          {message}
        </p>
      )}
    </div>
  );
}
