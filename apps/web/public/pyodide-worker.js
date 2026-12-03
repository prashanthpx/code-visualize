// Web Worker: loads Pyodide + codeanima_tracer once, then traces programs on request.
// A classic worker (importScripts), so it needs no bundling.
/* global importScripts, loadPyodide */
importScripts("/pyodide/pyodide.js");

const ready = (async () => {
  const py = await loadPyodide({ indexURL: "/pyodide/" });
  const tracer = await (await fetch("/codeanima_tracer.py", { cache: "no-cache" })).text();
  py.FS.writeFile("/home/pyodide/codeanima_tracer.py", tracer);
  py.runPython("import sys; sys.path.insert(0, '/home/pyodide'); import codeanima_tracer");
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
    py.globals.set("_codeanima_code", code);
    py.globals.set("_codeanima_stdin", py.toPy(stdin || []));
    py.globals.set("_codeanima_max", maxSteps || 5000);
    const json = py.runPython(
      "import json, codeanima_tracer\n" +
        "json.dumps(codeanima_tracer.run(_codeanima_code, list(_codeanima_stdin), int(_codeanima_max)))",
    );
    postMessage({ type: "result", id, trace: JSON.parse(json) });
  } catch (err) {
    postMessage({ type: "error", id, message: String(err) });
  }
};
