// Root circuit guide checks: every rule id of the placement design has a text, every block has a tooltip, the
// starter layouts are valid on the start board, no hidden combination is named, the open-rule fallback matches the
// design's unlock map, and the help entries are complete.
// Usage: node tools/ygg-guide-check.mjs [--design <circuit-placement-data.mjs>] (engine/ set up with npm ci).
// The placement design data is read from --design, YGG_PLACEMENT_DATA, the design folder next to the repository
// (../infinite-simulation-escape-design) or an engine copy that exports PLACEMENT_RULES; without one the design
// comparisons are reported as skipped.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { check, finish, ygg } from "./ygg-test-env.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const G = await ygg("circuit-guide.mjs");
const { YGGDRASIL_CIRCUIT } = await ygg("data.mjs");
const { planCircuit } = await ygg("circuit.mjs");

function designPath() {
  const flag = process.argv.indexOf("--design");
  if (flag > 0 && process.argv[flag + 1]) return path.resolve(process.argv[flag + 1]);
  if (process.env.YGG_PLACEMENT_DATA) return path.resolve(process.env.YGG_PLACEMENT_DATA);
  // The game's own copy (placement-data.mjs, with the accepted decisions) first; the design draft only without it.
  const own = path.join(root, "engine", "src", "own-game", "ygg", "placement-data.mjs");
  if (existsSync(own)) return own;
  const sibling = path.resolve(root, "..", "infinite-simulation-escape-design", "circuit-placement-data.mjs");
  if (existsSync(sibling)) return sibling;
  const dir = path.join(root, "engine", "src", "own-game", "ygg");
  for (const name of readdirSync(dir)) {
    if (!name.endsWith(".mjs") || name === "circuit-guide.mjs") continue;
    const file = path.join(dir, name);
    if (/export const PLACEMENT_RULES\b/u.test(readFileSync(file, "utf8"))) return file;
  }
  return null;
}
const designFile = designPath();
const P = designFile ? await import(pathToFileURL(designFile).href) : null;
console.log(P ? `placement design data: ${path.basename(designFile)}` : "SKIP placement design data not found (design comparisons skipped)");

const types = YGGDRASIL_CIRCUIT.categories.flatMap(category => category.blocks);
const sameSet = (a, b) => a.length === b.length && [...a].every(item => b.includes(item));

// ---- 1. Rule texts ----
const ruleIds = G.ALL_RULE_TEXTS.map(rule => rule.id);
check("rule texts have unique ids", new Set(ruleIds).size === ruleIds.length);
check("unlock map and texts list the same rules", sameSet(ruleIds, G.RULE_UNLOCKS.map(rule => rule.id)));
check("12 normal and 17 wild rules", G.NORMAL_RULES.length === 12 && G.WILD_RULES.length === 17);
for (const rule of G.ALL_RULE_TEXTS) {
  const filled = [rule.name, rule.summary, rule.caption, rule.tradeoff, rule.unlock].every(v => typeof v === "string" && v.trim()) &&
    Array.isArray(rule.numbers) && rule.numbers.length > 0 && rule.numbers.every(line => line.trim());
  const grid = G.parseDiagram(rule.diagram);
  // A caption that names 막힘 or a neighbour count must match its diagram's centre block.
  const at = (c, r) => rule.diagram[r].trim().split(/\s+/u)[c][0] !== ".";
  const [, around] = rule.caption.match(/주변 (\d)칸이 차서/u) ?? [];
  if (/막힘 −/u.test(rule.caption)) {
    check(`rule ${rule.id}: the drawn centre block is enclosed as its caption says`, at(1, 0) && at(0, 1) && at(2, 1) && at(1, 2) &&
      (!around || [0, 1, 2].flatMap(r => [0, 1, 2].map(c => at(c, r))).filter(Boolean).length - 1 === Number(around)));
  }
  const tokens = rule.diagram.flatMap(row => row.trim().split(/\s+/u));
  const diagramOk = grid.length === 3 && grid.every(row => row.length === 3) && tokens.every(token => G.DIAGRAM_KINDS[token[0]]);
  check(`rule ${rule.id} has a sentence, numbers, a 3x3 diagram and a trade-off line`, filled && diagramOk);
}
if (P) {
  const designIds = P.PLACEMENT_RULES.map(rule => rule.id);
  check("every rule id of the design has a text", designIds.every(id => ruleIds.includes(id)), designIds.filter(id => !ruleIds.includes(id)).join(" "));
  check("no text for a rule the design does not have", ruleIds.every(id => designIds.includes(id)));
  for (const rule of P.PLACEMENT_RULES) {
    const mine = G.RULE_UNLOCKS.find(item => item.id === rule.id);
    const ok = rule.wild
      ? mine?.wild === true && mine.panel === rule.stage
      : mine?.source === rule.source && mine.panel === rule.stage &&
      sameSet([...new Set(Object.values(mine.parts ?? {}))], [...new Set(Object.values(rule.parts ?? {}))]);
    check(`unlock of ${rule.id} matches the design`, ok);
  }
  check("wild unlock is the design's", P.WILD_UNLOCK === "world-31");
}

// ---- 2. Open-rule fallback against the design's openRules ----
const PANELS = G.PANEL_ORDER;
function fakeEnv({ milestones = [], owned = [], levels = {} } = {}) {
  return {
    hasMilestone: (panel, n) => milestones.includes(`${panel}:${n}`),
    owns: id => owned.includes(id),
    upgradeLevel: id => levels[id] ?? 0,
  };
}
const scenarios = [
  { name: "start", panel: "cinis", env: {} },
  { name: "germen milestone 5", panel: "germen", env: { milestones: ["germen:5"] } },
  { name: "radix mid", panel: "radix", env: { milestones: ["germen:5", "radix:6"], owned: ["yr-28", "yr-30"], levels: { "world-31": 1 } } },
  { name: "ramus parts", panel: "ramus", env: { milestones: ["germen:5", "radix:6", "ramus:5"], owned: ["yr-28", "yr-30", "yr-40", "yr-46"], levels: { "world-31": 1 } } },
  { name: "arbor full", panel: "arbor", env: { milestones: ["germen:5", "radix:6", "ramus:5", "arbor:3"], owned: ["yr-28", "yr-30", "yr-40", "yr-44", "yr-56"], levels: { "world-31": 1 } } },
];
for (const scenario of scenarios) {
  const env = fakeEnv(scenario.env);
  const normal = G.fallbackOpenRules("normal", env, scenario.panel).map(rule => rule.id);
  const wild = G.fallbackOpenRules("wild", env, scenario.panel).map(rule => rule.id);
  const shapeOk = [...G.fallbackOpenRules("normal", env, scenario.panel), ...G.fallbackOpenRules("wild", env, scenario.panel)]
    .every(rule => typeof rule.id === "string" && (rule.mode === "normal" || rule.mode === "wild") && PANELS.includes(rule.panel));
  check(`open rules (${scenario.name}) have the {id, mode, panel} shape`, shapeOk);
  if (P) {
    const designNormal = [...P.openRules({ ...env, wild: false, stage: scenario.panel })]
      .map(id => id.replace(".ring", ".patterns").replace(".patternOfPatterns", ".patterns"));
    const designWild = [...P.openRules({ ...env, wild: true, stage: scenario.panel })].filter(id => id.startsWith("W"));
    check(`normal open rules (${scenario.name}) match the design`, sameSet([...new Set(designNormal)], normal), `${normal.join(" ")}`);
    check(`wild open rules (${scenario.name}) match the design`, sameSet(designWild, wild), `${wild.join(" ")}`);
  }
}
check("Cinis opens 3 normal rules (N1, N2, N10)", sameSet(G.fallbackOpenRules("normal", fakeEnv(), "cinis").map(r => r.id), ["N1", "N2", "N10"]));
check("wild rules stay closed before world-31", G.fallbackOpenRules("wild", fakeEnv(), "arbor").length === 0);
check("getOpenRules is the single switch (asks openPlacementRules)", typeof G.getOpenRules === "function" && G.getOpenRules.length === 1);

// ---- 3. Block tooltips ----
const allRules = new Set(G.RULE_UNLOCKS.flatMap(rule => [rule.id, ...Object.keys(rule.parts ?? {}).map(p => `${rule.id}.${p}`)]));
const blockIds = [...types.map(type => type.id), ...G.WILD_BLOCK_GUIDE.map(block => block.id)];
check("43 circuit blocks and 6 wild blocks", types.length === 43 && G.WILD_BLOCK_GUIDE.length === 6);
for (const id of blockIds) {
  const tip = G.blockTooltip(id, allRules);
  const ok = tip && tip.name && tip.does && tip.channel && Array.isArray(tip.settings) && Array.isArray(tip.aura) && tip.aura.length > 0;
  check(`block ${id} has a tooltip`, Boolean(ok));
}
const closed = G.blockTooltip("ember", new Set());
check("a tooltip shows no placement effect while no rule is open", closed.aura.length === 0 && closed.combos.length === 0);
const cinis = G.blockTooltip("ember", new Set(["N1", "N2", "N10"]));
check("a tooltip shows only open rules (Cinis: no pair or shape lines)", cinis.aura.length === 2 && cinis.combos.length === 0);
check("settings and range come from the circuit table", G.blockTooltip("wait", allRules).settings[0].includes("0~86400") &&
  G.blockTooltip("diagonal", allRules).range === "대각선을 포함한 주변 8칸");
if (P) {
  const mismatch = Object.entries(P.BLOCK_PLACEMENT).filter(([id, spec]) => G.BLOCK_CHANNELS[id] !== spec.channel).map(([id]) => id);
  check("block channels match the design", mismatch.length === 0 && Object.keys(G.BLOCK_CHANNELS).length === Object.keys(P.BLOCK_PLACEMENT).length, mismatch.join(" "));
  const wildOk = P.WILD_BLOCKS.every(block => {
    const mine = G.WILD_BLOCK_GUIDE.find(item => item.id === block.id);
    return mine && mine.cap === block.cap && mine.power === P.RULE_NUMBERS.draw[block.id];
  });
  check("wild blocks: caps and power match the design", wildOk && P.WILD_BLOCK_SLOTS === 6);
  check("power per family matches the design", Object.entries(G.WILD_POWER).every(([key, value]) => P.RULE_NUMBERS.draw[key] === value));
}

// ---- 4. Starter layouts ----
check("3 starter layouts", G.STARTER_LAYOUTS.length === 3 && new Set(G.STARTER_LAYOUTS.map(l => l.id)).size === 3);
check("11 blocks open at the start", G.START_BLOCKS.length === 11);
const startEnv = {
  hasMilestone: () => false, owns: () => false, upgradeLevel: () => 0,
  isUnlocked: type => G.START_BLOCKS.includes(type),
};
for (const layout of G.STARTER_LAYOUTS) {
  const problems = G.starterProblems(layout);
  check(`starter "${layout.id}" passes the editor rules`, problems.length === 0, problems.join("; "));
  const plan = planCircuit({ blocks: G.starterBlocks(layout), links: G.starterLinks(layout) }, startEnv);
  const kept = [...plan.outputs.values()].reduce((sum, list) => sum + list.length, 0);
  check(`starter "${layout.id}" runs whole on a 5x5 / 8 board`, plan.limits.columns === 5 && plan.limits.limit === 8 &&
    plan.active.length === layout.blocks.length && kept === layout.links.length);
  const circuit = { blocks: [], links: [], memory: { 9: { value: 1 } } };
  check(`starter "${layout.id}" loads into a board`, G.applyStarterLayout(circuit, layout.id) &&
    circuit.blocks.length === layout.blocks.length && Object.keys(circuit.memory).length === 0);
}
check("a broken layout is refused", G.starterProblems({ blocks: [["seed", 0, 0], ["ember", 9, 0]], links: [[0, 1]] }).length >= 3);

// ---- 5. Hidden combinations never named ----
const texts = G.guideTexts();
const joined = texts.join("\n");
const leaks = [];
const LOCKS = P ? P.COMBO_LOCKS : [];
for (const lock of LOCKS) {
  if (joined.includes(lock.name)) leaks.push(`lock name ${lock.name}`);
}
// Story clue quotes (placement-data PLACEMENT_CLUES) are the only hints; no guide text repeats one.
for (const clue of P?.PLACEMENT_CLUES ?? []) if (joined.includes(clue.text.slice(0, 20))) leaks.push(`story clue ${clue.id}`);
for (const name of ["불씨 계단", "멈춘 시계", "세 갈래 RX", "RU 기록 탑", "다섯 번째 MD", "나비", "완전 고리", "고리"]) {
  if (joined.includes(name)) leaks.push(name);
}
if (/(^|[^가-힣])별([^가-힣]|$)/mu.test(joined)) leaks.push("별 (pattern name)");
const pairTable = P ? P.AMP_PAIRS : {};
const sentences = texts.flatMap(text => text.split(/(?<=[.!?])\s+|\n/u));
for (const [key, channel] of Object.entries(pairTable)) {
  const [a, b] = key.split("+").map(amp => G.AMP_SHORT[amp]);
  const label = G.CHANNEL_LABELS[channel].split(" ")[0];
  const hit = sentences.find(s => s.includes(a) && s.includes(b) && s.includes(label) && /→|=|채널/u.test(s));
  if (hit) leaks.push(`pair ${key}: ${hit.slice(0, 60)}`);
}
check("no hidden combination is named in any guide text", leaks.length === 0, leaks.join(" | "));
check("the leak check read the texts", texts.length > 300, `${texts.length} texts`);
// Discovered entries are shown with their labels, and match the design's pair channels.
const all = G.discoveredList({ codex: { pairs: Object.keys(pairTable), shapes: ["ring", "fullRing", "butterfly", "star"] }, wild: { locks: ["lock-1", "lock-5"] } });
const empty = G.discoveredList({});
check("discovery list is empty without a codex", empty.pairs.length + empty.shapes.length + empty.locks.length === 0);
check("discovery list shows found entries only", all.shapes.length === 4 && all.locks.length === 2 && G.discoveredList({ codex: { pairs: ["ember+sap", "bad"] } }).pairs.length === 1);
if (P) {
  const ok = Object.entries(pairTable).every(([key, channel]) => {
    const [a, b] = key.split("+");
    return all.pairs.includes(`${G.AMP_SHORT[a]} + ${G.AMP_SHORT[b]} → ${G.CHANNEL_LABELS[channel]}`);
  });
  check("discovered pair channels match the design", ok && all.pairs.length === 10);
}

// ---- 6. Intro, wild state, help ----
check("intro has 4-6 steps with targets", G.INTRO_STEPS.length >= 4 && G.INTRO_STEPS.length <= 6 &&
  G.INTRO_STEPS.every(step => step.title && step.text && step.targets.length));
check("intro covers placing, linking, signal, amps and layout effects",
  ["place", "link", "signal", "amp", "layout"].every(id => G.INTRO_STEPS.some(step => step.id === id)));
check("wild state reads { on, pending } and a plain boolean, default off",
  G.wildState({ wild: { on: true, pending: true } }).on && G.wildState({ wild: true }).on && !G.wildState({}).on && !G.wildState(undefined).on);
check("4 help entries (일반, 광폭, 블록, 글리치) with Korean title and text",
  G.CIRCUIT_HELP.length === 4 && Object.values(G.CIRCUIT_HELP_KO).every(([title, text]) => /[가-힣]/u.test(title) && text.length > 40));
check("help entries are hidden until the circuit is open (normal play)", G.CIRCUIT_H2P.every(entry => entry.isUnlocked() === false));
check("help entries render their detail", G.CIRCUIT_H2P.every(entry => entry.info().startsWith("<p>")));

// ---- 7. Save flag ----
const { yggResearchDefaults, migrateYggResearch } = await ygg("research-state.mjs");
check("guideSeen defaults to false", yggResearchDefaults().circuit.guideSeen === false);
const loaded = migrateYggResearch({ yggdrasil: { circuit: { blocks: [], links: [], guideSeen: true } }, lastUpdate: Date.now() });
const old = migrateYggResearch({ yggdrasil: { circuit: { blocks: [], links: [] } }, lastUpdate: Date.now() });
check("guideSeen survives a load; an old save gets false", loaded.circuit.guideSeen === true && old.circuit.guideSeen === false);

finish();
