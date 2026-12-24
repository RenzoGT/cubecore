import process from "node:process";
import { startImportHarness } from "./server.mjs";

const port = Number(process.argv[2] ?? 4178);
const { url } = await startImportHarness({ port });
console.log(
  `TIMER-IMPORT preview (synthetic, in memory): ${url}/?lang=pt-BR&theme=light`,
);
console.log("Press Ctrl+C to stop.");
