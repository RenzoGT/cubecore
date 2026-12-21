type Decoder<T> = (value: unknown) => T;

function invalid(): never {
  throw new Error("INVALID_RESPONSE");
}

export const text: Decoder<string> = (value) =>
  typeof value === "string" ? value : invalid();

export const id: Decoder<string> = (value) => text(value) || invalid();

export const timestamp: Decoder<string> = (value) => {
  const date = text(value);
  return /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/u.test(date) &&
    Number.isFinite(Date.parse(date))
    ? date
    : invalid();
};

export const boolean: Decoder<boolean> = (value) =>
  typeof value === "boolean" ? value : invalid();

export const milliseconds: Decoder<number> = (value) =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : invalid();

export const integer: Decoder<number> = (value) =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value >= -2_147_483_648 &&
  value <= 2_147_483_647
    ? value
    : invalid();

export function nullable<T>(decode: Decoder<T>): Decoder<T | null> {
  return (value) => (value === null ? null : decode(value));
}

export function list<T>(decode: Decoder<T>): Decoder<T[]> {
  return (value) => (Array.isArray(value) ? value.map(decode) : invalid());
}

export function oneOf<const Value extends string>(
  values: readonly Value[],
): Decoder<Value> {
  return (value) =>
    values.find((candidate) => candidate === value) ?? invalid();
}

export function object(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    return invalid();
  return value as Record<string, unknown>;
}

export function record<T>(fields: {
  [K in keyof T]: Decoder<T[K]>;
}): Decoder<T> {
  return (value) => {
    const source = object(value);
    const result = {} as T;
    for (const key in fields) {
      if (!Object.hasOwn(source, key)) invalid();
      result[key] = fields[key](source[key]);
    }
    return result;
  };
}

export function optional<T>(decode: Decoder<T>): Decoder<T | undefined> {
  return (value) => (value === undefined ? undefined : decode(value));
}

// The client sends only declared fields, even if a caller holds a wider object.
export function inputRecord(fields: Record<string, Decoder<unknown>>) {
  return (value: unknown) => {
    const source = object(value);
    const result: Record<string, unknown> = {};
    for (const [key, decode] of Object.entries(fields)) {
      const projected = decode(
        Object.hasOwn(source, key) ? source[key] : undefined,
      );
      if (projected !== undefined) result[key] = projected;
    }
    return result;
  };
}
