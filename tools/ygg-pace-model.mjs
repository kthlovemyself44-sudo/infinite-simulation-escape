// Yggdrasil pace model (node, no browser, no engine ticks): days per panel at the current design numbers.
//
//   node tools/ygg-pace-model.mjs [--circuit on|off|both] [--player reference|active|casual] [--json]
//     [--from state.json] [--states DIR] [--max-days N] [--trace N] [--knob NAME.key=factor] [--buys]
//
// It runs the real core formulas (engine/src/own-game/ygg/core.mjs) on a stub of the engine state and plays loops:
// - Players: reference = 16 h a day online, one action every 5 s; active = the same hours, one action a second;
//   casual = 15 minutes every 2 hours. Offline the chains run at the offline efficiency and no loop ends.
// - Loop length: measured in the headless engine with a scripted player (tools/ygg-loop-times.json, 2026-12-22):
//   online seconds from one reset to the next, by the Armageddon parts the loop keeps (KEEP_ORDER) and the exponent
//   power owned. Measure again when the Armageddon part or the start upgrades change. Before that date the lengths were
//   assumed (24 h, 12 h, ...), and the real game was up to ten times faster than the model.
// - The exponent of a loop is the softcap start (e9e15 raised by the exponent power owned) times the measured factor.
//   EX / BP records scale with it from the doom-end records (e3.16e13 / e8.83e10) and the EX / BP exponent effects.
// - In Radix the player explodes and great-explodes once before each reset, or there is no record to bury.
// - Spending is continuous (owner, 2026-12-21): while online the player buys every affordable upgrade every
//   STEP_SECONDS of the loop (at most MAX_STEPS steps a loop), one-time upgrades first, then the cheapest.
// - AT (아르보르 정리): bought with what is left after the upgrades, one at a time while its price is at most
//   AT_SHARE of the resource held; world-32 gives its AT per loop. Research: every node as soon as it can be bought,
//   a fork takes its first branch (without the nodes Ramus came out about 8x too long).
// - Panels open as soon as they can, Radix burial 10% EX + 10% BP, RM pour on (RM held e1100), a Ramus stage is raised
//   when it can be. A panel challenge or trial tier is done in one loop once the loop's exponent reaches its goal
//   (restrictions not modelled).
// - Circuit on = its placement at 60% of the cap. Circuit memory and extra achievements are not modelled.
// Output: days per panel = from the panel opening to the next one opening (Arbor Mundi: to the 25th trial tier, the
// second ending), and the longest waits without an upgrade level or milestone. Targets: tools/ygg-panel-states.mjs
// PANEL_DAY_TARGETS. The model is not proof: check a change against engine runs from the same saved states.
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";
import { readFileSync, writeFileSync } from "node:fs";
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
const { yggCoreDefaults, normalizeYggCore } = await load("engine/src/own-game/ygg/core-state.mjs");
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
// Measured loop times (see the header): tiers by KEEP_ORDER, points [exponent power, online seconds, exponent factor].
const LOOP_TIMES = JSON.parse(readFileSync(path.join(root, "tools/ygg-loop-times.json"), "utf8"));
const PLAYER = opt("player", "reference");
// Online part of the day: the reference and active player 16 h, the casual one 15 minutes every 2 hours.
const ONLINE = PLAYER === "casual" ? { on: 900, period: 7200 } : { on: 16 * 3600, period: 86400 };
const ACTION_SECONDS = PLAYER === "active" ? 1 : 5;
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
const loopX = () => data.ENDING_EXPONENT * exponentPower() * loopNow(globalThis.player.yggdrasil).factor;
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
  // Research: every node that can be bought, in the tree's order (a fork takes its first branch).
  if (research.isResearchOpen()) for (const node of research.RESEARCH_NODES) research.buyNode(node.id);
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

// What shortens a loop most: the world upgrades that keep or automate Armageddon parts. Tier of the measured table
// (0 = nothing, 6 = all of them), tools/ygg-loop-times.json.
const KEEP_ORDER = [["world-13"], ["world-14"], ["world-15"], ["world-16"], ["world-17"], ["world-18"]];
function keepTier(s) {
  return KEEP_ORDER.filter(ids => ids.every(id => core.upgradeLevel(id, s) > 0)).length;
}
// Online seconds of one loop and how far its record passes the softcap start (long loops let the generator run on):
// log-linear between the measured points [exponent power, seconds, x factor] of the tier.
function loopNow(s) {
  const table = LOOP_TIMES[PLAYER] ?? LOOP_TIMES.reference;
  const points = table.tiers[keepTier(s)];
  const p = effects.yggEffectLog("antimatterExponent");
  const at = ([, seconds, factor = 1]) => ({ seconds, factor });
  if (p <= points[0][0]) return at(points[0]);
  for (let i = 1; i < points.length; i++) {
    if (p > points[i][0]) continue;
    const [low, high] = [points[i - 1], points[i]];
    const share = (p - low[0]) / (high[0] - low[0]);
    const between = (u, v) => Math.exp(Math.log(u) + (Math.log(v) - Math.log(u)) * share);
    return { seconds: between(low[1], high[1]), factor: between(low[2] ?? 1, high[2] ?? 1) };
  }
  return at(points.at(-1));
}
const loopSecondsNow = s => loopNow(s).seconds;
const offlineShare = () => Math.min(1, 0.5 + effects.yggBonus("offlineEfficiency") / 100);

function run(circuitOn) {
  layoutOn = false;
  clock = 0;
  globalThis.player = freshPlayer();
  let s = globalThis.player.yggdrasil;
  const opened = { cinis: 0 };
  const ends = [];
  const gaps = {};
  const gapList = {};
  let loops = 0;
  let lastYg = new Decimal(0);
  let lastProgress = 0;
  let progress = 0;
  const stageNow = () => PANEL_ORDER.filter(id => s.panels[id].open).at(-1);
  const snapshot = (label) => {
    const x = loopX();
    ends.push({ label, day: clock / DAY, x, loops, lastYg: lastYg.toNumber(), ygTotal: s.ygTotal.toNumber(),
      ygLog: effects.yggEffectLog("yg"), parts: ygBreakdown(s, x), power: exponentPower(), loopSeconds: loopSecondsNow(s),
      world1: core.upgradeLevel("world-1", s), world2: core.upgradeLevel("world-2", s),
      arbor5: core.upgradeLevel("arbor-5", s), stage: s.panels.ramus.device.stage, mdTotal: s.panels.arbor.total.toString(),
      at: { ...s.research.atBought }, gens: Object.fromEntries(gens.GENERATOR_PANELS.map(id => [id, [...s.gens[id].bought]])),
      totals: Object.fromEntries(PANEL_ORDER.map(id => [id, s.panels[id].total.toExponential(2)])) });
  };
  // The first reset comes straight from the ending (x = the ending's own record): 1 YG at day 0.
  // --from FILE: start from a saved state instead (a --states file), to compare with the engine.
  if (opt("from")) {
    const saved = JSON.parse(readFileSync(opt("from"), "utf8"));
    globalThis.player.yggdrasil = { ...globalThis.player.yggdrasil, ...saved.ygg };
    normalizeYggCore(globalThis.player.yggdrasil);
    s = globalThis.player.yggdrasil;
    for (const id of PANEL_ORDER) if (s.panels[id].open) opened[id] ??= 0;
  } else {
    setRecords(data.ENDING_EXPONENT);
    core.yggReset();
    loops++;
  }
  // --states DIR: the Yggdrasil state every now and then and at each panel opening (tools/ygg-loop-measure.mjs reads it).
  const saveState = name => writeFileSync(path.join(opt("states"), `${name}.json`),
    JSON.stringify({ t: 0, loop: loops, day: clock / DAY, ygg: { ...s, thisLoopTime: 0 } }));
  const buyAndNote = () => {
    const before = PANEL_ORDER.map(id => s.panels[id].open);
    const stage = stageNow();
    buyAll(s);
    core.syncMilestones(s);
    PANEL_ORDER.forEach((id, index) => {
      if (!before[index] && s.panels[id].open) {
        snapshot(`${PANEL_ORDER[index - 1]} end`);
        opened[id] = clock;
        if (opt("states")) saveState(`open-${id}`);
      }
    });
    // Longest stretch without an upgrade level or a milestone, per panel.
    const now = Object.keys(core.UPGRADES).reduce((sum, id) => sum + core.upgradeLevel(id, s), 0) +
      core.SECTIONS.reduce((sum, section) => sum + core.milestoneCount(section.id, s), 0) + core.trialCompletions(s);
    if (now === progress) return;
    const gap = clock - lastProgress;
    (gapList[stage] ??= []).push([gap / 3600, lastProgress / DAY]);
    if (!(gaps[stage]?.hours >= gap / 3600)) gaps[stage] = { hours: gap / 3600, day: lastProgress / DAY };
    lastProgress = clock;
    progress = now;
  };
  // Real time passes: online seconds of play; every time the online part of the day ends, the offline part follows
  // (chains at the offline efficiency, no reset: a circuit alone does not finish a loop).
  const online = (seconds) => {
    for (let left = seconds; left > 1e-6;) {
      const into = clock % ONLINE.period;
      const step = Math.min(left, Math.max(1e-3, ONLINE.on - into), STEP_SECONDS * Math.max(1, seconds / STEP_SECONDS / MAX_STEPS));
      core.yggTick(step * 1000, step * 1000, s);
      clock += step;
      left -= step;
      buyAndNote();
      if (clock % ONLINE.period >= ONLINE.on - 1e-6) {
        const away = ONLINE.period - clock % ONLINE.period;
        core.yggTick(away * 1000 * offlineShare(), away * 1000, s);
        s.thisLoopTime += away * 1000 * (1 - offlineShare());
        clock += away;
        buyAndNote();
      }
    }
  };
  const failedAt = {};
  let states = 0;
  let traced = 0;
  while (loops < 2e6 && clock < Number(opt("max-days", 400)) * DAY) {
    const circuit = circuitOn && core.milestoneReached("world", 3, s);
    layoutOn = circuit;
    const stage = stageNow();
    // Burying pays only when the loop has an EX and a BP record: in Radix the player explodes and great-explodes once
    // before each reset (two more actions; without them the burial value of a short loop is 0, measured 2026-12-22).
    const length = loopSecondsNow(s) + (stage === "radix" ? 2 * ACTION_SECONDS : 0);
    if (opt("states") && clock / DAY >= states) {
      saveState(`s${String(Math.round(states * 100)).padStart(5, "0")}`);
      states = Math.max(states * 1.12, states + 0.25);
    }
    const x = loopX();
    // A startable challenge or trial whose goal the loop reaches: this loop is that run (no YG), once loops are short.
    const id = length < 3600 && [...Object.keys(core.CHALLENGES), ...Object.keys(core.TRIALS)]
      .find(name => core.canStartRun(name, s) && x >= core.runGoal(name, s) && !(x < failedAt[name]));
    if (id) {
      core.startRun(id, s);
      setRecords(x);
      online(length);
      if (s.active) s.active = "";
      loops++;
      continue;
    }
    core.setPouring(core.canPour(s));
    // Short loops: the shop is visited every STEP_SECONDS, several resets in between are the same loop repeated.
    const repeat = Math.max(1, Math.floor(STEP_SECONDS / length));
    for (let n = 0; n < repeat; n++) {
      if (repeat === 1) online(length);
      else {
        core.yggTick(length * 1000, length * 1000, s);
        clock += length;
      }
      // Upgrades bought during a long loop raise its exponent before it ends.
      setRecords(repeat === 1 ? Math.max(x, loopX()) : x);
      lastYg = core.yggReset().yg;
      research.onYggResetResearch();
      loops++;
    }
    if (repeat > 1) online(1e-3);
    buyAndNote();
    if (trace && Math.floor(loops / trace) !== traced) {
      traced = Math.floor(loops / trace);
      process.stderr.write(`d${(clock / DAY).toFixed(2)} L${loops} ${stage} x=e${x.toExponential(3)} yg=${lastYg.toExponential(1)} T=${s.ygTotal.toExponential(2)} ` +
        `${PANEL_ORDER.map(p => s.panels[p].total.plus(1).log10().toFixed(2)).join("/")} len=${length.toFixed(0)}s tier=${keepTier(s)} P=${effects.yggEffectLog("antimatterExponent").toFixed(3)} trials=${core.trialCompletions(s)} stage=${s.panels.ramus.device.stage}\n`);
    }
    if (core.trialCompletions(s) >= data.TRIAL_COMPLETIONS) {
      snapshot("second ending");
      break;
    }
  }
  const time = clock;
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
  return { days, total: time / DAY, loops, ends, buys, gaps,
    gapList: Object.fromEntries(Object.entries(gapList).map(([id, list]) => [id, list.sort((a, b) => b[0] - a[0]).slice(0, 8)])), ...(process.env.YGG_TRACE ? { trace, opened } : {}) };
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
