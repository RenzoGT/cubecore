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
  const match = draftAttempt.exec(path);
  return match && match[0] === path ? Number(match[1]) : null;
}

export function isProductPath(path: string) {
  return (
    Object.values<string>(productPaths).includes(path) ||
    draftAttemptId(path) !== null
  );
}

export function previewDestination(path: string | null) {
  return path && isProductPath(path) ? path : safeDestination(path);
}
