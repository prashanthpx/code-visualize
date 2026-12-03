// Lesson check: run every lesson in real Pyodide, the same Python as the browser.
// Fails when a lesson's `expect` or its tweak `solution` does not match what Python does,
// or when the starter code already meets the tweak goal (the tweak would be empty).
// Run: make lessons
import { LESSONS } from "../src/lessons/index.ts";
import { missOutcome } from "../src/lessons/outcome.ts";
import { sceneStarts } from "../src/lessons/scenes.ts";
import { makeTracer } from "./pyodide-trace.mjs";

const trace = await makeTracer();
const problems = [];
const seen = new Set();
const fail = (lesson, msg) => problems.push(`${lesson.id}: ${msg}`);

function checkChoice(lesson, where, c) {
  if (!c.question || !c.explain) fail(lesson, `${where}: question and explain are required`);
  if (c.options.length < 2) fail(lesson, `${where}: needs 2 or more options`);
  if (!(c.answer >= 0 && c.answer < c.options.length)) fail(lesson, `${where}: answer ${c.answer} is not an option`);
  if (new Set(c.options).size !== c.options.length) fail(lesson, `${where}: options repeat`);
}

for (const lesson of LESSONS) {
  if (seen.has(lesson.id)) fail(lesson, "duplicate id");
  seen.add(lesson.id);
  checkChoice(lesson, "predict", lesson.predict);
  lesson.check.forEach((c, i) => checkChoice(lesson, `check ${i + 1}`, c));
  if (lesson.check.length < 1) fail(lesson, "needs 1 or more check questions");

  const t = trace(lesson.code, lesson.stdin);
  const miss = missOutcome(lesson.expect, t);
  if (miss) fail(lesson, `code: ${miss} stdout=${JSON.stringify(t.stdout)} error=${t.error?.type ?? null}`);
  const lines = lesson.code.split("\n").length;
  for (const line of Object.keys(lesson.notes ?? {})) {
    const n = Number(line);
    if (!(n >= 1 && n <= lines)) fail(lesson, `note for line ${line} is outside the code`);
    else if (!t.steps.some((s, i) => i > 0 && t.steps[i - 1].line === n && t.steps[i - 1].event !== "call"))
      fail(lesson, `note for line ${line} never shows (the line never runs)`);
  }

  let sceneInfo = "";
  if (lesson.scenes) {
    const sc = lesson.scenes;
    if (sc.length < 3 || sc.length > 8) fail(lesson, `has ${sc.length} scenes (use 3 to 8)`);
    if (sc[0] && sc[0].after !== 0) fail(lesson, "the first scene must start at the first step (after: 0)");
    const starts = sceneStarts(sc, t);
    starts.forEach((at, i) => {
      const name = `scene ${i + 1} "${sc[i].label}"`;
      if (at === null) fail(lesson, `${name} never starts (line ${sc[i].after} run ${sc[i].nth ?? 1} is not after the scene before)`);
      if (sc[i].label.length > 14) fail(lesson, `${name}: the label is longer than 14 characters`);
      if (!sc[i].title || !sc[i].body) fail(lesson, `${name}: title and body are required`);
    });
    const known = starts.filter((x) => x !== null);
    if (new Set(known).size !== known.length) fail(lesson, "two scenes start at the same step");
    sceneInfo = `, scenes at steps ${starts.map((x) => (x === null ? "?" : x + 1)).join(" ")}`;
  }

  const s = trace(lesson.tweak.solution, lesson.stdin);
  const sMiss = missOutcome(lesson.tweak.goal, s);
  if (sMiss) fail(lesson, `tweak solution: ${sMiss} stdout=${JSON.stringify(s.stdout)} error=${s.error?.type ?? null}`);
  if (!missOutcome(lesson.tweak.goal, t)) fail(lesson, "the starter code already meets the tweak goal");

  console.log(`${problems.some((p) => p.startsWith(lesson.id + ":")) ? "FAIL" : "PASS"} L${lesson.level} ${lesson.id} (${t.steps.length} steps${sceneInfo})`);
}

if (problems.length) {
  console.log("\n" + problems.join("\n"));
  process.exit(1);
}
console.log(`\n${LESSONS.length} lessons OK`);
