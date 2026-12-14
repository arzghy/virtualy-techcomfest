/** Melepas patch Console Ninja di node_modules/next yang membuat next dev macet saat startup. */
import fs from "node:fs";
import path from "node:path";

const targets = [
  "node_modules/next/dist/compiled/webpack/bundle5.js",
  "node_modules/next/dist/cli/next-dev.js",
  "node_modules/next/dist/server/lib/start-server.js",
];

const patterns = [
  /\/\* build-hook-start \*\/[\s\S]*?\/\* build-hook-end \*\//g,
  /\/\* custom-patch-cn1-start \*\/[\s\S]*?\/\* custom-patch-cn1-end \*\//g,
  /\/\* custom-patch-cn2-start \*\/[\s\S]*?\/\* custom-patch-cn2-end \*\//g,
];

for (const rel of targets) {
  const file = path.resolve(process.cwd(), rel);
  if (!fs.existsSync(file)) continue;
  const orig = fs.readFileSync(file, "utf8");
  let next = orig;
  for (const re of patterns) next = next.replace(re, "");
  if (next !== orig) fs.writeFileSync(file, next, "utf8");
}
