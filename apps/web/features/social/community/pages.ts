// Cursor lists in server order. Pages may overlap after inserts; IDs dedupe.
import type { PageInfo } from "./types.ts";

export type PagedList<T> = {
  items: T[];
  pageInfo: PageInfo;
  /** False until a page with hasNextPage false has been read. */
  complete: boolean;
};

export function emptyList<T>(): PagedList<T> {
  return {
    items: [],
    pageInfo: { endCursor: null, hasNextPage: false },
    complete: false,
  };
}

export function mergePage<T>(
  list: PagedList<T> | null,
  page: { nodes: T[]; pageInfo: PageInfo },
  key: (item: T) => string,
): PagedList<T> {
  const items = list ? [...list.items] : [];
  const seen = new Set(items.map(key));
  for (const node of page.nodes) {
    const id = key(node);
    if (seen.has(id)) continue;
    seen.add(id);
    items.push(node);
  }
  return {
    items,
    pageInfo: page.pageInfo,
    complete: !page.pageInfo.hasNextPage,
  };
}

/** Insert a confirmed item once, keeping server order for the rest. */
export function appendOnce<T>(
  list: PagedList<T>,
  item: T,
  key: (item: T) => string,
): PagedList<T> {
  const id = key(item);
  if (list.items.some((existing) => key(existing) === id)) return list;
  return { ...list, items: [...list.items, item] };
}

export function removeItem<T>(
  list: PagedList<T>,
  id: string,
  key: (item: T) => string,
): PagedList<T> {
  return { ...list, items: list.items.filter((item) => key(item) !== id) };
}
