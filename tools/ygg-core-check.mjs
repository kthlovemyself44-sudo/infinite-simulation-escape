// Node check of the post-ending core (no browser): gains, reset scope, devices, trials, counts and the locked no-op.
// Run from the repository root after the engine is set up (engine/node_modules): node tools/ygg-core-check.mjs
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const load = file => import(pathToFileURL(path.join(root, file)).href);
const { default: Decimal } = await load("engine/node_modules/break_infinity.js/dist/break_infinity.esm.js");
globalThis.Decimal = Decimal;
const { yggCoreDefaults, normalizeYggCore } = await load("engine/src/own-game/ygg/core-state.mjs");
const effects = await load("engine/src/own-game/ygg/effects.mjs");
const core = await load("engine/src/own-game/ygg/core.mjs");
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
ok(Object.keys(core.CHALLENGES).length === 10, "10 panel challenges");
ok(Object.keys(core.TRIALS).length === 5 && data.TRIAL_COMPLETIONS === 25, "5 trials x 5 tiers");
ok(Object.keys(core.UPGRADES).length === 105, "every upgrade has a price");

// ---- locked = no-op -----------------------------------------------------------------------------------------------
globalThis.player = freshPlayer();
globalThis.player.yggdrasil.unlocked = false;
const value = new Decimal(123);
ok(effects.yggTimes(value, "remnants") === value && effects.yggPow(value, "amExponent") === value, "locked hooks return the same value");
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

// ---- Cinis: a cap that rises every loop, never falls -----------------------------------------------------------------
globalThis.player = freshPlayer();
const y = globalThis.player.yggdrasil;
y.ygTotal = new Decimal(1);
y.panels.cinis.open = true;
near(core.cnRate().toNumber(), 0.5 * 2 ** 0.4, 1e-9, "CN rate 0.5 x (1 + YG total)^0.4");
ok(core.cnCap(0).eq(1000), "CN cap 1000 at loop 0");
near(core.cnCap(10).toNumber(), 1000 * 1.45 ** 10, 1e-9, "CN cap x1.45 per loop");
ok(core.cnCap(2000).gt(pow10(300)), "CN cap past 1e300 stays a Decimal");
core.yggTick(1e7);
ok(y.panels.cinis.amount.eq(1000) && y.panels.cinis.total.eq(1000), "CN stops at the cap, total counts only what was made");
setX(1e17); core.yggReset();
ok(y.panels.cinis.amount.eq(1000), "a reset never lowers CN");
core.yggTick(1e7); near(y.panels.cinis.amount.toNumber(), 1450 * 3, 1e-9, "next loop fills to the higher cap (x1.45, milestone 3 x3)");
// Germen: time bonus 1 -> 4 at 12 h real time, back to 1 on a reset.
y.panels.germen.open = true;
y.thisLoopTime = 0; near(core.timeBonus(), 1, 1e-12, "time bonus x1 at the loop start");
y.thisLoopTime = 6 * 3600e3; near(core.timeBonus(), 2.5, 1e-12, "time bonus x2.5 at 6 h");
y.thisLoopTime = 24 * 3600e3; near(core.timeBonus(), 4, 1e-12, "time bonus x4 from 12 h (cap)");
near(core.gmRate().toNumber(), (1 + Math.log10(y.panels.cinis.total.toNumber() + 1)) ** 2 * 4, 1e-9, "GM rate formula");
setX(1e17); core.yggReset(); near(core.timeBonus(), 1, 1e-12, "time bonus back to x1 after a reset");

// ---- Radix: burial and the RM pour ----------------------------------------------------------------------------------
globalThis.player = freshPlayer();
const r = globalThis.player.yggdrasil;
r.panels.radix.open = true;
near(core.rxGain().toNumber(), 10 * 0.1 * (3.16e13 / 3e13 * (8.83e10 / 1e11)) ** 0.25, 1e-9, "RX at the first-ending records, 10%");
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

// ---- Ramus: RU from beating the best loop time; branches -------------------------------------------------------------
globalThis.player = freshPlayer({ x: 1e17 });
const m = globalThis.player.yggdrasil;
m.panels.ramus.open = true;
m.thisLoopTime = 7200e3; core.yggReset();
ok(m.panels.ramus.amount.eq(0) && m.panels.ramus.device.stageBest[0] === 7200e3, "first loop only records the time");
setX(1e17); m.thisLoopTime = 3600e3; const ru = core.yggReset().ru;
near(ru.toNumber(), 10 * ((7200 / 3600) ** 2 - 1), 1e-9, "RU = 10 x ((best / this)^2 - 1)");
setX(1e17); m.thisLoopTime = 5000e3; ok(core.yggReset().ru.eq(0), "no RU when the record is not beaten");
ok(core.chooseBranch("EX") && m.panels.ramus.device.switches === 0, "first branch choice is free");
m.panels.ramus.amount = new Decimal(0);
ok(!core.chooseBranch("BP"), "a switch needs RU");
const price = core.branchSwitchCost();
near(price.toNumber(), data.amountAt("ramus", 0.2, core.KNOBS) / 2, 1e-9, "switch price = RU position 0.2, /2 at Ramus milestone 2");
m.panels.ramus.amount = price.times(3);
ok(core.chooseBranch("BP") && m.panels.ramus.device.switches === 1, "switch paid");
near(core.branchSwitchCost().toNumber(), price.toNumber() * 2, 1e-9, "switch price x2 per switch");
ok(m.panels.ramus.device.stageBest[0] === 3600e3, "switching keeps the best time");

// ---- Arbor: MD gain and trials -------------------------------------------------------------------------------------
globalThis.player = freshPlayer();
const a = globalThis.player.yggdrasil;
a.panels.arbor.open = true;
setX(1e20);
const md = core.mdGain(new Decimal(1000)).toNumber();
near(md, Math.floor(5 ** (Math.log10(1e20 / 9e15) - 0.7) * Math.log10(1001) ** 1.5), 1e-9, "MD = 5^(log10(x/9e15) - 0.7) x log10(YG+1)^1.5");
ok(!core.canStartRun("trial-1"), "trial 1 needs its MD total");
a.panels.arbor.total = new Decimal(1e12);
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
u.panels.cinis.amount = new Decimal(1e9);
u.panels.cinis.total = new Decimal(1e9);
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
for (const name of ["yg", "cn", "gm", "rx", "ru", "md", "amExponent", "remnants", "realityShards", "ipExponent", "epExponent",
  "replicanti", "gameSpeed", "tachyons", "dilatedTime", "tt", "galaxyGen", "riftCharge", "pelleCost"]) {
  ok(Number.isFinite(effects.yggEffectLog(name)), `effect ${name} finite`);
}
// Load migration repairs damaged values.
const damaged = normalizeYggCore({ unlocked: "yes", yg: "abc", loops: -3, panels: { cinis: { amount: 5 } }, research: { keep: 1 } });
ok(damaged.unlocked === false && damaged.yg.eq(0) && damaged.loops === 0 && damaged.panels.cinis.amount.eq(5) &&
  damaged.research.keep === 1 && damaged.panels.radix.device.burial.EX === 10, "normalize repairs and keeps other keys");

console.log(`ygg-core-check: ${checks} checks passed`);
