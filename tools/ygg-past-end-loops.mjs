// Yggdrasil loops past e9e15 in the review lane (headless, ?review=yggdrasil).
//
//   node tools/ygg-past-end-loops.mjs --save <sim-jump-game-end.txt> [--loops 4] [--minutes 20] [--levels 0,8,16,24,32,47]
//       [--levels-minutes 5] [--tick 50] [--fresh-minutes 0]
//
// The save is a doomed run at its end (antimatter e9e15, rifts and galaxy generator running). Each loop starts from
// that Armageddon state with the Yggdrasil state carried over (a labelled state edit: a fresh doomed run takes far
// longer than a test can tick), plays --minutes of game time in --tick ms steps with max-all every second, then does
// a real Yggdrasil reset (yggReset: YG, records, Armageddon progress cleared) and buys every Yggdrasil upgrade it can
// afford, cheapest first. Then, for each antimatter-exponent level of world-2 (labelled level edit), one more run
// from the same state shows where the antimatter exponent lands (Cinis ends at e1e17).
//
// Checked on every run: the antimatter exponent keeps moving every game minute (no stall at e9e15 or e1.45e16), the
// YG formula (x5 per x10 of the exponent), and that IP, EP, remnants, reality shards and the galaxy generator stay
// finite past e9e15 (no Infinity or NaN). Exit 1 on a failed check.
//
// --fresh-minutes N: after the loops, N game minutes of a fresh doomed start (right after the last reset, nothing
// injected) with a simple player (max-all, boosts, galaxies, crunch / eternity / Armageddon when they double IP / EP / remnants, every affordable
// Armageddon upgrade, two rifts filling), to show how far a real loop gets from zero in that time.
import fs from "node:fs";

process.env.SIM_QUERY = process.env.SIM_QUERY || "?review=yggdrasil";
const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const { boot, tick, wallNow } = await import("./headless/engine.mjs");
const core = await import("@/own-game/ygg/core.mjs");
const effects = await import("@/own-game/ygg/effects.mjs");
const data = await import("@/own-game/ygg/data.mjs");
const { applyPanelComplete, layoutModelLog, PANEL_TARGETS } = await import("./ygg-panel-states.mjs");
const placement = await import("@/own-game/ygg/placement-data.mjs");

const saveText = fs.readFileSync(opt("save"), "utf8").trim();
const loops = Number(opt("loops", 4));
const minutes = Number(opt("minutes", 20));
const levelMinutes = Number(opt("levels-minutes", 5));
const levels = opt("levels", "0,8,16,24,32,47").split(",").map(Number);
const step = Number(opt("tick", 50));
const freshMinutes = Number(opt("fresh-minutes", 0));

let failed = false;
const check = (ok, what) => {
  if (!ok) {
    failed = true;
    process.stdout.write(`FAIL ${what}\n`);
  }
  return ok;
};
const lg = d => new Decimal(d).plus(1).log10();
const finiteDecimal = d => {
  const v = Decimal.fromValue_noAlloc(d);
  return Number.isFinite(v.mantissa) && Number.isFinite(v.exponent);
};
const fmtYg = d => (d.lt(1e6) ? d.toNumber().toLocaleString("en-US") : d.toExponential(3));

// The doomed end state, without the Yggdrasil part (the carried Yggdrasil state goes in at every loop start).
const doomed = GameSaveSerializer.deserialize(saveText);
delete doomed.yggdrasil;
delete doomed.yggdrasilUnlocked;
function startLoop(ygg) {
  const obj = { ...doomed, yggdrasil: ygg ?? { unlocked: true }, isGameEnd: false };
  boot(GameSaveSerializer.serialize(obj));
  player.yggdrasil.unlocked = true;
  player.isGameEnd = false;
  GameEnd.additionalEnd = 0;
  // No page: UI events are never flushed here, so they are not queued (the queue would grow every tick).
  GameUI.dispatch = () => {};
}

// One run of game time: x every game minute; stall = x did not move within a minute.
function play(label, mins) {
  const perMinute = Math.round(60000 / step);
  const marks = [lg(player.celestials.pelle.records.totalAntimatter)];
  const t0 = wallNow();
  let stalls = 0;
  for (let m = 1; m <= mins; m++) {
    for (let i = 0; i < perMinute; i++) {
      tick(step);
      if (i % Math.max(1, Math.round(1000 / step)) === 0) maxAll();
    }
    const x = lg(player.celestials.pelle.records.totalAntimatter);
    if (!(x > marks.at(-1))) stalls++;
    marks.push(x);
  }
  const values = {
    IP: Currency.infinityPoints.value, EP: Currency.eternityPoints.value, "IP gain": gainedInfinityPoints(),
    "EP gain": gainedEternityPoints(), remnants: Pelle.cel.remnants, "remnant gain": Pelle.remnantsGain,
    "reality shards": Currency.realityShards.value, "shard gain/s": Pelle.realityShardGainPerSecond,
    "generator gain/s": GalaxyGenerator.gainPerSecond, galaxies: GalaxyGenerator.galaxies,
  };
  const bad = Object.entries(values).filter(([, v]) => (typeof v === "number" ? !Number.isFinite(v) : !finiteDecimal(v)));
  check(bad.length === 0, `${label}: not finite past e9e15: ${bad.map(([k, v]) => `${k}=${v}`).join(", ")}`);
  check(stalls === 0, `${label}: the antimatter exponent stood still in ${stalls} game minute(s)`);
  return { marks, stalls, wallS: (wallNow() - t0) / 1000, values };
}

// --panel-states: panel-complete states k = 0..5 (tools/ygg-panel-states.mjs), each from the doomed end state for
// --state-minutes (default 2) of game time; the reached exponent must stay within x10 of each panel's end target.
if (args.includes("--panel-states")) {
  const mins = Number(opt("state-minutes", 2));
  const rows = [];
  // The 60% layout the pacing assumes (the states have an empty board).
  let layoutLog = 0;
  effects.registerYggEffect("circuit-layout-model", name => (name === "antimatterExponent" && layoutLog ? { log: layoutLog } : undefined));
  for (let k = 0; k <= 5; k++) {
    startLoop();
    applyPanelComplete(k, player.yggdrasil, core, data);
    layoutLog = layoutModelLog(k, placement);
    const run = play(`panel state ${k}`, mins);
    const x = run.marks.at(-1);
    const row = { k, x, target: PANEL_TARGETS[k], ratio: x / PANEL_TARGETS[k],
      exponentLog: effects.yggEffectLog("antimatterExponent"), speedLog: effects.yggEffectLog("gameSpeed"),
      galaxyGenLog: effects.yggEffectLog("galaxyGen"), tickLog: Tickspeed.perSecond.log10(),
      multLog: AntimatterDimension(1).multiplier.log10(), revived: (player.yggdrasil.extras?.revived ?? []).length };
    rows.push(row);
    check(row.ratio <= 10 && row.ratio >= 0.1, `panel state ${k}: exponent ${x.toExponential(3)} not within x10 of ${row.target.toExponential(0)}`);
    process.stdout.write(`PANELSTATE ${JSON.stringify(row)}\n`);
  }
  process.stdout.write(`\n| panels complete | x after ${mins} game min | target | ratio | exponent power | game speed | galaxy gen | revived |\n|---|---|---|---|---|---|---|---|\n`);
  for (const r of rows) {
    process.stdout.write(`| ${r.k} | ${r.x.toExponential(3)} | ${r.target.toExponential(0)} | ${r.ratio.toFixed(2)} | ` +
      `x${(10 ** r.exponentLog).toPrecision(3)} | x${(10 ** r.speedLog).toPrecision(3)} | x${(10 ** r.galaxyGenLog).toPrecision(3)} | ${r.revived} |\n`);
  }
  process.stdout.write(failed ? "\nFAILED\n" : "\nall checks passed\n");
  process.exit(failed ? 1 : 0);
}

// YG formula: x5 per x10 of the exponent (no multipliers: compare the formula's own log against the exponent).
{
  startLoop();
  const s = player.yggdrasil;
  const base = core.ygGainLog({ x: 9e15 }, s);
  const rows = [9e15, 9e16, 9e17].map(x => core.ygGainLog({ x }, s) - base);
  check(Math.abs(rows[1] - Math.log10(5)) < 1e-9 && Math.abs(rows[2] - 2 * Math.log10(5)) < 1e-9,
    `YG formula: x5 per x10 of the exponent (log steps ${rows.map(r => r.toFixed(6)).join(", ")})`);
  process.stdout.write(`YG formula: e9e15 -> x1, e9e16 -> x${(10 ** rows[1]).toFixed(3)}, e9e17 -> x${(10 ** rows[2]).toFixed(3)}\n`);
}

// Real loops.
process.stdout.write(`\nloops: ${minutes} game min each, ${step} ms ticks, max-all every second\n`);
process.stdout.write("| loop | x at start | x at end | x per game min (last) | YG gain | YG total | world-2 level | game time | wall | stalls |\n");
process.stdout.write("|---|---|---|---|---|---|---|---|---|---|\n");
let ygg;
for (let n = 1; n <= loops; n++) {
  startLoop(ygg);
  const run = play(`loop ${n}`, minutes);
  const s = player.yggdrasil;
  const gain = core.ygGain();
  const summary = core.yggReset();
  check(summary.yg.eq(gain) && summary.yg.gte(1), `loop ${n}: reset gave ${summary.yg} YG (gain shown ${gain})`);
  if (run.marks.at(-1) > 9e15) check(summary.yg.gte(1), `loop ${n}: YG past e9e15`);
  // Spend: every affordable Yggdrasil upgrade, cheapest first (bounded).
  for (let guard = 0; guard < 500; guard++) {
    const ids = Object.keys(core.UPGRADES).filter(id => core.canBuyUpgrade(id, s));
    if (!ids.length) break;
    ids.sort((a, b) => core.upgradeCostLog(a) - core.upgradeCostLog(b));
    core.buyUpgrade(ids[0], s);
  }
  const last = run.marks.at(-1) - run.marks.at(-2);
  process.stdout.write(`| ${n} | ${run.marks[0].toExponential(4)} | ${run.marks.at(-1).toExponential(4)} | ` +
    `${last.toExponential(2)} | ${fmtYg(summary.yg)} | ${fmtYg(s.ygTotal)} | ${core.upgradeLevel("world-2", s)} | ` +
    `${minutes} min | ${run.wallS.toFixed(1)} s | ${run.stalls} |\n`);
  ygg = JSON.parse(JSON.stringify(s, (k, v) => v));
}

// Antimatter-exponent levels (world-2, x1.03 per level), from the same doomed end state.
process.stdout.write(`\nantimatter exponent (world-2 level, labelled edit), ${levelMinutes} game min from the end state\n`);
process.stdout.write("| world-2 level | exponent power | x at end | YG gain at end | Cinis target e1e17 | stalls |\n|---|---|---|---|---|---|\n");
let previous = 0;
for (const level of levels) {
  startLoop(ygg);
  player.yggdrasil.main.upgrades = { ...player.yggdrasil.main.upgrades, "world-2": level };
  const run = play(`world-2 level ${level}`, levelMinutes);
  const x = run.marks.at(-1);
  // A power on the antimatter exponent must move it in visible steps (not lost below the double step past e9e15).
  check(x > previous * 1.01, `world-2 level ${level}: exponent ${x} not above the previous level's ${previous}`);
  previous = x;
  process.stdout.write(`| ${level} | x${(10 ** core.coreEffectLog("antimatterExponent")).toFixed(3)} | ${x.toExponential(4)} | ` +
    `${fmtYg(core.ygGain())} | ${(100 * Math.log10(x / 9e15) / Math.log10(1e17 / 9e15)).toFixed(1)}% | ${run.stalls} |\n`);
}
// A fresh doomed start (after a real reset) played by a simple player.
if (freshMinutes > 0) {
  startLoop(ygg);
  core.yggReset({ gains: false });
  const perSecond = Math.max(1, Math.round(1000 / step));
  const lines = [];
  const t0 = wallNow();
  for (let sec = 1; sec <= freshMinutes * 60; sec++) {
    for (let i = 0; i < perSecond; i++) tick(step);
    maxAll();
    requestDimensionBoost(true);
    manualRequestGalaxyReset(true);
    // Crunch and eternity when they at least double IP / EP (a crunch every second would cap the run's antimatter).
    if (Player.canCrunch && gainedInfinityPoints().gte(Currency.infinityPoints.value.max(1))) bigCrunchResetRequest(true);
    if (Player.canEternity && gainedEternityPoints().gte(Currency.eternityPoints.value.max(1))) eternity(false, true);
    for (const upgrade of [...PelleUpgrade.singles, ...PelleUpgrade.rebuyables]) upgrade.purchase();
    for (const rift of PelleRifts.all) {
      if (!rift.isActive && !rift.isMaxed && PelleRifts.all.filter(r => r.isActive).length < 2) rift.toggle();
    }
    if (sec % 60 === 0) {
      // Armageddon only when it at least doubles the remnants (an Armageddon restarts the antimatter of the run).
      if (Pelle.canArmageddon && Pelle.remnantsGain >= Math.max(1, Pelle.cel.remnants)) Pelle.armageddon(true);
      if (sec % 600 === 0 || sec === freshMinutes * 60) {
        lines.push(`| ${sec / 60} | ${lg(player.celestials.pelle.records.totalAntimatter).toExponential(3)} | ` +
          `${Pelle.cel.remnants.toFixed(0)} | ${lg(Currency.infinityPoints.value).toExponential(2)} | ${core.ygGain()} |`);
      }
    }
  }
  process.stdout.write(`\nfresh doomed start after a reset (simple player, ${((wallNow() - t0) / 1000).toFixed(1)} s wall)\n`);
  process.stdout.write("| game min | x (Armageddon record) | remnants | log10 IP | YG gain now |\n|---|---|---|---|---|\n");
  process.stdout.write(`${lines.join("\n")}\n`);
}
process.stdout.write(failed ? "\nFAILED\n" : "\nall checks passed\n");
process.exit(failed ? 1 : 0);
