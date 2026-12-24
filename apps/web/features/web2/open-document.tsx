"use client";

import { useEffect } from "react";
import { takePart } from "./open-views.ts";

/** Every page takes part, so a sign-in can tell it from an older version. */
export function OpenDocument() {
  useEffect(takePart, []);
  return null;
}
