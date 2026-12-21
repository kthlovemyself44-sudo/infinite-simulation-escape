// Research tree and AT checks: 60 nodes, the splits lock, respec refunds, AT pricing, effects, save repair.
// Usage: node tools/ygg-research-check.mjs (engine/ set up with npm ci).
import { check, finish, near, ygg } from "./ygg-test-env.mjs";

const D = value => new Decimal(value);
function freshPlayer() {
  const amount = value => ({ amount: D(value), upgrades: {}, milestones: [], challenges: {}, device: {} });
  globalThis.player = {
    lastUpdate: Date.now(),
    yggdrasil: {
      unlocked: true, yg: D(0), ygTotal: D(0), loops: 0,
      main: { upgrades: {}, milestones: [1, 3] },
      panels: { cinis: amount(1e9), germen: { ...amount(1e9), open: true }, radix: amount(1e9), ramus: amount(1e9), arbor: amount(1e9) },
    },
  };
  return globalThis.player;
}

const state = await ygg("research-state.mjs");
const research = await ygg("research.mjs");
const { yggEffect } = await ygg("effects.mjs");
const { YGGDRASIL_RESEARCH } = await ygg("data.mjs");
const { nodes } = YGGDRASIL_RESEARCH;

// 1. Graph
check("60 nodes", nodes.length === 60);
check("ids yr-1 .. yr-60 in order", nodes.every((node, i) => node.id === `yr-${i + 1}`));
const forks = [1, 2, 3, 4].map(fork => nodes.filter(node => node.fork === fork));
check("4 splits of 3", forks.every(group => group.length === 3));
check("splits on rows 1, 4, 7, 10", forks.every((group, i) => group.every(node => node.tier === [1, 4, 7, 10][i])));
check("split members share their parents", forks.every(group => group.every(node =>
  JSON.stringify(node.requirements) === JSON.stringify(group[0].requirements))));
const last = nodes.find(node => node.id === "yr-60");
check("yr-60 needs yr-54, yr-56 and yr-58 (all)", JSON.stringify(last.requirements) === JSON.stringify([["yr-54"], ["yr-56"], ["yr-58"]]));
check("nodes after a split accept any of its 3", nodes.find(n => n.id === "yr-5").requirements[0].length === 3 &&
  nodes.find(n => n.id === "yr-23").requirements[0].join() === "yr-17,yr-18,yr-19");
const total = nodes.reduce((sum, node) => sum + node.cost, 0);
check("AT total of all 60 = 634 (design)", total === 634, `(${total})`);
const maxHeld = total - forks.reduce((sum, group) => {
  const costs = group.map(node => node.cost);
  return sum + costs.reduce((a, b) => a + b, 0) - Math.max(...costs);
}, 0);
check("max held = 52 nodes, cost <= 561", nodes.length - 8 === 52 && maxHeld <= 561, `(${maxHeld})`);
const { YGGDRASIL_CIRCUIT } = await ygg("data.mjs");
const blocks = YGGDRASIL_CIRCUIT.categories.flatMap(category => category.blocks);
check("32 blocks unlocked by research, 11 free", blocks.filter(b => b.unlock).length === 32 && blocks.filter(b => !b.unlock).length === 11);
check("no block unlocked by a split node", blocks.every(b => !b.unlock || !nodes.find(n => n.id === b.unlock).fork));

// 2. Buying, splits
let player = freshPlayer();
Object.assign(player.yggdrasil, state.yggResearchDefaults());
state.migrateYggResearch(player);
const r = player.yggdrasil.research;
check("defaults: seed yr-1 owned, no AT", r.bought.join() === "yr-1" && research.availableAt() === 0);
check("no AT: yr-2 locked (at)", research.nodeStatus("yr-2").reason === "at");
r.at = 100;
check("yr-2 ready with AT", research.nodeStatus("yr-2").state === "ready");
check("yr-5 locked before its split", research.nodeStatus("yr-5").reason === "requirements");
check("buy yr-2", research.buyNode("yr-2") && r.spentAt === 2);
check("split 1: yr-3 locked", research.nodeStatus("yr-3").reason === "fork" && !research.buyNode("yr-3"));
check("split 1: yr-4 locked", research.nodeStatus("yr-4").reason === "fork");
check("yr-5 open after any split choice", research.nodeStatus("yr-5").state === "ready");
for (const id of ["yr-7", "yr-13", "yr-17"]) research.buyNode(id);
check("split 2: yr-18, yr-19 locked after yr-17", research.nodeStatus("yr-18").reason === "fork" && research.nodeStatus("yr-19").reason === "fork");
check("spentAt follows the bought list", r.spentAt === 2 + 3 + 5 + 6 && research.availableAt() === 100 - 16);
check("cannot buy twice", !research.buyNode("yr-2"));

// 3. Respec: marked now, done at the next Yggdrasil reset, 100% refund
check("respec request marks it", research.requestRespec() && r.respecPending === true);
check("nothing refunded before the reset", r.bought.length === 5);
research.onYggResetResearch();
check("reset: only the seed is left", r.bought.join() === "yr-1" && r.spentAt === 0);
check("reset: all AT back", research.availableAt() === 100 && r.respecPending === false && r.respecs === 1);
check("after respec another split choice is open", research.nodeStatus("yr-3").state === "ready");
research.buyNode("yr-3");
player.yggdrasil.panels.arbor.upgrades["arbor-15"] = 1;
check("arbor-15: respec at once", research.requestRespec() && r.bought.join() === "yr-1" && research.availableAt() === 100);
delete player.yggdrasil.panels.arbor.upgrades["arbor-15"];
player.yggdrasil.main.upgrades["world-32"] = 1;
for (let i = 0; i < 55; i++) research.onYggResetResearch();
check("world-32: +1 AT per reset, at most 50", r.at === 150 && r.loopAt === 50);

// 4. AT prices (kappa = 1): design section 12 table
const price = (code, n) => Number(research.atPrice(code, n).toString());
// The n-th AT price of each track: base x 10^(kappa x step x n), kappa from the design length (data.mjs defaultKnobs).
const data = await ygg("data.mjs");
const knobs = data.defaultKnobs();
const expected = (code, n) => {
  const track = data.LEAF_TRACKS[code];
  return track.base * 10 ** (knobs[track.panel] * track.step * n + data.AT_SCALING[code] * n * n);
};
for (const code of ["CN", "GM", "RX", "RU", "MD"]) {
  check(`${code} AT prices follow base x 10^(kappa x step x n + q x n^2) (1st ${expected(code, 0)}, 30th ${expected(code, 29).toPrecision(4)})`,
    [0, 9, 29].every(n => near(price(code, n), expected(code, n), 1e-6)));
}
player = freshPlayer();
state.migrateYggResearch(player);
const rr = player.yggdrasil.research;
player.yggdrasil.panels.cinis.amount = D(100);
check("buy 1 AT with CN: pays 10", research.buyAt("CN") === 1 && near(player.yggdrasil.panels.cinis.amount.toString(), 90) && rr.at === 1 && rr.atBought.CN === 1);
check("next CN price rose", price("CN") > 10);
const before = rr.at;
const boughtMax = research.buyAt("CN", true);
check("buy max with CN stops when unaffordable", boughtMax > 0 && rr.at === before + boughtMax &&
  player.yggdrasil.panels.cinis.amount.lt(research.atPrice("CN")));
check("closed panel: no AT from RX", !research.canBuyAt("RX") && research.buyAt("RX") === 0);
check("open panel (germen.open): AT from GM", research.canBuyAt("GM"));
rr.at = 200;
const plain = price("GM", 3);
const plainRx = price("RX", 3);
for (const id of ["yr-2", "yr-7", "yr-13", "yr-18"]) research.buyNode(id);
check("yr-18: all AT prices / 10", near(price("GM", 3), plain / 10) && near(price("MD", 0), 0.1));
for (const id of ["yr-23", "yr-24", "yr-29"]) research.buyNode(id);
check("yr-29: CN and GM prices / 2 more, RX not", near(price("GM", 3), plain / 20) && near(price("RX", 3), plainRx / 10));

// 5. Effects through yggEffect
player = freshPlayer();
state.migrateYggResearch(player);
player.yggdrasil.research.at = 300;
for (const id of ["yr-4", "yr-5"]) research.buyNode(id);
check("yggEffect yg = 1.5 x 1.1", near(yggEffect("yg").toString(), 1.65));
check("unrelated hook stays x1", near(yggEffect("ep").toString(), 1));
for (const id of ["yr-6", "yr-12"]) research.buyNode(id);
check("realityShards x10, riftCharge x1.25", near(yggEffect("realityShards").toString(), 10) && near(yggEffect("riftCharge").toString(), 1.25));
player.yggdrasil.unlocked = false;
check("locked: every hook x1", near(yggEffect("yg").toString(), 1) && near(yggEffect("realityShards").toString(), 1));
player.yggdrasil.unlocked = true;
player.yggdrasil.main.milestones = [];
check("research not open (world milestone 1 missing): x1", near(yggEffect("yg").toString(), 1));
player.yggdrasil.main.milestones = [1];
for (const id of ["yr-7", "yr-13", "yr-17"]) research.buyNode(id);
check("researchAdd blockCap +4, gmTimeBonusMax +0.5", research.researchAdd("blockCap") === 4 && research.researchAdd("gmTimeBonusMax") === 0.5);
player.yggdrasil.lastLoopTime = 60 * 1000;
research.buyNode("yr-16");
check("yr-19 not owned (split 2 took yr-17)", !research.ownsResearch("yr-19"));

// 6. Save repair
const old = { lastUpdate: Date.now(), options: {} };
state.migrateYggResearch(old);
check("old save without yggdrasil: defaults added", old.yggdrasil.research.bought.join() === "yr-1" &&
  old.yggdrasil.circuit.blocks.length === 0 && old.yggdrasil.research.at === 0);
const damaged = { lastUpdate: Date.now(), yggdrasil: {
  research: { bought: ["yr-1", "yr-1", "yr-2", "yr-3", "yr-9", "yr-40", "nope"], at: "12", atBought: { CN: -4, XX: 3 } },
  circuit: { blocks: [{ id: 1, type: "wait", column: 0, row: 0 }, { id: 1, type: "and", column: 1, row: 0 },
    { id: 2, type: "bogus", column: 1, row: 1 }, { id: 3, type: "or", column: 0, row: 0 }, { id: 4, type: "not", column: 2, row: 2 }],
  links: [{ from: 1, to: 4 }, { from: 1, to: 4 }, { from: 4, to: 9 }, { from: 4, to: 4 }], paused: 50 } } };
state.migrateYggResearch(damaged);
const dr = damaged.yggdrasil.research;
check("repair: duplicates, unknown ids, second split pick, orphans dropped", dr.bought.join() === "yr-1,yr-2,yr-9");
check("repair: numbers cleaned", dr.at === 12 && dr.atBought.CN === 0 && !("XX" in dr.atBought) && dr.spentAt === 5);
const dc = damaged.yggdrasil.circuit;
check("repair: blocks (duplicate id, bad type, taken cell) dropped", dc.blocks.map(b => b.id).join() === "1,4");
check("repair: links deduplicated, dangling and self links dropped", JSON.stringify(dc.links) === JSON.stringify([{ from: 1, to: 4 }]));
check("repair: pause cleared on load", dc.paused === 0);

finish();
