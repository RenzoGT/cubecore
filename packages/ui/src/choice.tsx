import { useId } from "react";
import type { ComponentProps, ReactNode } from "react";
import { Icon } from "./icon";

export function Choice<T extends string>({
  label,
  items,
  value,
  onChange,
  disabled,
  name,
  compact,
}: {
  label: string;
  items: readonly { value: T; label: ReactNode }[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  name?: string;
  compact?: boolean;
}) {
  const id = useId();
  return (
    <fieldset className="cc-choice" disabled={disabled}>
      <legend className={compact ? "cc-sr-only" : undefined}>{label}</legend>
      <div className="cc-choice-options">
        {items.map((item) => (
          <label key={item.value}>
            <input
              type="radio"
              name={name ?? id}
              value={item.value}
              checked={item.value === value}
              onChange={() => onChange(item.value)}
            />
            <span>{item.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

// The operating system supplies keyboard search, Escape and focus return.
export function Picker({ children, ...props }: ComponentProps<"select">) {
  return (
    <span className="cc-picker">
      <select {...props}>{children}</select>
      <Icon name="chevron" />
    </span>
  );
}
