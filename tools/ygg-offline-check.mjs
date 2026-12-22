// Offline calculation inside Yggdrasil on the real engine: simulateTime with its own batches and its two window buttons
// ("Speed up", "SKIP"; OwnOfflineProgress.vue draws them). Whatever the player presses, exactly the time away is played
// once, saving waits for the end, trials and board stay, and the summary shows the states before and after.
// Usage: node tools/ygg-offline-check.mjs (save folder as in ygg-circuit-live-check.mjs; skipped when missing)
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
const wallNow = Date.now.bind(Date);
const { boot, tick } = await import("./headless/engine.mjs");
const ygg = name => import(pathToFileURL(path.join(root, "engine", "src", "own-game", "ygg", name)).href);
const core = await ygg("core.mjs");
const { YGG_OFFLINE } = await ygg("extras-data.mjs");
const { YGGDRASIL_RESEARCH } = await ygg("data.mjs");

let failed = 0;
let passed = 0;
function check(label, ok, detail = "") {
  if (ok) passed++; else failed++;
  console.log(`${ok ? "OK  " : "FAIL"} ${label}${ok ? "" : ` ${detail}`}`);
}

const y = () => player.yggdrasil;
const SECONDS = 1200;
const block = (id, type, column, row, settings = {}) => ({ id, type, column, row, settings, facing: "E" });
function start(run) {
  const save = GameSaveSerializer.deserialize(fs.readFileSync(file, "utf8").trim());
  save.yggdrasil = { unlocked: true };
  save.isGameEnd = false;
  boot(GameSaveSerializer.serialize(save));
  GameUI.dispatch = () => {};
  for (const panel of Object.values(y().panels)) Object.assign(panel, { open: true, total: new Decimal(100), amount: new Decimal(100) });
  y().ygTotal = new Decimal(1e9);
  y().research.bought = YGGDRASIL_RESEARCH.nodes.slice(0, 17).map(node => node.id);
  y().trials = { "trial-1": 2 };
  Object.assign(y().circuit, {
    blocks: [block(1, "every", 0, 0, { amount: 1 }), block(2, "armageddon", 2, 0), block(3, "every", 0, 3, { amount: 1 }),
      block(4, "ygg-reset", 2, 3), block(5, "every", 0, 5, { amount: 1 }), block(6, "count", 2, 5)],
    links: [{ from: 1, to: 2 }, { from: 3, to: 4 }, { from: 5, to: 6 }], memory: {}, paused: 0,
  });
  for (let i = 0; i < 40; i++) tick(50);
  if (run) core.startRun(run);
  for (let i = 0; i < 40; i++) tick(50);
  GameIntervals.stop();
}
const facts = () => ({ played: player.records.realTimePlayed, loops: y().loops, active: y().active, trials: JSON.stringify(y().trials),
  board: JSON.stringify([y().circuit.blocks, y().circuit.links]), cn: y().panels.cinis.total, gm: y().panels.germen.total,
  rx: y().panels.radix.total });

// press: which button at which part of the calculation; resolves when the summary opens.
async function away(press) {
  const before = facts();
  const shift = Date.now() - wallNow();
  const virtual = Date.now;
  Date.now = () => wallNow() + shift; // the batches measure real time
  const show = Modal.awayProgress.show;
  const pressed = [];
  let canSave = true;
  let summary;
  const finished = new Promise(resolve => { Modal.awayProgress.show = props => { summary = props; resolve(); }; });
  simulateTime(SECONDS, true);
  const timer = setInterval(() => {
    const bar = ui.view.modal.progressBar;
    if (!bar?.buttons) return;
    canSave = GameStorage.canSave();
    const button = press(bar, pressed);
    if (button === null || !bar.buttons[button].condition(bar.current, bar.max)) return;
    bar.buttons[button].click();
    pressed.push(bar.buttons[button].text);
  }, 5);
  await finished;
  clearInterval(timer);
  GameIntervals.stop();
  Modal.awayProgress.show = show;
  Date.now = virtual;
  return { before, after: facts(), summary, pressed, savedInside: canSave };
}

const MODES = {
  "to the end": () => null,
  "빠르게 to the least": () => 0,
  "건너뛰기 at once": (bar, pressed) => (pressed.length ? null : 1),
  "빠르게, then 건너뛰기": (bar, pressed) => (pressed.length === 0 ? 0 : pressed.length === 1 ? 1 : null),
};
for (const run of [null, "trial-1"]) {
  let full;
  for (const [name, press] of Object.entries(MODES)) {
    start(run);
    const r = await away(press);
    const label = `${run ?? "loop"}, ${name}`;
    full ??= r;
    check(`${label}: the time away is played once`, Math.abs(r.after.played - r.before.played - SECONDS * 1000) < 1,
      `${r.after.played - r.before.played} ms`);
    check(`${label}: no save in the middle, saving again after it`, r.savedInside === false && GameStorage.canSave());
    check(`${label}: trials, running trial and board stay`, r.after.trials === r.before.trials && r.after.active === r.before.active &&
      r.after.board === r.before.board);
    check(`${label}: at most ${YGG_OFFLINE.resetsPerHour} resets per hour away`,
      r.after.loops - r.before.loops <= Math.ceil(SECONDS / 3600 * YGG_OFFLINE.resetsPerHour), `${r.after.loops - r.before.loops}`);
    check(`${label}: the summary holds the states before and after`, r.summary.seconds === SECONDS &&
      r.summary.playerBefore.yggdrasil.loops === r.before.loops && r.summary.playerAfter.yggdrasil.loops === r.after.loops &&
      r.summary.playerAfter.yggdrasil.panels.cinis.total.eq(r.after.cn));
    check(`${label}: the state can be saved`, GameStorage.checkPlayerObject(
      GameSaveSerializer.deserialize(GameSaveSerializer.serialize(player))) === "");
    // A coarser calculation is less exact, never a second gain. RX is left out in a loop: its resets come at other times.
    const gain = (x, id) => x.after[id].minus(x.before[id]).toNumber();
    const ids = run ? ["cn", "gm", "rx"] : ["cn", "gm"];
    const ratios = ids.map(id => (gain(full, id) > 0 ? gain(r, id) / gain(full, id) : 1));
    check(`${label}: gains as in the full calculation (within 5%)`, ratios.every(x => Math.abs(x - 1) < 0.05), ratios.join(" "));
    console.log(`     buttons ${r.pressed.length}, resets ${r.after.loops - r.before.loops}, gains against the full calculation ${ratios.map(x => x.toFixed(4)).join(" ")}`);
  }
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
