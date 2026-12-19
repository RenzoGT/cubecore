import type { ReactNode } from "react";

const paths = {
  home: <path d="m3 10 9-7 9 7v10h-6v-6H9v6H3z" />,
  explore: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m16 8-2.5 5.5L8 16l2.5-5.5z" />
    </>
  ),
  timer: (
    <>
      <circle cx="12" cy="14" r="7" />
      <path d="M12 7V3m-3 0h6m3 5 2-2m-8 8 3-3" />
    </>
  ),
  learn: (
    <path d="M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1v14" />
  ),
  profile: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2" />
    </>
  ),
  inbox: <path d="M4 4h16v16H4zm0 9h5l1 3h4l1-3h5" />,
  notifications: (
    <path d="M18 8a6 6 0 1 0-12 0c0 7-3 8-3 9h18c0-1-3-2-3-9zm-8 12a2 2 0 0 0 4 0" />
  ),
  create: <path d="M12 5v14M5 12h14" />,
  performance: <path d="M4 20h17M7 16v-5m5 5V7m5 9V4" />,
  competitions: (
    <path d="M7 4h10v5a5 5 0 0 1-10 0zm0 1H3v2a4 4 0 0 0 4 4m10-6h4v2a4 4 0 0 1-4 4m-5 3v5m-4 1h8" />
  ),
  rankings: <path d="M3 20v-6h6v6zm6 0V6h6v14zm6 0V10h6v10z" />,
  heart: (
    <path d="M20.8 5.8a5 5 0 0 0-7 0L12 7.6l-1.8-1.8a5 5 0 0 0-7 7L12 21l8.8-8.2a5 5 0 0 0 0-7Z" />
  ),
  comment: (
    <path d="M21 11.5a9 9 0 0 1-9 9 9 9 0 0 1-4-.9L3 21l1.4-5A9 9 0 1 1 21 11.5Z" />
  ),
  share: <path d="m22 2-7 20-4-9-9-4zm0 0L11 13" />,
  bookmark: <path d="M6 3h12v18l-6-4-6 4z" />,
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5m0-8h.01" />
    </>
  ),
  success: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m8 12 3 3 5-6" />
    </>
  ),
  error: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v6m0 3h.01" />
    </>
  ),
  offline: (
    <path d="M3 3l18 18m-5-6-1-1m-3 5h.01M2 9a16 16 0 0 1 4-2m4-1a16 16 0 0 1 12 3M5 13a11 11 0 0 1 4-2m6 0a11 11 0 0 1 4 2m-11 3a6 6 0 0 1 4-1.5" />
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
    </>
  ),
  moon: <path d="M21 13.2A9 9 0 0 1 10.8 3 9 9 0 1 0 21 13.2Z" />,
  system: <path d="M3 4h18v13H3zm5 16h8m-4-3v3" />,
  play: <path d="m9 5 11 7-11 7z" fill="currentColor" stroke="none" />,
  globe: (
    <path d="M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM3 12h18m-9-9q-8 9 0 18 8-9 0-18Z" />
  ),
  back: <path d="M20 12H4m7-7-7 7 7 7" />,
  right: <path d="m9 6 6 6-6 6" />,
  lock: <path d="M5 10h14v11H5Zm3 0V7a4 4 0 0 1 8 0v3m-4 5v2" />,
  mail: <path d="M3 5h18v14H3ZM3 6l9 7 9-7" />,
  search: <path d="M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6" />,
  people: (
    <path d="M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM2 20a7 6 0 0 1 14 0M17 5q5 3 0 6m1 4q4 1 4 5" />
  ),
  settings: (
    <path d="M3 6h5m4 0h9M3 18h10m4 0h4M12 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm5 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z" />
  ),
  check: <path d="m5 12 4 4L19 6" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  eyeOff: (
    <path d="m3 3 18 18M10 10a3 3 0 0 0 4 4M6 6a20 20 0 0 0-4 6q8 12 16 6M10 5q6-2 12 7l-2 3" />
  ),
  eye: (
    <path d="M2 12q10-15 20 0Q12 27 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
  ),
  shuffle: (
    <path d="M3 6h2c6 0 8 12 14 12h2m-3-3 3 3-3 3M3 18h2c6 0 8-12 14-12h2m-3-3 3 3-3 3" />
  ),
  pause: <path d="M8 5v14m8-14v14" />,
  restart: <path d="M3 4v6h6M3 10a9 9 0 1 1 2 8" />,
  next: <path d="M5 5v14l10-7ZM19 5v14" />,
  previous: <path d="M19 5v14L9 12ZM5 5v14" />,
  cube: (
    <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Zm0 9 8-4.5M12 12 4 7.5M12 12v9" />
  ),
  history: <path d="M3 4v6h6M3 10a9 9 0 1 1 2 8m7-11v5l3 2" />,
  edit: <path d="m4 20 4-.8L20 7l-3-3L5 16l-1 4ZM15 6l3 3" />,
  trash: <path d="M3 6h18M9 6V3h6v3m4 0-1 15H6L5 6m5 4v7m4-7v7" />,
  chevron: <path d="m7 10 5 5 5-5" />,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof paths;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg
      className="cc-icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}
