// Shared setup for the Yggdrasil research and circuit checks: the engine's Decimal as a global (as the game has
// it) and a small check counter. Run from the repository root after engine/ is set up.
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(root, "engine", "package.json"));
let Decimal;
for (const name of ["break_eternity.js", "break_infinity.js"]) {
  try {
    const loaded = require(name);
    Decimal = loaded.default ?? loaded.Decimal ?? loaded;
    break;
  } catch { /* try the next number library */ }
}
if (!Decimal) throw new Error("engine/node_modules has no number library: run npm ci in engine/ first");
globalThis.Decimal = Decimal;

export const ygg = name => import(pathToFileURL(path.join(root, "engine", "src", "own-game", "ygg", name)).href);

let failures = 0;
let passes = 0;
export function check(label, ok, extra = "") {
  if (ok) passes++;
  else failures++;
  console.log(`${ok ? "OK  " : "FAIL"} ${label}${extra ? ` ${extra}` : ""}`);
}
export const near = (a, b, tolerance = 1e-6) => Math.abs(Number(a) - Number(b)) <= tolerance * Math.max(1, Math.abs(Number(b)));
export function finish() {
  console.log(`\n${passes} passed, ${failures} failed`);
  process.exitCode = failures ? 1 : 0;
}
