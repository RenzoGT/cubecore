import { copyFile, writeFile } from "node:fs/promises";

const [, , action, source, output, sourcePoster, poster] = process.argv;
if (action === "copy") {
  await copyFile(source, output);
  await copyFile(sourcePoster, poster);
  const { userCPUTime, systemCPUTime, maxRSS } = process.resourceUsage();
  process.stdout.write(JSON.stringify({
    cpuMs: (userCPUTime + systemCPUTime) / 1000,
    peakRssKiB: maxRSS,
  }));
} else {
  await writeFile(output, "partial synthetic result");
  process.stdout.write("PARTIAL_WRITTEN\n");
  if (action === "fail") process.exitCode = 2;
  else if (action === "hang" || action === "discard") setInterval(() => {}, 60_000);
  else throw new Error("Unknown synthetic worker action");
}
