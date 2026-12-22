// Save compatibility checks for the e9e15 range change (headless, two engines).
//
//   node tools/bignum-saves.mjs --old <engine folder> --new <engine folder> --saves <folder> --big <bignum save>
//
// 1. Every test save loads to the same full player state on both engines (every field of player, Decimals by
//    mantissa and exponent, the legacy yggdrasilUnlocked field left out).
// 2. A save exported by the new engine below e9e15 (ticked for a minute) loads on the old engine to the same state.
// 3. A save past e9e15 (--big, from tools/bignum-range.mjs --out): the new engine exports and imports it with the
//    same values; in local storage it lives under "<key>:bignum", the main key keeps the last save below e9e15.
//    An old engine from before that format (before 2026-12-21, no GameStorage.bignumStorageKey) cannot decode it: its
//    import refuses it with its "Could not load the save" message and it never reads or overwrites the big key. An old
//    engine that has the format (every version since) must import it and start from the big key with the same values.
// 4. A save with the old bignum-lane flag (top-level yggdrasilUnlocked) loads with player.yggdrasil.unlocked set
//    and the old field removed.
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const opt = name => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
// Decimals by their internal mantissa and exponent (not their text, which now differs only at e9e15 and above,
// where the old engine wrote "Infinity"); the legacy yggdrasilUnlocked field (bignum lane before the flag moved to player.yggdrasil.unlocked) left out.
function internalValues(k, v) {
  if (k === "yggdrasilUnlocked") return undefined;
  const raw = this[k];
  return raw instanceof Decimal ? [raw.mantissa, raw.exponent] : v;
}
const stateHash = () => crypto.createHash("sha256")
  .update(JSON.stringify(player, internalValues)).digest("hex").slice(0, 16);

// --- child modes ----------------------------------------------------------------------------------------------
const mode = opt("child");
if (mode) {
  const { boot, tick, exportSave } = await import("./headless/engine.mjs");
  const input = JSON.parse(fs.readFileSync(opt("input"), "utf8"));
  // No automator editor without a page.
  AutomatorBackend.clearEditor = () => {};
  const result = {};
  if (mode === "load") {
    boot(input.save);
    result.hash = stateHash();
  } else if (mode === "export") {
    boot(input.save);
    for (let i = 0; i < 1200; i++) tick(50);
    result.text = exportSave();
    result.hash = stateHash();
  } else if (mode === "big-new") {
    // A save below e9e15 sits in the main key first (as on a real device), then the big save comes in by import.
    boot();
    GameStorage.save(true);
    result.prefix = input.save.slice(0, 38);
    GameStorage.import(input.save);
    result.am = player.antimatter.toString();
    const again = exportSave();
    const back = GameSaveSerializer.deserialize(again);
    result.roundTrip = String(back.antimatter) === result.am &&
      String(back.infinityPoints) === player.infinityPoints.toString();
    GameStorage.import(again);
    result.afterImportAm = player.antimatter.toString();
    GameStorage.save(true);
    result.mainKey = localStorage.getItem(GameStorage.localStorageKey)?.slice(0, 38) ?? null;
    result.bigKey = localStorage.getItem(GameStorage.bignumStorageKey)?.slice(0, 38) ?? null;
    result.storage = Object.fromEntries(Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))
      .map(k => [k, localStorage.getItem(k)]));
  } else if (mode === "legacy-flag") {
    // A save written by the bignum lane before the flag moved: the old top-level yggdrasilUnlocked becomes
    // player.yggdrasil.unlocked once on load and the old field is gone.
    boot();
    const obj = GameSaveSerializer.deserialize(input.save);
    obj.yggdrasilUnlocked = true;
    if (obj.yggdrasil) obj.yggdrasil.unlocked = false;
    GameStorage.loadPlayerObject(obj);
    result.unlocked = player.yggdrasil.unlocked;
    result.legacyGone = !("yggdrasilUnlocked" in player);
    result.am = player.antimatter.toString();
  } else if (mode === "big-old") {
    // The old engine: decode, import, then a start with the new engine's local storage.
    boot();
    result.knowsFormat = GameStorage.bignumStorageKey !== undefined;
    result.decoded = GameSaveSerializer.deserialize(input.save) !== undefined;
    let message = null;
    const show = Modal.message.show;
    Modal.message.show = text => { message = text; };
    GameStorage.import(input.save);
    Modal.message.show = show;
    result.importMessage = message;
    result.importedAm = player.antimatter.toString();
    for (const [k, v] of Object.entries(input.storage)) localStorage.setItem(k, v);
    GameStorage.load();
    result.loadedAm = player.antimatter.toString();
    GameStorage.save(true);
    const kept = GameSaveSerializer.deserialize(localStorage.getItem(`${GameStorage.localStorageKey}:bignum`));
    // Local storage holds every save slot; an export holds one player.
    result.bigKeyAm = kept?.saves ? String(kept.saves[kept.current]?.antimatter) : null;
    result.bigKeyIntact = localStorage.getItem(`${GameStorage.localStorageKey}:bignum`) ===
      input.storage[`${GameStorage.localStorageKey}:bignum`];
  }
  process.stdout.write(`SAVES ${JSON.stringify(result)}\n`);
  process.exit(0);
}

// --- parent ---------------------------------------------------------------------------------------------------
const HERE = fileURLToPath(import.meta.url);
const tmp = fs.mkdtempSync(path.join(path.dirname(opt("big")), "bignum-saves-"));
let n = 0;
function child(engine, childMode, input) {
  const file = path.join(tmp, `in-${++n}.json`);
  fs.writeFileSync(file, JSON.stringify(input));
  return new Promise((resolve, reject) => {
    const c = spawn(process.execPath, [HERE, "--child", childMode, "--input", file], {
      env: { ...process.env, SIM_ENGINE: engine, SIM_SEED: "7" } });
    let out = "";
    let err = "";
    c.stdout.on("data", d => { out += d; });
    c.stderr.on("data", d => { err += d; });
    c.on("close", () => {
      const line = out.split("\n").find(l => l.startsWith("SAVES "));
      if (line) resolve(JSON.parse(line.slice(6)));
      else reject(new Error(`${childMode} on ${engine}: ${err.slice(-1500)}`));
    });
  });
}

const OLD = opt("old");
const NEW = opt("new");
const dir = opt("saves");
let failed = false;
const report = (ok, text) => {
  if (!ok) failed = true;
  process.stdout.write(`${ok ? "PASS" : "FAIL"} ${text}\n`);
};

const files = fs.readdirSync(dir).filter(f => /^(0\d-|sim-).*\.txt$/u.test(f) && !f.includes("results"));
for (const f of files) {
  const save = fs.readFileSync(path.join(dir, f), "utf8").trim();
  const [a, b] = await Promise.all([child(OLD, "load", { save }), child(NEW, "load", { save })]);
  report(a.hash === b.hash, `old save loads unchanged: ${f} (${a.hash} / ${b.hash})`);
}

for (const f of ["02-break.txt", "05-pre-armageddon-complete.txt"]) {
  const save = fs.readFileSync(path.join(dir, f), "utf8").trim();
  const exported = await child(NEW, "export", { save });
  const onOld = await child(OLD, "load", { save: exported.text });
  const onNew = await child(NEW, "load", { save: exported.text });
  report(onOld.hash === onNew.hash && exported.text.startsWith("AntimatterDimensionsSavefileFormat"),
    `new save below e9e15 loads on the old engine: ${f} +1 min (${onOld.hash} / ${onNew.hash})`);
}

const big = fs.readFileSync(opt("big"), "utf8").trim();
const bn = await child(NEW, "big-new", { save: big });
report(bn.prefix.startsWith("InfiniteArmageddonBignum"), `bignum save format: ${bn.prefix}...`);
report(bn.roundTrip && bn.afterImportAm === bn.am, `new engine export/import keeps ${bn.am}`);
report(bn.bigKey?.startsWith("InfiniteArmageddonBignum") && bn.mainKey?.startsWith("AntimatterDimensionsSavefile"),
  `local storage: big save under <key>:bignum (${bn.bigKey}...), main key keeps the save below e9e15 (${bn.mainKey}...)`);
const lf = await child(NEW, "legacy-flag", { save: big });
report(lf.unlocked === true && lf.legacyGone && lf.am === bn.am,
  `old flag yggdrasilUnlocked moves to player.yggdrasil.unlocked once (${lf.unlocked}, old field gone: ${lf.legacyGone})`);
const bo = await child(OLD, "big-old", { save: big, storage: bn.storage });
if (bo.knowsFormat) {
  report(bo.decoded && bo.importMessage === null && bo.importedAm === bn.am,
    `old engine (knows the format) imports the big save: ${bo.importedAm}`);
  report(bo.loadedAm === bn.am && bo.bigKeyAm === bn.am,
    `old engine (knows the format) starts from the big save and keeps it: ${bo.loadedAm} / ${bo.bigKeyAm}`);
} else {
  report(!bo.decoded && /Could not load the save/u.test(bo.importMessage ?? ""),
    `old engine (before the format) refuses the big save on import: "${bo.importMessage}"`);
  report(bo.loadedAm !== bn.am && bo.bigKeyIntact,
    `old engine (before the format) starts from its own key: loads ${bo.loadedAm}, big save untouched`);
}
process.exit(failed ? 1 : 0);
