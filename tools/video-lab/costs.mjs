import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const million = 1_000_000;
const mbPerGb = 1000;
const mbPerGib = 2 ** 30 / million;
const daysPerMonth = 30;
const minutesPerHour = 60;
const r2 = {
  freeGbMonths: 10, freeWrites: 1_000_000, freeReads: 10_000_000,
  writesUsdPerMillion: 4.50, readsUsdPerMillion: 0.36,
};
const droplet = { usdPerMonth: 24, outboundGiB: 4000, outboundOverageUsdPerGiB: 0.01 };
const muxStorage = [[50_000, 0.0024], [150_000, 0.00232], [250_000, 0.00228], [Infinity, 0.00224]];
const muxDelivery = [
  [100_000, 0], [500_000, 0.0008], [1_000_000, 0.00076], [2_000_000, 0.00072],
  [6_000_000, 0.00067], [10_000_000, 0.00061], [Infinity, 0.00056],
];
const stream = { segmentSeconds: 4, storageBlockMinutes: 1000, storageBlockUsd: 5,
  deliveryUsdPerThousandMinutes: 1 };
const defaultFile = new URL("scenarios.json", import.meta.url);
const defaultPlan = JSON.parse(await readFile(defaultFile, "utf8"));
const inputKeys = new Set([...Object.keys(defaultPlan.defaults), "members", "baseAppUsd"]);

function tieredCost(units, tiers) {
  let bill = 0;
  let start = 0;
  for (const [end, price] of tiers) {
    bill += (Math.min(units, end) - start) * price;
    if (units <= end) return bill;
    start = end;
  }
}

function incrementalR2(units, other, free, billingUnit, price) {
  const billable = (usage) => Math.ceil(Math.max(0, usage - free) / billingUnit);
  return (billable(other + units) - billable(other)) * price;
}

export function estimate(config) {
  for (const key of Object.keys(config)) {
    if (!inputKeys.has(key)) throw new Error(`Unknown input: ${key}`);
  }
  for (const key of inputKeys) {
    const value = config[key];
    if (!Number.isFinite(value) || value < 0) throw new Error(`${key} must be finite and nonnegative`);
  }
  if (!(config.clipSeconds > 0 && config.deliveredSecondsPerPlay <= config.clipSeconds &&
        config.workerSecondsPerAttempt > 0 && config.attemptsPerClip >= 1 &&
        config.fxBrlPerUsd > 0 && config.warnFraction > 0 && config.warnFraction < 1 &&
        Number.isInteger(config.workerCount) &&
        (config.workerCount > 0 || config.members * config.uploadsPerMember === 0) &&
        config.renditionMb > 0 && config.deliveredMbPerPlay <= config.renditionMb)) {
    throw new Error("Invalid duration, rendition size, worker, retry, exchange rate or warning assumptions");
  }

  const uploads = config.members * config.uploadsPerMember;
  const discardedReady = uploads * config.discardedReadyPerUpload;
  const incoming = uploads + discardedReady + uploads * config.extraStagedSourcesPerUpload;
  const attempts = (uploads + discardedReady) * config.attemptsPerClip;
  const plays = config.members * config.playsPerMember + config.extraPlays;
  const libraryMinutes = uploads * config.clipSeconds / 60 * config.retainedCohorts;
  const muxStoredMinutes = (uploads * Math.max(1, config.retainedCohorts) + discardedReady) *
    config.clipSeconds / 60;
  const deliveredMinutes = plays * config.deliveredSecondsPerPlay / 60;
  const streamDeliveredSeconds = Math.min(config.clipSeconds,
    Math.ceil(config.deliveredSecondsPerPlay / stream.segmentSeconds) * stream.segmentSeconds);
  const streamDeliveredMinutes = plays * streamDeliveredSeconds / 60;

  const staged = incoming * config.sourceMb * config.sourceStageDays / daysPerMonth;
  const retained = uploads * config.retainedCohorts * (config.renditionMb + config.posterMb);
  const discarded = discardedReady * (config.renditionMb + config.posterMb) *
    config.sourceStageDays / daysPerMonth;
  const gbMonths = (staged + retained + discarded) / mbPerGb;
  const writes = incoming * config.putRequestsPerSource + 2 * attempts + config.listRequestsPerMonth;
  const reads = attempts + incoming * config.reconcileReadsPerSource +
    plays * (config.rangeReadsPerPlay + config.posterReadsPerPlay);
  const deliveryGb = plays * (config.deliveredMbPerPlay + config.posterMb * config.posterReadsPerPlay) / mbPerGb;
  const workerOutboundGiB = attempts * (config.renditionMb + config.posterMb) / mbPerGib;
  const workerBusyHours = attempts * config.workerSecondsPerAttempt / 3600;
  const servicePerMinute = config.workerCount * minutesPerHour /
    (config.workerSecondsPerAttempt * config.attemptsPerClip);
  const r2StorageUsd = incrementalR2(gbMonths, config.r2OtherGbMonths,
    r2.freeGbMonths, 1, config.r2UsdPerGbMonth);
  const r2RequestsUsd = incrementalR2(writes, config.r2OtherClassA,
    r2.freeWrites, million, r2.writesUsdPerMillion) +
    incrementalR2(reads, config.r2OtherClassB, r2.freeReads, million, r2.readsUsdPerMillion);
  const dropletTransferUsd = Math.max(0, workerOutboundGiB - config.workerCount * droplet.outboundGiB) *
    droplet.outboundOverageUsdPerGiB;
  const muxStorageUsd = tieredCost(muxStoredMinutes, muxStorage);
  const muxDeliveryUsd = tieredCost(config.muxOtherDeliveryMinutes + deliveredMinutes, muxDelivery) -
    tieredCost(config.muxOtherDeliveryMinutes, muxDelivery);
  const streamReservedMinutes = config.streamOutstandingGrants * config.streamReservedSecondsPerGrant / 60;
  const streamStorageBlocks = Math.ceil((libraryMinutes +
    discardedReady * config.clipSeconds / 60 * config.sourceStageDays / daysPerMonth +
    streamReservedMinutes) / stream.storageBlockMinutes);
  const totalMultiplier = config.fxBrlPerUsd * (1 + config.reserveFraction);
  const videoStopUsd = Math.min(config.videoBudgetUsd, Math.max(0,
    config.appBudgetBrl / totalMultiplier - config.baseAppUsd));
  const videoWarnUsd = videoStopUsd * config.warnFraction;

  function option(storageUsd, requestsUsd, processingUsd, deliveryUsd, opsHours) {
    const videoUsd = storageUsd + requestsUsd + processingUsd + deliveryUsd;
    const opsUsd = opsHours * config.opsUsdPerHour;
    return { storageUsd, requestsUsd, processingUsd, deliveryUsd, videoUsd,
      opsUsd, economicVideoUsd: videoUsd + opsUsd,
      appWithReserveBrl: (config.baseAppUsd + videoUsd) * totalMultiplier,
      guard: videoUsd >= videoStopUsd ? "STOP" : videoUsd >= videoWarnUsd ? "WARN" : "OK" };
  }

  return {
    usage: { uploads, discardedReady, attempts, plays, libraryMinutes, muxStoredMinutes,
      deliveredMinutes, streamDeliveredMinutes, streamReservedMinutes, streamStorageBlocks, gbMonths,
      writes, reads, deliveryGb, workerOutboundGiB, workerBusyHours, servicePerMinute,
      burstUtilization: servicePerMinute > 0 ? config.burstUploadsPerMinute / servicePerMinute : null },
    videoWarnUsd, videoStopUsd,
    r2: option(r2StorageUsd, r2RequestsUsd, config.workerCount * droplet.usdPerMonth,
      dropletTransferUsd, config.selfOpsHours),
    mux: option(muxStorageUsd, 0, 0, muxDeliveryUsd, config.managedOpsHours),
    stream: option(streamStorageBlocks * stream.storageBlockUsd, 0, 0,
      streamDeliveredMinutes / 1000 * stream.deliveryUsdPerThousandMinutes, config.managedOpsHours),
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { config: { type: "string" } } });
  const { defaults, scenarios } = values.config ? JSON.parse(await readFile(values.config, "utf8")) : defaultPlan;
  const rows = Object.fromEntries(Object.entries(scenarios).map(([name, scenario]) => [
    name, estimate({ ...defaults, ...scenario }),
  ]));
  process.stdout.write(JSON.stringify(rows, null, 2) + "\n");
}
