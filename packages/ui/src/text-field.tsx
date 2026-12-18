"use client";

import { useId, useState, type ComponentPropsWithRef } from "react";
import { Icon } from "./icon";

type TextFieldProps = ComponentPropsWithRef<"input"> & {
  label: string;
  hint?: string;
  error?: string;
  passwordToggle?: { show: string; hide: string };
};

export function TextField({
  label,
  hint,
  error,
  passwordToggle,
  id,
  type,
  ...props
}: TextFieldProps) {
  const generatedId = useId();
  const [revealed, setRevealed] = useState(false);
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
      <div className="cc-field-control">
        <input
          {...props}
          type={passwordToggle && revealed ? "text" : type}
          id={inputId}
          aria-invalid={error ? true : props["aria-invalid"]}
          aria-describedby={describedBy || undefined}
        />
        {passwordToggle && (
          <button
            type="button"
            className="cc-button cc-field-toggle"
            data-variant="quiet"
            aria-label={revealed ? passwordToggle.hide : passwordToggle.show}
            aria-controls={inputId}
            disabled={props.disabled}
            onClick={() => setRevealed(!revealed)}
          >
            <Icon name={revealed ? "eyeOff" : "eye"} />
          </button>
        )}
      </div>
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
