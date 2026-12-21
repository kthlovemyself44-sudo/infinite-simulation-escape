// Number display check for the Yggdrasil screens (after the first ending): every amount, price, rate, multiplier,
// count and percent goes through AD's own formatters (engine core/format.js) via engine/src/own-game/ygg/format.mjs.
// Run from the repository root after the engine is set up (engine/node_modules): node tools/ygg-format-check.mjs
//
// 1. Source scan: no hand-made toFixed( / toLocaleString( / toPrecision( / toExponential( / Intl.NumberFormat in the
//    Yggdrasil UI files, except the allow-list below (each entry says why it is not a game value on screen).
// 2. Samples: the helpers give exactly what AD's format / formatInt / formatX / formatPercents give under the default
//    notation (Scientific), and still follow another notation when the player picks one.
// Exit 0 = all passed, 1 = a failure.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "engine", "src");
let passed = 0;
let failed = 0;
const check = (label, ok, detail = "") => {
  if (ok) passed++;
  else failed++;
  process.stdout.write(`${ok ? "OK  " : "FAIL"} ${label}${detail ? ` ${detail}` : ""}\n`);
};

// ---- 1. source scan ---------------------------------------------------------------------------------------------
const UI_FILES = [
  ...fs.readdirSync(path.join(src, "own-game", "ygg")).filter(f => f.endsWith(".mjs")).map(f => `own-game/ygg/${f}`),
  ...fs.readdirSync(path.join(src, "components", "own-game")).filter(f => /^Yggdrasil.*\.vue$/u.test(f))
    .map(f => `components/own-game/${f}`),
  "own-game/yggdrasil-state.mjs", "own-game/stage-progress.mjs", "own-game/away-summary.mjs",
  "components/own-game/OwnAwayProgress.vue", "components/own-game/OwnGameShell.vue", "components/own-game/StageProgress.vue",
];
const RAW = /\.toFixed\(|\.toLocaleString\(|\.toPrecision\(|\.toExponential\(|Intl\.NumberFormat/u;
// [file, text on the line, reason]
const ALLOW = [
  ["own-game/ygg/amount.mjs", "parsed.mantissa.toFixed(2)",
    "plainAmount: the Node-only fallback when no engine formatter is loaded (circuit check), never on screen"],
  ["own-game/ygg/data.mjs", "value.toPrecision(3)", "round3: rounds design prices and goals (a value, not a text)"],
  ["own-game/ygg/data.mjs", "goalText:", "design data string; the panel shows the challenge goal through format instead"],
  ["components/own-game/OwnGameShell.vue", "this.laneSpeed.toLocaleString", "test-lane speed label, not a game value"],
  ["components/own-game/StageProgress.vue", "this.percent.toFixed(2)",
    "goals before the first ending, unchanged; Yggdrasil goals use formatPercents on the same line"],
];
const allowed = new Set();
for (const file of UI_FILES) {
  const lines = fs.readFileSync(path.join(src, file), "utf8").split("\n");
  lines.forEach((line, index) => {
    if (!RAW.test(line) || /^\s*\/\//u.test(line)) return;
    const entry = ALLOW.find(([f, text]) => f === file && line.includes(text));
    if (entry) allowed.add(entry);
    else check(`raw number formatting in ${file}:${index + 1}`, false, line.trim().slice(0, 120));
  });
}
check(`source scan: ${UI_FILES.length} Yggdrasil UI files, no hand-made number text outside the allow-list`, failed === 0);
for (const entry of ALLOW) check(`allow-list entry still needed: ${entry[0]} "${entry[1]}" (${entry[2]})`, allowed.has(entry));

// ---- 2. samples through the engine's own formatters --------------------------------------------------------------
const { boot } = await import("./headless/engine.mjs");
boot();
// The shell is not mounted headless: mark the UI ready so Notations.current follows the setting, as in the browser.
const startNotation = player.options.notation;
GameUI.initialized = true;
ui.formatPreBreak = false;
Notations.find(startNotation).setAsCurrent();
check(`default notation of a new game is Scientific (player.js, storage.js scientificNotationV1): "${startNotation}"`,
  startNotation === "Scientific" && Notations.current.name === "Scientific" && player.options.notationDigits.notation === 9);
const F = await import(pathToFileURL(path.join(src, "own-game", "ygg", "format.mjs")).href);
const { formatAmount } = await import(pathToFileURL(path.join(src, "own-game", "ygg", "amount.mjs")).href);

const SAMPLES = [1603.25, 47315.13, 693.71, 9199.67, 1e5, 1e10, 1e300];
const EXPECTED = {
  1603.25: ["1,603", "1,603"], 47315.13: ["47,315", "47,315"], 693.71: ["694", "694"], 9199.67: ["9,200", "9,200"],
  1e5: ["100,000", "100,000"], 1e10: ["1.00e10", "1.00e10"], 1e300: ["1.00e300", "1.00e300"],
};
for (const value of SAMPLES) {
  const ad = format(value, 2);
  check(`amount ${value}: yggAmount = AD format(x, 2) = "${ad}"`, F.yggAmount(value) === ad && ad === EXPECTED[value][0]);
  check(`price ${value}: yggCost = AD format(x, 2)`, F.yggCost(value) === ad);
  check(`count ${value}: yggInt = AD formatInt = "${formatInt(value)}"`,
    F.yggInt(value) === formatInt(value) && formatInt(value) === EXPECTED[value][1]);
  check(`rate ${value}: yggRate = AD format(x, 2, 2)`, F.yggRate(value) === format(value, 2, 2));
  check(`multiplier ${value}: yggMult = AD formatX(x, 2, 2)`, F.yggMult(value) === formatX(value, 2, 2));
  check(`setting text ${value}: formatAmount = AD format`, formatAmount(String(value)) === ad);
}
// e1e17: past the plain JS range, a Decimal; the screens hold such values as their log10.
const big = Decimal.pow10(1e17);
check(`e1e17: yggPow10(1e17) = AD format = "${format(big, 2)}"`, F.yggPow10(1e17) === format(big, 2) && format(big, 2) === "1.00e1.000e17");
check("e1e17: yggAmount(Decimal) = AD format", F.yggAmount(big) === format(big, 2));
check("e1e17: formatAmount(\"e1e17\") = AD format", formatAmount("e1e17") === format(big, 2));
check("e1e17: yggInt(Decimal) = AD formatInt", F.yggInt(big) === formatInt(big));
// The owner's examples (2026-12-21): no digit-by-digit numbers, no forced two decimals.
check("\"가격 1,603.25 CN\" is now \"가격 1,603 CN\"", `가격 ${F.yggCost(1603.25)} CN` === "가격 1,603 CN");
check("\"CN 693.71\" is now \"CN 694\"", `CN ${F.yggAmount(693.71)}` === "CN 694");
check("\"누적 CN 9,199.67 / 83,200\" is now \"누적 CN 9,200 / 83,200\"",
  `누적 CN ${F.yggAmount(9199.67)} / ${F.yggAmount(83200)}` === "누적 CN 9,200 / 83,200");
check("\"16.78× → 26.84×\" is now AD's \"×16.78 → ×26.84\"", `${F.yggMult(16.78)} → ${F.yggMult(26.84)}` === "×16.78 → ×26.84");
check("a price below 1 keeps two decimals (never \"0\"): 0.01 -> \"0.01\", 0 -> \"0\"",
  F.yggCost(0.01) === format(0.01, 2, 2) && F.yggCost(0.01) === "0.01" && F.yggCost(0) === "0" && F.yggAmount(0.5) === "0.50");
check("percent: yggPercent = AD formatPercents", F.yggPercent(0.07) === formatPercents(0.07, 0) && F.yggPercent(0.07) === "7%" &&
  F.yggPercent(0.005, 1) === "0.5%");

// Static texts: numbers become what AD's formatters print, names stay.
const T = [
  ["상한은 ×1.45씩 오릅니다", `상한은 ${formatX(1.45, 2, 2)}씩 오릅니다`],
  ["12시간에 최대(×4)", `${formatInt(12)}시간에 최대(${formatX(4, 2, 0)})`],
  ["파괴력 e9e15에 닿으면", `파괴력 ${format(Decimal.pow10(9e15), 2)}에 닿으면`],
  ["누적의 약 4.7%가 붙고", `누적의 약 ${formatPercents(0.047, 1)}가 붙고`],
  ["오프라인 단계 최대 8640", `오프라인 단계 최대 ${formatInt(8640)}`],
  ["log10(지수 ÷ 9e15), IC8, W4, world-14, +0.5%p", `log10(지수 ÷ ${format(9e15, 2)}), IC8, W4, world-14, +${format(0.5, 2, 1)}%p`],
];
for (const [input, expected] of T) check(`text "${input}" -> "${F.yggText(input)}"`, F.yggText(input) === expected);

// The player's notation choice is followed (Engineering, Letters, Standard).
for (const key of ["engineering", "letters", "standard"]) {
  Notation[key].setAsCurrent();
  check(`${key}: yggAmount(1e10) = AD format "${format(1e10, 2)}"`, F.yggAmount(1e10) === format(1e10, 2));
  check(`${key}: yggPow10(1e17) = AD format`, F.yggPow10(1e17) === format(big, 2));
  check(`${key}: yggText follows the notation`, F.yggText("목표 1e10") === `목표 ${format(1e10, 2)}`);
}
Notation.scientific.setAsCurrent();
check("Scientific and Letters give different text for 1e10 (the helpers are not fixed strings)",
  (() => { const a = F.yggAmount(1e10); Notation.letters.setAsCurrent(); const b = F.yggAmount(1e10); Notation.scientific.setAsCurrent(); return a !== b; })());

process.stdout.write(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);
