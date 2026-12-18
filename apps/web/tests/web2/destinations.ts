import { safeDestination } from "../../features/web2/viewer";

export const productPaths = {
  feed: "/feed",
  timer: "/timer",
  draft: "/draft",
  learn: "/learn",
  practice: "/practice/sune",
} as const;

export function isProductPath(path: string) {
  return Object.values<string>(productPaths).includes(path);
}

export function previewDestination(path: string | null) {
  return path && isProductPath(path) ? path : safeDestination(path);
}
