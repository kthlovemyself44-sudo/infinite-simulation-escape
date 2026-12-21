// Node check of the Cinis / Germen / Radix generator chains (engine/src/own-game/ygg/generators.mjs): prices per group
// of 10, the buy-10 bonus, one / ten / max buying, the exact chain integration, the reset (amounts back to the bought
// counts, bought kept), the starter generator, old-save migration and the UI view shape.
// Run from the repository root after the engine is set up: node tools/ygg-generator-check.mjs
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const load = file => import(pathToFileURL(path.join(root, file)).href);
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
const core = await load("engine/src/own-game/ygg/core.mjs");
const gens = await load("engine/src/own-game/ygg/generators.mjs");
const data = await load("engine/src/own-game/ygg/data.mjs");

let checks = 0;
let failed = 0;
const check = (name, fn) => {
  try {
    fn();
    checks++;
    console.log(`OK   ${name}`);
  } catch (error) {
    failed++;
    console.log(`FAIL ${name}: ${error.message}`);
  }
};
const near = (actual, expected, tolerance, message) =>
  assert.ok(Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)), `${message}: ${actual} vs ${expected}`);

globalThis.PelleUpgrade = { singles: [] };
function freshPlayer() {
  const ygg = yggCoreDefaults();
  ygg.unlocked = true;
  ygg.panels.cinis.open = true;
  return {
    yggdrasil: ygg,
    reality: { realityMachines: Decimal.pow10(1100) },
    celestials: { pelle: {
      doomed: true, remnants: 0, realityShards: new Decimal(0), upgrades: new Set(), rebuyables: {}, rifts: {},
      progressBits: 0, galaxyGenerator: { unlocked: false, spentGalaxies: 0, generatedGalaxies: 0, phase: 0 },
      records: { totalAntimatter: Decimal.pow10(9e15), totalInfinityPoints: Decimal.pow10(3.16e13),
        totalEternityPoints: Decimal.pow10(8.83e10) },
    } },
  };
}
const s = () => globalThis.player.yggdrasil;

check("API names", () => {
  assert.deepEqual(gens.GENERATOR_PANELS, ["cinis", "germen", "radix"]);
  for (const name of ["generatorView", "buyGenerator", "buyMaxAllGenerators", "generatorAutobuyer", "setGeneratorAutobuyer"]) {
    assert.equal(typeof gens[name], "function", name);
  }
});

check("prices: one price per group of 10, x the tier cost multiplier after each 10, AD scaling past 1e308", () => {
  for (const id of gens.GENERATOR_PANELS) {
    for (const tier of [1, 2, 3]) {
      const base = Math.log10(data.GEN_BASE_COST[`${id}-${tier}`]);
      const step = Math.log10(data.GEN_COST_MULT[`${id}-${tier}`]);
      // Past 1e308 each further group costs COST_SCALING_STEP x more than the plain multiplier gives (AD).
      const first = Math.ceil((308 - base) / step);
      near(gens.generatorCostLog(id, tier, 10 * first), base + first * step, 1e-9, `${id} ${tier} first group past 1e308`);
      near(gens.generatorCostLog(id, tier, 10 * (first + 2)), base + (first + 2) * step + 3, 1e-9, `${id} ${tier} scaling`);
      near(gens.generatorCostLog(id, tier, 0), base, 1e-12, `${id} ${tier} first`);
      near(gens.generatorCostLog(id, tier, 9), base, 1e-12, `${id} ${tier} 10th`);
      near(gens.generatorCostLog(id, tier, 10), base + step, 1e-12, `${id} ${tier} 11th`);
      near(gens.generatorCostLog(id, tier, 25), base + 2 * step, 1e-12, `${id} ${tier} 26th`);
    }
  }
});

check("a new panel gets one tier-1 generator; locked panels give an empty view", () => {
  globalThis.player = freshPlayer();
  assert.equal(gens.generatorView("germen").unlocked, false);
  assert.equal(gens.generatorView("germen").rows.length, 0);
  core.yggTick(1000, 1000);
  assert.deepEqual(s().gens.cinis.bought, [1, 0, 0]);
  assert.ok(s().gens.cinis.amount[0].eq(1));
  assert.deepEqual(s().gens.germen.bought, [0, 0, 0]);
});

check("view rows: tier, name, amount, bought, mult, rate, cost, canBuy, tenCost, canBuyTen, toNextTen", () => {
  globalThis.player = freshPlayer();
  core.yggTick(1000, 1000);
  const view = gens.generatorView("cinis");
  assert.equal(view.unlocked, true);
  assert.equal(view.resourceCode, "CN");
  assert.equal(view.rows.length, 3);
  const row = view.rows[0];
  for (const key of ["tier", "name", "amount", "bought", "mult", "rate", "cost", "canBuy", "tenCost", "canBuyTen", "toNextTen"]) {
    assert.ok(key in row, key);
  }
  assert.equal(row.name, data.GENERATOR_NAMES.cinis[0]);
  assert.equal(row.toNextTen, 9);
  near(row.tenCost.toNumber(), row.cost.toNumber() * 9, 1e-12, "ten cost = price x left in the group");
});

check("buy one / ten / max spend the panel resource and count", () => {
  globalThis.player = freshPlayer();
  core.yggTick(1000, 1000);
  const panel = s().panels.cinis;
  const price = gens.generatorCost("cinis", 1, 1).toNumber();
  panel.amount = new Decimal(price * 100);
  assert.equal(gens.buyGenerator("cinis", 1, "one"), 1);
  near(panel.amount.toNumber(), price * 99, 1e-12, "one");
  assert.equal(gens.buyGenerator("cinis", 1, "ten"), 8, "ten fills the group (2 bought -> 10)");
  near(panel.amount.toNumber(), price * 91, 1e-12, "ten");
  assert.equal(s().gens.cinis.bought[0], 10);
  const next = gens.generatorCost("cinis", 1, 10).toNumber();
  panel.amount = new Decimal(next * 13.5);
  assert.equal(gens.buyGenerator("cinis", 1, "max"), 10 + Math.floor((13.5 - 10) * next / gens.generatorCost("cinis", 1, 20).toNumber()));
  assert.ok(panel.amount.gte(0));
  panel.amount = new Decimal(0);
  assert.equal(gens.buyGenerator("cinis", 2, "one"), 0, "nothing without the price");
  assert.equal(gens.buyGenerator("radix", 1, "max"), 0, "closed panel");
});

check("buy-10 bonus: x GEN_BONUS per 10 bought", () => {
  globalThis.player = freshPlayer();
  core.yggTick(1000, 1000);
  s().gens.cinis.bought = [25, 0, 0];
  near(gens.generatorMultLog("cinis", 1), 2 * Math.log10(data.GEN_BONUS.cinis), 1e-12, "25 bought = 2 bonuses");
});

check("chain integration is exact (polynomial of the time)", () => {
  globalThis.player = freshPlayer();
  core.yggTick(1, 1);
  const chain = s().gens.cinis;
  chain.bought = [3, 2, 1];
  chain.amount = [new Decimal(3), new Decimal(2), new Decimal(1)];
  s().panels.cinis.amount = new Decimal(0);
  s().loops = 60; // a huge CN cap
  const p1 = gens.generatorOutput("cinis").toNumber() / 3;
  const r = data.GEN_RATE.cinis;
  const t = 1000;
  core.yggTick(t * 1000, t * 1000);
  const expected = p1 * (3 * t + 2 * r * t * t / 2 + 1 * r * r * t ** 3 / 6);
  near(s().panels.cinis.total.toNumber(), expected, 1e-6, "CN made");
  near(chain.amount[0].toNumber(), 3 + 2 * r * t + r * r * t * t / 2, 1e-9, "tier 1 amount");
  near(chain.amount[1].toNumber(), 2 + r * t, 1e-9, "tier 2 amount");
});

check("CN stops at its holding cap", () => {
  globalThis.player = freshPlayer();
  core.yggTick(1, 1);
  s().gens.cinis.amount = [new Decimal(1e30), new Decimal(0), new Decimal(0)];
  const cap = core.cnCap(0); // read before the tick: reaching CN milestones raises it afterwards
  core.yggTick(1e6, 1e6);
  assert.ok(s().panels.cinis.amount.eq(cap), `${s().panels.cinis.amount} vs ${cap}`);
  assert.ok(s().panels.cinis.total.eq(cap));
});

check("Yggdrasil reset: amounts back to the bought counts, bought kept, Radix keeps its burial value", () => {
  globalThis.player = freshPlayer();
  const y = s();
  y.panels.germen.open = true;
  y.panels.radix.open = true;
  core.yggTick(1, 1);
  y.gens.germen.bought = [12, 4, 0];
  y.gens.germen.amount = [new Decimal(1e9), new Decimal(1e4), new Decimal(0)];
  const rx = core.burialValue();
  const before = y.panels.radix.amount;
  core.yggReset();
  assert.deepEqual(y.gens.germen.bought, [12, 4, 0]);
  assert.ok(y.gens.germen.amount[0].eq(12) && y.gens.germen.amount[1].eq(4));
  assert.ok(rx.gt(0) && y.gens.radix.buried.eq(rx), "burial value kept");
  assert.ok(y.panels.radix.amount.eq(before), "no RX on the reset (the chain makes it)");
});

check("old save without chains: defaults, then one starter generator per open chain panel", () => {
  const old = yggCoreDefaults();
  delete old.gens;
  old.unlocked = true;
  old.panels.cinis.open = true;
  old.panels.germen.open = true;
  old.panels.germen.amount = new Decimal(5e6);
  const fixed = normalizeYggCore(old);
  assert.deepEqual(fixed.gens.cinis.bought, [0, 0, 0]);
  globalThis.player = { ...freshPlayer(), yggdrasil: fixed };
  core.yggTick(1, 1);
  assert.deepEqual(fixed.gens.germen.bought, [1, 0, 0]);
  assert.ok(fixed.panels.germen.amount.gte(5e6), "resources kept");
  const damaged = yggCoreDefaults();
  damaged.gens.radix = { bought: [-3, "x", 2.5], amount: ["1e5", null], auto: "yes" };
  const repaired = normalizeYggCore(damaged);
  assert.deepEqual(repaired.gens.radix.bought, [0, 0, 0]);
  assert.ok(repaired.gens.radix.amount[0].eq(1e5));
  assert.deepEqual(repaired.gens.radix.auto, [false, false, false]);
});

check("autobuyer toggles; it buys only once the panel's autobuyer is unlocked", () => {
  globalThis.player = freshPlayer();
  core.yggTick(1, 1);
  gens.setGeneratorAutobuyer("cinis", 1, true);
  assert.deepEqual(gens.generatorAutobuyer("cinis", 1), { unlocked: false, on: true });
  assert.deepEqual(gens.generatorAutobuyer("cinis", 2), { unlocked: false, on: false });
  assert.equal(gens.generatorAutobuyer("ramus", 1), null);
  s().panels.cinis.amount = new Decimal(1e4);
  core.yggTick(1, 1);
  assert.equal(s().gens.cinis.bought[0], 1, "locked autobuyer does not buy");
  gens.setGeneratorAutobuyer("cinis", 1, false);
  assert.equal(gens.generatorAutobuyer("cinis", 1).on, false);
});

console.log(`${checks} passed, ${failed} failed`);
if (failed) process.exit(1);
