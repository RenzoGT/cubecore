type Measurement = number | null | "DNF" | "incomplete";

export function formatTime(ms: Measurement) {
  if (ms === null || ms === "DNF") return "DNF";
  if (ms === "incomplete") return "—";
  const minutes = Math.floor(ms / 60_000);
  const seconds = Math.floor(ms / 1000) % 60;
  const whole = minutes
    ? minutes + ":" + String(seconds).padStart(2, "0")
    : String(seconds);
  if (ms >= 600_000) return whole;
  return whole + "." + String(Math.floor((ms % 1000) / 10)).padStart(2, "0");
}

export function formatRawSeconds(ms: number) {
  return String(ms / 1000);
}
