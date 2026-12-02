// Decision captions for `if` / `elif` / `while` / `for` lines.
// The trace has no expression values, but the NEXT line that runs in the same frame
// shows which way the decision went: inside the block = True, after it = False.
import type { Frame, Step, Trace } from "./types";

const HEADER = /^(\s*)(if|elif|while)\s+(.+?)\s*:\s*(#.*)?$/;
const FOR = /^(\s*)(?:async\s+)?for\s+(.+?)\s+in\s+(.+?)\s*:\s*(#.*)?$/;
const MAX_VALUE = 16;

function indentOf(line: string): number {
  return line.length - line.trimStart().length;
}

function isCode(line: string | undefined): boolean {
  if (line === undefined) return false;
  const t = line.trim();
  return t.length > 0 && !t.startsWith("#");
}

/** First line number after `header` that is not inside its block (1-based). */
function blockEnd(lines: string[], header: number): number {
  const base = indentOf(lines[header - 1]);
  for (let n = header + 1; n <= lines.length; n++) {
    const text = lines[n - 1];
    if (isCode(text) && indentOf(text) <= base) return n;
  }
  return lines.length + 1;
}

function top(step: Step): Frame | undefined {
  return step.frames[step.frames.length - 1];
}

/** The step in the same frame that ran just before `index` (calls in between are skipped). */
function previousInFrame(trace: Trace, index: number): Step | null {
  const cur = trace.steps[index];
  const id = top(cur)?.id;
  if (!id) return null;
  for (let k = index - 1; k >= 0; k--) {
    const s = trace.steps[k];
    if (!s.frames.some((f) => f.id === id)) return null;
    if (top(s)?.id === id) return s;
  }
  return null;
}

/** Replace simple names with their small values: `n < 0` -> `-1 < 0`. */
function withValues(expr: string, step: Step): string | null {
  if (/["']/.test(expr)) return null;
  const frame = top(step);
  const globals = step.frames[0];
  let changed = false;
  const out = expr.replace(/(?<![\w.])([A-Za-z_]\w*)(?![\w(])/g, (name) => {
    if (["and", "or", "not", "in", "is", "None", "True", "False", "len"].includes(name)) return name;
    const ref = frame?.locals[name] ?? globals?.locals[name];
    const obj = ref ? step.heap[ref] : undefined;
    if (!obj || obj.kind !== "primitive" || obj.repr.length > MAX_VALUE) return name;
    changed = true;
    return obj.repr;
  });
  return changed ? out : null;
}

function condition(expr: string, before: Step, result: boolean): string {
  const values = withValues(expr, before);
  const shown = values ? `\`${expr}\` → \`${values}\`` : `\`${expr}\``;
  return `${shown} is ${result ? "True" : "False"}`;
}

export interface Decision {
  text: string;
  /** Names that the decision sentence already describes (the loop target). */
  names: string[];
}

/** A sentence for the decision that the line just before this step made, or null. */
export function decisionAt(trace: Trace, index: number): Decision | null {
  const text = decisionText(trace, index);
  if (!text) return null;
  const f = FOR.exec(trace.code.split("\n")[(previousInFrame(trace, index)?.line ?? 0) - 1] ?? "");
  return { text, names: f ? f[2].split(",").map((n) => n.trim()) : [] };
}

function decisionText(trace: Trace, index: number): string | null {
  const cur = trace.steps[index];
  if (!cur || (cur.event !== "line" && cur.event !== "return")) return null;
  const before = previousInFrame(trace, index);
  if (!before || before.event !== "line") return null;
  const lines = trace.code.split("\n");
  const header = before.line;
  const text = lines[header - 1];
  if (text === undefined) return null;

  const end = blockEnd(lines, header);
  const next = cur.line;
  // A return event on the header line itself means the frame ended there (a loop with
  // nothing after it, at the end of a function or the program).
  const inside = cur.event === "line" && next > header && next < end;

  const m = HEADER.exec(text);
  if (m) {
    const [, , word, expr] = m;
    if (word === "while") {
      if (expr === "True") return inside ? "`while True` → run the loop body again." : null;
      return inside
        ? `${condition(expr, before, true)} → run the loop body.`
        : `${condition(expr, before, false)} → the loop ends.`;
    }
    if (inside) return `${condition(expr, before, true)} → run the \`${word}\` block.`;
    const after = lines[end - 1]?.trim() ?? "";
    if (cur.event === "line" && next === end && /^elif\b/.test(after))
      return `${condition(expr, before, false)} → check the \`elif\`.`;
    if (/^else\s*:/.test(after)) return `${condition(expr, before, false)} → go to the \`else\` block.`;
    return `${condition(expr, before, false)} → skip the block.`;
  }

  const f = FOR.exec(text);
  if (f) {
    const [, , target, iterable] = f;
    if (!inside) return `\`${iterable}\` has no more items → the loop ends.`;
    const frame = top(cur);
    const ref = frame?.locals[target];
    const obj = ref ? cur.heap[ref] : undefined;
    const value = obj && obj.kind === "primitive" && obj.repr.length <= MAX_VALUE ? ` \`${obj.repr}\`` : "";
    return `\`${target}\` gets the next item from \`${iterable}\`${value ? ":" + value : ""} → run the loop body.`;
  }
  return null;
}
