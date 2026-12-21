// Shows antimatter counting on past e9e15 inside Armageddon (Pelle) with the post-ending flag set.
//
//   node tools/bignum-past-end.mjs --save <sim-jump-game-end.txt> [--target 1e16] [--minutes 600] [--out <file>]
//
// Loads the save in the headless engine (tools/headless), sets player.yggdrasil.unlocked (the one post-ending flag), ticks 50 ms steps until
// log10(antimatter) reaches --target (an exponent) or --minutes of game time pass, and prints the value in the
// game's own formatting (scientific, nested e from exponent 1e9) at each order of magnitude of the exponent.
// With --out the final state is exported (a past-e9e15 save, in the bignum save format) for the browser check.
// With --flag-off the run shows the old behaviour instead: the ending starts at e9e15.
import fs from "node:fs";

const args = process.argv.slice(2);
const opt = name => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const { boot, tick, exportSave } = await import("./headless/engine.mjs");
boot(fs.readFileSync(opt("save"), "utf8").trim());
const flagOff = args.includes("--flag-off");
// The post-ending flag; this save was taken as the ending began, so its ending state is cleared as well.
if (!flagOff) {
  player.yggdrasil.unlocked = true;
  player.isGameEnd = false;
}
const target = Number(opt("target") ?? 1e16);
const maxTicks = Number(opt("minutes") ?? 600) * 60 * 20;

// The game's settings: scientific notation, commas from exponent 1e5, nested e from 1e9.
player.options.notation = "Scientific";
player.options.notationDigits.comma = 5;
player.options.notationDigits.notation = 9;
const N = (await import("@antimatter-dimensions/notations")).Settings;
N.exponentCommas.min = 1e5;
N.exponentCommas.max = 1e9;
const show = d => Notation.scientific.format(d, 2, 2);

const line = (i, why) => {
  const am = player.antimatter;
  process.stdout.write(`${why.padEnd(10)} t=${(i / 20 / 60).toFixed(1)}min AM=${show(am)} log10=${am.log10().toExponential(6)} ` +
    `endState=${GameEnd.endState.toFixed(6)} isGameEnd=${player.isGameEnd} save=${JSON.stringify(am)}\n`);
};
line(0, "start");
let nextMark = Math.ceil(Math.log10(Math.max(1, player.antimatter.log10())) * 10) / 10;
const t0 = performance.now();
let i = 0;
for (; i < maxTicks; i++) {
  tick(50);
  if (i % 20 === 0) {
    // Keep buying, as the save's autobuyers would; max-all is the engine's own action.
    maxAll();
  }
  const exp = player.antimatter.log10();
  if (Math.log10(exp) >= nextMark || (i + 1) % (20 * 60 * 10) === 0) {
    line(i + 1, "mark");
    if (Math.log10(exp) >= nextMark) nextMark = Math.round((Math.log10(exp) + 0.01) * 100) / 100;
  }
  if (exp >= target || (flagOff && GameEnd.endState >= 2.5)) break;
}
line(i, "end");
process.stdout.write(`ticks ${i}, wall ${((performance.now() - t0) / 1000).toFixed(1)} s\n`);
const out = opt("out");
if (out) {
  const text = exportSave();
  fs.writeFileSync(out, text);
  const back = GameSaveSerializer.deserialize(text);
  process.stdout.write(`exported ${text.slice(0, 38)}... (${text.length} chars); reloaded AM ${back.antimatter}\n`);
}
process.exit(0);
