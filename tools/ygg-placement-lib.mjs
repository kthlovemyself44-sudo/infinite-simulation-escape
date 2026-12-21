// Shared helpers of the placement check and calibration (tools/ygg-placement-check.mjs): panel fixtures (a plausible
// automation circuit per panel, design 12.1), naive layouts (random cells, links within reach) and a seeded
// annealing search. Reads only the pure evaluator (engine/src/own-game/ygg/placement-data.mjs).
import { pathToFileURL } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/u, "$1")), "..");
export const P = await import(pathToFileURL(path.join(root, "engine/src/own-game/ygg/placement-data.mjs")).href);

// [type, settings] per panel, then links as [from index, to index] (1-based ids follow the list order).
const S = (type, settings = {}) => [type, settings];
const CINIS = [S("resource", { resource: "잔해" }), S("can-upgrade", { upgrade: "Cinis" }), S("buy", { upgrade: "Cinis" }),
  S("armageddon"), S("wait"), S("and"), S("ember"), S("remember", { resource: "잔해" })];
const GERMEN = [...CINIS, S("sap"), S("repeat"), S("sequence"), S("not"), S("cycle-time"), S("fill-rift")];
const RADIX = [...GERMEN, S("nutrient"), S("count"), S("every"), S("bury"), S("switch-rift"), S("yggdrasil-gain"),
  S("ygg-reset"), S("rift-charge")];
const RAMUS = [...RADIX, S("growth-ring"), S("personal-best"), S("record", { resource: "RU" }), S("buy-max", { upgrade: "Ramus" })];
const ALL_TYPES = ["resource", "cycle-time", "yggdrasil-gain", "rift-charge", "generator-stage", "reopen", "milestone",
  "can-upgrade", "trial", "offline", "personal-best", "and", "or", "not", "larger", "xor", "wait", "repeat", "sequence",
  "parallel", "every", "wait-until", "armageddon", "ygg-reset", "fill-rift", "switch-rift", "buy", "buy-max", "respec",
  "generator", "bury", "pause", "ember", "sap", "nutrient", "growth-ring", "seed", "diagonal", "combine", "remember",
  "count", "record", "notify"];
const ARBOR = ALL_TYPES.map(type => (type === "buy" || type === "buy-max" || type === "can-upgrade"
  ? S(type, { upgrade: "Arbor Mundi" }) : type === "remember" || type === "record" ? S(type, { resource: "MD" }) : S(type)));

// Links between list positions (1-based): sense -> logic -> act, flow -> act and so on.
const LINKS = {
  cinis: [[1, 6], [2, 6], [6, 3], [5, 4]],
  germen: [[1, 6], [2, 6], [6, 3], [5, 4], [13, 12], [12, 10], [10, 4], [11, 3], [11, 14]],
  radix: [[1, 6], [2, 6], [6, 3], [5, 4], [13, 12], [12, 10], [10, 4], [11, 3], [11, 14], [20, 21], [17, 18],
    [16, 19], [22, 14]],
  ramus: [[1, 6], [2, 6], [6, 3], [5, 4], [13, 12], [12, 10], [10, 4], [11, 3], [11, 14], [20, 21], [17, 18],
    [16, 19], [22, 14], [24, 26], [25, 6]],
};
const byType = list => new Map(list.map(([type], i) => [type, i + 1]));
function arborLinks() {
  const id = byType(ARBOR);
  const pairs = [["resource", "and"], ["can-upgrade", "and"], ["and", "buy"], ["wait", "armageddon"],
    ["cycle-time", "not"], ["not", "repeat"], ["repeat", "buy-max"], ["sequence", "fill-rift"], ["sequence", "switch-rift"],
    ["every", "generator"], ["yggdrasil-gain", "or"], ["or", "ygg-reset"], ["rift-charge", "xor"], ["xor", "wait-until"],
    ["wait-until", "bury"], ["milestone", "larger"], ["larger", "respec"], ["trial", "parallel"], ["parallel", "pause"],
    ["offline", "notify"], ["personal-best", "count"], ["generator-stage", "remember"], ["reopen", "record"]];
  return pairs.map(([a, b]) => [id.get(a), id.get(b)]);
}
export const FIXTURES = {
  cinis: { side: 5, blocks: CINIS, links: LINKS.cinis, rules: ["N1", "N2", "N10"] },
  germen: { side: 5, blocks: GERMEN, links: LINKS.germen, rules: ["N1", "N2", "N3", "N10"] },
  radix: { side: 6, blocks: RADIX, links: LINKS.radix, rules: ["N1", "N2", "N3", "N4", "N5", "N6", "N7", "N8", "N10"] },
  ramus: { side: 7, blocks: RAMUS, links: LINKS.ramus,
    rules: ["N1", "N2", "N3", "N4", "N5", "N6", "N7", "N8", "N9", "N9.ring", "N9.patternOfPatterns", "N9.mixed", "N9.relay", "N10"] },
  arbor: { side: 9, blocks: ARBOR, links: arborLinks(),
    rules: ["N1", "N2", "N3", "N4", "N5", "N6", "N7", "N8", "N9", "N9.ring", "N9.patternOfPatterns", "N9.mixed", "N9.relay", "N10", "N11", "N12"] },
};
const WILD_RULES = { radix: true, ramus: true, arbor: true };
export const WILD_EXTRA = ["cooler", "cooler", "power-cell", "power-cell", "mirror", "damper"];

// Seeded random (mulberry32).
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ctx of a fixture: stage end, its open rules (wild: the stage's wild rules too), every act/flow block with an
// input recent, 300 runs in 10 minutes for repeat blocks (heat), resource fill 0.5, loop 7.
export function fixtureCtx(stage, { wild = false, trial = null, loops = 7, layout = null } = {}) {
  const fixture = FIXTURES[stage];
  const rules = new Set(fixture.rules);
  const order = P.PLACEMENT_STAGES.map(x => x.id);
  if (wild) for (const rule of P.PLACEMENT_RULES.filter(r => r.wild)) {
    if (order.indexOf(stage) >= order.indexOf(rule.stage)) rules.add(rule.id);
  }
  if (trial) rules.add("N11");
  const recent = new Set((layout?.links ?? fixture.links.map(([from, to]) => ({ from, to }))).map(l => l.to));
  layout?.blocks.forEach(b => { if (b.type === "every" || b.type === "wait") recent.add(b.id); });
  const fires = {};
  layout?.blocks.forEach(b => { if (b.type === "repeat") fires[b.id] = 300; else if (b.type === "buy-max") fires[b.id] = 20; });
  return { stage, progress: 1, rules, recent, fires, trial, wild, loops, loopHalf: "first",
    resourceFill: { cn: 0.5, gm: 0.5, rx: 0.5, ru: 0.5, md: 0.5 } };
}

const facingToCentre = (c, r, side) => {
  const m = (side - 1) / 2;
  const dx = m - c;
  const dy = m - r;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? "E" : "W";
  return dy >= 0 ? "S" : "N";
};

// A layout from a cell list (one cell per block, list order).
export function layoutOf(stage, cells, { wild = false, facings = null } = {}) {
  const fixture = FIXTURES[stage];
  const types = [...fixture.blocks, ...(wild ? WILD_EXTRA.map(t => [t, {}]) : [])].slice(0, cells.length);
  return {
    columns: fixture.side, rows: fixture.side, limit: fixture.blocks.length,
    blocks: types.map(([type, settings], i) => ({ id: i + 1, type, settings, column: cells[i][0], row: cells[i][1],
      facing: facings?.[i] ?? facingToCentre(cells[i][0], cells[i][1], fixture.side) })),
    links: fixture.links.map(([from, to]) => ({ from, to })),
  };
}
export const blockCount = (stage, wild) => FIXTURES[stage].blocks.length + (wild ? WILD_EXTRA.length : 0);

function linkExcess(stage, cells, wild) {
  const fixture = FIXTURES[stage];
  const reach = wild && WILD_RULES[stage] ? 2 : 3;
  let excess = 0;
  for (const [a, b] of fixture.links) {
    const d = Math.abs(cells[a - 1][0] - cells[b - 1][0]) + Math.abs(cells[a - 1][1] - cells[b - 1][1]);
    if (d > reach) excess += d - reach;
  }
  return excess;
}
function randomCells(stage, random, wild) {
  const side = FIXTURES[stage].side;
  const all = [];
  for (let r = 0; r < side; r++) for (let c = 0; c < side; c++) all.push([c, r]);
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all.slice(0, blockCount(stage, wild));
}

// Generic seeded annealing over cells (and facings in wild mode). score(cells, facings) -> number (higher better).
export function anneal(stage, score, { seed = 1, steps = 4000, wild = false, start = null, startFacings = null,
  t0 = 0.08, t1 = 0.002 } = {}) {
  const random = rng(seed);
  const side = FIXTURES[stage].side;
  const n = blockCount(stage, wild);
  let cells = start ? start.map(c => [...c]) : randomCells(stage, random, wild);
  let facings = startFacings ? [...startFacings] : cells.map(([c, r]) => facingToCentre(c, r, side));
  let cur = score(cells, facings);
  let best = { value: cur, cells: cells.map(c => [...c]), facings: [...facings] };
  for (let i = 0; i < steps; i++) {
    const t = t0 * (t1 / t0) ** (i / steps);
    const nextCells = cells.map(c => [...c]);
    const nextFacings = [...facings];
    const kind = random();
    const a = Math.floor(random() * n);
    if (wild && kind < 0.2) {
      nextFacings[a] = "NESW"[Math.floor(random() * 4)];
    } else if (kind < 0.6) {
      const b = Math.floor(random() * n);
      [nextCells[a], nextCells[b]] = [nextCells[b], nextCells[a]];
      [nextFacings[a], nextFacings[b]] = [nextFacings[b], nextFacings[a]];
    } else {
      const used = new Set(nextCells.map(([c, r]) => `${c},${r}`));
      const c = Math.floor(random() * side);
      const r = Math.floor(random() * side);
      if (used.has(`${c},${r}`)) continue;
      nextCells[a] = [c, r];
    }
    const value = score(nextCells, nextFacings);
    if (value >= cur || random() < Math.exp((value - cur) / t)) {
      cells = nextCells;
      facings = nextFacings;
      cur = value;
      if (cur > best.value) best = { value: cur, cells: cells.map(c => [...c]), facings: [...facings] };
    }
  }
  return best;
}

// Ratio of a cell list (links over reach cost 0.2 of the cap per cell, as the design's calibration did).
export function ratioScorer(stage, ctxOptions = {}) {
  const wild = ctxOptions.wild === true;
  return (cells, facings) => {
    const layout = layoutOf(stage, cells, { wild, facings });
    const ctx = fixtureCtx(stage, { ...ctxOptions, layout });
    return P.evaluatePlacement(layout, ctx).ratio - 0.2 * linkExcess(stage, cells, wild);
  };
}
// cells may hold only the normal blocks (no wild blocks placed) in a wild ctx.
export function ratioOf(stage, cells, facings, ctxOptions = {}) {
  const layout = layoutOf(stage, cells, { wild: ctxOptions.wild === true, facings });
  return P.evaluatePlacement(layout, fixtureCtx(stage, { ...ctxOptions, layout }));
}
// Naive layout: random cells with every link within reach (annealed on the link excess only).
export function naiveCells(stage, seed, wild = false) {
  const side = FIXTURES[stage].side;
  const found = anneal(stage, cells => -linkExcess(stage, cells, wild), { seed, steps: 1500, wild, t0: 1, t1: 0.05 });
  return { cells: found.cells, facings: found.cells.map(([c, r]) => facingToCentre(c, r, side)) };
}
export function bestLayout(stage, ctxOptions = {}, { seeds = [1, 2, 3], steps = 4000 } = {}) {
  let best = null;
  for (const seed of seeds) {
    const found = anneal(stage, ratioScorer(stage, ctxOptions), { seed, steps, wild: ctxOptions.wild === true });
    if (!best || found.value > best.value) best = found;
  }
  return best;
}
