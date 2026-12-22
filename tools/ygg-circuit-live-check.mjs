// Root circuit on the real engine (headless): blocks whose result depends on the engine's clock, resets and rifts.
// ygg-circuit-check.mjs tests the blocks on a stub; this one drives gameLoop online (50 ms ticks) and offline.
// Usage: node tools/ygg-circuit-live-check.mjs (engine/ set up with npm ci). The save folder comes from YGG_SAVES or
// ../infinite-simulation-escape-saves next to the repository; skipped with a note when it is missing.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const saves = process.env.YGG_SAVES || path.resolve(root, "..", "infinite-simulation-escape-saves");
const file = path.join(saves, "sim-jump-game-end.txt");
if (!fs.existsSync(file)) {
  console.log("SKIPPED: no save folder (set YGG_SAVES)");
  process.exit(0);
}
process.env.SIM_QUERY = "?review=yggdrasil";
const { boot } = await import("./headless/engine.mjs");
const ygg = name => import(pathToFileURL(path.join(root, "engine", "src", "own-game", "ygg", name)).href);
const core = await ygg("core.mjs");
const actions = await ygg("actions.mjs");
const { markCircuitLoad } = await ygg("circuit-session.mjs");
const { YGGDRASIL_RESEARCH, YGGDRASIL_CIRCUIT } = await ygg("data.mjs");
const placement = await ygg("placement.mjs");
const { facingToCentre } = await ygg("placement-state.mjs");

let failed = 0;
let passed = 0;
const check = (name, ok, detail = "") => {
  if (ok) passed++; else failed++;
  console.log(`${ok ? "OK  " : "FAIL"} ${name}${ok ? "" : ` ${detail}`}`);
};

// Every loop starts past the reset threshold, so only the circuit decides when it ends.
core.registerYggResetHook("live-check", () => {
  player.celestials.pelle.records.totalAntimatter = Decimal.pow10(1e16);
});

let clock = 0;
const engineNow = Date.now;
Date.now = () => Math.max(clock, engineNow());
const online = seconds => {
  for (let i = 0; i < Math.round(seconds * 20); i++) {
    clock = Date.now() + 50;
    player.lastUpdate = clock - 50;
    gameLoop();
  }
};
const offline = (seconds, slice = 30000) => {
  for (let t = 0; t < seconds * 1000; t += slice) {
    clock = Date.now() + slice;
    gameLoop(slice);
  }
};
function start() {
  const save = GameSaveSerializer.deserialize(fs.readFileSync(file, "utf8").trim());
  save.yggdrasil = { unlocked: true };
  save.isGameEnd = false;
  boot(GameSaveSerializer.serialize(save));
  GameUI.dispatch = () => {};
  const y = player.yggdrasil;
  for (const panel of Object.values(y.panels)) panel.open = true;
  y.research.bought = YGGDRASIL_RESEARCH.nodes.map(node => node.id);
  y.main.upgrades = { "world-31": 1 };
  player.celestials.pelle.records.totalAntimatter = Decimal.pow10(1e16);
}
// blocks: [id, type, column, row, settings]
function board(blocks, links = []) {
  const circuit = player.yggdrasil.circuit;
  circuit.blocks = blocks.map(([id, type, column, row, settings = {}]) => ({ id, type, column, row, settings, facing: "E" }));
  circuit.links = links.map(([from, to]) => ({ from, to }));
  Object.assign(circuit, { memory: {}, paused: 0, runs: {}, fired: {} });
}
const counted = id => player.yggdrasil.circuit.memory[id]?.n ?? 0;

start();
online(1);

// ---- Personal best: true for a step wherever the block stands (blocks run by column, then row) ----
for (const [where, column] of [["before", 0], ["after", 3]]) {
  start();
  online(1);
  const times = player.yggdrasil.records;
  if (times?.bestLoopTime !== undefined) times.bestLoopTime = Number.MAX_VALUE;
  board([[1, "cycle-time", 1, 4, { amount: 1 }], [2, "ygg-reset", 2, 4],
    [3, "personal-best", column, 0, { record: "최고 바퀴 시간" }], [4, "count", column + 1, 0]], [[1, 2], [3, 4]]);
  const loops = player.yggdrasil.loops;
  online(4);
  check(`personal best seen by a block ${where} the circuit's reset block`,
    player.yggdrasil.loops > loops && counted(4) >= 1, `(loops ${player.yggdrasil.loops - loops}, count ${counted(4)})`);
}

// ---- Absence without a load (app in the background): opened again, own offline time and step budget ----
start();
player.options.hibernationCatchup = true;
online(1);
board([[1, "reopen", 0, 0], [2, "count", 1, 0], [3, "offline", 0, 1, { amount: 30 }], [4, "count", 1, 1]], [[1, 2], [3, 4]]);
online(3);
const before = [counted(2), counted(4)];
offline(3600);
online(3);
check("back from the background: \"app opened\" and \"offline time\" fire once",
  before.join() === "0,0" && counted(2) === 1 && counted(4) === 1, `(${before} -> ${counted(2)},${counted(4)})`);
offline(600);
online(3);
check("a second, short absence: opened again, its own offline time", counted(2) === 2 && counted(4) === 1,
  `(${counted(2)},${counted(4)})`);
// The game saved during the "app opened" step (its signal still on), then opened again: a new rising edge, also behind
// a judge block. A save outside the step keeps its timing: the signal is on in the first step.
for (const [when, wait, first] of [["during", 0.5, 0], ["after", 3, 1]]) {
  start();
  online(1);
  board([[1, "reopen", 0, 0], [2, "count", 1, 0], [5, "reopen", 0, 1], [3, "or", 1, 1], [4, "count", 2, 1]],
    [[1, 2], [5, 3], [3, 4]]);
  markCircuitLoad(0);
  online(wait);
  const opened = [counted(2), counted(4)].join();
  boot(GameSaveSerializer.serialize(player));
  GameUI.dispatch = () => {};
  online(0.5);
  const early = counted(2) - 1;
  online(3);
  check(`opened again after a save ${when} the "app opened" step: it fires again, once`,
    opened === "1,1" && early === first && counted(2) === 2 && counted(4) === 2,
    `(${opened}, first half second ${early}, ${counted(2)},${counted(4)})`);
}
board([[1, "every", 0, 0, { amount: 1 }], [2, "count", 1, 0]], [[1, 2]]);
markCircuitLoad(0);
const pulses = [];
for (let i = 0; i < 4; i++) {
  const from = counted(2);
  offline(10 * 3600, 60000);
  online(1);
  pulses.push(counted(2) - from);
}
check("every absence has the full offline step budget", pulses.every(n => Math.abs(n - 600) <= 1), `(${pulses})`);

// ---- Offline reset limit: 6 an hour, and the loop goes on after a refused reset ----
start();
online(1);
board([[1, "cycle-time", 0, 0, { amount: 60 }], [2, "wait", 1, 0, { amount: 30 }], [3, "ygg-reset", 2, 0]], [[1, 2], [2, 3]]);
markCircuitLoad(0);
let loops = player.yggdrasil.loops;
offline(2 * 3600, 10000);
const resets = player.yggdrasil.loops - loops;
check("offline: the reset block keeps its pulse over the limit (12 resets in 2 hours)", resets === 12, `(${resets})`);
loops = player.yggdrasil.loops;
online(300);
check("online again: the same circuit still resets", player.yggdrasil.loops > loops, `(${player.yggdrasil.loops - loops})`);

// ---- 순서대로 and 조건이 될 때까지 기다리기 ----
start();
online(1);
// Order in which the counters got their first pulse.
const arrivals = (ids, seconds) => {
  const seen = [];
  for (let i = 0; i < seconds * 20; i++) {
    online(0.05);
    for (const id of ids) if (counted(id) > 0 && !seen.includes(id)) seen.push(id);
  }
  return seen.join();
};
const ring = [[2, "sequence", 1, 2], [3, "count", 1, 1], [4, "count", 2, 2], [5, "count", 1, 3], [6, "count", 2, 1]];
board([[1, "cycle-time", 0, 2, { amount: 0 }], ...ring], [[1, 2], [2, 5], [2, 3], [2, 6], [2, 4]]);
check("sequence: one signal goes through the links in their order, one each", arrivals([3, 4, 5, 6], 8) === "5,3,6,4" &&
  [3, 4, 5, 6].every(id => counted(id) === 1));
board([[1, "every", 0, 2, { amount: 1 }], [7, "repeat", 0, 3, { amount: 3 }], ...ring], [[1, 7], [7, 2], [2, 3], [2, 4], [2, 5], [2, 6]]);
online(80);
check("sequence: three quick signals make three full passes", [3, 4, 5, 6].every(id => counted(id) === 3),
  `(${[3, 4, 5, 6].map(counted)})`);
board([[1, "every", 0, 2, { amount: 1 }], ...ring], [[1, 2], [2, 3], [2, 4], [2, 5], [2, 6]]);
markCircuitLoad(0);
offline(1800, 10000);
check("sequence offline: every link is served, 30 passes in 30 minutes", [3, 4, 5, 6].every(id => Math.abs(counted(id) - 30) <= 1),
  `(${[3, 4, 5, 6].map(counted)})`);
for (const [where, signal, condition] of [["left", 1, 0], ["right", 0, 1]]) {
  const cn = value => { player.yggdrasil.panels.cinis.amount = new Decimal(value); };
  cn(0);
  board([[1, "every", signal, 0, { amount: 1 }], [3, "resource", condition, 1, { resource: "CN", amount: "1e30" }],
    [2, "wait-until", 2, 0], [4, "count", 3, 0]], [[1, 2], [3, 2], [2, 4]]);
  online(130);
  const held = counted(4);
  cn("1e40");
  online(3);
  const sent = counted(4);
  online(60);
  check(`wait-until: holds one signal, sends it when the condition (block on the ${where}) turns true, then at once`,
    held === 0 && sent === 1 && counted(4) === 2, `(${held},${sent},${counted(4)})`);
  cn(0);
}

// ---- Rifts ----
start();
online(1);
core.yggReset();
const { rifts } = player.celestials.pelle;
const active = () => PelleRifts.all.filter(rift => rift.isActive).map(rift => rift.config.key).join();
const act = (type, settings) => {
  board([[1, "cycle-time", 0, 0, { amount: 0 }], [2, type, 1, 0, settings]], [[1, 2]]);
  online(2);
};
for (const rift of Object.values(rifts)) rift.active = false;
player.celestials.pelle.progressBits = 0b011110; // no paradox strike yet
rifts.vacuum.active = true;
act("switch-rift", { rift: "모순" });
check("switch rift: a rift that cannot start leaves the running one on", active() === "vacuum", `(${active()})`);
player.celestials.pelle.progressBits = 0b111110;
rifts.vacuum.active = false;
player.yggdrasil.circuit.riftOrder = [];
board([]);
PelleRifts.paradox.toggle();
online(1);
PelleRifts.vacuum.toggle();
online(1);
act("switch-rift", { rift: "부식" });
check("switch rift: turns off the rift turned on first, also one turned on by hand", active() === "vacuum,decay", `(${active()})`);
check("rift order holds the active rifts only", actions.syncRiftOrder(player.yggdrasil.circuit.riftOrder) === undefined &&
  player.yggdrasil.circuit.riftOrder.join() === "vacuum,decay", `(${player.yggdrasil.circuit.riftOrder})`);

// ---- Cell numbers of the analysis: the shown change is the change the effect makes (both modes) ----
for (const wild of [false, true]) {
  start();
  const y = player.yggdrasil;
  for (const [panel, n] of [["germen", 5], ["radix", 6], ["ramus", 5], ["arbor", 3]]) {
    y.panels[panel].milestones = Array.from({ length: n }, (_, i) => i + 1);
  }
  y.loops = 57;
  online(0.2);
  const { circuit } = y;
  Object.assign(circuit.wild, { on: wild, pending: wild, loops: 50 });
  board([[1, "cycle-time", 0, 0], [2, "wait", 1, 0], [3, "buy", 2, 0, { upgrade: "Radix" }], [4, "ember", 3, 3],
    [5, "and", 1, 3], [6, "generator", 2, 4]], [[1, 2], [2, 3]]);
  const ratio = blocks => {
    circuit.blocks = blocks;
    placement.layoutChanged();
    return placement.placementTick().result.ratio;
  };
  placement.markJustFired([1, 2, 3, 4, 5, 6]);
  const blocks = circuit.blocks;
  const side = placement.limitsNow().columns;
  let cells = 0;
  const wrong = [];
  for (const type of YGGDRASIL_CIRCUIT.categories.flatMap(category => category.blocks)) {
    const settings = Object.fromEntries(type.parameters.map(param => [param.id, param.initial]));
    const now = ratio(blocks);
    for (const cell of placement.previewFor(type.id, settings).filter((_, i) => i % 7 === 0)) {
      placement.markJustFired([7]);
      const next = ratio([...blocks, { id: 7, type: type.id, column: cell.column, row: cell.row, settings,
        facing: facingToCentre(cell.column, cell.row, side) }]);
      delete circuit.fired[7];
      cells++;
      if (Math.abs(next - now - cell.delta) > 1e-9) wrong.push(type.id);
    }
    ratio(blocks);
  }
  for (const block of blocks) {
    const now = ratio(blocks);
    for (const cell of placement.movePreview(block.id).filter((_, i) => i % 5 === 0)) {
      const next = ratio(blocks.map(b => (b.id === block.id ? { ...b, column: cell.column, row: cell.row } : b)));
      cells++;
      if (Math.abs(next - now - cell.delta) > 1e-9) wrong.push(`move ${block.type}`);
    }
    ratio(blocks);
  }
  check(`best cell numbers equal the applied change (${wild ? "wild" : "normal"} mode, ${cells} cells)`,
    cells > 300 && wrong.length === 0, `(${wrong.length} wrong: ${[...new Set(wrong)].join(" ")})`);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
