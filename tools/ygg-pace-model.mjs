// Yggdrasil pace model (node, no browser, no engine ticks): days per panel at the current design numbers.
//
//   node tools/ygg-pace-model.mjs [--circuit on|off|both] [--json]
//
// It runs the real core formulas (engine/src/own-game/ygg/core.mjs) on a stub of the engine state and plays loops:
// - Every loop starts at the doomed end (the empty-doom loop cannot be measured; the antimatter exponent of a loop is
//   the softcap start: e9e15 raised by the antimatter exponent power owned, the value the headless panel-state runs
//   reach within x2, tools/ygg-past-end-loops.mjs --panel-states). EX / BP records scale with it from the doom-end
//   records (e3.16e13 / e8.83e10) and the EX / BP exponent effects.
// - Loop length (real): the design loop length of the newest open panel (Cinis 24 h, Germen 12 h, Radix 6 h, Ramus 2 h,
//   Arbor Mundi 1 h; design doc section 4), divided by sqrt(game speed gained since that panel opened), at least 1 s.
//   While Ramus is the newest panel the player tightens each loop to 3% under the stage's best time, down to the
//   stage's loop-time floor (record chasing).
// - Without the root circuit the player resets when back online (+4 h per loop on average) and buys at the reset.
//   With the circuit (from world milestone 3) the loop resets itself at the best YG/min (no idle time), rift
//   switching and auto Armageddon make the loop 20% shorter.
// - Spending is continuous (owner, 2026-12-21: resources are earned continuously, as in AD, with a holding cap on CN
//   only): while online the player buys every affordable upgrade every STEP_SECONDS of the loop (at most MAX_STEPS
//   steps a loop), so the CN holding cap binds only when nothing is affordable. Away time (no circuit) is one step.
// - AT (아르보르 정리): bought with what is left after the upgrades, one at a time while its price is at most
//   AT_SHARE of the resource held (small change; research effects are not modelled, AT is a spending sink here).
// - Purchases: every affordable upgrade, single upgrades first, then cheapest first (all panels), panels open as soon as they can, Radix burial
//   10% EX + 10% BP and RM pour on (RM held e1100), Ramus stage raised when it can be. A panel challenge or trial
//   tier is done in one loop once the loop's exponent reaches its goal (restrictions not modelled). Research and
//   circuit memory are not modelled.
// Days per panel = from the panel opening to the next panel opening (Arbor Mundi: to the 25th trial tier, the second
// ending). Targets: tools/ygg-panel-states.mjs PANEL_DAY_TARGETS.
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const load = file => import(pathToFileURL(path.join(root, file)).href);
const SRC = pathToFileURL(path.join(root, "engine/src") + "/").href;
// --knob NAME.key=factor or NAME=factor: multiplies one number of engine/src/own-game/ygg/data.mjs as it loads
// (NAME = an exported Object.freeze table or an exported number). Used by --sensitivity.
// --knobs "A.b=f,C=g": several at once (the re-tune search).
const knobArgs = (() => {
  const list = [];
  process.argv.forEach((arg, i) => {
    if (arg === "--knob" || arg === "--knobs") list.push(...process.argv[i + 1].split(",").filter(Boolean));
  });
  return list.map(item => {
    const [name, factor] = item.split("=");
    return { name, factor: Number(factor) };
  });
})();
let knobArg = null;
function applyKnob(source) {
  const [table, key] = knobArg.name.split(".");
  const num = "(-?\\d+(?:\\.\\d+)?(?:e[-+]?\\d+)?)";
  const scale = value => String(Number(value) * knobArg.factor);
  if (!key) {
    const re = new RegExp(`(export const ${table} = )${num};`);
    if (!re.test(source)) throw new Error(`knob ${knobArg.name} not found`);
    return source.replace(re, (_, head, value) => `${head}${scale(value)};`);
  }
  const start = source.indexOf(`export const ${table} = Object.freeze({`);
  const end = start < 0 ? -1 : source.indexOf("});", start);
  if (end < 0) throw new Error(`knob ${knobArg.name} not found`);
  const body = source.slice(start, end);
  const re = new RegExp(`((?:^|[{,\\s])"?${key.replace(/[-]/g, "\\-")}"?: )${num}`);
  if (!re.test(body)) throw new Error(`knob ${knobArg.name} not found`);
  return source.slice(0, start) + body.replace(re, (_, head, value) => `${head}${scale(value)}`) + source.slice(end);
}
registerHooks({
  load(url, ctx, next) {
    const result = next(url, ctx);
    if (!knobArgs.length || !url.endsWith("/own-game/ygg/data.mjs")) return result;
    let source = String(result.source);
    for (const knob of knobArgs) {
      knobArg = knob;
      source = applyKnob(source);
    }
    return { ...result, source };
  },
  resolve(spec, ctx, next) {
    if (spec === "@/continuation") {
      const stub = "export const isYggdrasilReview = false; export const isOwnerDevice = false;";
      return { url: `data:text/javascript,${encodeURIComponent(stub)}`, shortCircuit: true };
    }
    return next(spec.startsWith("@/") ? new URL(spec.slice(2), SRC).href : spec, ctx);
  },
});
const { default: Decimal } = await load("engine/node_modules/break_infinity.js/dist/break_infinity.esm.js");
globalThis.Decimal = Decimal;
const { yggCoreDefaults } = await load("engine/src/own-game/ygg/core-state.mjs");
const { yggResearchDefaults, AT_RESOURCES } = await load("engine/src/own-game/ygg/research-state.mjs");
const research = await load("engine/src/own-game/ygg/research.mjs");
const effects = await load("engine/src/own-game/ygg/effects.mjs");
const core = await load("engine/src/own-game/ygg/core.mjs");
const gens = await load("engine/src/own-game/ygg/generators.mjs");
const data = await load("engine/src/own-game/ygg/data.mjs");
const { PANEL_ORDER, PANEL_DAY_TARGETS, MODEL_LAYOUT_RATIO } = await load("tools/ygg-panel-states.mjs");
const placement = await load("engine/src/own-game/ygg/placement-data.mjs");
// With the circuit the player keeps a normal-mode layout at 60% of the placement cap (circuit-placement-design.md
// 2.5): its exponent-equivalent share is added to the antimatter exponent at the newest panel's progress.
let layoutOn = false;
effects.registerYggEffect("circuit-layout-model", name => {
  if (!layoutOn || name !== "antimatterExponent") return undefined;
  const s = globalThis.player.yggdrasil;
  const stage = PANEL_ORDER.filter(id => s.panels[id].open).at(-1) ?? "cinis";
  const goals = core.SECTION[stage].goals.length;
  const progress = core.SECTION[stage].goals.filter((_, i) => core.milestoneReached(stage, i + 1, s)).length / goals;
  return { log: MODEL_LAYOUT_RATIO * placement.stageValues(stage, progress).cap };
});

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const HOUR = 3600;
// --trace N: every N-th loop after Arbor Mundi opens (circuit on), one line on stderr.
const trace = Number(opt("trace", 0)) || 0;
// Design loop lengths per stage (design doc section 4): the loop of the newest open panel.
const LOOP_HOURS = { cinis: 24, germen: 12, radix: 6, ramus: 2, arbor: 1 };
const DAY = 86400;
const STEP_SECONDS = Number(opt("step", 120));
const MAX_STEPS = 720;
const AT_SHARE = 0.1;
// Generators (Cinis, Germen, Radix chains): the player buys max all every step, except while the panel's cheapest
// upgrade it can still buy (and, for CN, hold under the cap) is within SAVE_SECONDS of income: then it saves for it.
const SAVE_SECONDS = Number(opt("save-seconds", 600));
// Model clock (seconds) and the first purchase time of every upgrade (for the per-purchase table).
let clock = 0;
const firstBuy = {};
const pow10 = x => Decimal.pow10(x);
globalThis.PelleUpgrade = { singles: [] };

function freshPlayer() {
  const ygg = { ...yggCoreDefaults(), ...yggResearchDefaults() };
  ygg.unlocked = true;
  return {
    yggdrasil: ygg,
    reality: { realityMachines: pow10(1100) },
    celestials: { pelle: {
      doomed: true, remnants: 0, realityShards: new Decimal(0), upgrades: new Set(), rebuyables: {},
      rifts: {}, progressBits: 0, galaxyGenerator: { unlocked: false, spentGalaxies: 0, generatedGalaxies: 0, phase: 0 },
      records: { totalAntimatter: pow10(9e15), totalInfinityPoints: pow10(3.16e13), totalEternityPoints: pow10(8.83e10) },
    } },
  };
}

const exponentPower = () => 10 ** effects.yggEffectLog("antimatterExponent");
const loopX = () => data.ENDING_EXPONENT * exponentPower();
function setRecords(x) {
  const records = globalThis.player.celestials.pelle.records;
  records.totalAntimatter = pow10(x);
  records.totalInfinityPoints = pow10(3.16e13 * (x / 9e15) * 10 ** effects.yggEffectLog("ipExponent"));
  records.totalEternityPoints = pow10(8.83e10 * (x / 9e15) * 10 ** effects.yggEffectLog("epExponent"));
}
function buyAll(s) {
  for (const id of PANEL_ORDER) core.openPanel(id, s);
  if (core.isPanelOpen("radix", s)) {
    core.setBurial("EX", 10, s);
    core.setBurial("BP", 10, s);
  }
  for (let guard = 0; guard < 5000; guard++) {
    let best = null;
    for (const id of Object.keys(core.UPGRADES)) {
      if (!core.canBuyUpgrade(id, s)) continue;
      // Single upgrades first (unlocks such as the Ramus stage), then repeatables, cheapest first.
      const cost = core.upgradeCostLog(id) + (core.UPGRADES[id].row.repeating ? 1e6 : 0);
      if (!best || cost < best.cost) best = { id, cost };
    }
    if (!best) break;
    core.buyUpgrade(best.id, s);
    if (!(best.id in firstBuy)) firstBuy[best.id] = clock;
  }
  while (core.canRaiseStage(s)) core.raiseStage(s);
  for (const id of gens.GENERATOR_PANELS) {
    if (!core.isPanelOpen(id, s)) continue;
    const held = core.amountOf(id, s);
    const limit = id === "cinis" ? core.cnCap(s.loops) : null;
    let target = null;
    for (const u of Object.keys(core.UPGRADES)) {
      if (core.UPGRADES[u].section !== id) continue;
      const cap = core.upgradeCap(u);
      if (cap !== null && core.upgradeLevel(u, s) >= cap) continue;
      const cost = core.upgradeCost(u);
      if (limit && cost.gt(limit)) continue;
      if (!target || cost.lt(target)) target = cost;
    }
    if (target && target.lte(held.plus(gens.generatorOutput(id, s).times(SAVE_SECONDS)))) continue;
    gens.buyMaxAllGenerators(id, s);
  }
  for (const code of AT_RESOURCES) {
    for (let guard = 0; guard < 1000; guard++) {
      if (!research.canBuyAt(code)) break;
      const held = core.amountOf(research.AT_PANEL[code], s);
      if (research.atPrice(code).gt(held.times(AT_SHARE))) break;
      research.buyAt(code);
    }
  }
}

// Breakdown of the YG multiplier (log10) by source: each source is taken out and the total read again.
function ygBreakdown(s, x) {
  const total = effects.yggEffectLog("yg");
  const without = (fn) => {
    const saved = JSON.stringify({ main: s.main.upgrades, panels: Object.fromEntries(PANEL_ORDER.map(id => [id, s.panels[id].upgrades])) });
    fn();
    const value = effects.yggEffectLog("yg");
    const back = JSON.parse(saved);
    s.main.upgrades = back.main;
    for (const id of PANEL_ORDER) s.panels[id].upgrades = back.panels[id];
    return total - value;
  };
  const drop = (section, ids) => () => {
    const book = section === "world" ? s.main.upgrades : s.panels[section].upgrades;
    const copy = { ...book };
    for (const id of ids) delete copy[id];
    if (section === "world") s.main.upgrades = copy; else s.panels[section].upgrades = copy;
  };
  const parts = {
    base: Math.log10(data.YG_BASE) * Math.log10(x / data.ENDING_EXPONENT),
    "world-1 (x1.5/level)": without(drop("world", ["world-1"])),
    "YG 배율 I (cinis-6)": without(drop("cinis", ["cinis-6"])),
    "YG 배율 II (germen-9)": without(drop("germen", ["germen-9"])),
    "YG 배율 III (radix-9)": without(drop("radix", ["radix-9"])),
    "YG 배율 IV (ramus-10)": without(drop("ramus", ["ramus-10"])),
    "YG 배율 V (arbor-4, x1.3/level)": without(drop("arbor", ["arbor-4"])),
    "loop count (world-20)": without(drop("world", ["world-20"])),
    "loop time (world-33)": without(drop("world", ["world-33"])),
    "MD total (world-35)": without(drop("world", ["world-35"])),
  };
  const named = Object.entries(parts).filter(([k]) => k !== "base").reduce((sum, [, v]) => sum + v, 0);
  parts["milestones, challenges, arbor-18"] = total - named;
  parts["burial loss"] = Math.log10(Math.max(1e-9, 1 - core.burialLoss(s)));
  return parts;
}

function run(circuitOn) {
  const trace = [];
  layoutOn = false;
  globalThis.player = freshPlayer();
  const s = globalThis.player.yggdrasil;
  let time = 0;
  const opened = { cinis: 0 };
  const ends = [];
  let loops = 0;
  let lastYg = new Decimal(0);
  const snapshot = (label) => {
    const x = loopX();
    ends.push({ label, day: time / DAY, x, loops, lastYg: lastYg.toNumber(), ygTotal: s.ygTotal.toNumber(),
      ygLog: effects.yggEffectLog("yg"), parts: ygBreakdown(s, x), power: exponentPower(),
      world1: core.upgradeLevel("world-1", s), world2: core.upgradeLevel("world-2", s),
      arbor5: core.upgradeLevel("arbor-5", s), stage: s.panels.ramus.device.stage, mdTotal: s.panels.arbor.total.toString(),
      at: { ...s.research.atBought }, gens: Object.fromEntries(gens.GENERATOR_PANELS.map(id => [id, [...s.gens[id].bought]])),
      totals: Object.fromEntries(PANEL_ORDER.map(id => [id, s.panels[id].total.toExponential(2)])) });
  };
  s.panels.cinis.open = true;
  const buyAndNote = () => {
    const before = PANEL_ORDER.map(id => s.panels[id].open);
    // YGG_TRACE=1: log10 of SAVE_SECONDS of each open chain panel's income per step (one-time price calibration).
    if (process.env.YGG_TRACE) {
      trace.push([clock, ...gens.GENERATOR_PANELS.map(id => (core.isPanelOpen(id, s) ?
        gens.generatorOutput(id, s).times(SAVE_SECONDS).plus(1).log10() : null))]);
    }
    buyAll(s);
    PANEL_ORDER.forEach((id, index) => {
      if (!before[index] && s.panels[id].open) {
        snapshot(`${PANEL_ORDER[index - 1]} end`);
        opened[id] = time;
      }
    });
  };
  let stageId = "";
  let stageSpeed = 1;
  while (loops < 200000 && time < 2000 * DAY) {
    const circuit = circuitOn && core.milestoneReached("world", 3, s);
    layoutOn = circuit;
    const speed = 10 ** effects.yggEffectLog("gameSpeed");
    const stage = PANEL_ORDER.filter(id => s.panels[id].open).at(-1);
    if (stage !== stageId) {
      stageId = stage;
      stageSpeed = speed;
    }
    let length = Math.max(1, LOOP_HOURS[stage] * HOUR / Math.sqrt(Math.max(1, speed / stageSpeed))) * (circuit ? 0.8 : 1);
    // Ramus newest: the player tightens the run by 3% under the stage's best loop time (record chasing, Iudicium shape).
    if (stage === "ramus") {
      const best = s.panels.ramus.device.stageBest[s.panels.ramus.device.stage];
      const floor = data.YGGDRASIL_FORMULAS.stageFloorSeconds(s.panels.ramus.device.stage);
      if (best > 0) length = Math.max(floor, Math.min(length, best / 1000 * 0.97));
    }
    const x = loopX();
    // A startable challenge or trial whose goal the loop reaches: this loop is that run (no YG).
    const run = [...Object.keys(core.CHALLENGES), ...Object.keys(core.TRIALS)]
      .find(id => core.canStartRun(id, s) && x >= core.runGoal(id, s));
    if (run) {
      core.startRun(run, s);
      setRecords(x);
      core.yggTick(1000, 1000, s);
      if (s.active) s.active = "";
      time += length + (circuit ? 0 : 4 * HOUR);
      clock = time;
      loops++;
      buyAndNote();
      continue;
    }
    core.setPouring(core.canPour(s));
    const parts = Math.min(MAX_STEPS, Math.max(1, Math.ceil(length / STEP_SECONDS)));
    for (let i = 0; i < parts; i++) {
      core.yggTick(length * 1000 / parts, length * 1000 / parts, s);
      time += length / parts;
      clock = time;
      buyAndNote();
    }
    if (!circuit) core.yggTick(4 * HOUR * 1000, 4 * HOUR * 1000, s);
    setRecords(x);
    const summary = core.yggReset();
    lastYg = summary.yg;
    loops++;
    time += circuit ? 0 : 4 * HOUR;
    clock = time;
    buyAndNote();
    if (trace && circuitOn && s.panels.arbor.open && loops % trace === 0) {
      process.stderr.write(`trace d${(time / DAY).toFixed(2)} L${loops} x=e${loopX().toExponential(3)} md=${s.panels.arbor.total.toExponential(2)} ` +
        `trials=${core.trialCompletions(s)} a5=${core.upgradeLevel("arbor-5", s)} len=${length.toFixed(0)}s ms=${core.SECTION.arbor.goals.filter((_, i) => core.milestoneReached("arbor", i + 1, s)).length}\n`);
    }
    if (core.trialCompletions(s) >= data.TRIAL_COMPLETIONS) {
      snapshot("second ending");
      break;
    }
  }
  if (!ends.some(e => e.label === "second ending")) {
    // Stuck: say which runs are left and how far the loop is from their goals.
    const left = [...Object.keys(core.CHALLENGES), ...Object.keys(core.TRIALS)].filter(id => core.canStartRun(id, s))
      .map(id => `${id} goal e${core.runGoal(id, s).toExponential(2)}`);
    process.stderr.write(`stuck (circuit ${circuitOn ? "on" : "off"}) at day ${(time / DAY).toFixed(0)}: loop x e${loopX().toExponential(2)}, ` +
      `trials ${core.trialCompletions(s)} / ${data.TRIAL_COMPLETIONS}, left: ${left.join(", ") || "none startable"}\n`);
  }
  const days = PANEL_ORDER.map((id, index) => {
    const start = opened[id];
    const next = index < 4 ? opened[PANEL_ORDER[index + 1]] : ends.find(e => e.label === "second ending") && time;
    return start === undefined || next === undefined || next === false ? null : (next - start) / DAY;
  });
  // First purchase of each upgrade: day after its panel opened, and the share of that panel's time.
  const buys = Object.fromEntries(Object.entries(firstBuy).map(([id, t]) => {
    const panel = core.UPGRADES[id].section;
    const index = PANEL_ORDER.indexOf(panel);
    const start = panel === "world" ? 0 : opened[panel];
    const length = index < 0 ? null : days[index];
    return [id, { day: (t - (start ?? 0)) / DAY, share: length ? (t - start) / DAY / length : null }];
  }));
  for (const key of Object.keys(firstBuy)) delete firstBuy[key];
  return { days, total: time / DAY, loops, ends, buys, ...(process.env.YGG_TRACE ? { trace, opened } : {}) };
}

// --sensitivity: every Arbor Mundi knob x0.98 and x1.02 (circuit on), Arbor days against the base run. The rule
// (owner, 2026-12-21): a 2% change of any single knob moves the Arbor days by 10% at most and no other panel.
export const ARBOR_KNOBS = [
  "YGGDRASIL_CURVE.arbor", "REPEAT_COST_MULT.arbor", "CONVERSION_POWERS.arbor",
  "YGGDRASIL_SHARES.arbor", "EXPONENT_ROWS.arbor-5", "MD_GAIN.base", "MD_GAIN.perFames", "MD_GAIN.offset",
  "MD_GAIN.ygPower", "MD_GROWTH.perHour", "MD_GROWTH.perCompletion", "TRIAL_FIRST_GOAL", "TRIAL_GOAL_INCREASE",
];
// --sensitivity-all (2026-12-21 re-tune rule): every panel knob x0.98 and x1.02; each panel's days may move 5% at most.
const PANEL_KNOBS = [
  ...["YGGDRASIL_CURVE", "REPEAT_COST_MULT", "PRODUCTION_TUNE", "PRICE_SHAPE"]
    .flatMap(table => PANEL_ORDER.map(panel => `${table}.${panel}`)),
  // Generator chains (Cinis, Germen, Radix).
  ...["GEN_RATE", "GEN_BONUS"].flatMap(table => ["cinis", "germen", "radix"].map(panel => `${table}.${panel}`)),
  ...["GEN_BASE_COST", "GEN_COST_MULT"].flatMap(table => ["cinis", "germen", "radix"]
    .flatMap(panel => [1, 2, 3].map(tier => `${table}.${panel}-${tier}`))),
  "GEN_BURIAL_POWER",
];
if (args.includes("--sensitivity-all")) {
  const { execFileSync } = await import("node:child_process");
  const self = new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
  const runWith = knob => JSON.parse(execFileSync(process.execPath, [self, "--circuit", "on", "--json",
    ...(knob ? ["--knob", knob] : [])], { encoding: "utf8", maxBuffer: 1 << 27 }).trim().split("\n").at(-1)).with;
  const base = runWith(null);
  process.stdout.write(`base days ${base.days.map(d => d?.toFixed(2)).join(" / ")}\n| knob | worst panel change x0.98 | x1.02 |\n|---|---|---|\n`);
  let worst = 0;
  for (const knob of [...PANEL_KNOBS, ...ARBOR_KNOBS.filter(k => !PANEL_KNOBS.includes(k))]) {
    const cells = [0.98, 1.02].map(f => {
      const r = runWith(`${knob}=${f}`);
      return Math.max(...r.days.map((d, i) => (d === null ? Infinity : Math.abs(d / base.days[i] - 1))));
    });
    worst = Math.max(worst, ...cells);
    process.stdout.write(`| ${knob} | ${(100 * cells[0]).toFixed(1)}% | ${(100 * cells[1]).toFixed(1)}% |\n`);
  }
  process.stdout.write(`worst ${(100 * worst).toFixed(1)}% (rule: 5% or less)\n`);
  process.exit(worst <= 0.05 ? 0 : 1);
}
if (args.includes("--sensitivity")) {
  const { execFileSync } = await import("node:child_process");
  const self = new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
  const runWith = knob => JSON.parse(execFileSync(process.execPath, [self, "--circuit", "on", "--json",
    ...(knob ? ["--knob", knob] : [])], { encoding: "utf8", maxBuffer: 1 << 26 }).trim().split("\n").at(-1)).with;
  const base = runWith(null);
  const arbor = r => r.days[4];
  process.stdout.write(`base Arbor ${arbor(base)?.toFixed(2)} d\n| knob | x0.98 | x1.02 | spread | other panels |\n|---|---|---|---|---|\n`);
  let worst = 0;
  for (const knob of ARBOR_KNOBS) {
    const cells = [0.98, 1.02].map(f => runWith(`${knob}=${f}`));
    const rel = cells.map(r => (arbor(r) === null ? Infinity : arbor(r) / arbor(base) - 1));
    const spread = Math.max(...rel.map(Math.abs));
    const others = cells.every(r => r.days.slice(0, 4).every((d, i) => Math.abs(d - base.days[i]) < 1e-9));
    worst = Math.max(worst, spread);
    process.stdout.write(`| ${knob} | ${(100 * rel[0]).toFixed(1)}% | ${(100 * rel[1]).toFixed(1)}% | ${(100 * spread).toFixed(1)}% | ${others ? "same" : "CHANGED"} |\n`);
  }
  process.stdout.write(`worst spread ${(100 * worst).toFixed(1)}% (rule: 10% or less)\n`);
  process.exit(worst <= 0.1 ? 0 : 1);
}
const mode = opt("circuit", "both");
const results = {};
for (const on of mode === "both" ? [true, false] : [mode === "on"]) results[on ? "with" : "without"] = run(on);
if (args.includes("--json")) {
  process.stdout.write(`${JSON.stringify(results)}\n`);
  process.exit(0);
}
const fmt = d => (d === null || d === undefined ? (d === undefined ? "-" : "not reached") : d.toFixed(1));
process.stdout.write("| panel | target (with circuit) | with circuit | ratio | without circuit |\n|---|---|---|---|---|\n");
PANEL_ORDER.forEach((id, i) => {
  const w = results.with?.days[i];
  const wo = results.without?.days[i];
  process.stdout.write(`| ${id} | ${PANEL_DAY_TARGETS[i]} d | ${fmt(w)} | ${w ? (w / PANEL_DAY_TARGETS[i]).toFixed(2) : "-"} | ${fmt(wo)} |\n`);
});
for (const [k, r] of Object.entries(results)) process.stdout.write(`total ${k} circuit: ${r.total.toFixed(1)} d, ${r.loops} loops\n`);
const w = results.with ?? results.without;
process.stdout.write("\n| point | day | loops | x of a loop | exponent power | YG last loop | YG total | YG multiplier | world-1 / world-2 / arbor-5 levels | branch stage |\n|---|---|---|---|---|---|---|---|---|---|\n");
for (const e of w.ends) {
  process.stdout.write(`| ${e.label} | ${e.day.toFixed(1)} | ${e.loops} | ${e.x.toExponential(2)} | x${e.power.toPrecision(3)} | ` +
    `${e.lastYg.toPrecision(3)} | ${e.ygTotal.toPrecision(3)} | x${(10 ** e.ygLog).toPrecision(3)} | ${e.world1} / ${e.world2} / ${e.arbor5} | ${e.stage} / ${data.RAMUS_STAGE.max} |\n`);
}
process.stdout.write("\n| panel end | AT bought (CN / GM / RX / RU / MD) |\n|---|---|\n");
for (const e of w.ends) process.stdout.write(`| ${e.label} | ${AT_RESOURCES.map(c => e.at[c]).join(" / ")} |\n`);
if (args.includes("--buys")) {
  process.stdout.write("\n| upgrade | name | designed share | measured share | day in panel |\n|---|---|---|---|---|\n");
  for (const id of PANEL_ORDER.flatMap(p => core.SECTION[p].upgrades.map(u => u.id))) {
    const b = w.buys[id];
    const row = core.UPGRADES[id].row;
    process.stdout.write(`| ${id} | ${row.name} | ${row.position ?? "-"} | ${b?.share == null ? "-" : b.share.toFixed(2)} | ${b ? b.day.toFixed(2) : "never"} |\n`);
  }
}
process.stdout.write("\nYG multiplier by source (log10; base = 5^log10(x / 9e15)):\n");
for (const e of w.ends) {
  const parts = Object.entries(e.parts).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(", ");
  process.stdout.write(`- ${e.label}: ${parts}\n`);
}
