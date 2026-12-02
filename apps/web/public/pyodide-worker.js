// Web Worker: loads Pyodide + pyni_tracer once, then traces programs on request.
// A classic worker (importScripts), so it needs no bundling.
/* global importScripts, loadPyodide */
importScripts("/pyodide/pyodide.js");

const ready = (async () => {
  const py = await loadPyodide({ indexURL: "/pyodide/" });
  const tracer = await (await fetch("/pyni_tracer.py", { cache: "no-cache" })).text();
  py.FS.writeFile("/home/pyodide/pyni_tracer.py", tracer);
  py.runPython("import sys; sys.path.insert(0, '/home/pyodide'); import pyni_tracer");
  return py;
})();

ready.then(
  (py) => postMessage({ type: "ready", python: py.runPython("import sys; sys.version.split()[0]") }),
  (err) => postMessage({ type: "fatal", message: String(err) }),
);

onmessage = async (event) => {
  const { id, code, stdin, maxSteps } = event.data;
  try {
    const py = await ready;
    py.globals.set("_pyni_code", code);
    py.globals.set("_pyni_stdin", py.toPy(stdin || []));
    py.globals.set("_pyni_max", maxSteps || 5000);
    const json = py.runPython(
      "import json, pyni_tracer\n" +
        "json.dumps(pyni_tracer.run(_pyni_code, list(_pyni_stdin), int(_pyni_max)))",
    );
    postMessage({ type: "result", id, trace: JSON.parse(json) });
  } catch (err) {
    postMessage({ type: "error", id, message: String(err) });
  }
};
