// Golden test for the e9e15 range change: the old engine and the new one must give the same numbers below e9e15.
//
//   node tools/bignum-golden.mjs --old <engine folder> --new <engine folder> [--saves <folder>] [--ticks N]
//
// For each case it starts two child processes (one per engine), loads the same save or review-lane preset, ticks
// the same number of 50 ms steps with the same seeded Math.random and virtual clock, and records the main
// currencies, every dimension amount and a hash of the whole player object at several checkpoints. Decimals must
// agree within 1e-9 relative, integers and the state hash exactly. Exit 0 = all equal, 1 = a difference, 2 = bad arguments.
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = name => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};

// Decimals by their internal mantissa and exponent (not their text, which now differs only at e9e15 and above,
// where the old engine wrote "Infinity"); the legacy yggdrasilUnlocked field (bignum lane before the flag moved to player.yggdrasil.unlocked) left out.
function internalValues(k, v) {
  if (k === "yggdrasilUnlocked") return undefined;
  const raw = this[k];
  return raw instanceof Decimal ? [raw.mantissa, raw.exponent] : v;
}

// --- child: one engine, one case -------------------------------------------------------------------------------
if (args.includes("--child")) {
  const { boot, tick } = await import("./headless/engine.mjs");
  const save = opt("save");
  boot(save ? fs.readFileSync(save, "utf8").trim() : undefined);
  const ticks = Number(opt("ticks"));
  const checkpoints = new Set([0, Math.floor(ticks / 4), Math.floor(ticks / 2), ticks]);
  const dec = d => {
    const v = Decimal.fromValue_noAlloc(d);
    return { m: v.mantissa, e: v.exponent };
  };
  const dims = (list, n = 8) => Array.from({ length: n }, (_, i) => dec(list(i + 1).amount));
  const snap = () => ({
    antimatter: dec(player.antimatter),
    infinityPoints: dec(player.infinityPoints),
    infinities: dec(player.infinities),
    eternityPoints: dec(player.eternityPoints),
    eternities: dec(player.eternities),
    realityMachines: dec(player.reality.realityMachines),
    realities: player.realities,
    dilatedTime: dec(player.dilation.dilatedTime),
    tachyonParticles: dec(player.dilation.tachyonParticles),
    replicanti: dec(player.replicanti.amount),
    replicantiGalaxies: player.replicanti.galaxies,
    galaxies: player.galaxies,
    dimensionBoosts: player.dimensionBoosts,
    infinityPower: dec(player.infinityPower),
    timeShards: dec(player.timeShards),
    darkMatter: dec(player.celestials.laitela.darkMatter),
    realityShards: dec(player.celestials.pelle.realityShards),
    remnants: player.celestials.pelle.remnants,
    pelleTotalAntimatter: dec(player.celestials.pelle.records.totalAntimatter),
    totalAntimatter: dec(player.records.totalAntimatter),
    antimatterDims: dims(AntimatterDimension),
    infinityDims: dims(InfinityDimension),
    timeDims: dims(TimeDimension),
    isGameEnd: player.isGameEnd,
    // The whole player object (every saved field), without the legacy yggdrasilUnlocked field.
    fullState: crypto.createHash("sha256")
      .update(JSON.stringify(player, internalValues)).digest("hex").slice(0, 16),
  });
  const out = [];
  for (let i = 0; i <= ticks; i++) {
    if (checkpoints.has(i)) out.push({ tick: i, values: snap() });
    if (i < ticks) tick(50);
  }
  process.stdout.write(`GOLDEN ${JSON.stringify(out)}\n`);
  process.exit(0);
}

// --- parent ----------------------------------------------------------------------------------------------------
const oldEngine = opt("old");
const newEngine = opt("new");
const saves = opt("saves") ?? path.resolve(HERE, "../../infinite-simulation-escape-saves");
const ticks = Number(opt("ticks") ?? 400);
if (!oldEngine || !newEngine || !Number.isInteger(ticks) || ticks < 1) {
  process.stderr.write("usage: node tools/bignum-golden.mjs --old <engine> --new <engine> [--saves <dir>] [--ticks N]\n");
  process.exit(2);
}

const CASES = [
  { label: "early (01-escape)", save: "01-escape.txt" },
  { label: "first infinity (sim-01)", save: "sim-01-first-infinity.txt" },
  { label: "break (02-break)", save: "02-break.txt" },
  { label: "post-break wall (sim-05)", save: "sim-05-postbreak-wall.txt" },
  { label: "last (03-last)", save: "03-last.txt" },
  { label: "Armageddon unlocked (04)", save: "04-armageddon-unlocked.txt" },
  { label: "pre-Armageddon complete (05)", save: "05-pre-armageddon-complete.txt" },
  { label: "lane atlas (reality)", query: "?review=atlas" },
  { label: "lane pre-armageddon", query: "?review=atlas&phase=pre-armageddon" },
  { label: "lane collapse (Pelle)", query: "?review=atlas&phase=collapse" },
  { label: "game end (sim-jump, e9e15)", save: "sim-jump-game-end.txt" },
];

function run(engine, c, seed) {
  const childArgs = [fileURLToPath(import.meta.url), "--child", "--ticks", String(ticks)];
  if (c.save) childArgs.push("--save", path.join(saves, c.save));
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, childArgs, {
      env: { ...process.env, SIM_ENGINE: engine, SIM_SEED: String(seed), SIM_QUERY: c.query ?? "" },
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", d => { stdout += d; });
    child.stderr.on("data", d => { stderr += d; });
    child.on("error", reject);
    child.on("close", () => {
      const line = stdout.split("\n").find(l => l.startsWith("GOLDEN "));
      if (!line) reject(new Error(`${c.label}: no result from ${engine}\n${stderr.slice(-2000)}`));
      else resolve(JSON.parse(line.slice(7)));
    });
  });
}

// Relative difference of two {m, e} values (log space, so huge exponents compare without overflow).
function relDiff(a, b) {
  if (a.m === b.m && a.e === b.e) return 0;
  if (a.m === 0 || b.m === 0) return Infinity;
  if (Math.sign(a.m) !== Math.sign(b.m)) return Infinity;
  const d = (a.e - b.e) + Math.log10(Math.abs(a.m)) - Math.log10(Math.abs(b.m));
  return Math.abs(Math.expm1(d * Math.LN10));
}

function compare(a, b, where, problems) {
  if (a && typeof a === "object" && "m" in a && "e" in a) {
    const r = relDiff(a, b);
    if (!(r <= 1e-9)) problems.push(`${where}: old ${a.m}e${a.e} new ${b.m}e${b.e} (rel ${r})`);
    return r;
  }
  if (Array.isArray(a)) return Math.max(0, ...a.map((x, i) => compare(x, b[i], `${where}[${i}]`, problems)));
  if (a && typeof a === "object") {
    return Math.max(0, ...Object.keys(a).map(k => compare(a[k], b?.[k], `${where}.${k}`, problems)));
  }
  if (a !== b) problems.push(`${where}: old ${a} new ${b}`);
  return a === b ? 0 : Infinity;
}

let failed = false;
const rows = [];
for (const [index, c] of CASES.entries()) {
  if (c.save && !fs.existsSync(path.join(saves, c.save))) {
    rows.push([c.label, "-", "-", "save missing"]);
    continue;
  }
  const seed = 1000 + index;
  // Both engines at once (two processes).
  const [oldRun, newRun] = await Promise.all([run(oldEngine, c, seed), run(newEngine, c, seed)]);
  const problems = [];
  let worst = 0;
  oldRun.forEach((cp, i) => {
    worst = Math.max(worst, compare(cp.values, newRun[i]?.values, `tick ${cp.tick}`, problems));
  });
  const am = newRun.at(-1).values.antimatter;
  rows.push([c.label, `${am.m.toFixed(3)}e${am.e}`, worst === 0 ? "0 (identical)" : worst.toExponential(2),
    problems.length ? `FAIL (${problems.length})` : "PASS"]);
  if (problems.length) {
    failed = true;
    process.stderr.write(`${c.label}:\n  ${problems.slice(0, 10).join("\n  ")}\n`);
  }
}
process.stdout.write(`ticks per case: ${ticks} x 50 ms, checkpoints at 0, 1/4, 1/2, end; ${rows.length} cases\n`);
process.stdout.write("| case | antimatter at end (new) | worst rel. diff | result |\n|---|---|---|---|\n");
for (const r of rows) process.stdout.write(`| ${r.join(" | ")} |\n`);
process.exit(failed ? 1 : 0);
