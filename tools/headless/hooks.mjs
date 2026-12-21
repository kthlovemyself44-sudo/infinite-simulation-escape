// Node module hooks: resolve the engine's webpack aliases and extensionless imports, load .vue <script> only.
import { registerHooks } from "node:module";
import { existsSync, readFileSync, statSync } from "node:fs";
import { pathToFileURL, fileURLToPath } from "node:url";
import path from "node:path";
import { createRequire } from "node:module";
const WRAP = new Set(["chevrotain", "js-sha512", "gamma"]);

const ENGINE = process.env.SIM_ENGINE || path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../engine");
const req = createRequire(path.join(ENGINE, "src", "main.js"));
const SRC = path.join(ENGINE, "src");
const STUBS = path.join(path.dirname(fileURLToPath(import.meta.url)), "stubs");
const STUB_PKGS = new Set(["codemirror", "drag-drop-touch", "vue-gtag", "vis-network", "vis-util", "svg-pan-zoom",
  "firebase", "firebase/app", "firebase/auth", "firebase/database", "firebase/firestore", "mousetrap", "vuedraggable",
  "vue-splitpane", "vue-loading-overlay", "v-tooltip", "tween.js", "memfs", "@/steam", "@/commit-watcher"]);

function tryFile(p) {
  for (const c of [p, p + ".js", p + ".mjs", p + ".vue", path.join(p, "index.js")]) {
    if (existsSync(c) && statSync(c).isFile()) return c;
  }
  return null;
}

registerHooks({
  resolve(spec, ctx, next) {
    const base = spec.split("?")[0];
    if (STUB_PKGS.has(base) || [...STUB_PKGS].some(s => base.startsWith(s + "/")) || /\.(css|scss|png|svg|jpg|woff2?|ttf)$/.test(base)) {
      return { url: "stub:" + base, shortCircuit: true, format: "module" };
    }
    if (WRAP.has(base) && !ctx.conditions?.includes("require")) return { url: "wrap:" + base, shortCircuit: true, format: "module" };
    let p = null;
    if (base.startsWith("@/")) p = tryFile(path.join(SRC, base.slice(2)));
    else if ((base.startsWith("./") || base.startsWith("../")) && ctx.parentURL?.startsWith("file:") && fileURLToPath(ctx.parentURL).startsWith(SRC)) {
      p = tryFile(path.resolve(path.dirname(fileURLToPath(ctx.parentURL)), base));
    }
    if (p) return { url: pathToFileURL(p).href, shortCircuit: true, format: "module" };
    if (!base.startsWith(".") && !base.startsWith("node:") && !base.startsWith("file:")) return next(spec, { ...ctx, parentURL: pathToFileURL(path.join(SRC, "main.js")).href });
    return next(spec, ctx);
  },
  load(url, ctx, next) {
    if (url.startsWith("wrap:")) {
      const name = url.slice(5); const m = req(name);
      const keys = Object.keys(m).filter(k => /^[A-Za-z_$][\w$]*$/.test(k) && k !== "default");
      return { format: "module", shortCircuit: true, source: `import { createRequire } from "node:module"; const m = createRequire(${JSON.stringify(path.join(SRC, "main.js"))})(${JSON.stringify(name)}); export default m; export const { ${keys.join(", ")} } = m;` };
    }
    if (url.startsWith("stub:")) {
      const name = url.slice(5);
      const own = path.join(STUBS, name.replace(/^@\//, "").replace(/[@/]/g, "_") + ".mjs");
      if (existsSync(own)) return { format: "module", source: readFileSync(own, "utf8"), shortCircuit: true };
      return { format: "module", source: "const s = new Proxy(function(){}, { get: (t,k) => k === Symbol.toPrimitive ? () => '' : (k === 'then' ? undefined : s), apply: () => s, construct: () => s }); export default s;", shortCircuit: true };
    }
    if (url.startsWith("file:") && fileURLToPath(url).startsWith(SRC)) {
      const f = fileURLToPath(url);
      let src = readFileSync(f, "utf8");
      if (f.endsWith(".vue")) {
        const m = src.match(/<script[^>]*>([\s\S]*?)<\/script>/);
        src = m ? m[1] : "export default {};";
      }
      return { format: "module", source: src, shortCircuit: true };
    }
    return next(url, ctx);
  },
});
