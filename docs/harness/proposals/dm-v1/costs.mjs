// Refresh cost for dm-v1. Inputs are assumptions, not measurements of members.
// Host prices come from docs/infrastructure/costs.md, checked 18 December 2026.
import { pathToFileURL } from "node:url";

export const inputs = {
  foregroundMinutes: 300, // per monthly active member, app visible
  openMinutes: 60, // part of it with one conversation open
  summarySeconds: 60,
  openSeconds: 10,
  responseKB: 1.5, // decimal KB with headers
  messages: 60, // sent per member each month
  storedKB: 1.5, // decimal KB per message with indexes, receipt and event
  renderPerGB: 0.15,
};

export function estimate(members, overrides = {}) {
  const i = { ...inputs, ...overrides };
  const requests =
    members *
    ((i.foregroundMinutes * 60) / i.summarySeconds +
      (i.openMinutes * 60) / i.openSeconds);
  const transferGB = (requests * i.responseKB) / 1e6;
  return {
    requests,
    // One fifth of a day's requests fall in the busiest hour.
    peakPerSecond: ((requests / 30) * 0.2) / 3600,
    transferGB,
    storageGB: (members * i.messages * i.storedKB) / 1e6,
    renderUSD: transferGB * i.renderPerGB,
  };
}

export const row = (members, overrides) => {
  const e = estimate(members, overrides);
  const n = (value, digits) =>
    value.toLocaleString("en-US", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
  return `| ${n(members, 0)} | ${n(e.requests, 0)} | ${n(e.peakPerSecond, 2)} | ${n(e.transferGB, 2)} | ${n(e.storageGB, 2)} | ${n(e.renderUSD, 2)} |`;
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  for (const members of [100, 1000, 10000]) console.log(row(members));
