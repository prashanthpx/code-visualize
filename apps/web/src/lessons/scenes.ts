// Where each written scene of a lesson starts in the trace, and which scene a step is in.
// Imports use .ts so that the lesson check script can load this file in Node.
import type { Lesson, Scene } from "./types.ts";
import type { Trace } from "../trace/types.ts";

/**
 * The step index where each scene starts, or null for a scene whose line never runs
 * (the lesson check script reports it). Starts only go forward: a scene looks for its
 * line after the start of the scene before it.
 */
export function sceneStarts(scenes: Scene[], trace: Trace): (number | null)[] {
  const steps = trace.steps;
  const out: (number | null)[] = [];
  let from = 0;
  for (const scene of scenes) {
    let at: number | null = null;
    if (scene.after === 0) at = 0;
    else if (scene.after === "end") at = steps.length - 1;
    else {
      let seen = 0;
      for (let i = 1; i < steps.length; i++) {
        const ran = steps[i - 1];
        if (ran.line !== scene.after || ran.event === "call") continue;
        seen++;
        if (seen >= (scene.nth ?? 1) && i >= from) {
          at = i;
          break;
        }
      }
    }
    out.push(at);
    if (at !== null) from = at + 1;
  }
  return out;
}

/** The scene that holds step `index`: the last scene that starts at or before it. */
export function sceneIndexAt(starts: (number | null)[], index: number): number {
  let found = 0;
  starts.forEach((s, i) => {
    if (s !== null && s <= index) found = i;
  });
  return found;
}

/** About how long a lesson takes, in minutes. */
export function lessonMinutes(lesson: Lesson): number {
  return lesson.minutes ?? 5 + Math.round((lesson.scenes?.length ?? 3) / 2) + lesson.check.length;
}

/** Plain text for the narrator: no backticks and no stars. */
export function speakable(text: string): string {
  return text.replace(/`([^`]+)`/g, "$1").replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\s*\n\s*/g, " ");
}
