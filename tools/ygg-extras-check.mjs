// Checks of the yggdrasil EXTRAS modules (engine/src/own-game/ygg) in Node, without a browser:
// unlock gating of the old-screen content, the 183 revive items, the ending flags (live in every lane), stats,
// records, offline rules and achievements. Run from the repository root after the engine is restored:
//   node tools/ygg-extras-check.mjs
// The "@/" alias is resolved to engine/src and "@/continuation" to a stub whose review flag comes from
// YGG_FLAG (the script runs itself once outside and once inside the ?review=yggdrasil lane; the endings act in both).
import { registerHooks } from "node:module";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import assert from "node:assert/strict";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.resolve(here, "../engine/src");

if (process.env.YGG_CHILD !== "1") {
  let failed = false;
  for (const flag of ["0", "1"]) {
    const run = spawnSync(process.execPath, [fileURLToPath(import.meta.url)],
      { env: { ...process.env, YGG_CHILD: "1", YGG_FLAG: flag }, encoding: "utf8" });
    process.stdout.write(run.stdout);
    process.stderr.write(run.stderr);
    if (run.status !== 0) failed = true;
  }
  console.log(failed ? "ygg-extras-check: FAILED" : "ygg-extras-check: all passed");
  process.exit(failed ? 1 : 0);
}

// --- Module resolution: "@/x" -> engine/src/x, "@/continuation" -> stub -------------------------------------
const stub = `export const isYggdrasilReview = ${process.env.YGG_FLAG === "1"}; export const isOwnerDevice = false;`;
const SRC = pathToFileURL(src + "/").href;
const STUB = "data:text/javascript," + encodeURIComponent(stub);
registerHooks({
  resolve(spec, ctx, next) {
    if (spec === "@/continuation") return { url: STUB, shortCircuit: true };
    if (spec.startsWith("@/")) return next(new URL(spec.slice(2), SRC).href, ctx);
    return next(spec, ctx);
  },
});

// --- Engine globals the modules read at call time --------------------------------------------------------------
const { default: Decimal } = await import(pathToFileURL(path.resolve(src, "../node_modules/break_infinity.js/dist/break_infinity.esm.js")).href);
globalThis.Decimal = Decimal;
// endState = base (from the antimatter record) + additionalEnd, as in game-end.js.
globalThis.GameEnd = { removeAdditionalEnd: false, additionalEnd: 0, creditsClosed: false, creditsEverClosed: false,
  base: 0, get endState() { return this.base + this.additionalEnd; } };
// The stored save of slot 0 (GameStorage.readRootText / writeRootText), JSON instead of the engine's encoding.
let storedRoot = "";
globalThis.GameSaveSerializer = { serialize: JSON.stringify, deserialize: JSON.parse };
globalThis.GameStorage = { currentSlot: 0, readRootText: () => storedRoot, writeRootText: text => { storedRoot = text; } };
const purse = () => ({ value: new Decimal(0), gte(x) { return this.value.gte(x); },
  purchase(c) { if (this.value.lt(c)) return false; this.value = this.value.minus(c); return true; },
  add(x) { this.value = this.value.plus(x); }, subtract(x) { this.value = this.value.minus(x); } });
globalThis.Currency = { infinityPoints: purse(), realityShards: purse(), timeTheorems: purse() };
globalThis.Replicanti = { areUnlocked: true, amount: new Decimal(1) };

const ygg = await import(pathToFileURL(path.join(src, "own-game/ygg/extras-state.mjs")).href);
// The core's real state (core-state.mjs): milestones are reached by panel totals, as in the game.
const { yggCoreDefaults } = await import(pathToFileURL(path.join(src, "own-game/ygg/core-state.mjs")).href);
const { YGGDRASIL_SECTIONS } = await import(pathToFileURL(path.join(src, "own-game/ygg/data.mjs")).href);
function freshPlayer() {
  const player = {
    celestials: { pelle: { doomed: true, records: { totalAntimatter: new Decimal(0) } } },
    infinityUpgrades: new Set(), eternityUpgrades: new Set(), infinityPoints: new Decimal(1e10),
    eternityPoints: new Decimal(1e10), dimensionBoosts: 3, isGameEnd: false,
    timestudy: { theorem: new Decimal(0), studies: [] }, dilation: { dilatedTime: new Decimal(0),
      tachyonParticles: new Decimal(0) }, replicanti: { galaxies: 0 },
    yggdrasil: yggCoreDefaults(),
  };
  ygg.mergeYggExtras(player);
  return player;
}
globalThis.player = freshPlayer();

const imp = name => import(pathToFileURL(path.join(src, "own-game/ygg", name)).href);
const data = await imp("revives-data.mjs");
const revive = await imp("revive.mjs");
const old = await imp("old-screens.mjs");
const ending = await imp("ending.mjs");
const records = await imp("records.mjs");
const ach = await imp("achievements.mjs");
const effects = await imp("effects.mjs");
await imp("extras.mjs");

let checks = 0;
const check = (name, fn) => { fn(); checks++; };
const reviewLane = process.env.YGG_FLAG === "1";
// Reaches the highest listed milestone of each panel through its total (the lower ones come with it) and opens the
// panels; panels not listed stay closed with nothing reached.
const setMilestones = map => {
  const fresh = yggCoreDefaults();
  Object.assign(player.yggdrasil, { unlocked: true, main: fresh.main, panels: fresh.panels, ygTotal: new Decimal(0) });
  for (const section of YGGDRASIL_SECTIONS) {
    const top = Math.min(section.goals.length, Math.max(0, ...(map[section.id] ?? [])));
    const total = top ? new Decimal(section.goals[top - 1].amount) : new Decimal(0);
    if (section.id === "world") player.yggdrasil.ygTotal = total;
    else Object.assign(player.yggdrasil.panels[section.id], { open: true, total });
  }
};

// 1. Revives: 183 engine items, each assigned exactly once, at a real milestone of its panel.
check("revive count", () => {
  const all = data.REVIVE_PANELS.flatMap(p => data.YGGDRASIL_REVIVES[p].flatMap(item => item.engine));
  assert.equal(all.length, 183);
  assert.equal(new Set(all).size, 183);
  const ids = data.REVIVE_PANELS.flatMap(p => data.YGGDRASIL_REVIVES[p].map(item => item.id));
  assert.deepEqual(ids, ["C1", "C2", "C3", "G1", "G2", "G3", "G4", "R1", "R2", "R3", "R4", "R5",
    "M1", "M2", "M3", "M4", "M5", "M6", "A1", "A2", "A3", "A4", "A5"]);
  const milestoneCount = { cinis: 8, germen: 11, radix: 14, ramus: 18, arbor: 22 };
  for (const p of data.REVIVE_PANELS) {
    for (const item of data.YGGDRASIL_REVIVES[p]) assert.ok(item.at >= 1 && item.at <= milestoneCount[p], item.id);
  }
});
check("nothing revived before yggdrasil opens", () => {
  globalThis.player = freshPlayer();
  revive.refreshRevives();
  for (const item of revive.reviveItems()) for (const id of item.engine) assert.equal(revive.isRevived(id), false);
  const list = [1, 2, 3];
  assert.equal(revive.withoutRevived("perk", list), list, "the same array when nothing is revived");
  assert.equal(revive.revivedMechanic("galaxies"), false);
});
check("milestones revive their items only", () => {
  setMilestones({ cinis: [1, 2, 3, 4, 5], radix: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] });
  revive.refreshRevives();
  assert.deepEqual(player.yggdrasil.extras.revived, ["C1", "C2", "R1", "R2", "R3", "R4"]);
  assert.equal(revive.revivedMechanic("galaxies"), true);
  assert.equal(revive.revivedMechanic("dtMults"), true);
  assert.equal(revive.isRevived("achievement:37"), true);
  assert.equal(revive.isRevived("perk:204"), true);
  assert.equal(revive.revivedMechanic("IPMults"), false, "C3 needs Cinis milestone 7");
  const perks = revive.withoutRevived("perk", [10, 999]);
  assert.deepEqual(perks, [999]);
  assert.equal(revive.withoutRevived("perk", [10, 999]), perks, "one shared result per list until the revived set changes");
  setMilestones(Object.fromEntries(data.REVIVE_PANELS.map(p => [p, Array.from({ length: 22 }, (_, i) => i + 1)])));
  revive.refreshRevives();
  assert.equal(player.yggdrasil.extras.revived.length, 23);
  assert.notEqual(revive.withoutRevived("perk", [10, 999]), perks, "rebuilt after the revived set changed");
});

// 2. Old-screen unlocks: each gated on its milestone.
check("old-screen gating", () => {
  globalThis.player = freshPlayer();
  setMilestones({});
  assert.equal(old.yggChargedInfinity("timeMult"), false);
  assert.equal(old.yggChargedEternity(5), false);
  assert.equal(old.germenCardsOpen(), false);
  assert.equal(old.yggStudiesOpen(), false);
  assert.equal(old.pelleBranchOpen(), false);
  assert.equal(old.yggPelleCapRaise(), 0);
  assert.equal(old.oldScreenEffect("antimatter"), undefined);
  setMilestones({ cinis: [6], germen: [8], radix: [7], ramus: [7], arbor: [15] });
  assert.equal(old.yggChargedInfinity("timeMult"), true);
  assert.equal(old.yggChargedInfinity("passiveGen"), false, "only the 4 design cards");
  assert.equal(old.yggChargedEternity(6), true);
  assert.equal(old.yggChargedEternity(2), false);
  assert.ok(old.germenCardsOpen() && old.yggStudiesOpen() && old.pelleBranchOpen());
});
check("old-screen effects and purchases", () => {
  player.infinityUpgrades.add("timeMult");
  player.yggdrasil.panels.cinis.amount = new Decimal(99);
  assert.equal(Number(old.oldScreenEffect("antimatter")), 10);
  assert.ok(effects.yggEffect("antimatter").eq(10), "registered through registerYggEffect");
  Currency.infinityPoints.value = new Decimal("1e200");
  assert.equal(old.buyReplicantiSpeed(), true);
  assert.equal(old.replicantiSpeedLevel(), 1);
  assert.equal(old.replicantiSpeedCap(), 25);
  player.yggdrasil.panels.radix.upgrades["radix-10"] = 1;
  assert.equal(old.replicantiSpeedCap(), 30);
  assert.ok(effects.yggEffect("replicanti").eq(2));
  Currency.realityShards.value = new Decimal("1e150");
  assert.equal(old.buyPelleBranch(), true);
  assert.equal(old.yggPelleCapRaise(), 1);
  player.timestudy.studies = [221, 222, 231];
  Currency.timeTheorems.value = new Decimal(5000);
  assert.equal(old.buyYggStudy(306), false, "306 needs 223, 224, 232");
  assert.equal(old.buyYggStudy(305), true);
  assert.equal(old.yggStudyBought(305), true);
  old.yggStudiesOnRespec();
  assert.ok(Currency.timeTheorems.value.eq(5000), "respec refunds the TT");
  assert.equal(old.yggStudyBought(305), false);
});

// 3. Ending flags.
check("first ending opens yggdrasil at the engine's new-game point", () => {
  globalThis.player = freshPlayer();
  ending.noteLoadedSave();
  ending.yggEndingTick(0.5);
  assert.notEqual(player.yggdrasil.unlocked, true, "nothing before the ending");
  player.isGameEnd = true;
  ending.yggEndingTick(13.4);
  assert.notEqual(player.yggdrasil.unlocked, true, "nothing before the engine's new-game point (credits play first)");
  ending.yggEndingTick(13.5);
  assert.equal(player.yggdrasil.unlocked, true);
  assert.equal(player.yggdrasil.extras.endingSeen, true);
  assert.equal(player.isGameEnd, false);
  assert.equal(ending.yggEndingDone(), true);
  assert.equal(ending.yggEndingView.notice, true);
  ending.yggEndingView.notice = false;
});
check("a save loaded in the ending plays the credits once (from CREDITS_START), then opens yggdrasil", () => {
  globalThis.player = freshPlayer();
  player.isGameEnd = true;
  storedRoot = JSON.stringify({ current: 0, saves: { 0: { isGameEnd: true, yggdrasil: { extras: { creditsSeen: false } } } } });
  Object.assign(GameEnd, { base: 1.07, additionalEnd: 0 });
  ending.noteLoadedSave();
  ending.yggEndingTick(GameEnd.endState);
  assert.notEqual(player.yggdrasil.unlocked, true, "the credits play first");
  assert.ok(Math.abs(GameEnd.endState - ending.YGG_CREDITS_AT_END_STATE) < 1e-9, "from the credits, not the collapse");
  assert.equal(player.yggdrasil.extras.creditsSeen, true);
  assert.equal(JSON.parse(storedRoot).saves[0].yggdrasil.extras.creditsSeen, true, "the mark is in the stored save");
  assert.equal(JSON.parse(storedRoot).saves[0].isGameEnd, true, "nothing else of the stored save changes");
  GameEnd.additionalEnd = 13.4 - GameEnd.base;
  ending.yggEndingTick(GameEnd.endState);
  assert.notEqual(player.yggdrasil.unlocked, true, "still the credits");
  GameEnd.additionalEnd = 13.5 - GameEnd.base;
  ending.yggEndingTick(GameEnd.endState);
  assert.equal(player.yggdrasil.unlocked, true, "handed over at the usual point");
  assert.equal(player.yggdrasil.extras.endingSeen, true);
  assert.equal(player.isGameEnd, false);
  assert.equal(ending.yggEndingView.notice, true);
  ending.yggEndingView.notice = false;
  ending.yggEndingTick(0);
  assert.equal(ending.yggEndingView.notice, false, "only once");
});
check("a save whose credits already played opens yggdrasil on its first ending tick", () => {
  for (const isGameEnd of [true, false]) {
    // isGameEnd false: the stored save is from before endState 1 and the mark was written into it later.
    globalThis.player = freshPlayer();
    player.isGameEnd = isGameEnd;
    player.yggdrasil.extras.creditsSeen = true;
    Object.assign(GameEnd, { base: 1.01, additionalEnd: 0 });
    ending.noteLoadedSave();
    player.isGameEnd = true;
    ending.yggEndingTick(GameEnd.endState);
    assert.equal(player.yggdrasil.unlocked, true, "no second run of the credits");
    assert.equal(ending.yggEndingView.notice, true);
    ending.yggEndingView.notice = false;
  }
  Object.assign(GameEnd, { base: 0, additionalEnd: 0 });
  // A save loaded before the ending, or one already opened, is left alone.
  globalThis.player = freshPlayer();
  ending.noteLoadedSave();
  ending.yggEndingTick(1.2);
  assert.notEqual(player.yggdrasil.unlocked, true);
  globalThis.player = freshPlayer();
  player.yggdrasil.unlocked = true;
  player.yggdrasil.extras.endingSeen = true;
  player.isGameEnd = true;
  ending.noteLoadedSave();
  ending.yggEndingTick(0);
  assert.equal(ending.yggEndingView.notice, false);
});
check("second ending after 25 trial completions", () => {
  globalThis.player = freshPlayer();
  setMilestones({});
  player.yggdrasil.trials = { "trial-1": 5, "trial-2": 5, "trial-3": 5, "trial-4": 5, "trial-5": 4 };
  ending.yggSecondEndingTick();
  assert.equal(ending.yggEndingView.second, false);
  player.yggdrasil.trials["trial-5"] = 5;
  ending.yggSecondEndingTick();
  assert.equal(ending.yggEndingView.second, true);
  {
    assert.equal(player.yggdrasil.extras.secondEndingSeen, true, "marked seen when it starts (a reload does not replay it)");
    const t0 = ending.yggEndingView.startedAt;
    assert.equal(ending.secondEndingPhase(t0), "lines");
    assert.equal(ending.secondEndingPhase(t0 + 6 * 2600 + 1600), "credits");
    assert.equal(ending.secondEndingPhase(t0 + 6 * 2600 + 1600 + ending.SECOND_CREDITS_MS), "title");
    assert.equal(ending.secondEndingProgress(), 1);
    assert.equal(ending.secondEndingLines(ending.yggEndingView.startedAt), 1);
    assert.equal(ending.secondEndingLines(ending.yggEndingView.startedAt + 60000), 6);
    ending.finishSecondEnding();
    assert.equal(player.yggdrasil.extras.secondEndingSeen, true);
    ending.yggSecondEndingTick();
    assert.equal(ending.yggEndingView.second, false, "plays once");
  }
});

// 4. Stats, records, offline, achievements.
check("records keep the last 10 loops and the stats", () => {
  globalThis.player = freshPlayer();
  setMilestones({ world: [5] });
  player.yggdrasil.loops = 12;
  for (let i = 1; i <= 12; i++) {
    records.recordLoop({ realTime: 3600000 / i, yg: i * 10, exponent: 9e15, record: i % 2 === 0, timeRecord: i % 3 === 0, burial: 10 });
  }
  const ex = player.yggdrasil.extras;
  assert.equal(ex.records.length, 10);
  assert.equal(ex.records[0].yg, 120);
  assert.equal(ex.stats.bestYg, 120);
  assert.equal(ex.stats.bestLoopRecords, 4, "only best loop TIMES count (achievement 195), not YG or antimatter records");
  assert.equal(records.recentLoopsOpen(), true);
  const st = records.yggStats();
  assert.equal(st.loops, 12);
  assert.equal(st.trials, 0);
});
check("offline: 24 h cap and 6 resets per hour", () => {
  globalThis.player = freshPlayer();
  assert.equal(records.yggOfflineBegin(200000), 200000, "closed: unchanged");
  records.yggOfflineEnd();
  setMilestones({});
  assert.equal(records.yggOfflineBegin(200000), 86400);
  let allowed = 0;
  while (records.yggOfflineResetAllowed() && allowed < 1000) { records.recordLoop({ realTime: 1000, yg: 1 }); allowed++; }
  assert.equal(allowed, 144);
  records.yggOfflineEnd();
  assert.equal(records.yggOfflineResetAllowed(), true);
  assert.equal(records.yggOfflineEfficiency(), 0.5);
  player.yggdrasil.panels.arbor.upgrades["arbor-16"] = 1;
  assert.equal(records.yggOfflineEfficiency(), 1);
});
check("achievements", () => {
  globalThis.player = freshPlayer();
  setMilestones({ cinis: [1], germen: [1], radix: [1], ramus: [1], arbor: [1] });
  player.yggdrasil.loops = 1;
  player.yggdrasil.ygTotal = new Decimal(1e8);
  ach.checkYggAchievements();
  for (const id of [191, 198, 206]) assert.ok(ach.yggAchievementEarned(id), String(id));
  assert.equal(ach.yggAchievementEarned(208), false);
  // The achievement part of the YG multiplier (the core adds its own world milestones on top).
  assert.equal(Number(ach.achievementEffect("yg")), 1.1 * 1.2);
  assert.ok(effects.yggEffectLog("yg") >= Math.log10(1.1 * 1.2) - 1e-12, "folded into the registry");
  ach.checkLoopAchievements({ realTime: 13 * 3600 * 1000, burial: 50 });
  assert.ok(ach.yggAchievementEarned(193) && ach.yggAchievementEarned(194));
});

check("restore progress and replays", () => {
  globalThis.player = freshPlayer();
  player.records = { fullGameCompletions: 0 };
  setMilestones({});
  player.yggdrasil.trials = { "trial-1": 5, "trial-2": 5 };
  assert.equal(ending.secondEndingProgress(), 10 / 25);
  assert.equal(ending.replaySecondEnding(), false, "no replay before it was seen");
  player.yggdrasil.extras.secondEndingSeen = true;
  assert.equal(ending.secondEndingProgress(), 1);
  {
    assert.equal(ending.replaySecondEnding(), true);
    ending.finishSecondEnding();
    assert.equal(player.yggdrasil.extras.secondEndingSeen, true);
    player.yggdrasil.extras.endingSeen = true;
    assert.equal(ending.replayFirstEnding(), true);
    ending.stopFirstReplay();
  }
});

console.log(`${reviewLane ? "review lane" : "normal lane"}: ${checks} checks passed`);
