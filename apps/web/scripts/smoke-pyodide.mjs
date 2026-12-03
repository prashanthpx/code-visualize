// Smoke test: run the tracer inside real Pyodide (in Node), the same way the browser
// worker does. This proves the tracer works on the Pyodide build of CPython.
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadPyodide } from "pyodide";

const web = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const tracer = readFileSync(join(web, "public", "codeanima_tracer.py"), "utf8");

const started = Date.now();
const py = await loadPyodide();
py.FS.writeFile("/home/pyodide/codeanima_tracer.py", tracer);
py.runPython("import sys; sys.path.insert(0, '/home/pyodide')");
console.log(`pyodide loaded in ${Date.now() - started} ms, Python ${py.runPython("import sys; sys.version.split()[0]")}`);

const cases = {
  aliasing: "a = [1, 2]\nb = a\nb.append(3)\nprint(a)\n",
  recursion: "def fact(n):\n    return 1 if n <= 1 else n * fact(n - 1)\nprint(fact(5))\n",
  generator: "def gen():\n    yield 1\n    yield 2\nprint(list(gen()))\n",
  input: "name = input('Name? ')\nprint('Hi', name)\n",
  infinite: "while True:\n    pass\n",
};

let failed = 0;
for (const [name, code] of Object.entries(cases)) {
  py.globals.set("_code", code);
  py.globals.set("_stdin", py.toPy(["Ada"]));
  const json = py.runPython(
    "import json, codeanima_tracer\njson.dumps(codeanima_tracer.run(_code, list(_stdin), 300))",
  );
  const trace = JSON.parse(json);
  const ok = name === "infinite" ? trace.truncated : trace.error === null && trace.steps.length > 0;
  if (!ok) failed += 1;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${trace.steps.length} steps, stdout=${JSON.stringify(trace.stdout)}`);
}
process.exit(failed ? 1 : 0);
