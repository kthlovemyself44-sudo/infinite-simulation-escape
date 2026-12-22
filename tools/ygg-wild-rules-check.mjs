// The 17 wild (광폭) placement rules on the real engine, one by one: for each rule the smallest board that triggers it,
// the numbers the engine applies, and the numbers of the rule's text (circuit-guide.mjs WILD_RULES) as the expected values.
// Prints one row per number; "DIFF" rows are known differences between text and game that wait for the owner's decision
// (they fail when the game's number changes). For every board with an effect it also compares three things: the engine value with and
// without the layout, the layout's hook, and the text of the effect summary.
// Usage: node tools/ygg-wild-rules-check.mjs (save folder as in ygg-circuit-live-check.mjs; skipped when missing)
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
const generators = await ygg("generators.mjs");
const effects = await ygg("effects.mjs");
const research = await ygg("research.mjs");
const placement = await ygg("placement.mjs");
const data = await ygg("placement-data.mjs");
const { YGGDRASIL_RESEARCH } = await ygg("data.mjs");
const { WILD_RULES } = await ygg("circuit-guide.mjs");
const { COMPLETE_BLOCKS, COMPLETE_LINKS } = await ygg("complete-layout.mjs");

const RULE = new Map(WILD_RULES.map(rule => [rule.id, rule]));
const rows = new Map(WILD_RULES.map(rule => [rule.id, 0]));
let failed = 0;
let passed = 0;
const close = (a, b) => (typeof a === "number" && typeof b === "number" ? Math.abs(a - b) < 1e-6 : String(a) === String(b));
// quote: a part of the rule's text; the row fails when the text no longer says it.
function row(id, quote, measured, expected) {
  const text = [RULE.get(id).summary, ...RULE.get(id).numbers].join(" ");
  const ok = close(measured, expected) && text.includes(quote);
  if (ok) passed++; else failed++;
  rows.set(id, rows.get(id) + 1);
  const short = value => (typeof value === "number" ? Number(value.toFixed(4)) : value);
  console.log(`${ok ? "OK  " : "FAIL"} ${id} ${RULE.get(id).name} | "${quote}" | measured ${short(measured)}${ok ? "" : ` | expected ${short(expected)}`}`);
}

// A known difference: `now` is what the game does today, `text` what the rule says.
const known = [];
function difference(id, quote, measured, now, text) {
  const ok = close(measured, now) && [RULE.get(id).summary, ...RULE.get(id).numbers].join(" ").includes(quote);
  if (ok) passed++; else failed++;
  rows.set(id, rows.get(id) + 1);
  known.push(id);
  console.log(`${ok ? "DIFF" : "FAIL"} ${id} ${RULE.get(id).name} | "${quote}" | measured ${typeof measured === "number" ? Number(measured.toFixed(4)) : measured} | text ${text}`);
}

// ---- the game ----
let clock = 0;
const engineNow = Date.now;
Date.now = () => Math.max(clock, engineNow());
const online = (seconds) => {
  for (let i = 0; i < Math.round(seconds * 20); i++) {
    clock = Date.now() + 50;
    player.lastUpdate = clock - 50;
    gameLoop();
  }
};
const offline = (seconds) => {
  for (let t = 0; t < seconds; t += 10) {
    clock = Date.now() + 10000;
    gameLoop(10000);
  }
};
const SIDE = 9;
const y = () => player.yggdrasil;
const circuit = () => y().circuit;
const setWild = (on) => { Object.assign(circuit().wild, { on, pending: on }); };
{
  const save = GameSaveSerializer.deserialize(fs.readFileSync(file, "utf8").trim());
  save.yggdrasil = { unlocked: true };
  save.isGameEnd = false;
  boot(GameSaveSerializer.serialize(save));
  GameUI.dispatch = () => {};
  for (const panel of Object.values(y().panels)) panel.open = true;
  y().research.bought = YGGDRASIL_RESEARCH.nodes.map(node => node.id);
  y().main.upgrades = { "world-31": 1 };
  for (const [panel, n] of [["germen", 5], ["radix", 6], ["ramus", 5], ["arbor", 3]]) {
    y().panels[panel].milestones = Array.from({ length: n }, (_, i) => i + 1);
  }
  y().panels.ramus.upgrades["ramus-14"] = 1;
  y().panels.arbor.upgrades["arbor-12"] = 1;
  online(0.2);
  y().panels.radix.device.burial = { EX: 30, BP: 30 };
  y().panels.ramus.device.stageBest = { 0: 1e9 };
  y().lastLoop = { yg: new Decimal(1), time: 1e9, x: 1 };
  // Every wild-only block open.
  Object.assign(circuit().wild, { loops: 60, best: { normal: 1, wild: 1.4 } });
  y().extras.stats.achievements.push(212);
  setWild(true);
}

// ---- boards ----
// A loop number with this mutation, a weak kind that is (string) or is not (array) of the given ones, and free cells.
const mutationAt = loops => data.mutationOf(loops).id;
function loopWith({ mutation = "looseCrowd", weak = null, notWeak = [], free = [] } = {}) {
  for (let loops = 1; ; loops++) {
    if (mutation && mutationAt(loops) !== mutation) continue;
    const kind = data.weakenedFamily(loops);
    if ((weak && kind !== weak) || notWeak.includes(kind)) continue;
    const obstacles = data.obstacleCells(SIDE, loops, mutationAt(loops) === "doubleObstacles");
    if (!free.some(([c, r]) => obstacles.some(([a, b]) => a === c && b === r))) return loops;
  }
}
const around = (blocks, pad = 1) => blocks.flatMap(([, , c, r]) => {
  const cells = [];
  for (let i = -pad; i <= pad; i++) for (let j = -pad; j <= pad; j++) cells.push([c + i, r + j]);
  return cells;
});
// blocks: [id, type, column, row, settings, facing]
function put(blocks, links = [], loops = y().loops) {
  Object.assign(circuit(), { memory: {}, paused: 0, runs: {}, fired: {},
    blocks: blocks.map(([id, type, column, row, settings = {}, facing = "E"]) => ({ id, type, column, row, settings, facing })),
    links: links.map(([from, to]) => ({ from, to })) });
  y().loops = loops;
  placement.markJustFired(blocks.map(([id]) => id));
  placement.layoutChanged();
  return placement.placementTick().result;
}
const again = () => {
  placement.layoutChanged();
  return placement.placementTick().result;
};
const normal = (fn) => {
  setWild(false);
  const value = fn();
  setWild(true);
  return value;
};
const block = (result, id) => result.perBlock.find(item => item.id === id);
const factor = (result, id, kind) => block(result, id).factors.find(([name]) => name === kind)?.[1] ?? 1;
// Points of one rule before the block's factors.
const rawRule = (result, id, kind) => {
  const item = block(result, id);
  const total = item.byRule[kind] ?? 0;
  return total <= 0 ? total : total / (item.points / item.raw);
};
const counted = id => circuit().memory[id]?.n ?? 0;
const breath = result => result.overlay.breathing.map(item => item.cell).sort().join(" ");
const shapes = result => result.overlay.shapes.map(shape => `${shape.kind} ${shape.value}`).join(", ") || "none";

// ---- the engine's own values against the hook and the summary ----
const lg = value => new Decimal(value).log10();
// RX comes from the Radix chain: its panel factor (radixFactor), as cnRate and gmRate are for the other two chains.
const read = {
  yg: () => core.ygGainLog(), cn: () => lg(core.cnRate()), gm: () => lg(core.gmRate()), rx: () => lg(generators.panelFactor("radix")),
  ru: () => lg(core.ruGain()), remnants: () => lg(Pelle.remnantsGain), realityShards: () => lg(Pelle.realityShardGainPerSecond),
  gameSpeed: () => lg(getGameSpeedupFactor()), galaxyGen: () => lg(GalaxyGenerator.gainPerSecond), atCost: () => research.atPriceLog10("CN"),
};
let compared = 0;
const differences = [];
function compareEngine(label) {
  const { hooks } = placement.placementCache();
  const kept = { ...hooks };
  const value = hook => (read[hook] ? read[hook]() : effects.yggEffectLog(hook));
  const { records } = player.celestials.pelle;
  records.totalAntimatter = Decimal.pow10(1.2e16);
  player.celestials.pelle.remnants = 0; // the engine's gain is what a reset adds to the remnants held now
  const refresh = () => { for (const key of Object.keys(GameCache)) GameCache[key]?.invalidate?.(); };
  refresh();
  const on = Object.fromEntries(Object.keys(kept).map(hook => [hook, Number(value(hook))]));
  for (const hook of Object.keys(kept)) hooks[hook] = 0;
  refresh();
  const off = Object.fromEntries(Object.keys(kept).map(hook => [hook, Number(value(hook))]));
  Object.assign(hooks, kept);
  for (const channel of placement.placementView().channels) {
    const { hook } = data.PLACEMENT_CHANNELS[channel.id];
    const change = on[hook] - off[hook];
    compared++;
    if (Math.abs(change - kept[hook]) > 1e-9 * Math.max(1, Math.abs(on[hook])) || placement.effectText(channel.id, change) !== channel.text) {
      differences.push(`${label} ${channel.id}: engine ${change}, hook ${kept[hook]}, summary ${channel.text}`);
    }
  }
}

// ---- W1 heat: a repeat block that really ran 120+ times in 10 minutes, then with 999 more runs (heat 3) ----
{
  const wall = [[1, "every", 4, 3, { amount: 1 }], [2, "repeat", 4, 4, { amount: 1000 }], [3, "and", 5, 4], [4, "and", 3, 4], [5, "and", 4, 5]];
  put(wall, [[1, 2], [2, 3]], loopWith({ notWeak: ["flow", "logic"], free: around(wall) }));
  online(185);
  const heat = (result = again()) => result.overlay.heat.find(item => item.id === 2)?.h ?? 0;
  const ran = placement.currentCtx().fires[2];
  row("W1", "floor(log10(1 + 최근 10분 실행 수))", heat(), Math.floor(Math.log10(1 + ran)));
  compareEngine("W1");
  placement.noteFired(2, 999);
  let result = again();
  row("W1", "최대 3", heat(result), 3);
  row("W1", "앞쪽(W9) 이웃의 점수를 ×(1 − 0.2h)", factor(result, 3, "heated"), 0.4);
  row("W1", "앞쪽 이웃의 점수를 깎습니다", [4, 5].map(id => factor(result, id, "heated")).join(), "1,1");
  row("W1", "h가 2 이상이면 과열: 자기 점수 ×0.5", factor(result, 2, "overheated"), 0.5);
  const fired = structuredClone(circuit().fired);
  const change = (without, extra) => {
    circuit().blocks = [...wall.filter(([id]) => id !== without), ...extra]
      .map(([id, type, column, r, settings = {}]) => ({ id, type, column, row: r, settings, facing: "E" }));
    circuit().fired = structuredClone(fired);
    result = again();
    return heat(result);
  };
  row("W1", "빈 상하좌우 칸마다 −1", change(4, []), 2);
  row("W1", "상하좌우에 기록 블록이 있으면 −1", change(4, [[4, "count", 3, 4]]), 2);
  row("W1", "냉각기 주변 8칸 안이면 −2", change(null, [[9, "cooler", 3, 3]]), 1);
  row("W1", "냉각기 주변 8칸 안이면 −2", change(4, [[9, "cooler", 3, 4]]), 1);
}

// ---- W2 power ----
{
  const many = Array.from({ length: 43 }, (_, i) => [i + 1, "buy", 1 + (i % 7), 1 + Math.floor(i / 7)]);
  const loops = loopWith({ notWeak: ["action"] });
  const result = put(many, [], loops);
  const { power, obstacles } = result.overlay;
  const taken = new Set([...many.map(([, , c, r]) => `${c},${r}`), ...obstacles.map(cell => cell.join())]);
  let wired = 0;
  for (let c = 0; c < SIDE; c++) for (let r = 0; r < SIDE; r++) {
    if ((c % 8 && r % 8) || taken.has(`${c},${r}`)) continue;
    if (many.some(([, , a, b]) => Math.abs(a - c) + Math.abs(b - r) === 1)) wired++;
  }
  row("W2", "공급 = 14 + 3 × 판 한 변", power.supply, 14 + 3 * SIDE + wired);
  row("W2", "실행 2", power.draw, 86);
  const distance = ([, , c, r]) => Math.min(c, 8 - c) + Math.min(r, 8 - r);
  const order = [...many].sort((a, b) => distance(b) - distance(a) || b[3] - a[3] || b[2] - a[2]);
  const expected = [];
  for (let draw = 86; draw > power.supply; draw -= 2) expected.push(order[expected.length][0]);
  row("W2", "가장 먼 블록부터", power.off.join(), expected.join());
  row("W2", "자원 점수 ×0.5", factor(result, power.off[0], "powerOff"), 0.5);
  compareEngine("W2");
  const cell = put([...many.slice(0, 42), [60, "power-cell", 7, 7]], [], loops).overlay.power;
  row("W2", "전원 칸 블록마다 10", cell.supply - 14 - 3 * SIDE - cell.wired, 10);
  put([[1, "buy", 4, 4], [2, "and", 4, 3], [3, "and", 4, 5], [4, "and", 5, 4], [60, "power-cell", 3, 4]], [], loops);
  placement.noteFired(1, 999);
  const hot = again().overlay.power;
  row("W2", "옆 블록이 과열이면 5", hot.supply - 14 - 3 * SIDE - hot.wired, 5);
  const draws = { sense: "reopen", logic: "and", flow: "wait", action: "buy", boost: "ember", record: "count" };
  const drawn = Object.entries(draws).map(([kind, type]) => put([[1, type, 4, 4]], [], loopWith({ notWeak: [kind] })).overlay.power.draw);
  row("W2", "감지 1, 판단 1, 흐름 1.5, 실행 2, 증폭 1.5, 기록 1", drawn.join(), "1,1,1.5,2,1.5,1");
  const wild = ["diagonal", "combine", "cooler", "power-cell", "rotator", "mirror", "breaker", "damper"]
    .map(type => put([[1, type, 4, 4]], [], loopWith({ notWeak: ["boost"] })).overlay.power.draw);
  row("W2", "냉각기 1, 전원 칸 0, 회전기 1, 거울 1, 고정 해제기 2, 완화기 1", wild.join(), "2,2,1,0,1,1,2,1");
}

// ---- W3 short links (real signals) ----
{
  const every = [1, "every", 0, 0, { amount: 1 }];
  const nutrient = [9, "nutrient", 0, 1];
  const arrives = (blocks) => {
    put(blocks, [[1, 2]], loopWith({ mutation: null, free: around(blocks, 0) }));
    online(63);
    return counted(2);
  };
  row("W3", "최대 연결 거리 3 → 2칸", [2, 3].map(c => arrives([every, [2, "count", c, 0]])).join(), "1,0");
  row("W3", "라딕스 물질 블록 옆 5 → 4칸", [4, 5].map(c => arrives([every, nutrient, [2, "count", c, 0]])).join(), "1,0");
  row("W3", "연결이 짧아집니다", normal(() => arrives([every, [2, "count", 3, 0]])), 1);
  const fan = [[1, "every", 0, 3, { amount: 1 }], [2, "sequence", 1, 3], [3, "count", 1, 1], [4, "count", 1, 5], [5, "count", 3, 3], [6, "buy", 2, 2]];
  const links = [[1, 2], [2, 3], [2, 4], [2, 5], [2, 6]];
  const served = (blocks) => {
    const result = put(blocks, links, loopWith({ mutation: null, free: around(blocks, 0) }));
    const scored = rawRule(result, 6, "N6") > 0;
    online(70);
    return `${[3, 4, 5].map(counted).join("")}${circuit().fired[6].buckets.some(n => n > 0) || circuit().memory[6]?.last?.["2:3"] !== undefined ? 1 : 0}${scored ? "+" : "-"}`;
  };
  // Three counters and a fourth output: signal (1/0), and whether the placement score counts that fourth link (+/-).
  row("W3", "순서대로 블록의 출력 4 → 3개", served(fan), "1110-");
  row("W3", "라무스 포인트 블록 옆 4개", served([...fan, [9, "growth-ring", 1, 2]]), "1111+");
}

// ---- W4 upkeep ----
{
  const lock = [[1, "seed", 1, 3], [2, "trial", 1, 1], [3, "generator", 3, 3]];
  const result = put(lock, [], loopWith({ notWeak: ["boost", "sense", "action"], free: around(lock) }));
  row("W4", "블록 하나마다 상한의 0.1 ÷ (그 패널 블록 상한)", result.total.upkeep / result.total.cap, 3 * 0.1 / 43);
  row("W4", "지금 패널 자원 채널에서 뺍니다", result.channels.md.upkeep, result.total.upkeep);
  compareEngine("W4");
  const one = put([[1, "trial", 1, 1]]);
  row("W4", "35%를 넘지는 않습니다", one.total.upkeep / (one.total.final + one.total.upkeep), 0.35);
  // A strong full board (the review lane's): 43 normal blocks, then with its 6 wild-only blocks, which pay too.
  const full = blocks => put(blocks.map(([id, type, c, r, facing]) => [id, type, c, r, {}, facing]), COMPLETE_LINKS, loopWith({ mutation: null }));
  const share = result => result.total.upkeep / result.total.cap;
  const wildOnly = new Set(data.WILD_BLOCKS.map(item => item.id));
  const plain = full(COMPLETE_BLOCKS.filter(([, type]) => !wildOnly.has(type)));
  row("W4", "꽉 찬 보드 = −10%", share(plain), 0.1);
  difference("W4", "꽉 찬 보드 = −10%", share(full(COMPLETE_BLOCKS)), 0.1 * 49 / 43, "10%, also with 6 wild-only blocks");
}

// ---- W5 weak kind ----
{
  const one = { sense: "reopen", logic: "and", flow: "wait", action: "armageddon", boost: "ember", record: "count" };
  const measured = Object.entries(one).map(([kind, type]) => {
    const weak = put([[1, type, 0, 0]], [], loopWith({ mutation: null, weak: kind, free: [[0, 0]] }));
    const other = put([[1, type, 0, 0]], [], loopWith({ mutation: null, notWeak: [kind], free: [[0, 0]] }));
    return `${factor(weak, 1, "weakened")}/${weak.overlay.power.draw - other.overlay.power.draw}/${factor(other, 1, "weakened")}`;
  });
  row("W5", "점수 ×0.4, 전력 +1", [...new Set(measured)].join(), "0.4/1/1");
  compareEngine("W5");
}

// ---- W6 strict crowding and conflicts ----
{
  const crowd = [[1, "resource", 4, 4, { resource: "CN" }], [2, "power-cell", 3, 3], [3, "wait", 5, 3], [4, "and", 3, 5], [5, "count", 5, 5], [6, "reopen", 4, 3]];
  const loops = loopWith({ mutation: "longChain", notWeak: ["sense"], free: around(crowd) });
  // The factor as applied to the points: the floor of all reductions together (x0.3) is above 0.2.
  const applied = () => {
    const item = block(put(crowd, [], loops), 1);
    return item.points / item.raw;
  };
  crowd[1][1] = "or"; // the power cell only lights the board, and works in wild mode only
  row("W6", "붐빔 배율 0.35", normal(applied), 0.35);
  crowd[1][1] = "power-cell";
  difference("W6", "붐빔 배율 0.35 → 0.2", applied(), 0.3, 0.2);
  const closed = [[1, "count", 4, 4], [2, "reopen", 4, 3], [3, "wait", 5, 4], [4, "and", 3, 4], [5, "count", 4, 5]];
  const enclosed = () => rawRule(put(closed, [], loops), 1, "N5");
  row("W6", "막힘 −1 → −2", `${normal(enclosed)} ${enclosed()}`, "-1 -2");
  for (const type of ["buy", "ember"]) {
    const pair = [[1, type, 4, 4], [2, type, 5, 4]];
    const conflict = () => rawRule(put(pair, [], loops), 1, "N3");
    row("W6", "다툼 2배(−4)", `${normal(conflict)} ${conflict()}`, "-2 -4");
  }
}

// ---- W7 short recent window (circuit time) ----
{
  const pair = [[1, "buy", 4, 4], [2, "every", 2, 2, { amount: 5 }]];
  const active = (seconds) => {
    put(pair, [], loopWith({ mutation: null, free: around(pair) }));
    offline(seconds);
    const result = again();
    return [1, 2].map(id => (factor(result, id, "inactive") === 0 ? 0 : 1)).join("");
  };
  row("W7", "최근 실행 창 600 → 120초", `${active(110)} ${active(140)}`, "11 00");
  row("W7", "5분 주기 블록은 대부분 꺼진 것", `${active(310)} ${active(440)}`, "01 00");
  row("W7", "최근 실행으로 치는 시간이 짧아집니다", normal(() => `${active(590)} ${active(620)}`), "11 01");
}

// ---- W8 obstacles ----
{
  row("W8", "floor(판 한 변 ÷ 3) + 1칸", put([], [], loopWith()).overlay.obstacles.length, 4);
  row("W8", "floor(판 한 변 ÷ 3) + 1칸", [6, 7, 8, 9].map(side => data.obstacleCells(side, 50).length).join(), "3,3,3,4");
  let loops = 0;
  let cell;
  while (!cell) {
    loops++;
    if (mutationAt(loops) !== "looseCrowd" || data.weakenedFamily(loops) === "boost") continue;
    const cells = data.obstacleCells(SIDE, loops);
    cell = cells.find(([c, r]) => c > 1 && c < 8 && r > 1 && r < 7 &&
      !cells.some(([a, b]) => (a !== c || b !== r) && Math.abs(a - (c - 1)) + Math.abs(b - r) <= 2));
  }
  const [c, r] = cell;
  const result = put([[1, "ember", c - 1, r], [2, "armageddon", c - 1, r - 2]], [], loops);
  row("W8", "그 칸은 숨 칸이 될 수 없습니다", breath(result), [`${c - 1},${r - 1}`, `${c - 1},${r + 1}`].sort().join(" "));
  const stuck = put([[1, "every", c, r, { amount: 1 }], [2, "count", c - 1, r]], [[1, 2]], loops);
  row("W8", "장애물에 놓인 블록은 자원 점수 0", block(stuck, 1).points, 0);
  online(63);
  row("W8", "자동화는 막지 않습니다", counted(2), 1);
}

// ---- W9 facing ----
{
  const amp = facing => [[1, "ember", 4, 4, {}, facing], [2, "armageddon", 4, 2]];
  const loops = loopWith({ notWeak: ["boost"], free: around(amp("E")) });
  const sides = { N: "4,3", E: "5,4", S: "4,5", W: "3,4" };
  const back = { N: "S", E: "W", S: "N", W: "E" };
  const wrong = Object.keys(sides).filter(facing => breath(put(amp(facing), [], loops)) !==
    Object.keys(sides).filter(side => side !== back[facing]).map(side => sides[side]).sort().join(" "));
  row("W9", "앞과 양옆으로만 나갑니다(뒤로는 안 나감)", wrong.join() || "ok", "ok");
  compareEngine("W9");
  const pairs = [["E", "W"], ["E", "N"], ["N", "W"], ["N", "N"], ["W", "E"]].map(([a, b]) => {
    const result = put([[1, "buy", 4, 4, { upgrade: "Cinis" }, a], [2, "resource", 5, 4, { resource: "CN" }, b]], [], loops);
    return rawRule(result, 1, "N3") > 0 ? 1 : 0;
  });
  row("W9", "짝은 둘 중 하나가 상대를 보고 있어야", pairs.join(""), "11100");
}

// ---- W10 exact shapes ----
{
  const square = [[1, "reopen", 3, 3], [2, "and", 4, 3], [3, "wait", 3, 4], [4, "buy", 4, 4]];
  const loops = loopWith({ free: around(square) });
  row("W10", "2×2는 둘레 8칸이 비어야", [[], [[5, "count", 5, 3]]].map(extra => shapes(put([...square, ...extra], [], loops))).join(" / "), "square 2 / none");
  const kinds = ["reopen", "and", "wait", "buy", "count"];
  const line = n => shapes(put(Array.from({ length: n }, (_, i) => [i + 1, kinds[i % 5], i, 2]), [], loops));
  row("W10", "일렬은 길이 4~5만", [3, 4, 5, 6, 7].map(line).join(" / "), "none / line 1 / line 2 / none / none");
  const cross = [[1, "count", 4, 4], [2, "and", 4, 3], [3, "wait", 5, 4], [4, "buy", 4, 5], [5, "reopen", 3, 4]];
  row("W10", "십자는 대각 4칸이 비어야", [[], [[6, "record", 5, 5]]].map(extra => shapes(put([...cross, ...extra], [], loops))).join(" / "), "cross 2 / none");
}

// ---- W11 repeats ----
{
  const square = (c, kinds, id) => kinds.map((type, i) => [id + i, type, c + (i % 2), 1 + (i >> 1)]);
  const loops = loopWith();
  const two = (a, b) => shapes(put([...square(1, a, 1), ...square(5, b, 11)], [], loops));
  const base = ["reopen", "and", "wait", "buy"];
  row("W11", "같은 종류 배열로 두 번 만들면 둘 다 0", two(base, base), "square 0, square 0");
  row("W11", "좌우 거울 배열이면 둘 다 ×1.5", two(base, ["and", "reopen", "buy", "wait"]), "square 3, square 3");
  row("W11", "같은 모양을 똑같이 두 번", two(base, ["reopen", "and", "buy", "wait"]), "square 2, square 2");
}

// ---- W12 reading order ----
{
  const loops = loopWith();
  const lit = (blocks) => {
    const result = put(blocks, [], loops);
    return blocks.map(([id]) => factor(result, id, "unlit")).join();
  };
  row("W12", "불이 켜지지 않은 블록은 점수 ×0.5", lit([[1, "reopen", 0, 0], [2, "and", 1, 1], [3, "wait", 2, 1], [4, "count", 4, 4]]), "1,1,1,0.5");
  row("W12", "순서상 앞에 있는 켜진 블록과 주변 8칸", lit([[1, "reopen", 0, 8], [2, "and", 1, 7]]), "1,0.5");
  row("W12", "전원(네 모서리, 전원 칸 블록)", lit([[1, "power-cell", 4, 4], [2, "and", 5, 5], [3, "count", 3, 3]]), "1,1,0.5");
}

// ---- W13 mutations ----
{
  const kinds = new Set();
  let steady = true;
  for (let loops = 0; loops < 2000; loops += 10) {
    kinds.add(mutationAt(loops));
    for (let i = 1; i < 10; i++) if (mutationAt(loops + i) !== mutationAt(loops)) steady = false;
  }
  row("W13", "10바퀴마다", `${kinds.size} ${steady}`, "8 true");
  put([], [], 57);
  row("W13", "몇 바퀴 남았는지 보여 줍니다", placement.placementView().mutationEnds, 60);
  const amp = [[1, "ember", 4, 6], [2, "armageddon", 6, 6]];
  const under = (mutation, blocks, links = []) => put(blocks, links, loopWith({ mutation, notWeak: ["boost", "sense", "record", "logic"], free: around(blocks) }));
  const diagonal = under("diagBreath", amp).overlay.breathing;
  const value = cell => diagonal.find(item => item.cell === cell)?.v ?? 0;
  row("W13", "숨 칸을 대각선 4칸에서도 반만큼 셈", ["3,5", "5,5", "3,7", "5,7"].map(cell => value(cell) / value("4,5")).join(), "0.5,0.5,0.5,0.5");
  const ringed = [[1, "count", 4, 4], [2, "reopen", 4, 3], [3, "wait", 5, 3], [4, "and", 3, 3], [5, "count", 3, 5], [6, "reopen", 5, 5]];
  const fuller = [...ringed, [7, "wait", 3, 4], [8, "and", 5, 4]];
  row("W13", "붐빔 기준 +2칸", [ringed, fuller].map(blocks => factor(under("looseCrowd", blocks), 1, "dense")).join(), "1,0.2");
  const chain = (n) => {
    const blocks = Array.from({ length: n }, (_, i) => [i + 1, i === n - 1 ? "buy" : "or", i, 0]);
    return under("longChain", blocks, blocks.slice(1).map((_, i) => [i + 1, i + 2])).overlay.chains[0].v;
  };
  row("W13", "사슬 감쇠 0.95", chain(3), 0.15 * 1.95);
  // 5 links to the action block, then 6 (without the halving of W15): the sixth adds nothing.
  difference("W13", "최대 깊이 6", chain(7) * 2 - chain(6), 0, "a 6th link still adds 0.15 x 0.95^5 = 0.116");
  const edge = mutation => under(mutation, [[1, "ember", 4, 0], [2, "armageddon", 4, 2]]).overlay.breathing.find(item => item.cell === "5,0").v;
  row("W13", "가장자리와 가운데 성질이 바뀜", edge("flipZones") / edge("looseCrowd"), 0.5 / 1.25);
  row("W13", "같은 증폭끼리 붙으면 다툼 대신 +2", rawRule(under("sameAmpBonus", [[1, "ember", 4, 6], [2, "ember", 5, 6]]), 1, "N3"), 2);
  row("W13", "장애물 칸 두 배", put([], [], loopWith({ mutation: "doubleObstacles" })).overlay.obstacles.length, 8);
  row("W13", "기운이 앞이 아니라 뒤와 양옆으로", breath(under("backwardFacing", amp)), "3,6 4,5 4,7");
  const hot = [[1, "repeat", 4, 4], [2, "and", 5, 4], [3, "and", 5, 3], [4, "and", 5, 5], [5, "and", 3, 4], [6, "and", 4, 3], [7, "and", 4, 5]];
  const heated = (mutation) => {
    put(hot, [], loopWith({ mutation, notWeak: ["flow", "logic"], free: around(hot, 0) }));
    placement.noteFired(1, 999);
    const result = again();
    return hot.slice(1).map(([id]) => (factor(result, id, "heated") < 1 ? 1 : 0)).join("");
  };
  // front, two front diagonals, back, two sides
  row("W13", "열이 대각선 이웃에도 퍼짐", heated("diagHeat").slice(0, 3), "111");
  difference("W13", "열이 대각선 이웃에도 퍼짐", heated("diagHeat").slice(3), "011", "not said: the two side cells get heat too");
  row("W9", "열은 앞으로만 퍼집니다", `${heated("looseCrowd")} ${heated("backwardFacing")}`, "100000 100000");
}

// ---- W14 moving resonance cells ----
{
  const at = [0, 1, 2, 3].map(turn => put([], [], [4, 5, 6, 7][turn] * 4 + turn).overlay.resonance.find(item => item.panel === "cinis").cell);
  row("W14", "판 가운데를 중심으로 90° 돕니다", at.join(" "), "2,0 8,2 6,8 0,6");
  let loops = 1;
  while (loops % 4 !== 1 || mutationAt(loops) !== "looseCrowd" || data.weakenedFamily(loops) === "action" ||
    data.obstacleCells(SIDE, loops).some(([c, r]) => c === 8 && r === 2)) loops++;
  row("W14", "공명 칸이 바퀴마다", factor(put([[1, "buy", 8, 2, { upgrade: "Cinis" }]], [], loops), 1, "resonance"), 2);
}

// ---- W15 noise ----
{
  const chain = (n) => {
    const blocks = Array.from({ length: n }, (_, i) => [i + 1, i === n - 1 ? "buy" : "or", i, 0]);
    return put(blocks, blocks.slice(1).map((_, i) => [i + 1, i + 2]), loopWith({ free: around(blocks, 0) })).overlay.chains[0].v;
  };
  const sum = n => Array.from({ length: n - 1 }, (_, k) => 0.15 * 0.65 ** k).reduce((a, b) => a + b, 0);
  row("W15", "사슬 감쇠 0.8 → 0.65", chain(6), sum(6));
  row("W15", "깊이 6 이상 사슬의 실행 블록은 사슬 점수 ×0.5", chain(7), sum(7) * 0.5);
  const long = c => put([[1, "reopen", 0, 0], [9, "nutrient", 0, 1], [2, "buy", c, 0]], [[1, 2]], loopWith({ free: [[0, 0], [0, 1], [c, 0]] })).overlay.chains[0].v;
  row("W15", "2칸 넘는 연결마다 그 사슬 값 −0.5", long(2) - long(3), 0.5);
}

// ---- W16 halves of the loop (real time) ----
{
  const kinds = ["ember", "sap", "nutrient", "growth-ring", "seed"];
  const measured = kinds.map((type) => {
    y().lastLoop = { yg: new Decimal(1), time: 40000, x: 1 };
    y().thisLoopTime = 0;
    const blocks = [[1, type, 4, 4], [2, "armageddon", 4, 2]];
    put(blocks, [], loopWith({ notWeak: ["boost"], free: around(blocks) }));
    const on = () => (placement.placementTick().result.overlay.breathing.length > 0 ? 1 : 0);
    online(18);
    const first = on();
    online(4);
    return `${first}${on()}`;
  });
  row("W16", "키니스 파편·게르멘 입자 블록의 기운은 바퀴 앞 절반에만", measured.slice(0, 2).join(), "10,10");
  row("W16", "라딕스 물질·라무스 포인트·문디 핵 블록의 기운은 뒤 절반에만", measured.slice(2).join(), "01,01,01");
  y().lastLoop = { yg: new Decimal(1), time: 1e9, x: 1 };
  y().thisLoopTime = 60000; // RU is earned only in a loop with some time on it
}

// ---- W17 combo locks: each of the 5, in 4 rotations; a wrong facing does not count ----
{
  const turnOf = (facing, turn) => "NESW"["NESW".indexOf(facing) + turn & 3];
  for (const lock of data.COMBO_LOCKS) {
    const found = [0, 1, 2, 3].map((turn) => {
      const cells = lock.cells.map(([dx, dy, type, facing], i) => {
        let [c, r] = [dx, dy];
        for (let k = 0; k < turn; k++) [c, r] = [-r, c];
        return [i + 1, type, 4 + c, 4 + r, {}, facing ? turnOf(facing, turn) : "E"];
      });
      const loops = loopWith({ free: around(cells, 0) });
      const result = put(cells, [], loops);
      const points = cells.reduce((all, [id]) => all + rawRule(result, id, "W17"), 0);
      if (turn === 0) compareEngine(lock.id);
      const turned = cells.map((cell, i) => (lock.cells[i][3] ? [...cell.slice(0, 5), turnOf(cell[5], 1)] : cell));
      const other = lock.cells.some(cell => cell[3]) ? put(turned, [], loops).overlay.locks.length : 0;
      return `${Number(points.toFixed(6))}${other ? "!" : ""}`;
    });
    row("W17", "4방향 회전을 허용", found.join(), "12,12,12,12");
  }
}

if (compared < 10) differences.push(`only ${compared} channels compared`);
if (differences.length) failed++; else passed++;
console.log(`${differences.length ? "FAIL" : "OK  "} engine value = hook = summary text on ${compared} channels ${differences.join("; ")}`);
const missing = [...rows].filter(([, n]) => n === 0).map(([id]) => id);
if (missing.length) failed++; else passed++;
console.log(`${missing.length ? "FAIL" : "OK  "} every one of the ${rows.size} rules measured ${missing.join(" ")}`);
console.log(`\n${known.length} known differences (${[...new Set(known)].join(" ")})`);
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
