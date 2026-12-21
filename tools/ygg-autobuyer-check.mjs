// Regression check (headless, no browser): after the first ending hands over to Yggdrasil the game is live again.
// AD stops every play timer once the game is beaten (Achievement 188, game.js), and interval autobuyers read those
// timers (timeSinceLastTick = realTimePlayed - lastTick), so after the handover no autobuyer ever bought. Checks:
// with Achievement 188 and Yggdrasil unlocked, the timers run and the dimension 1 autobuyer buys within 2 s; with
// Achievement 188 and Yggdrasil locked (AD's own end state) the timers stay frozen as in AD.
// Usage: node tools/ygg-autobuyer-check.mjs (engine/ set up with npm ci).
const { boot, tick } = await import("./headless/engine.mjs");

let failures = 0;
const check = (label, ok, extra = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "OK  " : "FAIL"} ${label}${extra ? ` ${extra}` : ""}`);
};

function start(yggUnlocked) {
  boot();
  GameUI.dispatch = () => {};
  player.achievementBits[17] |= 1 << 7; // Achievement 188 (row 18, column 8): the game was beaten
  player.yggdrasil.unlocked = yggUnlocked;
  player.isGameEnd = false;
  GameEnd.additionalEnd = 0;
  player.auto.autobuyersOn = true;
  const data = player.auto.antimatterDims.all[0];
  data.isBought = true;
  data.isActive = true;
  Currency.antimatter.bumpTo(new Decimal("1e100"));
}

start(true);
check("Achievement 188 counts as earned", Achievement(188).isUnlocked);
const before = AntimatterDimension(1).bought;
const time0 = player.records.realTimePlayed;
for (let ms = 0; ms < 2000; ms += 50) tick(50);
check("after the handover: play time runs", player.records.realTimePlayed - time0 >= 1999,
  `(${player.records.realTimePlayed - time0} ms)`);
check("after the handover: the dimension 1 autobuyer buys within 2 s", AntimatterDimension(1).bought > before,
  `(${before} -> ${AntimatterDimension(1).bought})`);

start(false);
const frozen = player.records.realTimePlayed;
for (let ms = 0; ms < 1000; ms += 50) tick(50);
check("game beaten, Yggdrasil locked: timers frozen as in AD", player.records.realTimePlayed === frozen);

console.log(`\n${failures ? "FAILED" : "all passed"}`);
process.exitCode = failures ? 1 : 0;
