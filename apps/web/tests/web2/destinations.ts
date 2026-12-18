import { safeDestination } from "../../features/web2/viewer";

export const productPaths = {
  feed: "/feed",
  timer: "/timer",
  draft: "/draft",
  learn: "/learn",
  practice: "/practice/sune",
} as const;

const draftAttempt = /^\/draft\/([1-9][0-9]{0,8})$/u;

export function draftPath(attemptId: number) {
  return `${productPaths.draft}/${attemptId}`;
}

export function draftAttemptId(path: string) {
  const id = draftAttempt.exec(path)?.[1];
  return id ? Number(id) : null;
}

export function isProductPath(path: string) {
  return (
    Object.values<string>(productPaths).includes(path) ||
    draftAttempt.test(path)
  );
}

export function previewDestination(path: string | null) {
  return path && isProductPath(path) ? path : safeDestination(path);
}
