// Root circuit checks: every block kind on small boards, link rules, amplify adjacency, cycles and step bounds,
// offline rules. Usage: node tools/ygg-circuit-check.mjs (engine/ set up with npm ci).
import { check, finish, ygg } from "./ygg-test-env.mjs";

const D = value => new Decimal(value);
const C = await ygg("circuit.mjs");
const { YGGDRASIL_CIRCUIT } = await ygg("data.mjs");

const PANELS = { 세계수: "world", Cinis: "cinis", Germen: "germen", Radix: "radix", Ramus: "ramus", "Arbor Mundi": "arbor" };
function makeEnv(over = {}) {
  const env = {
    values: {}, loop: 0, gain: 0, rift: 0, stage: 0, milestones: [], upgradable: false, trial: false,
    reopenOn: false, offlineFor: 0, best: {}, owned: [], levels: {}, acts: [],
    offline: false,
    read(label) { return D(env.values[label] ?? 0); },
    loopSeconds: () => env.loop,
    ygGain: () => D(env.gain),
    riftPercent: () => env.rift,
    generatorStage: () => env.stage,
    hasMilestone: (panel, n) => env.milestones.includes(`${panel}:${n}`),
    canBuyAnyUpgrade: () => env.upgradable,
    trialRunning: () => env.trial,
    reopen: () => env.reopenOn,
    offlineSeconds: () => env.offlineFor,
    personalBest: label => env.best[label] === true,
    panelOf: label => PANELS[label] ?? "world",
    isUnlocked: type => !(env.lockedTypes ?? []).includes(type),
    owns: id => env.owned.includes(id),
    upgradeLevel: id => env.levels[id] ?? 0,
    stepSeconds: () => 1,
    act(type, options = {}) { env.acts.push({ type, ...options, t: env.circuit?.clock }); return true; },
    ...over,
  };
  return env;
}
// blocks: [id, type, column, row, settings]
function board(blocks, links = []) {
  return {
    blocks: blocks.map(([id, type, column, row, settings = {}]) => ({ id, type, column, row, settings })),
    links: links.map(([from, to]) => ({ from, to })), memory: {}, runs: {}, paused: 0, clock: 0, riftOrder: [],
  };
}
function machine(circuit, env) {
  env.circuit = circuit;
  const runtime = C.createRuntime();
  const session = { accumulator: 0, offlineSteps: 0, offlineSeconds: 0, offlineResets: 0 };
  const run = (seconds, slice = 1) => {
    let steps = 0;
    for (let t = 0; t < seconds - 1e-9; t += slice) steps += C.advanceCircuit(circuit, env, runtime, session, Math.min(slice, seconds - t));
    return steps;
  };
  return { runtime, session, run, level: id => runtime.levels.get(id) };
}
const count = (env, type) => env.acts.filter(a => a.type === type).length;
const truthy = value => (value instanceof Decimal ? value.neq(0) : Boolean(value));

// ---- Sense -> act (edge: once per false -> true) ----
{
  const env = makeEnv();
  const m = machine(board([[1, "resource", 0, 0, { resource: "EX", amount: 10 }], [2, "buy", 1, 0, { upgrade: "Cinis" }]], [[1, 2]]), env);
  env.values.EX = 5; m.run(3);
  check("resource below threshold: no action", count(env, "buy") === 0);
  env.values.EX = 20; m.run(3);
  check("resource rises: buy runs once", count(env, "buy") === 1 && env.acts[0].panel === "cinis");
  env.values.EX = 5; m.run(2); env.values.EX = 30; m.run(2);
  check("falls and rises again: runs again", count(env, "buy") === 2);
}
{
  const env = makeEnv();
  const m = machine(board([[1, "resource", 0, 0, { resource: "파괴력 지수", amount: 9e15 }]]), env);
  env.values["파괴력 지수"] = 8.9e15; m.run(1);
  const below = m.level(1);
  env.values["파괴력 지수"] = 9e15; m.run(1);
  check("antimatter compares by exponent (9e15 = e9e15)", below === 0 && m.level(1) === 1);
}
{
  const env = makeEnv();
  // remember (numeric) feeds the threshold of a resource sense
  const m = machine(board([[1, "remember", 0, 0, { resource: "CN" }], [2, "resource", 1, 0, { resource: "GM", amount: 1 }],
    [3, "cycle-time", 0, 1, { amount: 0 }]], [[3, 1], [1, 2]]), env);
  env.values.CN = 50; env.values.GM = 40; m.run(2);
  check("remember stores CN on a rising input", m.level(1).eq(50));
  check("number input becomes the threshold (GM 40 < 50)", m.level(2) === 0);
  env.values.GM = 60; m.run(1);
  check("... GM 60 >= 50", m.level(2) === 1);
}
const senseCases = [
  ["cycle-time", { amount: 60 }, env => { env.loop = 59; }, env => { env.loop = 60; }],
  ["yggdrasil-gain", { amount: 5 }, env => { env.gain = 4; }, env => { env.gain = 5; }],
  ["rift-charge", { rift: "허공", amount: 80 }, env => { env.rift = 79; }, env => { env.rift = 80; }],
  ["generator-stage", { amount: 2 }, env => { env.stage = 1; }, env => { env.stage = 2; }],
  ["reopen", {}, env => { env.reopenOn = false; }, env => { env.reopenOn = true; }],
  ["milestone", { panel: "Radix", amount: 6 }, () => {}, env => { env.milestones = ["radix:6"]; }],
  ["can-upgrade", { upgrade: "Germen" }, env => { env.upgradable = false; }, env => { env.upgradable = true; }],
  ["trial", { kind: "둘 다" }, env => { env.trial = false; }, env => { env.trial = true; }],
  ["offline", { amount: 30 }, env => { env.reopenOn = true; env.offlineFor = 1799; }, env => { env.offlineFor = 1800; }],
  ["personal-best", { record: "최고 YG 획득" }, () => {}, env => { env.best["최고 YG 획득"] = true; }],
];
for (const [type, settings, off, on] of senseCases) {
  const env = makeEnv();
  const m = machine(board([[1, type, 0, 0, settings], [2, "armageddon", 1, 0]], [[1, 2]]), env);
  off(env); m.run(2);
  const before = count(env, "armageddon");
  on(env); m.run(2);
  check(`sense ${type}: false, then true runs the action once`, before === 0 && count(env, "armageddon") === 1);
}

// ---- Judge ----
for (const [type, table] of [["and", [0, 0, 0, 1]], ["or", [0, 1, 1, 1]], ["xor", [0, 1, 1, 0]]]) {
  const results = [];
  for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 1]]) {
    const env = makeEnv();
    const m = machine(board([[1, "resource", 0, 0, { resource: "CN", amount: 1 }], [2, "resource", 0, 1, { resource: "GM", amount: 1 }],
      [3, type, 1, 0]], [[1, 3], [2, 3]]), env);
    env.values.CN = a; env.values.GM = b; m.run(1);
    results.push(m.level(3));
  }
  check(`judge ${type} truth table`, results.join() === table.join(), `(${results.join()})`);
}
{
  const env = makeEnv();
  const m = machine(board([[1, "resource", 0, 0, { resource: "CN", amount: 1 }], [2, "not", 1, 0]], [[1, 2]]), env);
  env.values.CN = 0; m.run(1); const a = m.level(2);
  env.values.CN = 1; m.run(1);
  check("judge not", a === 1 && m.level(2) === 0);
}
{
  const env = makeEnv();
  const m = machine(board([[1, "record", 0, 0, { resource: "CN" }], [2, "record", 0, 1, { resource: "GM" }], [3, "larger", 1, 0]], [[1, 3], [2, 3]]), env);
  env.values.CN = 7; env.values.GM = 12; m.run(1);
  check("judge larger outputs the bigger number", D(m.level(3)).eq(12));
}

// ---- Flow ----
{
  const env = makeEnv();
  const m = machine(board([[1, "cycle-time", 0, 0, { amount: 0 }], [2, "wait", 1, 0, { amount: 2 }], [3, "buy", 2, 0]], [[1, 2], [2, 3]]), env);
  m.run(2);
  check("wait 2 s: nothing at once", count(env, "buy") === 0);
  m.run(2);
  check("wait 2 s: one pulse 2 s later", count(env, "buy") === 1);
  m.run(10);
  check("wait: level stays true, no more pulses", count(env, "buy") === 1);
}
{
  const env = makeEnv();
  const m = machine(board([[1, "cycle-time", 0, 0, { amount: 0 }], [2, "repeat", 1, 0, { amount: 3 }], [3, "buy", 2, 0]], [[1, 2], [2, 3]]), env);
  m.run(10);
  check("repeat 3: three actions, one per step", count(env, "buy") === 3);
  const env2 = makeEnv();
  const m2 = machine(board([[1, "cycle-time", 0, 0, { amount: 0 }], [2, "repeat", 1, 0, { amount: 3 }], [3, "buy", 2, 0],
    [4, "growth-ring", 1, 1]], [[1, 2], [2, 3]]), env2);
  m2.run(12);
  check("repeat next to 라무스 포인트 block: x2 = 6", count(env2, "buy") === 6);
}
{
  const env = makeEnv();
  const m = machine(board([[1, "cycle-time", 0, 0, { amount: 0 }], [2, "sequence", 1, 1], [3, "buy", 2, 0, { upgrade: "Cinis" }],
    [4, "buy", 2, 1, { upgrade: "Germen" }], [5, "buy", 2, 2, { upgrade: "Radix" }]], [[1, 2], [2, 3], [2, 4], [2, 5]]), env);
  m.run(1);
  const first = env.acts.map(a => a.panel).join();
  m.run(5);
  check("sequence: one output per step, in link order", first === "" || first === "cinis");
  check("sequence: cinis, germen, radix", env.acts.map(a => a.panel).join() === "cinis,germen,radix");
}
{
  const env = makeEnv();
  const m = machine(board([[1, "cycle-time", 0, 0, { amount: 0 }], [2, "parallel", 1, 0], [3, "buy", 2, 0, { upgrade: "Cinis" }],
    [4, "buy", 1, 1, { upgrade: "Ramus" }]], [[1, 2], [2, 3], [2, 4]]), env);
  m.run(4);
  check("parallel: both outputs in the same step", env.acts.length === 2 && env.acts[0].t === env.acts[1].t);
}
{
  const env = makeEnv();
  const m = machine(board([[1, "every", 0, 0, { amount: 1 }], [2, "buy", 1, 0]], [[1, 2]]), env);
  m.run(125);
  check("every 1 min without input: 2 pulses in 125 s", count(env, "buy") === 2);
  const env2 = makeEnv();
  const m2 = machine(board([[1, "every", 0, 0, { amount: 1 }], [2, "buy", 1, 0], [3, "sap", 0, 1]], [[1, 2]]), env2);
  m2.run(125);
  check("every next to 게르멘 입자 block: period x0.5 (4 pulses)", count(env2, "buy") === 4);
  const env3 = makeEnv();
  const m3 = machine(board([[1, "resource", 0, 0, { resource: "CN", amount: 1 }], [2, "every", 1, 0, { amount: 1 }], [3, "buy", 2, 0]], [[1, 2], [2, 3]]), env3);
  m3.run(125);
  check("every with a false input: no pulses", count(env3, "buy") === 0);
}
{
  const env = makeEnv();
  const m = machine(board([[1, "cycle-time", 0, 0, { amount: 0 }], [2, "repeat", 1, 0, { amount: 3 }], [3, "wait-until", 2, 0],
    [4, "resource", 1, 1, { resource: "CN", amount: 1 }], [5, "buy", 3, 0]], [[1, 2], [2, 3], [4, 3], [3, 5]]), env);
  m.run(6);
  check("wait-until holds while the condition is false", count(env, "buy") === 0);
  env.values.CN = 1; m.run(3);
  check("wait-until sends the held pulse once (holds only 1)", count(env, "buy") === 1);
}

// ---- Act ----
const actCases = [
  ["armageddon", {}, a => a.type === "armageddon"],
  ["ygg-reset", {}, a => a.type === "ygg-reset"],
  ["fill-rift", { rift: "부식", mode: "멈추기" }, a => a.type === "fill-rift" && a.rift === "부식" && a.on === false],
  ["switch-rift", { rift: "모순" }, a => a.type === "switch-rift" && a.rift === "모순"],
  ["buy", { upgrade: "Arbor Mundi" }, a => a.type === "buy" && a.panel === "arbor"],
  ["buy-max", { upgrade: "Radix" }, a => a.type === "buy-max" && a.panel === "radix"],
  ["respec", {}, a => a.type === "respec"],
  ["generator", { target: "EX 배율" }, a => a.type === "generator" && a.target === "EX 배율"],
  ["bury", { resource: "BP", amount: 40 }, a => a.type === "bury" && a.resource === "BP" && a.ratio === 40],
];
for (const [type, settings, ok] of actCases) {
  const env = makeEnv();
  const m = machine(board([[1, "cycle-time", 0, 0, { amount: 0 }], [2, type, 1, 0, settings]], [[1, 2]]), env);
  m.run(5);
  check(`act ${type}: runs once with its settings`, env.acts.length === 1 && ok(env.acts[0]));
}
{
  const env = makeEnv();
  const m = machine(board([[1, "cycle-time", 0, 0, { amount: 0 }], [2, "pause", 1, 0, { amount: 5 }],
    [3, "every", 0, 1, { amount: 1 }], [4, "buy", 1, 1]], [[1, 2], [3, 4]]), env);
  const steps = m.run(3);
  check("pause: the circuit stops for N s", m.session && env.circuit.paused > 0 && steps < 3 * C.SUBSTEPS);
  m.run(65);
  check("pause ends, the circuit runs again", count(env, "buy") === 1 && env.circuit.paused === 0);
}
{
  const env = makeEnv();
  const m = machine(board([[1, "cycle-time", 0, 0, { amount: 0 }], [2, "repeat", 1, 0, { amount: 5 }], [3, "armageddon", 2, 0],
    [4, "repeat", 1, 1, { amount: 5 }], [5, "parallel", 0, 1]], [[1, 5], [5, 2], [5, 4], [2, 3], [4, 3]]), env);
  m.run(10);
  check("act: once per pulse from two sources (10)", count(env, "armageddon") === 10);
}

// ---- Record ----
{
  const env = makeEnv();
  const m = machine(board([[1, "every", 0, 0, { amount: 1 }], [2, "count", 1, 0], [3, "every", 0, 1, { amount: 3 }]], [[1, 2], [3, 2]]), env);
  m.run(150);
  const counted = D(m.level(2)).toNumber();
  m.run(40);
  check("count: counts input-1 pulses", counted === 2);
  check("count: input-2 pulse resets to 0", D(m.level(2)).toNumber() === 0);
}
{
  const env = makeEnv();
  const m = machine(board([[1, "record", 0, 0, { resource: "RX" }]]), env);
  env.values.RX = 5; m.run(1); env.values.RX = 9; m.run(1); env.values.RX = 3; m.run(1);
  check("record keeps the highest value", D(m.level(1)).eq(9) && D(env.circuit.memory[1].value).eq(9));
}
{
  const env = makeEnv();
  const m = machine(board([[1, "cycle-time", 0, 0, { amount: 0 }], [2, "repeat", 1, 0, { amount: 30 }], [3, "notify", 2, 0, { text: "완료" }]], [[1, 2], [2, 3]]), env);
  m.run(31);
  check("notify: at most one per 10 s", count(env, "notify") === 3 || count(env, "notify") === 4, `(${count(env, "notify")})`);
}

// ---- Amplify adjacency ----
{
  const env = makeEnv();
  const plan = (blocks, links = []) => C.planCircuit(board(blocks, links), env);
  let p = plan([[1, "ember", 1, 1], [2, "and", 2, 1], [3, "and", 2, 2], [4, "and", 1, 0]]);
  check("ember: orthogonal neighbours x0.5 period", p.boosts.get(2).period === 3 && p.boosts.get(4).period === 3);
  check("ember: diagonal cell not boosted", p.boosts.get(3).period === 6);
  p = plan([[1, "ember", 1, 1], [5, "ember", 2, 2], [2, "and", 2, 1]]);
  check("same kind does not stack", p.boosts.get(2).period === 3);
  p = plan([[1, "ember", 0, 0], [2, "diagonal", 1, 0], [3, "and", 2, 1], [4, "and", 0, 2]]);
  check("diagonal: relays one touching amplify to its 8 cells", p.boosts.get(3).period === 3 && p.boosts.get(4).period === 6);
  p = plan([[1, "ember", 0, 1], [2, "sap", 1, 0], [3, "combine", 1, 1], [4, "wait", 2, 1]]);
  check("combine: two different amplifies on its neighbours", p.boosts.get(4).kinds.join() === "ember,sap");
  p = plan([[1, "ember", 0, 1], [3, "combine", 1, 1], [4, "wait", 2, 1]]);
  check("combine with one amplify: nothing", p.boosts.get(4).kinds.length === 0);
  p = plan([[1, "sap", 0, 0], [2, "seed", 2, 0], [3, "wait", 1, 0]]);
  check("seed: other effects x1.5 (time x0.67)", Math.abs(p.boosts.get(3).timeFactor - 1 / 3) < 1e-9);
  p = plan([[1, "growth-ring", 0, 0], [2, "seed", 2, 0], [3, "sequence", 1, 0]]);
  check("seed: counts x1.5 rounded down (outputs 9)", p.boosts.get(3).sequenceOutputs === 9);
  p = plan([[1, "nutrient", 0, 1], [2, "cycle-time", 0, 0], [3, "buy", 4, 0]], [[2, 3]]);
  check("nutrient: link distance 3 -> 5", p.outputs.get(2).length === 1);
  p = plan([[2, "cycle-time", 0, 0], [3, "buy", 4, 0]], [[2, 3]]);
  check("without nutrient a 4-cell link is inactive", p.outputs.get(2).length === 0);
  env.owned = ["yr-46"];
  p = plan([[1, "nutrient", 0, 1], [2, "cycle-time", 0, 0]]);
  check("yr-46: +10% on the unrounded value, distance 5.5 -> 6", p.boosts.get(2).distance === 6);
  const values = kinds => C.amplifyValues(new Set(kinds), env);
  const pair = kind => { const on = [values([kind]), values([kind, "seed"])]; env.owned = []; const off = [values([kind]), values([kind, "seed"])];
    env.owned = ["yr-46"]; return on.map((v, i) => [off[i], v]); };
  check("yr-46 changes every amplify effect, alone and with 문디 핵", pair("ember").every(([a, b]) => b.period < a.period) &&
    pair("sap").every(([a, b]) => b.timeFactor < a.timeFactor) && pair("nutrient").every(([a, b]) => b.distance > a.distance) &&
    pair("growth-ring").every(([a, b]) => b.repeatFactor > a.repeatFactor && b.sequenceOutputs > a.sequenceOutputs));
  const plain = { mult: value => `x${value.toFixed(2)}`, int: String };
  const shown = ["ember", "sap", "nutrient", "growth-ring"].map(type => C.amplifyText(type, env, plain));
  env.owned = [];
  check("yr-46: the shown numbers change too", ["ember", "sap", "nutrient", "growth-ring"].every((type, i) =>
    C.amplifyText(type, env, plain) !== shown[i]), shown.join(" | "));
}
{
  // Real rates over time: 600 s of steps, a counter fed by a block that toggles / repeats.
  const rate = (owned, blocks, links, seconds = 600, id = 9) => {
    const env = makeEnv();
    env.owned = owned;
    const circuit = board(blocks, links);
    machine(circuit, env).run(seconds, 0.05);
    return circuit.memory[id].n;
  };
  // A repeat with a huge count emits one pulse per evaluation: its count is the number of evaluations.
  const ember = [[1, "every", 0, 0, { amount: 1 }], [2, "repeat", 1, 0, { amount: 1000 }], [9, "count", 2, 0], [3, "ember", 1, 1]];
  const slow = rate([], ember, [[1, 2], [2, 9]]);
  const fast = rate(["yr-46"], ember, [[1, 2], [2, 9]]);
  check("yr-46: a neighbour of 키니스 파편 runs 10% more often", Math.abs(fast / slow - 1.1) < 0.01, `(${slow} -> ${fast})`);
  const ring = [[1, "every", 0, 0, { amount: 1 }], [2, "repeat", 1, 0, { amount: 1 }], [9, "count", 2, 0], [3, "growth-ring", 1, 1]];
  const few = rate([], ring, [[1, 2], [2, 9]], 3030);
  const many = rate(["yr-46"], ring, [[1, 2], [2, 9]], 3030);
  check("yr-46: repeats 10% more on average, also for a count of 1", few === 100 && many === 110, `(${few} -> ${many})`);
}
{
  // Count settings are whole numbers, also from an old save or a shared layout.
  const S = await ygg("placement-state.mjs");
  const ids = new Set(YGGDRASIL_CIRCUIT.categories.flatMap(c => c.blocks.map(b => b.id)));
  const saved = [["milestone", 1.5], ["generator-stage", "2.6"], ["repeat", 0.2], ["wait", 1.5], ["rift-charge", 33.3], ["milestone", 99], ["repeat", "x"]]
    .map(([type, amount], i) => ({ id: i + 1, type, column: i, row: 0, settings: { amount } }));
  const cleaned = S.cleanPresetBlocks(saved, ids, 9, 43).map(b => b.settings.amount);
  check("count settings: whole after loading, times and percents keep their decimals",
    JSON.stringify(cleaned) === "[2,3,1,1.5,33.3,22,3]", JSON.stringify(cleaned));
  const env = makeEnv();
  env.milestones = ["germen:2"];
  const m = machine(board([[1, "milestone", 0, 0, { panel: "Germen", amount: 1.5 }]]), env);
  m.run(1);
  check("a decimal milestone number in a running board matches its whole number", m.level(1) === 1);
  env.owned = [];
}

// ---- Links, limits, locks ----
{
  const env = makeEnv();
  let p = C.planCircuit(board([[1, "cycle-time", 0, 0], [2, "buy", 1, 0], [3, "buy", 0, 1]], [[1, 2], [1, 3]]), env);
  check("one output link per block (second ignored)", p.outputs.get(1).map(b => b.id).join() === "2");
  p = C.planCircuit(board([[1, "parallel", 1, 1], [2, "buy", 1, 0], [3, "buy", 0, 1], [4, "buy", 2, 1]], [[1, 2], [1, 3], [1, 4]]), env);
  check("parallel: 2 outputs", p.outputs.get(1).length === 2);
  p = C.planCircuit(board([[1, "sequence", 2, 2], [2, "buy", 2, 1], [3, "buy", 1, 2], [4, "buy", 3, 2], [5, "buy", 2, 3], [6, "buy", 2, 4]],
    [[1, 2], [1, 3], [1, 4], [1, 5], [1, 6]]), env);
  check("sequence: 4 outputs", p.outputs.get(1).length === 4);
  p = C.planCircuit(board([[1, "cycle-time", 0, 0], [2, "ember", 1, 0], [3, "buy", 0, 1], [4, "and", 1, 1]], [[1, 2], [3, 4]]), env);
  check("no links into amplify blocks or out of act blocks", p.outputs.get(1).length === 0 && p.outputs.get(3).length === 0);
  check("base board 5x5, 8 blocks", JSON.stringify(C.circuitLimits(env)) === JSON.stringify({ columns: 5, rows: 5, limit: 8 }));
  const all = makeEnv({ upgradeLevel: () => 1, hasMilestone: () => true, owns: id => id === "yr-17" });
  check("all growth: 9x9, 43 blocks", JSON.stringify(C.circuitLimits(all)) === JSON.stringify({ columns: 9, rows: 9, limit: 43 }));
  const noFork = makeEnv({ upgradeLevel: () => 1, hasMilestone: () => true });
  check("without the circuit split: 39 blocks", C.circuitLimits(noFork).limit === 39);
  const many = board(Array.from({ length: 10 }, (_, i) => [i + 1, "and", i % 5, Math.floor(i / 5)]));
  p = C.planCircuit(many, env);
  check("blocks over the cap (by id) are inactive", p.active.length === 8 && !p.byId.has(9) && !p.byId.has(10));
  env.lockedTypes = ["repeat"];
  p = C.planCircuit(board([[1, "repeat", 0, 0], [2, "and", 1, 0]]), env);
  check("a locked block type is inactive", !p.byId.has(1) && p.byId.has(2));
}

// ---- Cycles and bounds ----
{
  const env = makeEnv();
  const circuit = board([[1, "cycle-time", 0, 0, { amount: 0 }], [2, "repeat", 1, 0, { amount: 1000 }], [3, "repeat", 2, 0, { amount: 1000 }],
    [4, "parallel", 2, 1], [5, "armageddon", 3, 1]], [[1, 2], [2, 3], [3, 4], [4, 2], [4, 5]]);
  const m = machine(circuit, env);
  const started = Date.now();
  const steps = m.run(600);
  check("pulse cycle: finishes, bounded queues", Date.now() - started < 5000 &&
    circuit.memory[2].pending <= 10000 && circuit.memory[3].pending <= 10000, `(${steps} substeps)`);
  check("pulse cycle: at most one execution per act evaluation", count(env, "armageddon") <= 600 * 8);
  const loop = board([[1, "or", 0, 0], [2, "not", 1, 0], [3, "or", 1, 1]], [[1, 2], [2, 3], [3, 1]]);
  const p = C.planCircuit(loop, env);
  check("level cycle: every block once per substep", p.sequence.length === 3);
  const m2 = machine(loop, env);
  const series = [];
  for (let i = 0; i < 6; i++) { m2.run(1); series.push(m2.level(2)); }
  check("level cycle: deterministic (same series twice)", (() => {
    const again = machine(board([[1, "or", 0, 0], [2, "not", 1, 0], [3, "or", 1, 1]], [[1, 2], [2, 3], [3, 1]]), makeEnv());
    const second = [];
    for (let i = 0; i < 6; i++) { again.run(1); second.push(again.level(2)); }
    return second.join() === series.join();
  })(), `(${series.join("")})`);
  const big = machine(board([[1, "cycle-time", 0, 0]]), makeEnv());
  const one = big.run(86400, 86400);
  check(`online: at most ${C.MAX_ONLINE_SUBSTEPS} substeps per tick`, one <= C.MAX_ONLINE_SUBSTEPS, `(${one})`);
}

// ---- Offline ----
{
  const env = makeEnv({ offline: true });
  const m = machine(board([[1, "every", 0, 0, { amount: 1 }], [2, "buy", 1, 0]], [[1, 2]]), env);
  const steps = m.run(86400 + 7200, 86.4);
  check("offline: 10 s steps, at most 8640 per absence", steps === C.MAX_OFFLINE_STEPS, `(${steps})`);
  check("offline: every 1 min still runs (1440 in 24 h)", Math.abs(count(env, "buy") - 1440) <= 1, `(${count(env, "buy")})`);
}
{
  // Glue: the real tick with a fake player, CORE reset provided through the adapter.
  const { provideYggCore } = await ygg("actions.mjs");
  const state = await ygg("research-state.mjs");
  const tick = await ygg("circuit-tick.mjs");
  globalThis.player = { lastUpdate: Date.now(), yggdrasil: { unlocked: true, main: { upgrades: {}, milestones: [1, 3] }, panels: {} } };
  state.migrateYggResearch(globalThis.player);
  const circuit = globalThis.player.yggdrasil.circuit;
  circuit.blocks = [{ id: 1, type: "every", column: 0, row: 0, settings: { amount: 1 } },
    { id: 2, type: "ygg-reset", column: 1, row: 0, settings: {} }];
  circuit.links = [{ from: 1, to: 2 }];
  globalThis.player.yggdrasil.research.bought.push("yr-2", "yr-5", "yr-6", "yr-11", "yr-12", "yr-16");
  let resets = 0;
  provideYggCore({ canYggReset: () => true, yggReset: () => { resets++; return true; } });
  for (let t = 0; t < 7200; t += 50) tick.tickYggCircuit(50000, true);
  check("offline: at most 6 Yggdrasil resets per hour", resets === 12, `(${resets} in 2 h)`);
  globalThis.player.yggdrasil.research.bought = ["yr-1"];
  const before = resets;
  for (let t = 0; t < 600; t += 50) tick.tickYggCircuit(50000, true);
  check("ygg-reset block inactive without its research (yr-16)", resets === before);
  globalThis.player.yggdrasil.main.milestones = [1];
  check("circuit closed before world milestone 3: no steps", tick.tickYggCircuit(5000, false) === 0);
  globalThis.player.yggdrasil.unlocked = false;
  globalThis.player.yggdrasil.main.milestones = [1, 3];
  check("Yggdrasil locked: the circuit never runs", tick.tickYggCircuit(5000, false) === 0);
}
// ---- Amounts over the full design range ----
{
  const A = await ygg("amount.mjs");
  const log = text => A.parseAmount(text)?.log10;
  check("amount: plain, commas, scientific", log("1500") === Math.log10(1500) && log("3,000") === Math.log10(3000) && log("9e15") === Math.log10(9e15));
  check("amount: nested e1e20 and 1e1e20 = log10 1e20", log("e1e20") === 1e20 && log("1e1e20") === 1e20 && Math.abs(log("2.5e9e15") - (9e15 + Math.log10(2.5))) < 1);
  check("amount: unreadable input rejected", A.parseAmount("abc") === null && A.parseAmount("1e") === null && A.parseAmount("") === null);
  check("amount: e1e20 above the library's range kept as text", A.parseAmount("e1e20").text === "e1e20" &&
    (A.parseAmount("e1e20").decimal === null || !/inf|nan/iu.test(A.parseAmount("e1e20").decimal.toString())));
  check("amount: small values exact (10 >= 10)", A.meetsAmount(D(10), "10") && !A.meetsAmount(D(9.99), "10"));
  check("amount: 1e400 compares exactly", A.meetsAmount(D("1e400"), "1e400") && !A.meetsAmount(D("9e399"), "1e400"));
  check("amount: above e9e15 compares in log space", !A.meetsAmount(D("1e300"), "e1e20") && !A.meetsAmount(D(0), "e1e20"));
  check("amount: zero threshold always met", A.meetsAmount(D(0), "0"));
  check("amount: clamp keeps big text, refuses junk", A.clampAmount("e1e25", 0, null) === "e1e25" && A.clampAmount("x", 0, null) === null &&
    A.clampAmount("-5", 0, null) === null);
  check("amount: nested display (e + exponent)", A.formatAmount("e1e20") === "e100000000000000000000" && A.formatAmount("2e1e20") === "2.00e100000000000000000000");
  const env = makeEnv();
  const m = machine(board([[1, "resource", 0, 0, { resource: "파괴력 지수", amount: "9e15" }],
    [2, "resource", 0, 1, { resource: "EX", amount: "e3.5e22" }], [3, "resource", 0, 2, { resource: "BP", amount: "1e1e20" }]]), env);
  env.values["파괴력 지수"] = 9e15; env.values.EX = "1e300"; env.values.BP = "1e300"; m.run(1);
  check("resource block: 9e15 exponent met, e3.5e22 EX and e1e20 BP not met", m.level(1) === 1 && m.level(2) === 0 && m.level(3) === 0);
  check("data: unbounded amounts have no max", YGGDRASIL_CIRCUIT.categories.flatMap(c => c.blocks)
    .filter(b => ["resource", "cycle-time", "yggdrasil-gain", "offline"].includes(b.id))
    .every(b => b.parameters.find(p => p.id === "amount").max === null));
}
{
  // Glitch text scramble (glitch-text.mjs): same length, Hangul stays Hangul, Latin stays Latin, signs stay.
  const G = await ygg("glitch-text.mjs");
  const text = "이그드라실 초기화 Armageddon +12.5%";
  const out = G.crossWords(text, 2.7, 123456789, G.seededRandom(7));
  const same = (a, z, re) => [...a].every((ch, i) => re.test(ch) === re.test([...z][i]));
  check("glitch text: same length and kind of letter", out.length === text.length && out !== text &&
    same(text, out, /[\uac00-\ud7a3]/u) && same(text, out, /[A-Za-z\u00c0-\u00fd]/u) && same(text, out, /[0-9]/u) &&
    [...text].every((ch, i) => !/[ +.%]/u.test(ch) || out[i] === ch));
  check("glitch text: seeded, frac <= 0 unchanged", G.crossWords(text, 2.7, 5e8, G.seededRandom(3)) ===
    G.crossWords(text, 2.7, 5e8, G.seededRandom(3)) && G.crossWords(text, 0) === text && G.crossWords(text, -1) === text);
  check("glitch text: burst clean at both ends, scrambled in the middle", G.burstFrac(0) === 0 && G.burstFrac(1) === 0 &&
    G.burstFrac(0.02) <= 0 && G.burstFrac(0.98) <= 0 && G.burstFrac(0.5) > 2);
}
{
  // An action refused for now (offline reset limit) keeps one pulse and runs when it is allowed again.
  let open = false;
  const env = makeEnv();
  env.act = type => { if (!open) return C.HELD; env.acts.push({ type }); return true; };
  const m = machine(board([[1, "cycle-time", 0, 0, { amount: 5 }], [2, "ygg-reset", 1, 0]], [[1, 2]]), env);
  env.loop = 9; m.run(5);
  const before = count(env, "ygg-reset");
  open = true; m.run(5);
  check("held action: runs once when allowed again", before === 0 && count(env, "ygg-reset") === 1);
}
{
  // A new input of a running block is judged alone: the inputs that were already on do not count as a change.
  const env = makeEnv();
  const circuit = board([[1, "cycle-time", 1, 1, { amount: 5 }], [2, "count", 2, 1], [3, "yggdrasil-gain", 0, 0, { amount: 5 }]], [[1, 2]]);
  const m = machine(circuit, env);
  env.loop = 9; m.run(3);
  const first = circuit.memory[2].n;
  circuit.links = [{ from: 3, to: 2 }, { from: 1, to: 2 }]; m.run(3);
  check("adding an input causes no extra trigger", first === 1 && circuit.memory[2].n === 1, `(${circuit.memory[2].n})`);
}
{
  const env = makeEnv();
  const circuit = board([[1, "record", 0, 0, { resource: "EX" }]]);
  const m = machine(circuit, env);
  env.values.EX = "1e50"; env.values.CN = 7; m.run(2);
  circuit.blocks[0].settings = { resource: "CN" }; m.run(2);
  check("record: another resource starts a new record", D(m.level(1)).eq(7), `(${m.level(1)})`);
}
check("43 block types in 6 kinds", YGGDRASIL_CIRCUIT.categories.map(c => c.blocks.length).join() === "11,5,6,10,7,4");

finish();
