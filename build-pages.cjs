const { copyFileSync, mkdirSync, writeFileSync } = require("fs");
const path = require("path");

const [engineDirectory, output] = process.argv.slice(2);
if (!engineDirectory || !output) throw new Error("Usage: node build-pages.cjs engine web-next");
const engine = path.resolve(engineDirectory);
const dist = path.join(engine, "dist");
const { mobileFiles } = require(path.join(engine, "build", "mobile-files.cjs"));
const files = [...mobileFiles(dist), "sw.js"];

mkdirSync(output);
for (const file of files) {
  const target = path.join(output, file);
  mkdirSync(path.dirname(target), { recursive: true });
  copyFileSync(path.join(dist, file), target);
}
writeFileSync(path.join(output, ".nojekyll"), "");
console.log(`Prepared ${files.length} app files for Pages.`);
