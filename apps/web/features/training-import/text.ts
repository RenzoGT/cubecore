import { ImportError, importLimits } from "./model.ts";

export type Encoding = "utf-8" | "windows-1252";

/**
 * Decodes strictly. A byte order mark wins over the requested encoding, and
 * undecodable input is refused instead of gaining replacement characters.
 */
export function decodeText(bytes: Uint8Array, requested: Encoding = "utf-8") {
  if (bytes.byteLength > importLimits.bytes) throw new ImportError("TOO_LARGE");
  const [a, b, c] = bytes;
  const encoding =
    a === 0xff && b === 0xfe
      ? "utf-16le"
      : a === 0xfe && b === 0xff
        ? "utf-16be"
        : a === 0xef && b === 0xbb && c === 0xbf
          ? "utf-8"
          : requested;
  let text: string;
  try {
    text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
  } catch {
    throw new ImportError("ENCODING");
  }
  if (text.includes("\0")) throw new ImportError("BINARY");
  if (!text.trim()) throw new ImportError("EMPTY");
  return text;
}

export async function sha256(bytes: Uint8Array<ArrayBuffer>) {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}
