import type { ImportCopy } from "./copy.ts";
import type { SourceGroup } from "./model.ts";

/**
 * The name of each session by key. Sessions may share a name, so a repeated one
 * also carries its csTimer number or the event written in the CSV.
 */
export function sessionNames(
  groups: readonly Pick<SourceGroup, "key" | "number" | "name" | "hint">[],
  copy: ImportCopy,
): ReadonlyMap<string, string> {
  const uses = new Map<string, number>();
  const named = groups.map((group) => {
    const { number, name } = group;
    // csTimer names a new session after its own number.
    const label =
      name && name !== String(number)
        ? name
        : number === null
          ? copy.unnamed
          : copy.session(number);
    uses.set(label, (uses.get(label) ?? 0) + 1);
    return { group, label };
  });
  return new Map(
    named.map(({ group: { key, number, hint }, label }) => [
      key,
      uses.get(label) === 1
        ? label
        : `${label} · ${number === null ? (hint ?? copy.noEvent) : copy.session(number)}`,
    ]),
  );
}
