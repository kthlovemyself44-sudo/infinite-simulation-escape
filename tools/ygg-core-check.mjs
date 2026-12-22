// Node check of the post-ending core (no browser): gains, reset scope, devices, trials, counts and the locked no-op.
// Run from the repository root after the engine is set up (engine/node_modules): node tools/ygg-core-check.mjs
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const load = file => import(pathToFileURL(path.join(root, file)).href);
// "@/x" -> engine/src/x; "@/continuation" -> a stub (normal play: no review lane, not the owner device).
const SRC = pathToFileURL(path.join(root, "engine/src") + "/").href;
registerHooks({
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
const effects = await load("engine/src/own-game/ygg/effects.mjs");
const core = await load("engine/src/own-game/ygg/core.mjs");
const gens = await load("engine/src/own-game/ygg/generators.mjs");
const data = await load("engine/src/own-game/ygg/data.mjs");

let checks = 0;
const ok = (value, message) => { assert.ok(value, message); checks++; };
const near = (actual, expected, tolerance, message) =>
  ok(Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)), `${message}: ${actual} vs ${expected}`);
const pow10 = x => Decimal.pow10(x);

// A stub of the engine state the core reads. PelleUpgrade: 23 single upgrades then rebuyables, as in the engine.
globalThis.PelleUpgrade = Object.fromEntries([
  ...Array.from({ length: 23 }, (_, n) => [`single${n}`, { id: `single${n}`, config: { rebuyable: false } }]),
  ["antimatterDimensionMult", { id: "antimatterDimensionMult", config: { rebuyable: true } }],
]);
function freshPlayer({ x = 9e15, ex = 3.16e13, bp = 8.83e10 } = {}) {
  const ygg = yggCoreDefaults();
  ygg.unlocked = true;
  return {
    yggdrasil: ygg,
    reality: { realityMachines: pow10(1100) },
    achievementBits: [255, 255],
    celestials: {
      teresa: { pouredAmount: 1e24 },
      pelle: {
        doomed: true, remnants: 5.9e10, realityShards: pow10(106),
        upgrades: new Set(["single0", "single5", "single6", "single20"]),
        rebuyables: { antimatterDimensionMult: 12, timeSpeedMult: 4, galaxyGeneratorAdditive: 3 },
        rifts: {
          vacuum: { fill: new Decimal(1e10), active: true, reducedTo: 0.5 },
          decay: { fill: new Decimal(1e10), active: false, percentageSpent: 0.4, reducedTo: 1 },
          chaos: { fill: 0.7, active: true, reducedTo: 1 },
          recursion: { fill: new Decimal(1e5), active: false, reducedTo: 1 },
          paradox: { fill: new Decimal(1e5), active: false, reducedTo: 1 },
        },
        progressBits: 62,
        galaxyGenerator: { unlocked: true, spentGalaxies: 40, generatedGalaxies: 1e5, phase: 3, sacrificeActive: true },
        quoteBits: 99,
        records: { totalAntimatter: pow10(x), totalInfinityPoints: pow10(ex), totalEternityPoints: pow10(bp) },
      },
    },
  };
}
const setX = x => { globalThis.player.celestials.pelle.records.totalAntimatter = pow10(x); };

// ---- counts -----------------------------------------------------------------------------------------------------
const sections = data.YGGDRASIL_SECTIONS;
ok(sections.length === 6, "six sections");
ok(sections.reduce((n, s) => n + s.upgrades.length, 0) === 105, "105 upgrades");
ok(sections.reduce((n, s) => n + s.goals.length, 0) === 88, "88 milestones");
ok(sections.every(s => s.goals.every(goal => !/[a-z][A-Z]/u.test(goal.effect))), "milestone texts name no internal field");
{
  const nodes = data.YGGDRASIL_RESEARCH.nodes;
  const forks = new Set(nodes.map(node => node.fork).filter(Boolean));
  ok(forks.size === 4 && nodes.filter(node => !node.fork).length + forks.size === 52,
    "achievement 207: 52 research nodes = all outside the four forks plus one of each fork");
}
ok(Object.keys(core.CHALLENGES).length === 10, "10 panel challenges");
ok(Object.keys(core.TRIALS).length === 5 && data.TRIAL_COMPLETIONS === 25, "5 trials x 5 tiers");
ok(Object.keys(core.UPGRADES).length === 105, "every upgrade has a price");

// ---- locked = no-op -----------------------------------------------------------------------------------------------
globalThis.player = freshPlayer();
globalThis.player.yggdrasil.unlocked = false;
const value = new Decimal(123);
ok(effects.yggTimes(value, "remnants") === value && effects.yggPow(value, "antimatterExponent") === value, "locked hooks return the same value");
ok(effects.yggEffect("ip").eq(1) && effects.yggEffectLog("yg") === 0 && effects.yggBonus("burialMax") === 0, "locked effects are 1");
ok(effects.yggTimes(7, "gameSpeed") === 7, "locked number hook unchanged");
ok(!core.canYggReset(), "no reset while locked");

// ---- YG gain ------------------------------------------------------------------------------------------------------
globalThis.player = freshPlayer();
ok(core.resetThreshold() === 3e15, "low threshold e3e15 after the first ending");
setX(9e15); ok(core.ygGain().eq(1), "YG at e9e15 = 1");
setX(1e17); ok(core.ygGain().eq(5), "YG at e1e17 = floor(5.38) = 5");
setX(1e20); ok(core.ygGain().eq(672), "YG at e1e20 = floor(672.76)");
setX(3e15); ok(core.ygGain().eq(1), "YG at e3e15: minimum 1");
setX(2.9e15); ok(core.ygGain().eq(0) && !core.canYggReset(), "below e3e15: no YG, no reset");
setX(1e25); near(core.ygGain().toNumber(), 2102389, 1e-6, "YG at e1e25");
// Burial: 50% on both (Radix open) halves YG; radix-5 halves the loss; world-28 frees the first 10%.
const ygg = globalThis.player.yggdrasil;
ygg.panels.radix.open = true;
ygg.panels.radix.device.burial = { EX: 50, BP: 50 };
setX(1e20); ok(core.ygGain().eq(336), "50% burial: floor(672.76 x 0.5)");
ygg.panels.radix.upgrades["radix-5"] = 1; ok(core.ygGain().eq(504), "loss halved: x0.75");
ygg.main.upgrades["world-28"] = 1; ok(core.ygGain().eq(538), "first 10% free: x(1 - 0.2)");
globalThis.player = freshPlayer();
globalThis.player.yggdrasil.main.upgrades["world-1"] = 2; setX(1e17); ok(core.ygGain().eq(12), "world-1 x1.5^2");

// ---- reset scope --------------------------------------------------------------------------------------------------
globalThis.player = freshPlayer({ x: 1e17 });
const p = globalThis.player;
p.yggdrasil.main.upgrades["world-13"] = 1; // keep single upgrades 0-5
p.yggdrasil.rmPoured = 1003;
const keptAchievements = [...p.achievementBits];
const summary = core.yggReset();
const pelle = p.celestials.pelle;
ok(summary.yg.eq(5) && p.yggdrasil.yg.eq(5) && p.yggdrasil.ygTotal.eq(5), "reset pays YG");
ok(p.yggdrasil.loops === 1 && p.yggdrasil.panels.cinis.open, "loop counted, Cinis opens at 1 YG");
ok(pelle.remnants === 0 && pelle.realityShards.eq(0), "remnants and reality shards cleared");
ok(pelle.records.totalAntimatter.eq(0) && pelle.records.totalInfinityPoints.eq(0) && pelle.records.totalEternityPoints.eq(0),
  "Armageddon records cleared");
ok([...pelle.upgrades].join() === "single0,single5", "Armageddon upgrades cleared except the kept 0-5");
ok(Object.values(pelle.rebuyables).every(level => level === 0), "Armageddon rebuyables cleared");
ok(Object.values(pelle.rifts).every(rift => Number(rift.fill.valueOf?.() ?? rift.fill) === 0 && !rift.active && rift.reducedTo === 1),
  "rifts cleared");
ok(pelle.rifts.decay.percentageSpent === 0, "decay rift spent share cleared");
ok(pelle.progressBits === 0, "strike progress cleared");
const generator = pelle.galaxyGenerator;
ok(!generator.unlocked && generator.spentGalaxies === 0 && generator.generatedGalaxies === 0 && generator.phase === 0 &&
  !generator.sacrificeActive, "galaxy generator cleared");
ok(pelle.doomed && pelle.quoteBits === 99, "still doomed, quotes kept");
ok(p.reality.realityMachines.eq(pow10(1100)) && p.yggdrasil.rmPoured === 1003, "RM and the RM pour total kept");
ok(p.achievementBits.join() === keptAchievements.join() && p.celestials.teresa.pouredAmount === 1e24, "pre-Armageddon state kept");
// Keeping upgrades and starting values.
globalThis.player = freshPlayer({ x: 1e17 });
Object.assign(globalThis.player.yggdrasil.main.upgrades, { "world-16": 1, "world-17": 1, "world-25": 1, "world-22": 1, "world-15": 1 });
core.yggReset();
const kept = globalThis.player.celestials.pelle;
near(kept.rifts.vacuum.fill.toNumber(), 1e9, 1e-9, "world-16 keeps 10% of rift fill");
ok(kept.galaxyGenerator.unlocked && kept.galaxyGenerator.phase === 1, "world-17 / world-25 keep the generator open at phase 1");
ok(kept.remnants === Math.floor(5.9e10 * 0.01) && kept.realityShards.eq(pow10(104)), "world-22 / world-15 starting values");

// ---- Cinis: a fixed cap (AD Replicanti style), raised only by upgrades -----------------------------------------------------------------
globalThis.player = freshPlayer();
const y = globalThis.player.yggdrasil;
y.ygTotal = new Decimal(1);
y.panels.cinis.open = true;
near(core.cnRate().toNumber(), 0.5 * 2 ** 0.4 * data.PRODUCTION_TUNE.cinis, 1e-9, "CN rate 0.5 x (1 + YG total)^0.4 x production tune");
ok(core.cnCap(0).eq(1000), "CN cap 1000 at loop 0");
ok(core.cnCap(10).eq(1000) && core.cnCap(2000).eq(1000), "CN cap does not grow with the loop count");
y.panels.cinis.upgrades = { "cinis-2": 2 };
near(core.cnCap(0).log10(), 3 + 2 * data.CN_CAP_RAISE.perLevel, 1e-9, "each CN 상한 증가 level raises the cap by its digits");
y.panels.cinis.upgrades = { "cinis-2": 80 };
ok(core.cnCap(0).gt(pow10(300)), "CN cap past 1e300 stays a Decimal");
y.panels.cinis.upgrades = {};
core.yggTick(1e10);
ok(y.panels.cinis.amount.eq(1000) && y.panels.cinis.total.eq(1000), "CN stops at the cap, total counts only what was made");
setX(1e17); core.yggReset();
ok(y.panels.cinis.amount.eq(1000), "a reset never lowers CN");
core.yggTick(1e10); near(y.panels.cinis.amount.toNumber(), 1000 * 3, 1e-9, "next loop fills to the cap milestone 3 raised (x3; no growth per loop)");
// Germen: time bonus 1 -> 4 at 12 h real time, back to 1 on a reset.
y.panels.germen.open = true;
y.thisLoopTime = 0; near(core.timeBonus(), 1, 1e-12, "time bonus x1 at the loop start");
y.thisLoopTime = 6 * 3600e3; near(core.timeBonus(), 2.5, 1e-12, "time bonus x2.5 at 6 h");
y.thisLoopTime = 24 * 3600e3; near(core.timeBonus(), 4, 1e-12, "time bonus x4 from 12 h (cap)");
near(core.gmRate().toNumber(), (1 + Math.log10(y.panels.cinis.total.toNumber() + 1)) ** 2 * 4 * data.PRODUCTION_TUNE.germen, 1e-9, "GM rate formula");
setX(1e17); core.yggReset(); near(core.timeBonus(), 1, 1e-12, "time bonus back to x1 after a reset");

// ---- Radix: burial and the RM pour ----------------------------------------------------------------------------------
globalThis.player = freshPlayer();
const r = globalThis.player.yggdrasil;
r.panels.radix.open = true;
near(core.burialValue().toNumber(), 10 * 0.1 * (3.16e13 / 3e13 * (8.83e10 / 1e11)) ** 0.25, 1e-9, "burial value at the first-ending records, 10%");
core.setBurial("EX", 95); ok(r.panels.radix.device.burial.EX === 50, "burial share capped at 50% (base)");
near(core.pourMultiplierLog(), 0, 1e-12, "no pour: RX x1");
globalThis.player.reality.realityMachines = pow10(1000.5);
core.setPouring(true);
let held = 0;
for (; held < 200 && r.rmPoured < 1000; held += 0.05) core.pourStep(0.05);
ok(held > 60 && held < 150, `the pour reaches the cap in about two minutes (${held.toFixed(1)} s)`);
core.setPouring(false);
ok(r.rmPoured === 1000, "the pour stops at the cap 1e1000");
ok(globalThis.player.reality.realityMachines.lt(pow10(1000.4)), "poured RM is taken from the RM held");
near(10 ** core.pourMultiplierLog(), 250, 1e-9, "pour multiplier x250 at the cap");
// A pour cannot take more RM than the player holds.
globalThis.player = freshPlayer();
globalThis.player.yggdrasil.panels.radix.open = true;
globalThis.player.reality.realityMachines = new Decimal(1e8);
core.setPouring(true); core.pourStep(60); core.setPouring(false);
ok(globalThis.player.reality.realityMachines.gte(0) && globalThis.player.yggdrasil.rmPoured <= 8 + 1e-6, "pour limited by RM held");

// ---- Ramus: RU per second x the record reward (Lai'tela); branches -------------------------------------------------------------
globalThis.player = freshPlayer({ x: 1e17 });
const m = globalThis.player.yggdrasil;
m.panels.ramus.open = true;
m.thisLoopTime = 7200e3; core.yggReset();
ok(m.panels.ramus.amount.eq(0) && m.panels.ramus.device.stageBest[0] === 7200e3, "a reset pays no RU, it records the time");
near(core.ruRate().toNumber(), data.PRODUCTION_TUNE.ramus, 1e-9, "RU per second = the base with a slow record (reward at least x1)");
setX(1e17); m.thisLoopTime = 60e3; core.yggReset();
near(core.ruRate().toNumber(), 36 * data.PRODUCTION_TUNE.ramus, 1e-9, "RU per second x (360 s / best)^2");
{
  // The dead end of 2026-12-22: RU came only from a better record, so it stopped once loops had one length.
  const held = m.panels.ramus.amount;
  for (let i = 0; i < 5; i++) { setX(1e17); core.yggTick(60e3); core.yggReset(); }
  near(m.panels.ramus.amount.minus(held).toNumber(), 300 * 36 * data.PRODUCTION_TUNE.ramus, 1e-6,
    "RU keeps coming when every loop takes the same time");
}
setX(1e17); m.thisLoopTime = 3600e3; core.yggReset();
ok(m.panels.ramus.device.stageBest[0] === 60e3, "a slower loop keeps the record");
ok(core.chooseBranch("EX") && m.panels.ramus.device.switches === 0, "first branch choice is free");
m.panels.ramus.amount = new Decimal(0);
ok(!core.chooseBranch("BP"), "a switch needs RU");
m.panels.ramus.total = new Decimal(core.SECTION.ramus.goals[1].amount); // Ramus milestone 2 (switch price / 2)
const price = core.branchSwitchCost();
near(price.toNumber(), data.amountAt("ramus", 0.2, core.KNOBS) / 2, 1e-9, "switch price = RU position 0.2, /2 at Ramus milestone 2");
m.panels.ramus.amount = price.times(3);
ok(core.chooseBranch("BP") && m.panels.ramus.device.switches === 1, "switch paid");
near(core.branchSwitchCost().toNumber(), price.toNumber() * 2, 1e-9, "switch price x2 per switch");
ok(m.panels.ramus.device.stageBest[0] === 60e3, "switching keeps the best time");

// ---- Ramus branch stages: a rising loop-time floor per stage ---------------------------------------------------------
{
  const F = data.YGGDRASIL_FORMULAS.stageFloorSeconds;
  const rules = data.RAMUS_STAGE;
  ok(rules.max > 8, "more than 8 branch stages");
  ok(Array.from({ length: rules.max }, (_, i) => F(i + 1) > F(i)).every(Boolean), "stage floor rises every stage");
  near(data.YGGDRASIL_FORMULAS.stageRestriction(rules.max), (1 - rules.exponentLossPerStage) ** rules.max, 1e-12,
    "stage exponent cut compounds per stage");
  ok(data.YGGDRASIL_FORMULAS.stageRestriction(rules.max) > 0.5, "the last stage keeps over half the exponent");
  globalThis.player = freshPlayer({ x: 1e17 });
  const r = globalThis.player.yggdrasil;
  r.panels.ramus.open = true;
  r.panels.ramus.upgrades = { ...r.panels.ramus.upgrades, "ramus-9": 1 };
  r.panels.ramus.device.stage = 3;
  const floorMs = F(3) * 1000;
  r.thisLoopTime = floorMs * 4; core.yggReset();
  setX(1e17); r.thisLoopTime = floorMs / 2; core.yggReset();
  ok(r.panels.ramus.device.stageBest[3] === floorMs, "a loop under the floor is recorded as the floor");
  const rate = core.ruRate(r).toNumber();
  setX(1e17); r.thisLoopTime = floorMs / 3; core.yggReset();
  near(core.ruRate(r).toNumber(), rate, 1e-9, "a loop under the floor does not raise the record reward");
  const stagePrice = core.stagePrice(r);
  near(stagePrice.log10(), Math.log10(rules.priceBase) + 3 * Math.log10(rules.priceGrowth), 1e-9, "stage price x priceGrowth a stage");
  r.panels.ramus.amount = stagePrice.times(0.99);
  ok(!core.canRaiseStage(r) && !core.raiseStage(r), "a stage is not raised without its RU price");
  r.panels.ramus.amount = stagePrice.times(3);
  ok(core.canRaiseStage(r), "a stage whose record is the floor can be raised");
  ok(core.raiseStage(r) && r.panels.ramus.device.stage === 4 && !core.canRaiseStage(r), "raising starts a new record");
  near(r.panels.ramus.amount.div(stagePrice).toNumber(), 2, 1e-9, "raising takes the price once");
  r.panels.ramus.device.stage = rules.max;
  r.panels.ramus.device.stageBest = { ...r.panels.ramus.device.stageBest, [rules.max]: 1000 };
  ok(!core.canRaiseStage(r), "no raise past the last stage");
}

// ---- Arbor: MD gain and trials -------------------------------------------------------------------------------------
globalThis.player = freshPlayer();
const a = globalThis.player.yggdrasil;
a.panels.arbor.open = true;
setX(1e20);
const md = core.mdGain(new Decimal(1000)).toNumber();
near(md, Math.floor(5 ** (Math.log10(1e20 / 9e15) - 0.7) * Math.log10(1001) ** 1.5 * data.PRODUCTION_TUNE.arbor), 1e-3, "MD = 5^(log10(x/9e15) - 0.7) x log10(YG+1)^1.5");
ok(!core.canStartRun("trial-1"), "trial 1 needs its MD total");
a.panels.arbor.total = new Decimal(Math.max(...Object.values(core.TRIALS).map(t => t.amount))); // every trial's MD total
ok(core.canStartRun("trial-1") && core.startRun("trial-1") && a.active === "trial-1", "trial started");
ok(core.restrictionActive("exBp055") && effects.yggRestriction("exBp055"), "trial restriction active");
ok(globalThis.player.celestials.pelle.records.totalAntimatter.eq(0) && a.yg.eq(0), "trial start = reset without YG");
setX(9.9e20); core.yggTick(50); ok(a.trials["trial-1"] === undefined && a.active === "trial-1", "below e1e21: not done");
setX(1e21); core.yggTick(50); ok(a.trials["trial-1"] === 1 && a.active === "", "tier 1 done at e1e21, run ends");
ok(core.runGoal("trial-1") === 1e22, "tier 2 goal e1e22");
for (const id of Object.keys(core.TRIALS)) {
  for (let tier = a.trials[id] || 0; tier < 5; tier++) {
    ok(core.startRun(id), `start ${id} tier ${tier + 1}`);
    setX(core.runGoal(id)); core.yggTick(50);
  }
}
ok(core.trialCompletions() === 25 && !core.canStartRun("trial-5"), "25 completions, no sixth tier");
// Panel challenge: one completion, reward applied.
globalThis.player = freshPlayer();
const c = globalThis.player.yggdrasil;
c.panels.cinis.open = true;
c.panels.cinis.total = new Decimal(1e6);
const rate = core.cnRate().toNumber();
ok(core.startRun("cinis-c1") && c.active === "cinis-c1", "Cinis challenge 1 started");
setX(core.CHALLENGES["cinis-c1"].goal); core.yggTick(50);
ok(core.challengeDone("cinis-c1") && !core.canStartRun("cinis-c1"), "challenge done once");
near(core.cnRate().toNumber() / rate, 2, 1e-9, "reward: CN x2");

// ---- upgrades and milestones ----------------------------------------------------------------------------------------
globalThis.player = freshPlayer();
const u = globalThis.player.yggdrasil;
u.panels.cinis.open = true;
u.panels.cinis.amount = new Decimal(1e60);
u.panels.cinis.total = new Decimal(1e60);
ok(core.upgradeCap("cinis-1") === 10, "Cinis repeatable cap 10");
ok(core.buyMaxRepeatables("cinis") === 30 && core.upgradeLevel("cinis-1") === 10, "buy max stops at the caps");
u.panels.germen.upgrades["germen-10"] = 1;
ok(core.upgradeCap("cinis-1") === 15, "germen-10 raises the Cinis cap by 5");
core.syncMilestones();
ok(u.panels.cinis.milestones.length === 8, "all 8 Cinis milestones by total");
near(core.upgradeCostLog("world-1", 0), Math.log10(data.YGGDRASIL_SECTIONS[0].upgrades[0].costAt(0)), 1e-12, "price from data");
ok(Number.isFinite(core.upgradeCostLog("world-1", 5000)), "prices stay finite at any level (log form)");
// Effects stay finite on a full state.
for (const id of Object.keys(core.UPGRADES)) {
  const entry = core.UPGRADES[id];
  (entry.section === "world" ? u.main.upgrades : u.panels[entry.section].upgrades)[id] = core.upgradeCap(id) ?? 50;
}
for (const name of ["yg", "cn", "gm", "rx", "ru", "md", "antimatterExponent", "riftEffect", "burialRx", "remnants", "realityShards", "ipExponent", "epExponent",
  "replicanti", "gameSpeed", "tachyons", "dilatedTime", "tt", "galaxyGen", "riftCharge", "pelleCost"]) {
  ok(Number.isFinite(effects.yggEffectLog(name)), `effect ${name} finite`);
}
// Load migration repairs damaged values.
const damaged = normalizeYggCore({ unlocked: "yes", yg: "abc", loops: -3, panels: { cinis: { amount: 5 } }, research: { keep: 1 } });
ok(damaged.unlocked === false && damaged.yg.eq(0) && damaged.loops === 0 && damaged.panels.cinis.amount.eq(5) &&
  damaged.research.keep === 1 && damaged.panels.radix.device.burial.EX === 10, "normalize repairs and keeps other keys");

// ---- research + circuit wiring (wire.mjs) -----------------------------------------------------------------------------
const actions = await load("engine/src/own-game/ygg/actions.mjs");
await load("engine/src/own-game/ygg/wire.mjs");
const { yggResearchDefaults } = await load("engine/src/own-game/ygg/research-state.mjs");
const { yggRiftEffect } = await load("engine/src/own-game/ygg/hooks.mjs");
function wiredPlayer() {
  const p = freshPlayer({ x: 1e17 });
  Object.assign(p.yggdrasil, yggResearchDefaults());
  p.yggdrasil.ygTotal = new Decimal(1e30);
  core.syncMilestones(p.yggdrasil);
  return p;
}
globalThis.player = wiredPlayer();
let w = globalThis.player.yggdrasil;
ok(actions.CORE_STUBS.every(name => typeof actions.core[name] === "function"), "every CORE stub has a function");
ok(actions.core.ygGain().eq(core.ygGain()) && actions.core.canYggReset() === true, "core.ygGain / canYggReset are the real ones");
ok(actions.core.isPanelOpen("world") && !actions.core.isPanelOpen("radix"), "core.isPanelOpen reads the real panel state");
ok(core.milestoneReached("world", 1) && actions.core.hasMilestone("world", 1), "world milestone 1 reached (research open)");
const amLog = effects.yggEffectLog("antimatterExponent");
w.research.bought = [...w.research.bought, "yr-2"];
near(effects.yggEffectLog("antimatterExponent") - amLog, Math.log10(1.1), 1e-12, "research antimatterExponent folds in (yr-2 x1.1)");
const burial = core.burialMax();
w.research.bought = [...w.research.bought, "yr-35"];
near(core.burialMax() - burial, 15, 1e-12, "research burialMax +15%p (yr-35, additive in percent points)");
ok(effects.yggBonus("cnCapRaise") === data.CN_CAP_RAISE.perLevel * core.upgradeLevel("cinis-2") + (core.upgradeLevel("radix-6") ? data.CN_CAP_RAISE.flat : 0),
  "research gives no stray additive bonus (its fn returns undefined for names it does not change)");
// Reset: research step (world-32 AT per loop) and loop records.
w.main.upgrades["world-32"] = 1;
w.thisLoopTime = 60000;
const expectedYg = core.ygGain();
let loopSummary = actions.core.yggReset();
ok(loopSummary.gains && expectedYg.gte(5) && loopSummary.yg.eq(expectedYg), "circuit reset gives the previewed YG");
ok(w.research.loopAt === 1 && w.research.at === 1, "reset grants the world-32 AT through the research hook");
ok(loopSummary.records.loopTime && loopSummary.records.yg && loopSummary.records.antimatter, "first loop sets all three records");
ok(w.recentYg.length === 1 && w.records.x === 1e17, "recent YG and best x kept");
setX(1e17); w.thisLoopTime = 90000;
loopSummary = core.yggReset();
ok(!loopSummary.records.loopTime && !loopSummary.records.yg && !loopSummary.records.antimatter, "an equal, slower loop sets no record");
ok(actions.core.setBurial("both", 30) && w.panels.radix.device.burial.EX === 30 && w.panels.radix.device.burial.BP === 30,
  "core.setBurial both");
// Cheapest purchase through the circuit adapter.
w.yg = new Decimal(1e6);
const levelBefore = core.upgradeLevel("world-1");
ok(actions.core.canBuyAnyUpgrade("world") && actions.core.buyCheapestUpgrade("world"), "circuit buys the cheapest upgrade");
ok(Object.keys(w.main.upgrades).length >= 2 || core.upgradeLevel("world-1") > levelBefore, "a world upgrade was bought");
// Name folding: repeatPrice.<panel>, branchEffect.<resource>, riftEffect, generator price.
effects.registerYggEffect("check", name => (name === "repeatPrice.cinis" ? 0.5 : name === "riftEffect" ? 2 : undefined));
near(core.upgradeCostLog("cinis-1", 0) - core.UPGRADES["cinis-1"].l0, effects.yggEffectLog("panelRepeatCost") + Math.log10(0.5), 1e-12,
  "repeatPrice.cinis lowers Cinis repeatable prices");
ok(yggRiftEffect(new Decimal(100), "vacuum").eq(10000) && yggRiftEffect(new Decimal(1.2), "paradox").sub(1.4).abs().lt(1e-12) &&
  yggRiftEffect(new Decimal(100), "recursion").eq(154), "riftEffect: power on multipliers, bonus part on paradox, recursion kept <= 154");
effects.unregisterYggEffect("check");
// Restrictions of IC-shaped challenges.
globalThis.player = wiredPlayer();
w = globalThis.player.yggdrasil;
for (const id of core.SECTIONS.slice(1).map(section => section.id)) {
  w.panels[id].open = true;
  w.panels[id].total = new Decimal("1e1000");
}
const icOf = { "cinis-c1": "ic8", "germen-c1": "ic3", "germen-c2": "ic5", "radix-c1": "ic4", "ramus-c2": "ic1", "arbor-c1": "ic6",
  "arbor-c2": "ic2", "radix-c2": "noRifts" };
for (const [id, name] of Object.entries(icOf)) {
  ok(core.startRun(id) && effects.yggRestriction(name) && !effects.yggRestriction("ic7"), `${id} applies ${name}`);
  ok(actions.core.trialRunning("challenge") && !actions.core.trialRunning("trial") && !actions.core.trialActive(), `${id} is a challenge run`);
  core.abandonRun();
  ok(!effects.yggRestriction(name), `${id} ends with its run`);
}
ok(core.startRun("trial-1") && actions.core.trialActive() && actions.core.trialRunning("trial"), "trial runs count as trials");
core.abandonRun();
// Automation: world-14 Armageddon at a remnant gain, world-19 reset at a YG gain, world-34 average rule.
let armageddons = 0;
globalThis.Pelle = { isDoomed: true, canArmageddon: true, remnantsGain: 500, armageddon() { armageddons++; } };
w.main.upgrades["world-14"] = 1;
core.setAutoRun({ armageddon: true, remnants: "1e3" });
core.yggTick(50);
ok(armageddons === 0, "no automatic Armageddon below the remnant setting");
core.setAutoRun({ remnants: "100" });
core.yggTick(50);
ok(armageddons === 1, "automatic Armageddon at the remnant setting");
core.setAutoRun({ armageddon: false });
delete globalThis.Pelle;
setX(1e17);
const loops = w.loops;
core.setAutoRun({ reset: true, yg: "1e9" });
core.yggTick(50);
ok(w.loops === loops, "no automatic reset without world-19");
w.main.upgrades["world-19"] = 1;
core.yggTick(50);
ok(w.loops === loops, "no automatic reset below the YG setting");
core.setAutoRun({ yg: "3" });
setX(1e17);
core.yggTick(50);
ok(w.loops === loops + 1, "automatic reset at the YG setting");
w.recentYg = [Math.log10(4), Math.log10(6)];
near(core.averageRecentYg().toNumber(), 5, 1e-9, "average of the last resets");
w.main.upgrades["world-34"] = 1;
setX(1e17);
const gainNow = core.ygGain();
w.recentYg = [gainNow.times(0.5).log10(), gainNow.times(1.5).log10()];
core.setAutoRun({ mode: "average", times: 2 });
core.yggTick(50);
ok(w.loops === loops + 1, "average rule: gain < 2 x average");
core.setAutoRun({ times: 0.999 });
core.yggTick(50);
ok(w.loops === loops + 2, "average rule: gain >= 0.999 x average");
ok(core.setAutoRun({ yg: "nonsense" }).yg === "3", "unreadable amount keeps the old setting");
const repaired = normalizeYggCore({ autoRun: { mode: "x", times: "abc", yg: 5 }, recentYg: [1, "a", 2] });
ok(repaired.autoRun.mode === "amount" && repaired.autoRun.times === 1 && repaired.autoRun.yg === "1" &&
  repaired.recentYg.join() === "1,,2", "normalize repairs the automation settings");

// ---- extras wiring (records, offline, opening) ----------------------------------------------------------------------
const { mergeYggExtras } = await load("engine/src/own-game/ygg/extras-state.mjs");
const records = await load("engine/src/own-game/ygg/records.mjs");
const ending = await load("engine/src/own-game/ygg/ending.mjs");
globalThis.player = wiredPlayer();
mergeYggExtras(globalThis.player);
w = globalThis.player.yggdrasil;
w.extras.stats.replicantiBestLoop = 7;
w.thisLoopTime = 120000;
setX(1e17);
core.yggReset();
ok(w.extras.records.length === 1 && w.extras.records[0].realTime === 120000 && w.extras.records[0].exponent === 1e17,
  "a reset with gains writes the extras loop record");
ok(w.extras.stats.replicantiBestLoop === 0 && w.extras.stats.replicantiBestLastLoop === 7, "the reset clears the extras' loop parts");
core.startRun("trial-1");
ok(w.extras.records.length === 1, "a run start (no gains) writes no loop record");
core.abandonRun();
// Offline: production at the offline efficiency; resets limited per offline hour.
w.panels.germen.open = true;
w.panels.germen.total = new Decimal(1e30); // every Germen milestone already reached: no step inside the ticks
w.panels.cinis.total = new Decimal(1e30); // GM reads log10(CN total): keep it still
core.yggTick(1); // the starter generator of the newly opened panel
let before = w.panels.germen.amount;
let gmOut = gens.generatorOutput("germen");
core.yggTick(10000);
const onlineShare = w.panels.germen.amount.minus(before).div(gmOut.times(10)).toNumber();
records.yggOfflineBegin(3600);
before = w.panels.germen.amount;
gmOut = gens.generatorOutput("germen");
core.yggTick(10000);
const offlineShare = w.panels.germen.amount.minus(before).div(gmOut.times(10)).toNumber();
near(onlineShare, 1, 1e-2, "online panel production in full");
near(offlineShare, Math.min(1, Math.max(records.yggOfflineEfficiency(), 0.5 + effects.yggBonus("offlineEfficiency") / 100)),
  1e-2, "offline panel production at the offline efficiency");
let offlineResets = 0;
for (let n = 0; n < 20; n++) {
  setX(1e17);
  if (actions.core.yggReset() !== false) offlineResets++;
}
ok(offlineResets === 6, `at most 6 resets per offline hour (${offlineResets})`);
records.yggOfflineEnd();
// First opening: the ending's loop becomes the first Yggdrasil reset.
globalThis.player = wiredPlayer();
mergeYggExtras(globalThis.player);
w = globalThis.player.yggdrasil;
w.unlocked = false;
globalThis.GameEnd = { removeAdditionalEnd: false, additionalEnd: 0, creditsClosed: false, creditsEverClosed: false };
setX(9e15);
const loopsBefore = w.loops;
ending.openYggdrasil();
ok(w.unlocked && w.extras.endingSeen && w.loops === loopsBefore + 1 && w.yg.gte(1), "opening runs the first reset (YG from the e9e15 loop)");

// ---- balance: panel-complete states -----------------------------------------------------------------------------
// State k = panels 1..k complete (tools/ygg-panel-states.mjs), played from the doomed end state for 2 game minutes in
// the headless engine (tools/ygg-past-end-loops.mjs --panel-states). The reached antimatter exponent must stay within
// x10 of each panel's end target (9e15, 1e17, 1e18, 1e19, 1e20, 1e25). Needs the end save (sim-jump-game-end.txt) in
// YGG_SAVES or ../infinite-simulation-escape-saves next to the repository; skipped with a note when it is missing.
{
  const { existsSync } = await import("node:fs");
  const { spawnSync } = await import("node:child_process");
  const saves = process.env.YGG_SAVES || path.resolve(root, "..", "infinite-simulation-escape-saves");
  const save = path.join(saves, "sim-jump-game-end.txt");
  if (!existsSync(save)) {
    console.log(`note: panel-state balance check skipped (no ${path.basename(save)} in ${saves})`);
  } else {
    const run = spawnSync(process.execPath, [path.join(root, "tools/ygg-past-end-loops.mjs"), "--save", save, "--panel-states"],
      { encoding: "utf8", timeout: 600000 });
    const rows = (run.stdout || "").split("\n").filter(line => line.startsWith("PANELSTATE ")).map(line => JSON.parse(line.slice(11)));
    ok(rows.length === 6, `panel states 0..5 measured (${rows.length})`);
    for (const row of rows) {
      ok(row.ratio <= 10 && row.ratio >= 0.1,
        `panels 1..${row.k} complete: exponent ${row.x.toExponential(3)} within x10 of ${row.target.toExponential(0)}`);
    }
  }
}

// ---- a reached milestone stays reached when a re-tune raises its goal (old saves keep what they had) ----------------
{
  globalThis.player = freshPlayer();
  const keep = globalThis.player.yggdrasil.panels.ramus;
  keep.total = new Decimal(0);
  keep.milestones = [1, 2, 3];
  ok(core.milestoneReached("ramus", 3) && !core.milestoneReached("ramus", 4) && core.milestoneCount("ramus") === 3,
    "stored milestones count although the total is below the goal");
  core.syncMilestones();
  ok(keep.milestones.length === 3, "sync keeps the stored milestones");
}

// ---- stage goal and run status after the first ending (stage-goal.mjs) -----------------------------------------
{
  const sg = await load("engine/src/own-game/ygg/stage-goal.mjs");
  globalThis.player = freshPlayer({ x: 1e15 });
  globalThis.player.dilation = { active: false };
  const g = () => sg.yggStageGoal();
  ok(g().title === "YG 획득까지" && g().target === 3e15 && g().current === 1e15, "below e3e15: YG goal");
  setX(5e16);
  ok(g().title === "다음 패널까지" && g().target === 1e17 && g().note === "Cinis 끝 목표", "main panel only: Cinis end e1e17");
  const s = globalThis.player.yggdrasil;
  for (const id of ["cinis", "germen"]) s.panels[id].open = true;
  ok(g().target === 1e18 && g().note === "Germen 끝 목표", "Germen open: e1e18");
  for (const id of ["radix", "ramus", "arbor"]) s.panels[id].open = true;
  ok(g().title === "시련 1단계까지" && g().target === 1e21, "Arbor open: trial tier 1 at e1e21");
  for (const t of data.YGGDRASIL_TRIALS) s.trials[t.id] = 2;
  s.trials["trial-1"] = 1;
  ok(g().title === "시련 2단계까지" && g().target === 1e22, "lowest tier done 1: tier 2 at e1e22");
  s.active = "trial-2";
  ok(g().title === "Mors 시련 3단계 목표까지" && g().target === 1e23, "running trial: its next tier goal");
  ok(sg.yggRunStatus() === "이그드라실 바퀴 진행 중 · Mors 시련 3단계", `run status names the trial: ${sg.yggRunStatus()}`);
  s.active = "";
  ok(sg.yggRunStatus() === "이그드라실 바퀴 진행 중", "run status without a run");
  s.extras = { secondEndingSeen: true };
  setX(3e23);
  ok(g().title === "다음 YG 배율까지" && g().target === 1e24 && Math.abs(g().percent - 47.71) < 0.01,
    "after the second ending: next x10 of the exponent, log-space progress");
}

console.log(`ygg-core-check: ${checks} checks passed`);
