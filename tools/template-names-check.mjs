// Static check of the names the screens use (2026-12-22). Two kinds of break that no headless check can see:
//  1. a template of components/own-game calls a name its component does not have (arm() was missing in two panels, so
//     the buttons that start the first celestials' runs and the realm restart did nothing but log an error);
//  2. a translated identifier: Korean letters inside a script name (current상수 for currentConstants).
// Usage: node tools/template-names-check.mjs [engine folder]
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = path.resolve(process.argv[2] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "engine"));
const need = createRequire(path.join(root, "package.json"));
const compiler = need("vue-template-compiler");
const withScope = need("vue-template-es2015-compiler");
const babel = need("@babel/parser");
// Latin and Korean letters in one name; a name written in Korean only is a deliberate key (rift and panel names).
const MIXED = /[A-Za-z][\u3131-\u318e\uac00-\ud7a3]|[\u3131-\u318e\uac00-\ud7a3][A-Za-z]/u;
const src = path.join(root, "src");

const files = [];
(function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(file);
    else if (/\.(vue|js|mjs)$/u.test(entry.name)) files.push(file);
  }
}(src));

const parse = code => babel.parse(code, {
  sourceType: "module", tokens: true, errorRecovery: true,
  plugins: ["jsx", "optionalChaining", "nullishCoalescingOperator", "classProperties", "exportDefaultFrom"],
});
const identifiers = code => parse(code).tokens.filter(token => token.type.label === "name").map(token => token.value);
const templateNames = template => {
  const { render, staticRenderFns } = compiler.compile(template);
  const code = withScope([render, ...staticRenderFns].map((body, i) => `function f${i}(){${body}}`).join("\n"));
  return new Set([...code.matchAll(/_vm\.([\w$\u3131-\u318e\uac00-\ud7a3]+)/gu)].map(match => match[1]));
};

// Names every component has: Vue's own ($...), its render helpers (_x) and the ones the engine mixes in (core/ui.js).
const mixed = new Set(identifiers(fs.readFileSync(path.join(src, "core/ui.js"), "utf8")));
const everywhere = name => /^[$_]/u.test(name) || mixed.has(name) || /^(format|quantify|pluralize)/u.test(name);

const problems = [];
let templates = 0;
for (const file of files) {
  const shown = path.relative(src, file).replaceAll("\\", "/");
  const text = fs.readFileSync(file, "utf8");
  const part = file.endsWith(".vue") ? compiler.parseComponent(text) : { script: { content: text } };
  const names = part.script ? identifiers(part.script.content) : [];
  for (const name of new Set(names)) if (MIXED.test(name)) problems.push(`${shown}: Korean letters in the name ${name}`);
  if (!part.template) continue;
  templates++;
  const has = new Set(names);
  for (const name of templateNames(part.template.content)) {
    if (MIXED.test(name)) problems.push(`${shown}: Korean letters in the template name ${name}`);
    if (!shown.startsWith("components/own-game/") || everywhere(name) || has.has(name)) continue;
    problems.push(`${shown}: the template uses ${name}, which the component does not have`);
  }
}
if (!templates) problems.push("no template was read");
for (const problem of problems) console.log(`FAIL ${problem}`);
console.log(problems.length ? `FAILED ${problems.length}` : `all passed (${files.length} files, ${templates} templates)`);
process.exit(problems.length ? 1 : 0);
