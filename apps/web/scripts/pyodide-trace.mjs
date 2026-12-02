// Shared by the lesson scripts: load Pyodide with pyni_tracer, then trace(code, stdin).
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadPyodide } from "pyodide";

const web = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export async function makeTracer() {
  const py = await loadPyodide();
  py.FS.writeFile("/home/pyodide/pyni_tracer.py", readFileSync(join(web, "public", "pyni_tracer.py"), "utf8"));
  py.runPython("import sys; sys.path.insert(0, '/home/pyodide')");
  return function trace(code, stdin = "") {
    py.globals.set("_code", code);
    py.globals.set("_stdin", py.toPy(stdin ? stdin.split("\n") : []));
    return JSON.parse(py.runPython("import json, pyni_tracer\njson.dumps(pyni_tracer.run(_code, list(_stdin), 5000))"));
  };
}
