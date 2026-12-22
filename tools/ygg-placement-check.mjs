// Root circuit placement checks (circuit-placement-design.md): determinism, bounds, no dominant layout, trials and
// wild mode against their targets, the cached effect provider, offline reading the saved layout, the firing record,
// wild switching at the reset, presets, save cleaning, hint and glitch schedules.
// Usage: node tools/ygg-placement-check.mjs [--quick] (engine/ set up with npm ci).
import { check, finish, ygg } from "./ygg-test-env.mjs";
import * as L from "./ygg-placement-lib.mjs";

const quick = process.argv.includes("--quick");
const P = L.P;
const STEPS = quick ? 1500 : 3000;
const avg = list => list.reduce((a, b) => a + b, 0) / list.length;

// ---- data ----
check("18 effect hooks, all existing names", new Set(Object.values(P.PLACEMENT_CHANNELS).map(c => c.hook)).size === 18);
check("normal rules N1-N12, wild rules W1-W17", P.PLACEMENT_RULES.filter(r => !r.wild).length === 12 &&
  P.PLACEMENT_RULES.filter(r => r.wild).length === 17);
check("6 wild-only blocks, 6 slots", P.WILD_BLOCKS.length === 6 && P.WILD_BLOCK_SLOTS === 6);
check("wild ceiling lowered to 1.5 (decision 6), knee below it", P.SOFTCAPS.wild.ceiling === 1.5 && P.SOFTCAPS.wild.totalKnee < 1.5);
check("exact shapes (W10) open in Radix (decision 5)", P.PLACEMENT_RULES.find(r => r.id === "W10").stage === "radix");

// ---- determinism ----
{
  const n = L.naiveCells("arbor", 7);
  const layout = L.layoutOf("arbor", n.cells, { facings: n.facings });
  const ctx = L.fixtureCtx("arbor", { layout });
  const a = JSON.stringify(P.evaluatePlacement(layout, ctx));
  const b = JSON.stringify(P.evaluatePlacement(layout, ctx));
  const shuffled = { ...layout, blocks: [...layout.blocks].reverse() };
  check("same layout, same result (byte for byte)", a === b);
  check("block order does not matter", JSON.stringify(P.evaluatePlacement(shuffled, ctx).hooks) === JSON.stringify(JSON.parse(a).hooks));
  check("placement key is stable", P.placementKey(layout, ctx) === P.placementKey(shuffled, ctx));
  const wctx = L.fixtureCtx("arbor", { layout, wild: true, loops: 12 });
  check("wild: seeded per loop (same loop, same obstacles)", JSON.stringify(P.obstacleCells(9, 12)) === JSON.stringify(P.obstacleCells(9, 12)) &&
    JSON.stringify(P.evaluatePlacement(layout, wctx)) === JSON.stringify(P.evaluatePlacement(layout, wctx)));
  check("seeded() is the same on every call", P.seeded(40, "weak") === P.seeded(40, "weak") && P.seeded(40, "weak") !== P.seeded(41, "weak"));
}

// ---- bounds ----
{
  let ok = true;
  let worst = "";
  for (const stage of ["cinis", "germen", "radix", "ramus", "arbor"]) {
    for (let seed = 1; seed <= (quick ? 4 : 10); seed++) {
      const n = L.naiveCells(stage, 500 + seed, stage !== "cinis" && stage !== "germen");
      for (const options of [{}, { wild: true }, { trial: { id: "trial-5", completions: seed % 5 } }, { wild: true, trial: { id: "trial-1", completions: 0 } }]) {
        if (options.wild && (stage === "cinis" || stage === "germen")) continue;
        const r = L.ratioOf(stage, n.cells, n.facings, options);
        const ceiling = options.wild ? (options.trial ? P.SOFTCAPS.trial.wildCeiling : P.SOFTCAPS.wild.ceiling) : 1;
        const floor = options.wild ? P.SOFTCAPS.wild.negativeFloor : 0;
        const finite = Object.values(r.hooks).every(Number.isFinite);
        const expOk = !options.trial || Object.entries(r.channels).every(([id, c]) =>
          P.PLACEMENT_CHANNELS[id].kind !== "exponent" || c.final <= r.total.cap * P.SOFTCAPS.trial.exponentChannelMax + 1e-12);
        if (!(r.ratio <= ceiling + 1e-9 && r.ratio >= floor - 1e-9 && finite && expOk)) {
          ok = false;
          worst = `${stage} ${JSON.stringify(options)} ${r.ratio}`;
        }
      }
    }
  }
  check("every ratio within its floor and ceiling, hooks finite, trial exponent channels capped", ok, worst);
}

// ---- targets: best layouts, trials, wild ----
const best = {};
for (const stage of ["cinis", "radix", "ramus", "arbor"]) {
  best[stage] = L.bestLayout(stage, {}, { seeds: [1, 2], steps: STEPS });
  const r = L.ratioOf(stage, best[stage].cells, best[stage].facings).ratio;
  check(`${stage}: an annealed layout reaches the cap (>= 95%)`, r >= 0.95, `(${(100 * r).toFixed(0)}%)`);
}
{
  const naive = [];
  for (let s = 1; s <= 12; s++) {
    const n = L.naiveCells("ramus", 600 + s);
    naive.push(L.ratioOf("ramus", n.cells, n.facings).ratio);
  }
  check("Ramus naive layouts are well below the cap (25-60%)", avg(naive) > 0.25 && avg(naive) < 0.6, `(${(100 * avg(naive)).toFixed(0)}%)`);
}
{
  // No dominant layout: independent searches reach the cap with different cells and different channel mixes.
  const runs = [3, 4, 5].map(seed => L.anneal("ramus", L.ratioScorer("ramus"), { seed, steps: STEPS }));
  const values = runs.map(run => L.ratioOf("ramus", run.cells, run.facings).ratio);
  const same = (a, b) => a.cells.filter((cell, i) => cell[0] === b.cells[i][0] && cell[1] === b.cells[i][1]).length / a.cells.length;
  const overlap = Math.max(same(runs[0], runs[1]), same(runs[0], runs[2]), same(runs[1], runs[2]));
  check("no dominant layout: 3 searches all near the cap", values.every(v => v >= 0.9), `(${values.map(v => (100 * v).toFixed(0)).join("/")}%)`);
  check("no dominant layout: those layouts share under 35% of their cells", overlap < 0.35, `(${(100 * overlap).toFixed(0)}%)`);
  const top = run => Object.entries(L.ratioOf("ramus", run.cells, run.facings).channels).sort((a, b) => b[1].final - a[1].final)
    .slice(0, 3).map(([id]) => id).sort().join(",");
  check("no dominant layout: channel mixes differ", new Set(runs.map(top)).size >= 2, `(${runs.map(top).join(" | ")})`);
  const asArbor = L.ratioOf("arbor", best.arbor.cells, best.arbor.facings, {}).ratio;
  check("the Arbor best layout is not best under an Omen trial", L.ratioOf("arbor", best.arbor.cells, best.arbor.facings,
    { trial: { id: "trial-1", completions: 0 } }).ratio < asArbor - 0.2);
}
{
  // Pestis strengthened (decision 4): a normal best layout keeps about 60%.
  const kept = [];
  for (const seed of [1, 2, 3].slice(0, quick ? 2 : 3)) {
    const found = L.bestLayout("arbor", {}, { seeds: [seed + 10], steps: STEPS });
    kept.push(L.ratioOf("arbor", found.cells, found.facings, { trial: { id: "trial-3", completions: 0 } }).ratio);
  }
  check("Pestis: the normal best layout keeps about 60% (50-70%)", avg(kept) >= 0.5 && avg(kept) <= 0.7, `(${kept.map(v => (100 * v).toFixed(0)).join("/")}%)`);
  const refit = L.bestLayout("arbor", { trial: { id: "trial-3", completions: 0 } }, { seeds: [21], steps: STEPS });
  const back = L.ratioOf("arbor", refit.cells, refit.facings, { trial: { id: "trial-3", completions: 0 } }).ratio;
  check("Pestis: a layout made for it gets back above 75%", back >= 0.75, `(${(100 * back).toFixed(0)}%)`);
}
{
  // Wild: careless layouts keep a floor of about 20% in every wild panel (saturating penalties, 2026-12-21), and the
  // best stays under the lowered ceiling (decision 6, about 140%).
  for (const stage of ["radix", "ramus", "arbor"]) {
    const naive = [];
    for (let s = 1; s <= (quick ? 8 : 20); s++) {
      const n = L.naiveCells(stage, 300 + s);
      naive.push(L.ratioOf(stage, n.cells, n.facings, { wild: true }).ratio);
    }
    check(`wild ${stage}: naive layouts about 20% (15-32%)`, avg(naive) >= 0.15 && avg(naive) <= 0.32, `(${(100 * avg(naive)).toFixed(0)}%)`);
  }
  const wbest = L.bestLayout("radix", { wild: true }, { seeds: [1, 2], steps: STEPS + 1000 });
  const w = L.ratioOf("radix", wbest.cells, wbest.facings, { wild: true });
  check("wild Radix: the best layout is above 110% and under the ceiling", w.ratio >= 1.1 && w.ratio <= P.SOFTCAPS.wild.ceiling,
    `(${(100 * w.ratio).toFixed(0)}%)`);
  if (!quick) {
    const abest = L.bestLayout("arbor", { wild: true }, { seeds: [1], steps: STEPS + 1000 });
    const a = L.ratioOf("arbor", abest.cells, abest.facings, { wild: true }).ratio;
    check("wild Arbor: the best layout stays about 140% (125-145%)", a >= 1.25 && a <= 1.45, `(${(100 * a).toFixed(0)}%)`);
  }
  const asNormal = L.ratioOf("radix", best.radix.cells, best.radix.facings, { wild: true }).ratio;
  check("wild: the normal best layout loses value in wild mode", asNormal < 1, `(${(100 * asNormal).toFixed(0)}%)`);
}

// ---- hint search and glitch schedule ----
{
  const n = L.naiveCells("arbor", 9);
  const layout = L.layoutOf("arbor", n.cells, { facings: n.facings });
  const ctx = L.fixtureCtx("arbor", { layout });
  const steps = P.hintSearchSteps(layout, ctx);
  let next = steps.next();
  let count = 0;
  while (!next.done) { count++; next = steps.next(); }
  const empty = 81 - layout.blocks.length;
  check("hint search: one move per block, at most 8 blocks x empty cells", count === next.value.evals && count <= 8 * empty, `(${count})`);
  check("hint search equals the one-shot search", JSON.stringify(next.value.best) === JSON.stringify(P.hintSearch(layout, ctx).best));
  check("hint search: the suggested move does not lose value", next.value.best.gain >= 0);
  const a = P.ambientGlitch(12, 3, 0.4);
  check("ambient glitch: seeded, gap >= 20 s, length <= 1.2 s, 1-5 cells",
    JSON.stringify(a) === JSON.stringify(P.ambientGlitch(12, 3, 0.4)) && a.gap >= 20 && a.duration <= 1.2 && a.cells >= 1 && a.cells <= 5);
  check("ambient glitch: more stress, sooner", P.ambientGlitch(12, 3, 1).gap < P.ambientGlitch(12, 3, 0).gap);
}

// ---- the game glue: provider, cache, offline, firing record, wild switch, presets, save cleaning ----
{
  const { provideYggCore } = await ygg("actions.mjs");
  const state = await ygg("research-state.mjs");
  const tick = await ygg("circuit-tick.mjs");
  const effects = await ygg("effects.mjs");
  const pl = await ygg("placement.mjs");
  const levels = { "world-31": 1 };
  provideYggCore({
    upgradeLevel: id => levels[id] ?? 0,
    hasMilestone: (panel, n) => (panel === "world" ? [1, 3].includes(n) : panel === "cinis" && n <= 3),
    isPanelOpen: id => id === "world" || id === "cinis",
  });
  const { yggCoreDefaults } = await ygg("core-state.mjs");
  globalThis.player = { lastUpdate: Date.now(), yggdrasil: { ...yggCoreDefaults(), unlocked: true, loops: 5, thisLoopTime: 1000,
    lastLoop: { time: 60000, yg: new Decimal(0), x: 0 }, extras: { stats: { achievements: [] } } } };
  globalThis.player.yggdrasil.main.milestones = [1, 3];
  state.migrateYggResearch(globalThis.player);
  const c = globalThis.player.yggdrasil.circuit;
  check("old save: placement fields get their defaults", c.wild.on === false && c.presets.length === 3 && c.glitch === true &&
    c.codex.pairs.length === 0 && c.hint.lastAnalyse === null);
  c.blocks = [{ id: 1, type: "ember", column: 0, row: 0, settings: {}, facing: "S" },
    { id: 2, type: "every", column: 2, row: 2, settings: { amount: 1 } }, { id: 3, type: "buy", column: 3, row: 2, settings: {} }];
  c.links = [{ from: 2, to: 3 }];
  let evaluations = 0;
  const stop = pl.onPlacementChange(() => evaluations++);
  tick.tickYggCircuit(1000, false);
  const first = pl.placementCache();
  check("provider: the layout gives effects through the registry", first.result && effects.yggEffectLog("cn") > 0,
    `(cn log ${effects.yggEffectLog("cn")})`);
  check("provider hook names: the 18 channels", pl.HOOK_NAMES.length === 18 && Object.keys(first.hooks).every(n => pl.HOOK_NAMES.includes(n)));
  const before = evaluations;
  for (let i = 0; i < 5; i++) tick.tickYggCircuit(1000, false);
  check("no recomputation while nothing that matters changed (within a 10 s slot)", evaluations - before <= 1, `(${evaluations - before})`);
  // Offline: the same saved layout and the same key.
  const keyOnline = pl.placementCache().key;
  tick.tickYggCircuit(10000, true);
  check("offline evaluation reads the saved layout", pl.placementCache().layout.blocks === c.blocks);
  check("offline: the layout part of the key is unchanged", pl.placementCache().key.split("#").slice(1, 5).join("#") ===
    keyOnline.split("#").slice(1, 5).join("#"));
  // Firing record and recency.
  pl.noteFired(3, 4);
  check("firing record: last time and runs in 10 minutes", c.fired[3].last === c.clock && c.fired[3].buckets.reduce((a, b) => a + b, 0) >= 4);
  // Wild switch: pending until the reset.
  check("wild switch needs world-31", pl.requestWild(true) && c.wild.pending === true && c.wild.on === false && pl.wildPending());
  pl.applyPlacementReset({ gains: true });
  check("wild mode starts at the next reset", c.wild.on === true && !pl.wildPending());
  pl.applyPlacementReset({ gains: true });
  check("a wild reset counts a wild loop and achievement 211", c.wild.loops === 1 &&
    globalThis.player.yggdrasil.extras.stats.achievements.includes(211));
  check("wild-only cooler unlocks with wild mode", pl.isPlacementBlockUnlocked("cooler") && !pl.isPlacementBlockUnlocked("breaker"));
  check("open rules for the guide: N1, N2, N10 and N8 (world-31) in Cinis", pl.openPlacementRules("normal").map(r => r.id).join(",") === "N1,N2,N8,N10",
    `(${pl.openPlacementRules("normal").map(r => r.id).join(",")})`);
  check("open rules for the guide: no wild rules before Radix", pl.openPlacementRules("wild").length === 0);
  pl.requestWild(false);
  pl.applyPlacementReset({ gains: true });
  check("switching off also waits for the reset", c.wild.on === false);
  // Presets: save, export, import, load.
  pl.savePreset(0, "자원");
  const text = pl.exportPreset(0);
  check("export: ygg-circuit-v1: prefix", text.startsWith("ygg-circuit-v1:"));
  const imported = pl.importPreset(1, text);
  check("import: same blocks and links", imported.ok && JSON.stringify(c.presets[1].blocks) === JSON.stringify(c.presets[0].blocks) &&
    c.presets[1].name === "자원");
  check("import refuses other text", pl.importPreset(2, "hello").ok === false && c.presets[2] === null);
  const bad = JSON.parse(new TextDecoder().decode(Buffer.from(text.slice(15), "base64")));
  bad.blocks.push({ id: 9, type: "nope", column: 4, row: 4 });
  const dropped = pl.importPreset(2, `ygg-circuit-v1:${Buffer.from(JSON.stringify(bad)).toString("base64")}`);
  check("import drops unknown kinds and says how many", dropped.ok && dropped.dropped === 1);
  c.blocks = [];
  c.links = [];
  const loaded = pl.loadPreset(0);
  check("load replaces the board; loaded blocks start as just fired", c.blocks.length === 3 && loaded.off === 1 &&
    c.blocks.every(b => c.fired[b.id]?.last === c.clock));
  // Save cleaning: damaged fields repaired, facing kept, wild blocks kept apart from the normal cap.
  globalThis.player.yggdrasil.circuit = { ...c, wild: "x", presets: [{ blocks: "bad" }, 3], fired: { 99: {} },
    blocks: [...c.blocks.map(b => ({ ...b, facing: "N" })), { id: 50, type: "cooler", column: 4, row: 4, facing: "W" }] };
  state.migrateYggResearch(globalThis.player);
  const d = globalThis.player.yggdrasil.circuit;
  check("save cleaning: damaged placement fields repaired", d.wild.on === false && d.presets[1] === null &&
    Array.isArray(d.presets[0].blocks) && !d.fired[99]);
  check("save cleaning: facing and wild blocks kept", d.blocks.every(b => b.facing) && d.blocks.some(b => b.type === "cooler"));
  // Story clues: opened by progress, read = seen, unknown ids dropped by the save cleaning.
  check("story clues: none open at the start", pl.storyClues("arbor").length === 0 && pl.storyClues("ramus").length === 0);
  d.wild.loops = 5;
  const open = pl.storyClues("arbor").map(clue => clue.id);
  check("story clues: 5 wild loops open the first lock clue", open.join(",") === "clue-lock-1", `(${open.join(",")})`);
  d.wild.best.wild = 1;
  check("story clues: wild records open more", pl.storyClues("arbor").length === 3);
  check("story clues: reading marks them seen once", pl.markCluesSeen(["clue-lock-1", "clue-lock-1", "nope"]) === 1 &&
    d.codex.seen.join(",") === "clue-lock-1");
  globalThis.player.yggdrasil.circuit = { ...d, codex: { ...d.codex, seen: ["clue-lock-1", "x"] } };
  state.migrateYggResearch(globalThis.player);
  check("save cleaning: unknown seen clues dropped", globalThis.player.yggdrasil.circuit.codex.seen.join(",") === "clue-lock-1");
  stop();
}
// ---- story clues: data ----
{
  const { YGGDRASIL_CIRCUIT } = await ygg("data.mjs");
  const names = YGGDRASIL_CIRCUIT.categories.flatMap(c => c.blocks.map(b => b.name));
  const shapeLabels = { ring: "고리", fullRing: "완전 고리", butterfly: "나비", star: "별" };
  const targets = { pair: Object.keys(P.AMP_PAIRS), shape: Object.keys(shapeLabels), lock: P.COMBO_LOCKS.map(l => l.id) };
  check("story clues: every target exists", P.PLACEMENT_CLUES.every(c => targets[c.about.kind]?.includes(c.about.id)));
  check("story clues: every combo lock has one", P.COMBO_LOCKS.every(l => P.PLACEMENT_CLUES.some(c => c.about.id === l.id)));
  const named = P.PLACEMENT_CLUES.filter(c => {
    const label = c.about.kind === "pair" ? P.PLACEMENT_CHANNELS[P.AMP_PAIRS[c.about.id]].label
      : c.about.kind === "lock" ? P.COMBO_LOCKS.find(l => l.id === c.about.id).name : shapeLabels[c.about.id];
    return names.some(n => c.text.includes(n)) || c.text.includes(label);
  });
  check("story clues: no block name, result or lock name stated (indirect)", named.length === 0, named.map(c => c.id).join(" "));
  const tree = ["나무", "뿌리", "가지", "잎", "줄기", "씨앗", "열매", "숲", "세계수"];
  check("story clues: plain wording, no tree theme", P.PLACEMENT_CLUES.every(c => !tree.some(w => c.text.includes(w))));
  check("story clues: unlock kinds are progress (milestones, loops, wild loops, wild records)",
    P.PLACEMENT_CLUES.every(c => ["milestone", "loops", "wildLoops", "wildBest"].includes(c.unlock.kind)));
}
check("wild switch text names the wild ceiling", P.PLACEMENT_TEXT.wildConfirmOn.includes(`최대 ${P.SOFTCAPS.wild.ceiling}배`));
finish();
