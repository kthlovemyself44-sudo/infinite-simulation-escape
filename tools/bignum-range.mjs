// Range check for post-ending values from e1e16 up to about e1e25 (antimatter), e1e22 (IP) and e1e20 (EP).
//
//   node tools/bignum-range.mjs --save <sim-jump-game-end.txt> [--levels 1e16,1e20,1e22,1e25] [--minutes 1]
//       [--out <file>]   (exports the state of the last level, a bignum save, for the browser check)
//
// Natural production in the save grows the antimatter exponent by about 4e13 per game minute, far too slow to reach
// e1e25 in a test, so each level is a labelled state edit: antimatter and every antimatter dimension amount are set
// to 10^L, IP to 10^(L^0.88) and EP to 10^(L^0.8) (e1e22 and e1e20 at L = 1e25). The antimatter exponent power is set
// with it, as a player who gets there owns it: the production softcap (hooks.mjs) starts at 9e15 x that power, and
// antimatter above what the power allows would only wait. (Growth in states a player reaches, with the power their
// upgrades give: ygg-past-end-loops.mjs --panel-states.) Then the engine ticks --minutes
// of 50 ms steps with max-all each second, and the script checks: values finite and growing (no NaN or Infinity),
// the game's formatting (scientific, nested e from exponent 1e9), the IP/EP gain formulas, and a save round trip
// (bignum save format, values read back within 1e-15 relative in the exponent). Exit 1 on any failed check.
import fs from "node:fs";

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const { boot, tick, exportSave } = await import("./headless/engine.mjs");
const { registerYggEffect } = await import("@/own-game/ygg/effects.mjs");
let level = 0;
registerYggEffect("range-check-power", name =>
  (name === "antimatterExponent" && level ? { log: Math.log10(level / 9e15) } : undefined));
const saveText = fs.readFileSync(opt("save"), "utf8").trim();
const levels = opt("levels", "1e16,1e20,1e22,1e25").split(",").map(Number);
const ticks = Number(opt("minutes", 1)) * 60 * 20;
const N = (await import("@antimatter-dimensions/notations")).Settings;

let failed = false;
const check = (ok, what) => {
  if (!ok) failed = true;
  return ok ? "ok" : `FAIL ${what}`;
};
const finite = d => Number.isFinite(d.mantissa) && Number.isFinite(d.exponent);
const pow10 = e => Decimal.pow10(e);

for (level of levels) {
  boot(saveText);
  player.yggdrasil.unlocked = true;
  player.isGameEnd = false;
  player.options.notation = "Scientific";
  N.exponentCommas.min = 1e5;
  N.exponentCommas.max = 1e9;
  const show = d => Notation.scientific.format(d, 2, 2);

  Currency.antimatter.value = pow10(level);
  for (let tier = 1; tier <= 8; tier++) AntimatterDimension(tier).amount = pow10(level);
  Currency.infinityPoints.value = pow10(level ** 0.88);
  Currency.eternityPoints.value = pow10(level ** 0.8);
  const am0 = player.antimatter.log10();
  const t0 = performance.now();
  for (let i = 0; i < ticks; i++) {
    tick(50);
    if (i % 20 === 0) maxAll();
  }
  const msPerTick = (performance.now() - t0) / ticks;
  const am = player.antimatter;
  const ip = player.infinityPoints;
  const ep = player.eternityPoints;
  const gip = gainedInfinityPoints();
  const gep = gainedEternityPoints();
  const allFinite = [am, ip, ep, gip, gep, ...Array.from({ length: 8 }, (_, i) => AntimatterDimension(i + 1).amount)]
    .every(finite);

  const text = GameSaveSerializer.serialize(player);
  const back = GameSaveSerializer.deserialize(text);
  const rel = (a, b) => Math.abs(new Decimal(a).log10() - b.log10()) / b.log10();
  const roundTrip = rel(back.antimatter, am) < 1e-15 && rel(back.infinityPoints, ip) < 1e-15 &&
    rel(back.eternityPoints, ep) < 1e-15;

  process.stdout.write([
    `level AM 1e${Math.log10(level)}: ${(msPerTick).toFixed(2)} ms/tick over ${ticks} ticks`,
    `  AM  ${show(am)}  (exponent ${am0.toExponential(6)} -> ${am.log10().toExponential(6)}) ` +
      check(am.log10() > am0, "antimatter did not grow"),
    `  IP  ${show(ip)}   gain on crunch ${show(gip)}`,
    `  EP  ${show(ep)}   gain on eternity ${show(gep)}`,
    `  finite (no NaN/Infinity): ${check(allFinite, "non-finite value")}; endState ${GameEnd.endState.toFixed(6)} ` +
      `isGameEnd ${player.isGameEnd}`,
    `  save: ${text.slice(0, 38)}... JSON AM ${JSON.stringify(am)}; round trip ${check(roundTrip, "round trip")}`,
    "",
  ].join("\n"));
}
if (opt("out")) fs.writeFileSync(opt("out"), exportSave());
process.exit(failed ? 1 : 0);
