// "What changed" in one step, as a short list, and running counters for the HUD.
// Both come only from the trace.
import { describeRef, pathTo, shortName, shortValue } from "./captions.ts";
import type { HeapObject, Ref, Step, Trace } from "./types";

export type Mark = "+" | "~" | "−" | "!";

export interface Change {
  mark: Mark;
  text: string;
}

const MAX_CHANGES = 6;

function value(ref: Ref, step: Step): string {
  const short = shortValue(ref, step);
  return short !== null ? `\`${short}\`` : describeRef(ref, step);
}

function frameName(name: string): string {
  return name === "<module>" ? "global frame" : `\`${shortName(name)}\` frame`;
}

function visibleObject(obj: HeapObject | undefined): boolean {
  return !!obj && obj.kind !== "primitive" && obj.kind !== "builtin" && obj.kind !== "module";
}

export function changesAt(trace: Trace, index: number): Change[] {
  const cur = trace.steps[index];
  const prev = trace.steps[index - 1];
  if (!cur || !prev) return [];
  const out: Change[] = [];

  for (const f of prev.frames) {
    if (!cur.frames.some((g) => g.id === f.id)) {
      out.push({ mark: "−", text: `${frameName(f.name)} closes${f.generator ? " (paused)" : ""}` });
    }
  }
  for (const f of cur.frames) {
    const before = prev.frames.find((g) => g.id === f.id);
    if (!before) {
      out.push({ mark: "+", text: `${frameName(f.name)} opens` });
      for (const [name, ref] of Object.entries(f.locals)) out.push({ mark: "+", text: `\`${name}\` = ${value(ref, cur)}` });
      continue;
    }
    for (const [name, ref] of Object.entries(f.locals)) {
      const old = before.locals[name];
      if (old === undefined) out.push({ mark: "+", text: `\`${name}\` = ${value(ref, cur)}` });
      else if (old !== ref) out.push({ mark: "~", text: `\`${name}\` = ${value(ref, cur)} (was ${value(old, prev)})` });
    }
    for (const name of Object.keys(before.locals)) {
      if (!(name in f.locals)) out.push({ mark: "−", text: `\`${name}\` deleted` });
    }
  }

  for (const [ref, obj] of Object.entries(cur.heap)) {
    const old = prev.heap[ref];
    if (!old || !visibleObject(obj) || obj.kind === "function" || obj.kind === "class" || obj.kind === "generator") continue;
    if (JSON.stringify(old) === JSON.stringify(obj)) continue;
    const path = pathTo(ref, cur);
    const short = shortValue(ref, cur);
    out.push({
      mark: "~",
      text: `${path ? `\`${path}\`` : `a ${obj.type}`} changed${short !== null ? ` → \`${short}\`` : ""}`,
    });
  }

  for (const [ref, obj] of Object.entries(prev.heap)) {
    if (cur.heap[ref] || !visibleObject(obj) || cur.elided) continue;
    out.push({ mark: "−", text: `${describeRef(ref, prev)}: nothing points to it now` });
  }

  if (cur.out > prev.out) {
    const text = trace.stdout.slice(prev.out, cur.out).replace(/\n$/, "");
    out.push({ mark: "+", text: `output \`${text.length > 40 ? text.slice(0, 39) + "…" : text}\`` });
  }
  if (cur.event === "exception" && cur.exception) out.push({ mark: "!", text: `\`${cur.exception.type}\` raised` });

  if (out.length > MAX_CHANGES) {
    const extra = out.length - (MAX_CHANGES - 1);
    return [...out.slice(0, MAX_CHANGES - 1), { mark: "~", text: `${extra} more changes` }];
  }
  return out;
}

export interface Counters {
  calls: number;
  depth: number;
  objects: number;
  outputLines: number;
}

/** Counters for every step: calls so far, stack depth, live objects, output lines. */
export function countersFor(trace: Trace): Counters[] {
  const out: Counters[] = [];
  const started = new Set<string>();
  let calls = 0;
  for (const step of trace.steps) {
    const top = step.frames[step.frames.length - 1];
    if (step.event === "call" && top && top.name !== "<module>" && !started.has(top.id)) calls += 1;
    if (top) started.add(top.id);
    out.push({
      calls,
      depth: Math.max(0, step.frames.length - 1),
      objects: Object.values(step.heap).filter(visibleObject).length,
      outputLines: trace.stdout.slice(0, step.out).split("\n").length - 1,
    });
  }
  return out;
}
