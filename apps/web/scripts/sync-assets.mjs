// Copy runtime assets into public/ so Vite serves them as plain files:
//   - Pyodide (CPython in WebAssembly) from node_modules -> public/pyodide/
//   - the tracer from packages/tracer -> public/codeanima_tracer.py
// We self-host Pyodide (no CDN), so codeanima works offline and on any machine.
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const web = resolve(here, "..");
const pyodideSrc = join(web, "node_modules", "pyodide");
const pyodideDst = join(web, "public", "pyodide");
const tracerSrc = resolve(web, "..", "..", "packages", "tracer", "codeanima_tracer", "tracer.py");
const tracerDst = join(web, "public", "codeanima_tracer.py");

if (!existsSync(pyodideSrc)) {
  console.error("pyodide is not installed. Run: make install");
  process.exit(1);
}

mkdirSync(pyodideDst, { recursive: true });
const wanted = /\.(js|mjs|wasm|zip|json)$/;
let count = 0;
for (const name of readdirSync(pyodideSrc)) {
  const src = join(pyodideSrc, name);
  if (!statSync(src).isFile() || !wanted.test(name) || name === "package.json") continue;
  const dst = join(pyodideDst, name);
  if (existsSync(dst) && statSync(dst).size === statSync(src).size) continue;
  copyFileSync(src, dst);
  count += 1;
}
copyFileSync(tracerSrc, tracerDst);
console.log(`sync-assets: pyodide (${count} files updated), tracer copied`);
