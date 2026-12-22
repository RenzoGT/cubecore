import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { estimate } from "./costs.mjs";

const { defaults, scenarios } = JSON.parse(await readFile(new URL("scenarios.json", import.meta.url), "utf8"));
const scenario = (name, overrides = {}) => estimate({ ...defaults, ...scenarios[name], ...overrides });

function near(value, expected) {
  assert(Math.abs(value - expected) < 1e-8, `expected ${expected}, received ${value}`);
}

test("beta, growth and peak keep like-for-like monthly volumes and separate labor", () => {
  const beta = scenario("small beta");
  const growth = scenario("growth");
  const peak = scenario("peak");
  assert.deepEqual([beta.usage.uploads, growth.usage.uploads, peak.usage.uploads], [20, 200, 2000]);
  assert.deepEqual([beta.usage.deliveredMinutes, growth.usage.deliveredMinutes,
    peak.usage.deliveredMinutes], [2000, 20_000, 240_000]);
  assert.equal(growth.usage.libraryMinutes, 480);
  near(growth.usage.gbMonths, 9.82802);
  near(growth.usage.deliveryGb, 403);
  near(growth.usage.writes, 722);
  near(growth.usage.reads, 200_461);
  near(growth.r2.videoUsd, 24.185);
  near(growth.mux.videoUsd, 1.1616);
  near(growth.mux.appWithReserveBrl, 144.741793856);
  near(peak.r2.videoUsd, 97.8315);
  near(peak.mux.videoUsd, 123.616);
  assert.equal(peak.stream.videoUsd, 265);
  near(peak.mux.economicVideoUsd, 183.616);
  assert(peak.usage.burstUtilization > 1);
});

test("R2 bills marginal rounded units across account allowance and keeps delivery egress free", () => {
  const atLimit = scenario("small beta", { r2OtherClassA: 999_900, r2OtherClassB: 9_979_953 });
  assert.equal(atLimit.r2.requestsUsd, 0);
  const over = scenario("small beta", { r2OtherGbMonths: 12.9,
    r2OtherClassA: 999_901, r2OtherClassB: 9_979_954 });
  near(over.r2.requestsUsd, 4.86);
  near(over.r2.storageUsd, 0.0185);
  assert.equal(over.r2.deliveryUsd, 0);
});

test("worker transfer is measured in GiB and excludes viewers' delivery from R2", () => {
  const result = scenario("small beta", { uploadsPerMember: 1, attemptsPerClip: 1,
    discardedReadyPerUpload: 0, renditionMb: 43_000, posterMb: 0 });
  near(result.usage.workerOutboundGiB, 4_300_000_000_000 / 2 ** 30);
  near(result.r2.deliveryUsd, (4_300_000_000_000 / 2 ** 30 - 4000) * 0.01);
});

test("Mux prices incremental delivery after the shared allowance and across tiers", () => {
  const result = scenario("small beta", { muxOtherDeliveryMinutes: 499_900 });
  near(result.mux.deliveryUsd, 100 * 0.0008 + 1900 * 0.00076);
  near(scenario("small beta", { muxOtherDeliveryMinutes: 99_900 }).mux.deliveryUsd,
    1900 * 0.0008);
});

test("Mux charges at least one cohort plus completed discards and tiers library storage", () => {
  const short = scenario("small beta", { retainedCohorts: 0.5 });
  near(short.mux.storageUsd, (20 + 1) * 24 / 60 * 0.0024);
  const large = scenario("small beta", { retainedCohorts: 7500 });
  near(large.mux.storageUsd, 50_000 * 0.0024 + 10_000.4 * 0.00232);
});

test("Stream reserves pending capacity and rounds buffered playback to four-second segments", () => {
  const result = scenario("small beta", { deliveredSecondsPerPlay: 5, streamOutstandingGrants: 952 });
  near(result.usage.streamDeliveredMinutes, 5000 * 8 / 60);
  near(result.usage.deliveredMinutes, 5000 * 5 / 60);
  assert.equal(result.stream.storageUsd, 10);
  assert.equal(scenario("small beta", { deliveredSecondsPerPlay: 0 }).stream.deliveryUsd, 0);
});

test("tighter of app and video limits drives warning and stop states", () => {
  assert.equal(scenario("small beta").videoStopUsd, 5);
  const growth = scenario("growth");
  near(growth.videoStopUsd, 150 / (5.7256 * 1.1) - 21.82);
  assert.equal(growth.mux.guard, "OK");
  assert.equal(scenario("growth", { extraPlays: 201_500 }).mux.guard, "WARN");
  assert.equal(scenario("growth", { extraPlays: 203_000 }).mux.guard, "STOP");
  assert.equal(scenario("peak").videoStopUsd, 0);
});

test("rejects missing inputs, typos, negative counts, overspecified playback and zero workers under load", () => {
  for (const overrides of [
    { baseAppUsd: undefined }, { retanedCohorts: 1 }, { members: -1 },
    { deliveredSecondsPerPlay: 25 }, { workerCount: 0 },
  ]) assert.throws(() => scenario("small beta", overrides));
});
