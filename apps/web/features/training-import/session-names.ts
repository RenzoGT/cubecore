import type { ImportCopy } from "./copy.ts";
import type { SourceGroup } from "./model.ts";

/**
 * The name of each session by key. Sessions may share a name, and a name can
 * even imitate a label written here. Every label therefore ends in the csTimer
 * number of its slot, or in the order of appearance in a CSV, so that no two
 * are equal whatever the names say.
 */
export function sessionNames(
  groups: readonly Pick<SourceGroup, "key" | "number" | "name">[],
  copy: ImportCopy,
): ReadonlyMap<string, string> {
  return new Map(
    groups.map(({ key, number, name }, index) => {
      if (number === null) {
        const label = name ?? copy.unnamed;
        return [
          key,
          groups.length === 1
            ? label
            : `${label} · ${copy.csvGroup(index + 1)}`,
        ];
      }
      // csTimer names a new session after its own number.
      const own = copy.session(number);
      return [key, name && name !== String(number) ? `${name} · ${own}` : own];
    }),
  );
}
