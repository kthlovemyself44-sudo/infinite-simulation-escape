// Regression check (headless, no browser) of the Yggdrasil loops inside the real engine: what a reset may count and
// clear, saves, the revived Armageddon effects that the engine blocks by a direct doomed check, and the numbers shown
// before the break. Every check here failed in a real play test once.
// Usage: node tools/ygg-progress-check.mjs (engine/ set up with npm ci).
import assert from "node:assert/strict";

const { boot, tick } = await import("./headless/engine.mjs");
const core = await import("@/own-game/ygg/core.mjs");
const coreState = await import("@/own-game/ygg/core-state.mjs");
const revive = await import("@/own-game/ygg/revive.mjs");
const achievements = await import("@/own-game/ygg/achievements.mjs");
const records = await import("@/own-game/ygg/records.mjs");
const hooks = await import("@/own-game/ygg/hooks.mjs");
const { buildYggView, formatYggTime } = await import("@/own-game/ygg/view.mjs");
const { engineActions, syncRiftOrder } = await import("@/own-game/ygg/actions.mjs");
const { RAMUS_STAGE, YGGDRASIL_TRIALS } = await import("@/own-game/ygg/data.mjs");

let failures = 0;
const check = (label, run) => {
  try {
    run();
    console.log(`OK   ${label}`);
  } catch (error) {
    failures++;
    console.log(`FAIL ${label}: ${String(error.message).split("\n").slice(0, 4).join(" ")}`);
  }
};
const REACHED = new Decimal("1e4000000000000000");

// A doomed reality of a finished game with Yggdrasil open, every achievement and perk of the old game earned.
function start(yggUnlocked = true) {
  boot();
  GameUI.dispatch = () => {};
  player.achievementBits = player.achievementBits.map(() => 255);
  player.reality.perks = new Set(GameDatabase.reality.perks.map ? GameDatabase.reality.perks.map(p => p.id) :
    Object.values(GameDatabase.reality.perks).map(p => p.id));
  player.reality.upgradeBits = (1 << 26) - 1;
  player.realities = 100;
  player.celestials.pelle.doomed = true;
  player.yggdrasil.unlocked = yggUnlocked;
  player.isGameEnd = false;
  GameEnd.additionalEnd = 0;
  revive.refreshRevives();
  return player.yggdrasil;
}
const reach = x => { player.celestials.pelle.records.totalAntimatter = x; };
// The given milestones only (the engine reads them through the revive table).
function milestones(panel, list) {
  const s = player.yggdrasil;
  s.panels[panel].open = true;
  s.panels[panel].milestones = list;
  revive.refreshRevives();
}
const own = (id, level = 1) => {
  const [section] = id.split("-");
  const s = player.yggdrasil;
  if (section !== "world") s.panels[section].open = true;
  (section === "world" ? s.main : s.panels[section]).upgrades[id] = level;
};

// ---- resets ----
check("a reset inside a trial before the threshold is a give-up, not a 3-second loop record", () => {
  const s = start();
  s.panels.radix.open = true;
  s.active = YGGDRASIL_TRIALS[0].id;
  s.thisLoopTime = 3000;
  const summary = core.yggReset();
  assert.equal(summary.gains, false);
  assert.equal(s.loops, 0);
  assert.equal(s.active, "");
  assert.ok(!s.bestLoopTime, `best loop time ${s.bestLoopTime}`);
  assert.deepEqual(Object.keys(s.panels.ramus.device.stageBest), []);
  assert.equal(s.recentYg.length, 0);
});

check("a normal reset counts the loop, its time and its YG", () => {
  const s = start();
  reach(REACHED);
  s.thisLoopTime = 600000;
  const summary = core.yggReset();
  assert.equal(summary.gains, true);
  assert.equal(s.loops, 1);
  assert.equal(s.bestLoopTime, 600000);
});

// ---- loop-time records written by a give-up in an older version (record-repair.mjs) ----
// Loops oldest first: [real ms, YG]; a give-up has 0 YG. The records follow the old rule: every loop counted.
function oldSave(loops, { dropped = 0, ruTotal = 0, change = () => {} } = {}) {
  const s = start();
  s.loops = loops.length;
  const times = loops.map(([time]) => time).filter(time => time > 0);
  s.bestLoopTime = times.length ? Math.min(...times) : 0;
  if (s.bestLoopTime) s.panels.ramus.device.stageBest = { 0: Math.max(5000, s.bestLoopTime) };
  s.panels.cinis.open = true;
  s.panels.cinis.total = new Decimal(1e15);
  s.panels.ramus.total = new Decimal(ruTotal);
  s.extras.records = loops.map(([realTime, yg]) => ({ realTime, yg })).slice(dropped).reverse().slice(0, 10);
  s.extras.stats.bestLoopRecords = 9;
  delete s.loopRecordsChecked;
  change(s);
  boot(GameSaveSerializer.serialize(player));
  GameUI.dispatch = () => {};
  return player.yggdrasil;
}
const stageRecord = s => s.panels.ramus.device.stageBest[0];

check("old save: a 3-second give-up is no record; the next real loop earns RU again", () => {
  const s = oldSave([[0, 1], [1800000, 2], [900000, 3], [3000, 0]]);
  assert.equal(s.bestLoopTime, 900000);
  assert.equal(stageRecord(s), 900000);
  assert.equal(s.extras.stats.bestLoopRecords, 2, "achievement 195 counts the two true time records");
  s.panels.ramus.open = true;
  reach(REACHED);
  s.thisLoopTime = 600000;
  const slow = core.ruRate();
  core.yggReset();
  assert.ok(slow.gt(0) && stageRecord(s) === 600000);
  s.thisLoopTime = 60000;
  reach(REACHED);
  core.yggReset();
  assert.ok(core.ruRate().gt(slow), "a better record raises the RU income");
});

check("old save: give-ups only leave no record, and an earned achievement 195 stays", () => {
  const s = oldSave([[4000, 0], [3000, 0]], { change: y => { y.extras.stats.achievements = [195]; } });
  assert.equal(s.bestLoopTime, 0);
  assert.equal(stageRecord(s), undefined);
  assert.ok(achievements.yggAchievementEarned(195));
  assert.equal(s.extras.stats.bestLoopRecords, 9);
});

const older = Array.from({ length: 10 }, (_, i) => [1200000 + i, 5]);
check("old save: true records stay (reached by a rewarded loop, or older than the list)", () => {
  let s = oldSave([[1800000, 2], [4000, 3], [3000, 0], [4500, 1]], { change: y => { y.bestLoopTime = 4000; } });
  assert.equal(s.bestLoopTime, 4000);
  assert.equal(stageRecord(s), 5000);
  s = oldSave([[600000, 4], ...older], { dropped: 1, ruTotal: 50 });
  assert.equal(s.bestLoopTime, 600000);
  assert.equal(stageRecord(s), 600000);
  assert.equal(s.extras.stats.bestLoopRecords, 9, "the count stays when loops are missing from the list");
});

check("old save: a give-up out of the list frees only the stage record that never paid RU", () => {
  const s = oldSave([[3000, 0], ...older], { dropped: 1 });
  assert.equal(s.bestLoopTime, 3000, "cannot be told from a true one: it stays");
  assert.equal(stageRecord(s), 1200000);
});

check("the record repair runs once, and never on a save of this version", () => {
  let s = oldSave([[1800000, 2], [3000, 0]]);
  assert.equal(s.loopRecordsChecked, true);
  s.bestLoopTime = 3000;
  boot(GameSaveSerializer.serialize(player));
  assert.equal(player.yggdrasil.bestLoopTime, 3000);
  s = start();
  reach(REACHED);
  s.thisLoopTime = 600000;
  core.yggReset();
  assert.equal(s.loopRecordsChecked, true);
  assert.equal("loopRecordsChecked" in start(false), false, "nothing is written before Yggdrasil opens");
});

check("the dilation of the last loop's strike does not stay on with kept time studies (world-24)", () => {
  start();
  own("world-24");
  reach(REACHED);
  player.celestials.pelle.upgrades = new Set(Array.from({ length: 23 }, (_, i) => i));
  player.celestials.pelle.progressBits = 31;
  player.dilation.active = true;
  player.dilation.studies = [1];
  core.yggReset();
  assert.equal(PelleStrikes.dilation.hasStrike, false);
  assert.equal(player.dilation.active, false);
});

check("world-17: rifts can be filled while the generator is open from the start", () => {
  start();
  own("world-17");
  reach(REACHED);
  core.yggReset();
  assert.equal(Pelle.hasGalaxyGenerator, true);
  assert.equal(hooks.yggRiftLocked(PelleRifts.vacuum), false);
  PelleRifts.vacuum.reducedTo = 0.5;
  assert.equal(hooks.yggRiftLocked(PelleRifts.vacuum), true, "a rift given up to the generator stays locked");
  start(false);
  player.celestials.pelle.galaxyGenerator.unlocked = true;
  assert.equal(hooks.yggRiftLocked(PelleRifts.vacuum), true, "Yggdrasil locked: as in AD");
});

check("world-17: the root circuit turns and switches rifts by the same lock as the rift buttons", () => {
  start();
  own("world-17");
  reach(REACHED);
  core.yggReset();
  player.celestials.pelle.progressBits = 31;
  for (const rift of PelleRifts.all) { rift.reducedTo = 1; if (rift.isActive) rift.toggle(); }
  assert.equal(Pelle.hasGalaxyGenerator, true);
  assert.equal(engineActions.setRift("허공", true), true);
  assert.equal(PelleRifts.vacuum.isActive, true);
  assert.equal(engineActions.switchRift("부식", ["vacuum"]), true);
  assert.deepEqual([PelleRifts.vacuum.isActive, PelleRifts.decay.isActive], [false, true]);
  PelleRifts.chaos.reducedTo = 0.5;
  assert.equal(engineActions.setRift("혼탁", true), false, "given up to the generator");
  assert.equal(engineActions.switchRift("혼탁", ["decay"]), false);
  assert.equal(PelleRifts.decay.isActive, true, "a refused switch turns nothing off");
});

// Every upgrade and trial, on the lowest records and on high ones: owning it never lowers a value.
check("no upgrade or trial reward lowers a value on a low record (radix-2, ramus-15, Fames trial, arbor-9)", () => {
  const { UPGRADES } = core;
  const lowered = [];
  const env = (x, ex, bp) => ({ x, exLog: ex, bpLog: bp });
  for (const low of [true, false]) {
    const s = start();
    for (const id of ["cinis", "germen", "radix", "ramus", "arbor"]) s.panels[id].open = true;
    s.panels.radix.device.burial = { EX: 30, BP: 30 };
    s.panels.ramus.device.branch = "EX";
    for (const id of Object.keys(s.panels)) s.panels[id].amount = s.panels[id].total = new Decimal(low ? 0 : 1e20);
    s.panels.ramus.amount = new Decimal(1e6);
    s.bestLoopTime = low ? 5 * 86400e3 : 60e3;
    s.thisLoopTime = 60e3;
    s.panels.arbor.device.trialBest = { "trial-1": low ? 0.5 : 1e21 };
    const at = low ? env(9.1e15, 1e10, 1e8) : env(1e22, 1e20, 1e18);
    const values = () => ({
      burial: core.burialValue(at, s).log10(), md: core.mdGain(new Decimal(1e30), at, s).plus(1).log10(), yg: core.ygGainLog(at, s) ?? 0,
      ...Object.fromEntries(["yg", "cn", "cnCap", "gm", "rx", "ru", "md", "remnants", "realityShards", "ipExponent", "epExponent",
        "replicanti", "gameSpeed", "tachyons", "dilatedTime", "tt", "galaxyGen", "riftCharge", "riftEffect", "antimatterExponent"]
        .map(name => [`effect ${name}`, core.coreEffectLog(name)])),
    });
    const compare = (label, before) => {
      const after = values();
      for (const [name, value] of Object.entries(after)) {
        if (!(value >= before[name] - 1e-9)) lowered.push(`${label} (${low ? "low" : "high"}): ${name} ${before[name]} -> ${value}`);
      }
    };
    const base = values();
    for (const id of Object.keys(UPGRADES)) {
      const { section, row } = UPGRADES[id];
      const book = section === "world" ? s.main : s.panels[section];
      const kept = book.upgrades;
      book.upgrades = { ...kept, [id]: row.repeating ? 10 : 1 };
      compare(id, base);
      book.upgrades = kept;
    }
    for (const trial of YGGDRASIL_TRIALS) {
      s.trials = { [trial.id]: 5 };
      compare(trial.id, base);
      s.trials = {};
    }
  }
  assert.equal(lowered.join("; "), "");
});

check("cinis-8: autobuyers start the loop at their smallest interval, not the crunch one", () => {
  start();
  for (const owned of [false, true]) {
    if (owned) own("cinis-8");
    for (const buyer of [Autobuyer.antimatterDimension(1), Autobuyer.tickspeed, Autobuyer.dimboost, Autobuyer.galaxy,
      Autobuyer.bigCrunch]) buyer.reset();
    for (const buyer of [Autobuyer.antimatterDimension(1), Autobuyer.tickspeed, Autobuyer.dimboost, Autobuyer.galaxy]) {
      assert.equal(buyer.data.interval === 100, owned, `${buyer.name} ${buyer.data.interval}`);
    }
    assert.ok(Autobuyer.bigCrunch.data.interval > 100);
  }
});

// ---- saves ----
check("a Ramus stage above 8 survives a save", () => {
  const s = start();
  s.panels.ramus.open = true;
  s.panels.ramus.device.stage = 15;
  coreState.normalizeYggCore(player.yggdrasil);
  assert.equal(player.yggdrasil.panels.ramus.device.stage, 15);
  player.yggdrasil.panels.ramus.device.stage = 999;
  coreState.normalizeYggCore(player.yggdrasil);
  assert.equal(player.yggdrasil.panels.ramus.device.stage, RAMUS_STAGE.max);
});

check("old save on higher goals: milestones once reached stay, in the effects and on the screen", () => {
  const s = start();
  s.main.milestones = [1, 2, 3, 4, 5, 6, 7, 8];
  s.ygTotal = new Decimal(92); // the goal of milestone 8 before the prices were widened (2026-12-22)
  s.panels.cinis.open = true;
  coreState.normalizeYggCore(s);
  for (let i = 0; i < 20; i++) tick(50);
  assert.ok(core.SECTION.world.goals[7].amount > 92);
  assert.ok(core.autobuyerUnlocked("world"));
  assert.deepEqual(player.yggdrasil.main.milestones, [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(buildYggView().milestones.world, [1, 2, 3, 4, 5, 6, 7, 8]);
});

check("times under an hour show seconds (the loop floor of a Ramus stage is 25 s)", () => {
  assert.equal(formatYggTime(25), "25초");
  assert.equal(formatYggTime(409), "6분 49초");
  assert.equal(formatYggTime(7260), "2시간 1분");
});

// ---- buying never stops a loop ----
check("the production cap does not fall inside a loop when the held CN is spent, and starts again with the next", () => {
  const s = start();
  s.panels.cinis.open = true;
  s.panels.cinis.total = new Decimal(1e17);
  s.panels.cinis.amount = new Decimal(1e15);
  s.main.milestones = [1];
  s.panels.cinis.milestones = [1];
  s.panels.cinis.upgrades = { "cinis-4": 1 };
  s.thisLoopTime = 1000;
  const huge = Decimal.pow10(1e25);
  const before = hooks.yggProductionSoftcap(huge).log10();
  s.panels.cinis.amount = new Decimal(0);
  const start0 = hooks.yggProductionSoftcapStart();
  s.thisLoopTime = 2000;
  assert.equal(hooks.yggProductionSoftcap(huge).log10(), before);
  s.thisLoopTime = 0;
  const next = hooks.yggProductionSoftcap(huge).log10();
  assert.ok(next < before && next >= start0);
});

// ---- offline ----
check("cinis-7: CN is made at 100% offline, the other panels at the offline efficiency", () => {
  // One panel at a time: the CN held also strengthens the other chains.
  const made = (panelId, owned) => {
    const s = start();
    s.panels[panelId].open = true;
    s.gens[panelId].bought[0] = 3;
    s.gens[panelId].amount[0] = new Decimal(3);
    if (owned) s.panels.cinis.upgrades["cinis-7"] = 1;
    records.yggOfflineBegin(60000);
    core.yggTick(60000);
    records.yggOfflineEnd();
    return s.panels[panelId].total.toNumber();
  };
  for (const [panelId, factor] of [["cinis", 2], ["germen", 1]]) {
    const base = made(panelId, false);
    assert.ok(base > 0);
    assert.ok(Math.abs(made(panelId, true) / base - factor) < 1e-6, `${panelId} ×${made(panelId, true) / base}`);
  }
});

// ---- achievements ----
check("achievement 202 only for a loop without a panel upgrade", () => {
  const loop = () => { reach(REACHED); player.yggdrasil.thisLoopTime = 60000; core.yggReset(); };
  start();
  records.loopFacts.upgradeSum = -1;
  loop();
  assert.equal(achievements.yggAchievementEarned(202), false, "the handover reset has no loop to compare with");
  own("cinis-1");
  loop();
  assert.equal(achievements.yggAchievementEarned(202), false, "a panel upgrade was bought in this loop");
  loop();
  assert.equal(achievements.yggAchievementEarned(202), true);
});

check("achievement 192 when CN is at its cap, 197 for a loop the circuit ended, 203 on RU ever made", () => {
  const s = start();
  s.panels.cinis.open = true;
  achievements.checkYggAchievements();
  assert.equal(achievements.yggAchievementEarned(192), false);
  s.panels.cinis.amount = new Decimal(core.cnCap());
  achievements.checkYggAchievements();
  assert.equal(achievements.yggAchievementEarned(192), true);
  s.circuit.blocks = Array.from({ length: 20 }, () => ({}));
  reach(REACHED);
  records.recordLoop({ realTime: 1000, byCircuit: true });
  achievements.checkLoopAchievements(records.loopFacts.lastEntry);
  assert.equal(achievements.yggAchievementEarned(197), true);
  s.panels.ramus.open = true;
  s.panels.ramus.amount = new Decimal(0);
  s.panels.ramus.total = new Decimal(1e10);
  achievements.checkYggAchievements();
  assert.equal(achievements.yggAchievementEarned(203), true, "RU already spent still counts");
});

// ---- revived effects: off without the milestone (as in AD), on with it ----
const revived = (label, panel, at, read) => check(`revived: ${label}`, () => {
  start();
  const off = read();
  milestones(panel, [at]);
  const on = read();
  assert.equal(off, false, "without the milestone");
  assert.equal(on, true, "with the milestone");
  // Pre-ending Armageddon: the same as without the milestone.
  start(false);
  player.yggdrasil.panels[panel].milestones = [at];
  revive.refreshRevives();
  assert.equal(read(), false, "Yggdrasil locked");
});
revived("start antimatter of achievements 37/54/55/78", "cinis", 5, () => Currency.antimatter.startingValue.gt(100));
revived("achievement 104 start EX", "cinis", 5, () => Currency.infinityPoints.startingValue.gte(5e25));
revived("achievement 133 opens the infinity challenges", "cinis", 5, () => InfinityChallenge(8).isUnlocked);
revived("achievement 111: a dimension boost keeps the antimatter", "cinis", 5, () => {
  player.antimatter = new Decimal(1e50);
  softReset(0);
  return player.antimatter.eq(1e50);
});
revived("achievement 143: a galaxy keeps the dimension boosts", "cinis", 5, () => {
  player.dimensionBoosts = 9;
  player.galaxies = 0;
  AntimatterDimension(8).amount = new Decimal(1e6);
  AntimatterDimension(8).bought = 1e4;
  manualRequestGalaxyReset(false);
  assert.equal(player.galaxies, 1);
  return player.dimensionBoosts === 9;
});
revived("achievement 95: a crunch keeps the replicanti", "cinis", 5, () => {
  player.replicanti.unl = true;
  player.replicanti.amount = new Decimal(1e30);
  player.break = true;
  player.antimatter = new Decimal("1e400");
  player.records.thisInfinity.maxAM = new Decimal("1e400");
  player.records.thisEternity.maxAM = new Decimal("1e400");
  bigCrunchReset(true);
  return player.replicanti.amount.gte(1e30);
});
revived("the EX multiplier can be bought", "cinis", 7, () => {
  player.infinityPoints = new Decimal(1e30);
  const before = player.IPMultPurchases;
  InfinityUpgrade.ipMult.purchase();
  return player.IPMultPurchases > before;
});
revived("passive EX", "cinis", 7, () => new Decimal(InfinityUpgrade.ipGen.effectValue).gt(0));
revived("the BP multiplier can be bought", "germen", 2, () => {
  player.eternityPoints = new Decimal(1e30);
  const before = player.epmultUpgrades;
  EternityUpgrade.epMult.purchase();
  return player.epmultUpgrades > before;
});
revived("dilation upgrade 3 multiplies TP", "radix", 5, () => {
  player.dilation.rebuyables[3] = 3;
  return new Decimal(DilationUpgrade.tachyonGain.effectValue).eq(27);
});
revived("reality upgrade 13: time dimension autobuyers", "radix", 8, () => Autobuyer.timeDimension(1).isUnlocked);
revived("start BP perks", "radix", 11, () => Currency.eternityPoints.startingValue.gt(0));
revived("perk 30: a dimension boost resets nothing", "radix", 11, () => {
  AntimatterDimension(1).amount = new Decimal(77);
  softReset(0);
  return AntimatterDimension(1).amount.eq(77);
});
revived("perk 100: dilation upgrade autobuyers", "radix", 11, () => Autobuyer.dilationUpgrade(1).isUnlocked);
revived("the seal slot from the start of a loop", "ramus", 3, () => Glyphs.activeSlotCount === 1);
revived("the stored game time can be used", "ramus", 12, () => {
  player.celestials.effarig.unlockBits = 255;
  return Enslaved.canRelease(true) && Enslaved.canModifyGameTimeStorage;
});
revived("TP during dilation (Bellum memory)", "arbor", 8, () => {
  player.celestials.ra.unlockBits = 2 ** 28 - 1;
  player.dilation.active = true;
  player.dilation.studies = [1];
  player.dilation.tachyonParticles = new Decimal(0);
  player.antimatter = new Decimal("1e90000");
  player.records.thisEternity.maxAM = new Decimal("1e90000");
  player.infinityPoints = new Decimal("1e4000");
  player.records.thisEternity.maxIP = new Decimal("1e4000");
  tick(50);
  return player.dilation.tachyonParticles.gt(0);
});

// ---- numbers ----
check("numbers past 1.8e308 are not \"Infinite\" before the break in a Yggdrasil loop", () => {
  start();
  player.break = false;
  GameUI.initialized = true;
  ui.formatPreBreak = true;
  assert.notEqual(format(new Decimal("1e500")), "Infinite");
  player.yggdrasil.unlocked = false;
  assert.equal(format(new Decimal("1e500")), "Infinite", "before Yggdrasil as in AD");
});

check("amounts past 2^53 neither stop nor hang a purchase (late loops)", () => {
  start();
  milestones("germen", [2]);
  milestones("radix", [8]);
  player.break = true;
  player.eternityPoints = Decimal.pow10(1e26);
  EternityUpgrade.epMult.buyMax(true);
  assert.ok(player.epmultUpgrades > 1e15 && player.epmultUpgrades <= Number.MAX_SAFE_INTEGER, `${player.epmultUpgrades}`);
  assert.ok(player.eternityPoints.gte(0));
  EternityUpgrade.epMult.buyMax(true);
  buyMaxTimeDimension(1);
  assert.ok(player.dimensions.time[0].bought > 1e15 && player.dimensions.time[0].bought <= Number.MAX_SAFE_INTEGER);
  BreakInfinityUpgrade.autobuyMaxDimboosts.isBought = true;
  player.dimensionBoosts = 10;
  AntimatterDimension(8).amount = new Decimal(1.2345678e18);
  requestDimensionBoost(true);
  assert.ok(player.dimensionBoosts > 1e16, `${player.dimensionBoosts}`);
});

check("a rift never fills with a negative amount past e9e15", () => {
  start();
  player.celestials.pelle.progressBits = 63;
  const rift = PelleRifts.recursion;
  for (const mantissa of [1, 1.01, 3, 9.9]) {
    rift.totalFill = new Decimal(0);
    player.eternityPoints = Decimal.fromMantissaExponent_noNormalize(mantissa, 3e24);
    rift.rift.active = true;
    rift.fill(50);
    assert.ok(rift.totalFill.gt(0), `mantissa ${mantissa}: ${rift.totalFill.mantissa}`);
    assert.ok(player.eternityPoints.exponent >= 1e24, `EP ${player.eternityPoints}`);
  }
});

check("past e9e15 a rift costs the share it is filled with, as far as the digits show it", () => {
  start();
  player.celestials.pelle.progressBits = 31;
  const rift = PelleRifts.vacuum;
  const pay = (value, ms) => {
    rift.totalFill = new Decimal(0);
    rift.reducedTo = 1;
    player.celestials.pelle.rifts.vacuum.active = true;
    Currency.infinityPoints.value = Decimal.fromMantissaExponent_noNormalize(...value);
    rift.fill(ms);
    assert.ok(rift.totalFill.gt(0));
    return Currency.infinityPoints.value;
  };
  let left = pay([5, 9e15], 1000);
  assert.ok(Math.abs(left.mantissa - 4.85) < 1e-9 && left.exponent === 9e15, `5e9e15 -> ${left.mantissa}e${left.exponent}`);
  left = pay([1.01, 9e15], 1000);
  assert.ok(Math.abs(left.mantissa - 9.797) < 1e-9 && left.exponent === 9e15 - 1, `one digit down: ${left.mantissa}`);
  left = pay([5, 1e22], 1000);
  assert.ok(Math.abs(left.mantissa - 4.85) < 1e-9 && left.exponent === 1e22, `5e1e22 -> ${left.mantissa}`);
  left = pay([1.01, 1e22], 1000);
  assert.ok(left.mantissa === 1 && left.exponent === 1e22, `the exponent cannot show it: ${left.mantissa}e${left.exponent}`);
});

check("rifts turned on by hand keep the order of the presses, also while the circuit is locked", () => {
  for (const [first, second, left] of [["paradox", "vacuum", "vacuum"], ["vacuum", "paradox", "paradox"]]) {
    const s = start();
    player.celestials.pelle.progressBits = 63;
    PelleRifts.decay.toggle();
    PelleRifts.decay.toggle();
    PelleRifts[first].toggle();
    PelleRifts[second].toggle();
    syncRiftOrder(s.circuit.riftOrder);
    assert.equal(engineActions.switchRift("부식", s.circuit.riftOrder), true);
    assert.equal(PelleRifts.all.filter(rift => rift.isActive).map(rift => rift.config.key).sort().join(),
      [left, "decay"].sort().join());
  }
});

// ---- screens ----
const generatorsPanel = (await import("@/components/own-game/YggdrasilGenerators.vue")).default;
check("the generator rows draw on the first update (the global mixin updates before created())", () => {
  start();
  player.yggdrasil.panels.cinis.open = true;
  player.yggdrasil.ygTotal = new Decimal(10);
  const vm = { panelId: "cinis", supported: true, ...generatorsPanel.data(), ...generatorsPanel.methods };
  generatorsPanel.beforeCreate?.call(vm);
  vm.update();
  assert.equal(vm.rows.length, 3);
  assert.deepEqual(vm.rows.map(row => row.name.match(/\d단/gu)), [["1단"], ["2단"], ["3단"]]);
});

check("panel amounts and effects past 1.8e308 stay readable (Decimal, not Infinity)", () => {
  const s = start();
  s.panels.cinis.open = true;
  s.panels.cinis.amount = new Decimal("1e340");
  s.panels.cinis.total = new Decimal("1e340");
  assert.ok(new Decimal(buildYggView().balances.cinis).eq("1e340"));
  assert.ok(new Decimal(core.upgradeEffect("cinis-2", 85)).gt("1e339"));
  assert.equal("radix" in buildYggView().nextGains, false, "RX comes from its chain, not from a reset");
});

console.log(`\n${failures ? `FAILED (${failures})` : "all passed"}`);
process.exitCode = failures ? 1 : 0;
