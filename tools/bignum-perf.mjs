// Browser tick timing for the e9e15 range change, through the Chrome DevTools protocol (no extra package).
//
//   node tools/bignum-perf.mjs --chrome <chrome.exe> --url http://127.0.0.1:8101/ --lane "?review=atlas&phase=collapse"
//       [--seconds 30] [--throttle 4] [--width 360] [--import <save file>] [--screenshot <png>] [--eval <js>]
//
// Starts a headless Chrome with a fresh profile, sets the CPU throttle and a phone viewport, sets the owner flag on
// the page's origin (review lanes are owner-only), opens the lane, waits for the game, then reads the engine's own
// PerformanceStats for --seconds: "Game Update" (one engine tick; mean and 95th percentile in ms) and the share of
// main-thread time spent in script and in all tasks (engine + Vue + layout), as one JSON line. --import loads a save string through the game's import
// first; --eval runs an expression after loading and prints its result; --scan runs a page script that leaves its
// result in window.__res (tools/bignum-ui-scan.js: overflow, flicker, notation); --screenshot saves the screen.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const chrome = opt("chrome");
const url = opt("url");
const lane = opt("lane", "");
const seconds = Number(opt("seconds", 30));
const throttle = Number(opt("throttle", 4));
const width = Number(opt("width", 360));
if (!chrome || !url) {
  process.stderr.write("usage: node tools/bignum-perf.mjs --chrome <exe> --url <origin/> [--lane ?review=...]\n");
  process.exit(2);
}
const OWNER_FLAG_KEY = "infinite-simulation-original:owner:v1";
const OWNER_FLAG = "c33303c5c1e8818912f14a48185ca6a10208a52cbafed2f1133180bc6aa523c2";
const sleep = ms => new Promise(r => setTimeout(r, ms));

const profile = fs.mkdtempSync(path.join(os.tmpdir(), "bignum-perf-"));
const browser = spawn(chrome, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`,
  "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-background-timer-throttling",
  "--disable-renderer-backgrounding", `--window-size=${width},800`, "about:blank"], { stdio: "ignore" });

let port;
for (let i = 0; i < 100 && !port; i++) {
  await sleep(100);
  try { port = fs.readFileSync(path.join(profile, "DevToolsActivePort"), "utf8").split("\n")[0]; } catch { /* wait */ }
}
const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const ws = new WebSocket(targets.find(t => t.type === "page").webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener("open", r, { once: true }));
let nextId = 0;
const pending = new Map();
const events = [];
ws.addEventListener("message", m => {
  const msg = JSON.parse(m.data);
  if (msg.id !== undefined && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  } else if (msg.method) events.push(msg);
});
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++nextId;
  pending.set(id, msg => (msg.error ? reject(new Error(`${method}: ${msg.error.message}`)) : resolve(msg.result)));
  ws.send(JSON.stringify({ id, method, params }));
});
const evaluate = async expression => {
  const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(`${expression.slice(0, 80)}: ${r.exceptionDetails.exception?.description}`);
  return r.result.value;
};
const waitFor = async (expression, ms = 120000) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    try { if (await evaluate(expression)) return; } catch { /* page still loading */ }
    await sleep(250);
  }
  throw new Error(`timed out waiting for ${expression}`);
};
const navigate = async target => {
  await send("Page.navigate", { url: target });
  await sleep(500);
};

try {
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width, height: 800, deviceScaleFactor: 2, mobile: true });
  await navigate(url);
  await evaluate(`localStorage.setItem(${JSON.stringify(OWNER_FLAG_KEY)}, ${JSON.stringify(OWNER_FLAG)}); true`);
  await navigate(url + lane);
  await waitFor("typeof GameUI !== 'undefined' && GameUI.initialized && typeof player !== 'undefined'");
  const importFile = opt("import");
  if (importFile) {
    const text = fs.readFileSync(importFile, "utf8").trim();
    await evaluate(`GameStorage.import(${JSON.stringify(text)}); true`);
    await sleep(1000);
  }
  // Throttle only once the page is loaded, so start-up is not part of the measurement.
  await send("Emulation.setCPUThrottlingRate", { rate: throttle });
  await sleep(3000);
  await send("Performance.enable");
  const metric = async () => Object.fromEntries((await send("Performance.getMetrics")).metrics.map(m => [m.name, m.value]));
  const before = await metric();
  await evaluate("PerformanceStats.isOn = true; PerformanceStats.stats = {}; PerformanceStats.currentBlocks = []; true");
  await sleep(seconds * 1000);
  const after = await metric();
  // The shell renders on its own schedule, so the engine's "Frame Time" block never closes and each tick's blocks
  // nest inside the previous one; every "Game Update" record is still one complete engine tick.
  const stats = await evaluate(`(() => {
    PerformanceStats.isOn = false;
    const tick = [];
    const walk = blocks => {
      for (const [name, block] of Object.entries(blocks)) {
        if (name === "Game Update") for (const r of block.records) if (r.duration !== undefined) tick.push(r.duration);
        walk(block.childBlocks);
      }
    };
    walk(PerformanceStats.stats);
    return { tick, antimatter: player.antimatter.toString(), formatted: format(player.antimatter, 2, 2) };
  })()`);
  const summary = list => {
    const sorted = [...list].sort((a, b) => a - b);
    const mean = sorted.reduce((a, b) => a + b, 0) / Math.max(1, sorted.length);
    const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
    return { n: sorted.length, mean: +mean.toFixed(3), p95: +(p95 ?? 0).toFixed(3) };
  };
  const span = after.Timestamp - before.Timestamp;
  const busy = { script: +((after.ScriptDuration - before.ScriptDuration) / span * 100).toFixed(1),
    task: +((after.TaskDuration - before.TaskDuration) / span * 100).toFixed(1) };
  const result = { url, lane, throttle, width, tick: summary(stats.tick), mainThreadBusyPercent: busy,
    antimatter: stats.antimatter, formatted: stats.formatted };
  const scan = opt("scan");
  if (scan) {
    await send("Emulation.setCPUThrottlingRate", { rate: 1 });
    await evaluate(fs.readFileSync(scan, "utf8"));
    await waitFor("window.__res !== null", 900000);
    result.scan = await evaluate("window.__res");
  }
  const extra = opt("eval");
  if (extra) result.eval = await evaluate(extra);
  const shot = opt("screenshot");
  if (shot) {
    await send("Emulation.setCPUThrottlingRate", { rate: 1 });
    const png = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(shot, Buffer.from(png.data, "base64"));
    result.screenshot = shot;
  }
  process.stdout.write(`PERF ${JSON.stringify(result)}\n`);
} finally {
  ws.close();
  browser.kill();
  await sleep(500);
  try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* left in tmp */ }
}
process.exit(0);
