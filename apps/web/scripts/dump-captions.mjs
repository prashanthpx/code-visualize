// Print the caption of every step of a lesson (or of all lessons), for review.
// Run: make captions LESSON=recursion   (no LESSON = all lessons)
import { LESSONS } from "../src/lessons/index.ts";
import { caption } from "../src/trace/captions.ts";
import { makeTracer } from "./pyodide-trace.mjs";

const only = process.env.LESSON;
const trace = await makeTracer();
for (const lesson of LESSONS.filter((l) => !only || l.id === only)) {
  const t = trace(lesson.code, lesson.stdin);
  console.log(`\n=== ${lesson.id}`);
  t.steps.forEach((s, i) => console.log(`${String(i + 1).padStart(3)} ${s.event.padEnd(9)} L${String(s.line).padEnd(3)} ${caption(t, i)}`));
}
