// Offline progress timing for the e9e15 range change: simulates 8 h away on one engine and prints the wall time.
//
//   SIM_ENGINE=<engine folder> node tools/bignum-offline.mjs --save <file> | --query "?review=atlas&phase=collapse"
//       [--hours 8] [--ticks N]
//
// Runs the engine's own simulateTime (the offline-progress path, at the save's offline tick count unless --ticks
// is given) in the headless engine and prints wall ms, ticks and antimatter before and after.
import fs from "node:fs";

const args = process.argv.slice(2);
const opt = name => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const { boot } = await import("./headless/engine.mjs");
const save = opt("save");
boot(save ? fs.readFileSync(save, "utf8").trim() : undefined);
const seconds = Number(opt("hours") ?? 8) * 3600;
if (opt("ticks")) GameStorage.offlineTicks = Number(opt("ticks"));
const ticks = GameStorage.maxOfflineTicks(1000 * seconds, GameStorage.offlineTicks ?? player.options.offlineTicks);
const before = player.antimatter.toString();
player.options.offlineProgress = true;
const t0 = performance.now();
// Async.run batches by Date.now, which the headless clock holds still, so the whole simulation runs in its first
// batch, inside this call.
simulateTime(seconds);
await new Promise(resolve => setTimeout(resolve, 0));
const ms = performance.now() - t0;
process.stdout.write(`OFFLINE ${JSON.stringify({ ms: Math.round(ms), ticks, msPerTick: +(ms / ticks).toFixed(4),
  before, after: player.antimatter.toString() })}\n`);
process.exit(0);
