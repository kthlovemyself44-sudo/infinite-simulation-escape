// Headless engine: boots the Antimatter Dimensions engine in Node with a virtual clock, a seeded Math.random
// and no rendering. SIM_ENGINE names the engine folder (default: ../../engine), SIM_SEED the random seed.
import "./hooks.mjs";
import "./dom.mjs";
let clock = Date.UTC(2026, 0, 1);
const realNow = Date.now;
// mulberry32: the same seed gives the same Math.random sequence in every run.
let seed = Number(process.env.SIM_SEED ?? 1) >>> 0;
Math.random = () => {
  seed = (seed + 0x6D2B79F5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
Date.now = () => clock;
export const wallNow = () => realNow();
const origLog = console.log;
console.log = (...a) => { if (process.env.SIM_VERBOSE) origLog(...a); };
console.warn = () => {};
globalThis.Decimal = (await import("break_infinity.js")).default;
const Vue = (await import("vue")).default;
Vue.config.silent = true; Vue.config.productionTip = false; Vue.config.devtools = false;
globalThis.Vue = Vue;
globalThis.CodeMirror = new Proxy(function () {}, { get: (t, k) => (k === "then" ? undefined : () => {}) });
{ const { pathToFileURL } = await import("node:url"); const p = await import("node:path"); const eng = process.env.SIM_ENGINE || p.resolve(p.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, "$1")), "../../engine"); await import(pathToFileURL(p.join(eng, "src", "merge-globals.js")).href); }
console.log = origLog;

export function boot(saveString) {
  GameStorage.load();
  GameIntervals.stop();
  if (saveString) {
    GameStorage.offlineEnabled = false;
    const obj = GameSaveSerializer.deserialize(saveString);
    clock = Math.max(clock, obj.lastUpdate ?? clock);
    GameStorage.loadPlayerObject(obj);
    GameStorage.offlineEnabled = undefined;
    GameIntervals.stop();
  }
  // No confirmations or animations: actions happen at once.
  for (const k of Object.keys(player.options.confirmations)) player.options.confirmations[k] = false;
  for (const k of Object.keys(player.options.animations)) player.options.animations[k] = false;
  player.options.news.enabled = false;
  player.options.offlineProgress = false;
  player.options.hibernationCatchup = false;
  GameUI.update = () => {};
  Modal.hideAll?.();
}

// Advance the game by ms of real (1x) time in one engine tick.
export function tick(ms) {
  clock += ms;
  gameLoop(ms);
}
export const exportSave = () => GameStorage.exportModifiedSave();
export const playedSec = () => player.records.realTimePlayed / 1000;
