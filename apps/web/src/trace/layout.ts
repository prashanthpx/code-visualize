// Heap layout: which object cards go in which row.
// Each name in a frame that points to an object not placed yet starts a new row.
// Objects reachable from it go to the right in the same row (depth-first), so a
// linked list reads left to right. The order only depends on the frames, so it
// stays stable from step to step.
import { builtinChip, isInlineMethod } from "./oop";
import { childRefs, type Ref, type Step } from "./types";

export function isHidden(step: Step, ref: Ref, inlinePrimitives: boolean): boolean {
  const obj = step.heap[ref];
  if (!obj) return true; // elided by the tracer's heap limit
  // Small values and library values (`ABC`, `print`) are drawn as chips in their slot.
  return inlinePrimitives && (obj.kind === "primitive" || builtinChip(obj) !== null);
}

export function layoutHeap(step: Step, inlinePrimitives: boolean): Ref[][] {
  const rows: Ref[][] = [];
  const placed = new Set<Ref>();

  const visit = (start: Ref, row: Ref[]) => {
    const stack = [start];
    while (stack.length) {
      const ref = stack.pop()!;
      if (placed.has(ref) || isHidden(step, ref, inlinePrimitives)) continue;
      placed.add(ref);
      row.push(ref);
      const obj = step.heap[ref];
      // Methods are rows inside the class card, not cards of their own.
      const children = childRefs(obj).filter((c) => !(obj.kind === "class" && isInlineMethod(step, c)));
      for (let i = children.length - 1; i >= 0; i--) stack.push(children[i]);
    }
  };

  const roots: Ref[] = [];
  for (const frame of step.frames) roots.push(...Object.values(frame.locals));
  // The view shows a return value only for a function frame, not for the module.
  const top = step.frames[step.frames.length - 1];
  if (step.event === "return" && step.return && top && top.name !== "<module>" && !top.classBody) roots.push(step.return);

  for (const ref of roots) {
    if (placed.has(ref) || isHidden(step, ref, inlinePrimitives)) continue;
    const row: Ref[] = [];
    visit(ref, row);
    if (row.length) rows.push(row);
  }
  return rows;
}

/** Refs whose content changed between two steps (same object, new value). */
export function changedObjects(prev: Step | undefined, cur: Step): Set<Ref> {
  const out = new Set<Ref>();
  if (!prev) return out;
  for (const [ref, obj] of Object.entries(cur.heap)) {
    const old = prev.heap[ref];
    if (old && JSON.stringify(old) !== JSON.stringify(obj)) out.add(ref);
  }
  return out;
}

/** "frameId:name" keys for names that are new or re-pointed in this step. */
export function changedBindings(prev: Step | undefined, cur: Step): Set<string> {
  const out = new Set<string>();
  if (!prev) return out;
  for (const frame of cur.frames) {
    const old = prev.frames.find((f) => f.id === frame.id);
    if (!old) continue;
    for (const [name, ref] of Object.entries(frame.locals)) {
      if (old.locals[name] !== ref) out.add(`${frame.id}:${name}`);
    }
  }
  return out;
}
