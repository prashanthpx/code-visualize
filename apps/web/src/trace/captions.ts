// Rule-based captions: plain-English text for what changed between two steps.
// They come only from the trace, so they cannot be wrong about what Python did.
import { decisionAt } from "./decisions.ts";
import type { Frame, HeapObject, Ref, Step, Trace } from "./types";

const MAX_SENTENCES = 4;

const SHORT = 32;

/** Python-like text for a small value, for example [1, 2] or {'a': 1}; null if too big. */
export function shortValue(ref: Ref, step: Step, depth = 0): string | null {
  const obj = step.heap[ref];
  if (!obj) return null;
  let text: string | null = null;
  if (obj.kind === "primitive") text = obj.repr;
  else if (depth < 2 && (obj.kind === "sequence" || obj.kind === "set") && obj.more === 0) {
    const parts = obj.items.map((r) => shortValue(r, step, depth + 1));
    if (parts.every((p) => p !== null)) {
      const inner = parts.join(", ");
      if (obj.type === "tuple") text = parts.length === 1 ? `(${inner},)` : `(${inner})`;
      else if (obj.type === "list") text = `[${inner}]`;
      else if (obj.type === "set" && parts.length) text = `{${inner}}`;
    }
  } else if (depth < 2 && obj.kind === "dict" && obj.type === "dict" && obj.more === 0) {
    const parts = obj.entries.map(([k, v]) => {
      const ks = shortValue(k, step, depth + 1);
      const vs = shortValue(v, step, depth + 1);
      return ks !== null && vs !== null ? `${ks}: ${vs}` : null;
    });
    if (parts.every((p) => p !== null)) text = `{${parts.join(", ")}}`;
  }
  return text !== null && text.length <= SHORT ? text : null;
}

export function describeRef(ref: Ref | undefined, step: Step): string {
  if (!ref) return "nothing";
  const obj: HeapObject | undefined = step.heap[ref];
  if (!obj) return "an object";
  switch (obj.kind) {
    case "primitive":
      return obj.repr;
    case "sequence":
    case "set": {
      const n = obj.items.length + obj.more;
      if (n === 0) return `an empty ${obj.type}`;
      const short = shortValue(ref, step);
      if (short) return `the ${obj.type} \`${short}\``;
      return `a ${obj.type} with ${n} item${n === 1 ? "" : "s"}`;
    }
    case "dict": {
      const n = obj.entries.length + obj.more;
      if (n === 0) return `an empty ${obj.type}`;
      const short = shortValue(ref, step);
      if (short) return `the ${obj.type} \`${short}\``;
      return `a ${obj.type} with ${n} key${n === 1 ? "" : "s"}`;
    }
    case "function":
      return `the function ${shortName(obj.name)}`;
    case "method":
      return `the bound method ${shortName(obj.name)}`;
    case "generator":
      return `a generator (${obj.state.replace("GEN_", "").toLowerCase()})`;
    case "class":
      return `the class ${obj.name}`;
    case "instance":
      return `a ${obj.type} object`;
    case "module":
      return `the module ${obj.name}`;
    default:
      return obj.repr;
  }
}
/** A way to reach an object from a name: `a`, `grid[0]`, `ages['bo']` or `p.x`. */
export function pathTo(ref: Ref, step: Step): string | null {
  const names = namesPointingTo(ref, step);
  if (names.length) return names[0];
  for (const frame of [...step.frames].reverse()) {
    for (const [name, r] of Object.entries(frame.locals)) {
      const obj = step.heap[r];
      if (!obj) continue;
      if (obj.kind === "sequence") {
        const i = obj.items.indexOf(ref);
        if (i >= 0) return `${name}[${i}]`;
      } else if (obj.kind === "dict") {
        const entry = obj.entries.find(([, v]) => v === ref);
        const key = entry && shortValue(entry[0], step);
        if (key) return `${name}[${key}]`;
      } else if (obj.kind === "instance") {
        const attr = Object.entries(obj.attrs).find(([, v]) => v === ref);
        if (attr) return `${name}.${attr[0]}`;
      }
    }
  }
  return null;
}

function same(a: Ref[], b: Ref[]): boolean {
  return a.length === b.length && a.every((r, i) => r === b[i]);
}

/** What changed inside one mutable object, in words. */
function mutation(ref: Ref, old: HeapObject, obj: HeapObject, prev: Step, cur: Step): string[] {
  const path = pathTo(ref, cur) ?? pathTo(ref, prev);
  const label = path ? `\`${path}\`` : `A ${obj.type}`;
  const val = (r: Ref) => describeRef(r, cur);
  if ((obj.kind === "sequence" || obj.kind === "set") && (old.kind === "sequence" || old.kind === "set")) {
    const a = old.items;
    const b = obj.items;
    if (obj.kind === "set") {
      const added = b.filter((r) => !a.includes(r));
      const removed = a.filter((r) => !b.includes(r));
      if (added.length === 1 && !removed.length) return [`${label} gets a new item: ${val(added[0])}.`];
      if (removed.length === 1 && !added.length) return [`${label} loses the item ${describeRef(removed[0], prev)}.`];
    } else if (b.length === a.length + 1 && same(b.slice(0, a.length), a)) {
      return [`${label} gets a new item at the end: ${val(b[b.length - 1])}.`];
    } else if (b.length === a.length + 1 && same(b.slice(1), a)) {
      return [`${label} gets a new item at the front: ${val(b[0])}. Every other item moves one place to the right.`];
    } else if (b.length > a.length && same(b.slice(0, a.length), a)) {
      return [`${label} gets ${b.length - a.length} new items at the end.`];
    } else if (b.length === a.length - 1 && same(a.slice(0, b.length), b)) {
      return [`${label} loses its last item, ${describeRef(a[a.length - 1], prev)}.`];
    } else if (b.length === a.length) {
      const diff = b.map((_, i) => i).filter((i) => b[i] !== a[i]);
      if (diff.length >= 1 && diff.length <= 2 && path) {
        return diff.map(
          (i) => `\`${path}[${i}]\` now holds ${val(b[i])}. It held ${describeRef(a[i], prev)} before.`,
        );
      }
      if (diff.length === 0) return []; // only an item inside changed: described for that item
    }
    return [`${label} changed in place. It is now ${val(ref)}.`];
  }
  if (obj.kind === "dict" && old.kind === "dict") {
    const out: string[] = [];
    const before = new Map(old.entries);
    const key = (k: Ref) => shortValue(k, cur) ?? "a key";
    for (const [k, v] of obj.entries) {
      if (!before.has(k)) out.push(`${label} gets a new key ${key(k)} → ${val(v)}.`);
      else if (before.get(k) !== v)
        out.push(
          path ? `\`${path}[${key(k)}]\` is now ${val(v)}. It was ${describeRef(before.get(k), prev)}.` : `${label} changed.`,
        );
    }
    const now = new Set(obj.entries.map(([k]) => k));
    for (const [k] of old.entries) if (!now.has(k)) out.push(`${label} loses the key ${shortValue(k, prev) ?? "a key"}.`);
    return out.length ? out.slice(0, 2) : [];
  }
  if (obj.kind === "instance" && old.kind === "instance") {
    const out: string[] = [];
    for (const [name, v] of Object.entries(obj.attrs)) {
      const target = path ? `\`${path}.${name}\`` : `The attribute \`${name}\``;
      if (!(name in old.attrs)) out.push(`${target} is a new attribute. It points to ${val(v)}.`);
      else if (old.attrs[name] !== v) out.push(`${target} now points to ${val(v)}.`);
    }
    return out.slice(0, 2);
  }
  return [];
}


function mutations(prev: Step, cur: Step): string[] {
  const out: string[] = [];
  for (const [ref, obj] of Object.entries(cur.heap)) {
    const old = prev.heap[ref];
    if (!old || obj.kind === "primitive") continue;
    if (JSON.stringify(old) === JSON.stringify(obj)) continue;
    // Generators are described by call / return; functions and classes change only
    // when an object that they point to changes (that object is described itself).
    if (obj.kind === "generator" || obj.kind === "function" || obj.kind === "class") continue;
    out.push(...mutation(ref, old, obj, prev, cur));
  }
  return out;
}

function namesPointingTo(ref: Ref, step: Step): string[] {
  const names: string[] = [];
  for (const frame of step.frames) {
    for (const [name, r] of Object.entries(frame.locals)) if (r === ref) names.push(name);
  }
  return names;
}

/** `make_counter.<locals>.step` -> `step`. */
export function shortName(qualname: string): string {
  return qualname.split(".").pop() ?? qualname;
}

function frameSeenBefore(trace: Trace, index: number, id: string): boolean {
  for (let i = index - 1; i >= 0; i--) if (trace.steps[i].frames.some((f) => f.id === id)) return true;
  return false;
}

function frameSeenAfter(trace: Trace, index: number, id: string): boolean {
  for (let i = index + 1; i < trace.steps.length; i++) if (trace.steps[i].frames.some((f) => f.id === id)) return true;
  return false;
}

function frameById(step: Step, id: string): Frame | undefined {
  return step.frames.find((f) => f.id === id);
}

/** How captions name a frame: "the global frame" or `fact`. */
function frameLabel(frame: Frame): string {
  return frame.name === "<module>" ? "the global frame" : `\`${shortName(frame.name)}\``;
}

function topOf(step: Step): Frame {
  return step.frames[step.frames.length - 1];
}

/** Parameter names of the function that runs in `frame`, from its signature text. */
function paramNames(frame: Frame, step: Step): string[] | null {
  for (const obj of Object.values(step.heap)) {
    if (obj.kind !== "function" || obj.name !== frame.name) continue;
    return obj.params
      .replace(/^\(|\)(\s*->.*)?$/g, "")
      .split(",")
      .map((p) => p.trim().replace(/^\*+/, "").split(/[:=]/)[0].trim())
      .filter((p) => p && p !== "/");
  }
  return null;
}

/** `fact(n=2)` when the arguments are small values, else `fact`. */
function callLabel(frame: Frame, step: Step): string {
  const name = shortName(frame.name);
  const params = paramNames(frame, step) ?? [];
  const parts = params.map((p) => {
    const ref = frame.locals[p];
    const v = ref ? shortValue(ref, step) : null;
    return v !== null && v.length <= 12 ? `${p}=${v}` : null;
  });
  if (!params.length || parts.some((p) => p === null)) return `\`${name}\``;
  return `\`${name}(${parts.join(", ")})\``;
}

function bindingChanges(prev: Step, cur: Step): string[] {
  const out: string[] = [];
  // Compare every frame that exists in both steps (a new call frame is described
  // by the "call" caption instead).
  const returned = prev.event === "return" && prev.frames.length > cur.frames.length ? prev.return : undefined;
  for (const curFrame of cur.frames) {
    const prevFrame = frameById(prev, curFrame.id);
    if (!prevFrame) continue;
    for (const [name, ref] of Object.entries(curFrame.locals)) {
      const old = prevFrame.locals[name];
      if (old === ref) continue;
      const obj = cur.heap[ref];
      // Only names that are still in a frame now can share the object.
      const others = namesPointingTo(ref, prev).filter((n) => n !== name && namesPointingTo(ref, cur).includes(n));
      if (ref === returned) {
        out.push(`\`${name}\` gets the returned value: ${describeRef(ref, cur)}.`);
      } else if (old === undefined && others.length > 0 && obj && obj.kind !== "primitive") {
        out.push(`\`${name}\` now points to the SAME object as \`${others[0]}\`. Nothing was copied.`);
      } else if (old === undefined) {
        out.push(`\`${name}\` is a new name. It points to ${describeRef(ref, cur)}.`);
      } else {
        out.push(`\`${name}\` now points to ${describeRef(ref, cur)}. It pointed to ${describeRef(old, prev)} before.`);
      }
    }
    for (const name of Object.keys(prevFrame.locals)) {
      if (!(name in curFrame.locals)) out.push(`\`${name}\` is deleted.`);
    }
  }
  return out;
}

/**
 * A call of a method on an object: say where Python found the method.
 *   `cc.pay(1000)`: `pay` is in the class CreditCard.
 *   `cc.payment_status()`: not in CreditCard, so Python takes it from Payment.
 */
function methodCall(trace: Trace, index: number, cur: Step): string | null {
  const top = topOf(cur);
  const dot = top.name.lastIndexOf(".");
  const selfRef = top.locals.self;
  const self = selfRef ? cur.heap[selfRef] : undefined;
  if (dot < 0 || !self || self.kind !== "instance") return null;
  const owner = top.name.slice(0, dot);
  const meth = top.name.slice(dot + 1);
  const prev = trace.steps[index - 1];
  const who = (prev && pathTo(selfRef, prev)) ?? null;
  const others = Object.keys(top.locals).filter((n) => n !== "self");
  const args = others.length ? ` The arguments are bound: ${others.map((a) => `\`${a}\` = ${describeRef(top.locals[a], cur)}`).join(", ")}.` : "";
  if (meth === "__init__") {
    return `Python makes a new \`${self.type}\` object and calls \`__init__\` to set it up. \`self\` is the new object.${args}`;
  }
  const call = who ? `\`${who}.${meth}()\`` : `\`${meth}\``;
  const selfIs = who ? ` \`self\` is \`${who}\`.` : ` \`self\` is ${describeRef(selfRef, cur)}.`;
  if (owner.split(".").pop() === self.type) {
    return `${call}: Python finds \`${meth}\` in the class \`${self.type}\` and calls it. A new frame goes on the stack.${selfIs}${args}`;
  }
  return (
    `${call}: the class \`${self.type}\` has no \`${meth}\`, so Python takes it from the base class \`${owner}\`. ` +
    `A new frame goes on the stack.${selfIs}${args}`
  );
}

function callCaption(trace: Trace, index: number, cur: Step): string {
  const top = topOf(cur);
  const name = shortName(top.name);
  if (top.generator && frameSeenBefore(trace, index, top.id)) {
    const names = Object.keys(top.locals).map((n) => `\`${n}\` = ${describeRef(top.locals[n], cur)}`);
    return `The generator \`${name}\` resumes. Its frame comes back with the same names: ${names.join(", ") || "none"}.`;
  }
  if (top.generator) return `Python calls \`${name}\` and starts the generator. A new frame goes on the stack.`;
  if (top.classBody) {
    return `Python runs the body of \`class ${name}\`. A temporary frame collects its names: the methods and the class attributes.`;
  }
  const method = methodCall(trace, index, cur);
  if (method) return method;
  const params = paramNames(top, cur);
  const all = Object.keys(top.locals);
  const args = params ? all.filter((n) => params.includes(n)) : all;
  const seen = params ? all.filter((n) => !params.includes(n)) : [];
  const list = (names: string[]) => names.map((a) => `\`${a}\` = ${describeRef(top.locals[a], cur)}`).join(", ");
  let text = `Python calls \`${name}\`. A new frame goes on the stack.`;
  if (args.length) text += ` The arguments are bound: ${list(args)}.`;
  if (seen.length) text += ` It can also see ${list(seen)} from its closure.`;
  return text;
}

export function caption(trace: Trace, index: number): string {
  const cur = trace.steps[index];
  if (!cur) return "";
  const prev = trace.steps[index - 1];
  const top = topOf(cur);
  const lines = trace.code.split("\n");
  const source = (n: number) => (lines[n - 1] ?? "").trim();

  if (cur.event === "call") {
    if (!prev) return "The program starts. Python creates the global frame.";
    return callCaption(trace, index, cur);
  }

  const sentences: string[] = [];
  const sameFrame = prev !== undefined && topOf(prev).id === top.id;

  // How control got here: a decision, an error jump, a `return` held by `finally`.
  const decision = decisionAt(trace, index);
  if (decision) sentences.push(decision.text);
  else if (prev && sameFrame && prev.event === "call" && cur.event === "line") {
    if (top.name === "<module>") sentences.push(`Python starts to run the program at line ${cur.line}.`);
    else if (top.generator && frameSeenBefore(trace, index - 1, top.id))
      sentences.push(`\`${shortName(top.name)}\` goes on after the \`yield\`, at line ${cur.line}.`);
    else if (top.classBody) sentences.push(`The body of \`class ${shortName(top.name)}\` starts at line ${cur.line}.`);
    else sentences.push(`The body of \`${shortName(top.name)}\` starts at line ${cur.line}.`);
  } else if (prev && sameFrame && prev.event === "exception" && cur.event === "line") {
    sentences.push(`The error jumps to line ${cur.line}. Python looks for a matching \`except\`.`);
  } else if (prev && sameFrame && prev.event === "line" && cur.event === "line") {
    const ran = source(prev.line);
    const except = /^except\b\s*(.*?)\s*:/.exec(ran);
    if (except) sentences.push(`\`except ${except[1]}\` matches the error → run this block.`.replace("except  ", "except "));
    else if (/^try\s*:/.test(ran)) sentences.push("Python enters the `try` block.");
    else if (/^return\b/.test(ran)) sentences.push("The `return` waits: the `finally` block must run first.");
    else if (/^break\b/.test(ran)) sentences.push(`\`break\` → leave the loop. Python goes on at line ${cur.line}.`);
    else if (/^continue\b/.test(ran)) sentences.push("`continue` → skip the rest of the body and go back to the loop.");
    else if (prev.line === cur.line) sentences.push(`Python is still on line ${cur.line}: the loop inside this line takes the next item.`);
  }

  if (prev) {
    // The decision sentence already names the new value of a `for` target.
    const skip = (s: string) => decision?.names.some((n) => s.startsWith(`\`${n}\` `)) ?? false;
    sentences.push(...bindingChanges(prev, cur).filter((s) => !skip(s)));
    sentences.push(...mutations(prev, cur));
    if (cur.out > prev.out) {
      const text = trace.stdout.slice(prev.out, cur.out).replace(/\n$/, "");
      sentences.push(`Output: "${text}".`);
    }
  }

  if (cur.event === "return") {
    const unwinding = prev?.event === "exception" && sameFrame;
    if (top.name === "<module>") {
      sentences.push(unwinding ? "Nothing catches the error, so the program stops." : "The program ends.");
    } else if (unwinding) {
      sentences.push(
        `Nothing in \`${shortName(top.name)}\` catches the error. Its frame closes, and the error goes to the caller.`,
      );
    } else if (top.classBody) {
      const names = Object.keys(top.locals);
      sentences.push(
        `The body of \`class ${shortName(top.name)}\` ends. Python makes the class` +
          (names.length
            ? ` with ${names.map((n) => `\`${n}\``).join(", ")} as its attribute${names.length === 1 ? "" : "s"}.`
            : ".") +
          " The temporary frame leaves the stack.",
      );
    } else if (top.generator && (frameSeenAfter(trace, index, top.id) || /\byield\b/.test(source(cur.line)))) {
      sentences.push(
        `\`${shortName(top.name)}\` yields ${describeRef(cur.return, cur)} and pauses. ` +
          "Its frame leaves the stack, but its names are kept in the generator.",
      );
    } else if (top.generator) {
      sentences.push(`The generator \`${shortName(top.name)}\` is finished. The next \`next()\` raises StopIteration.`);
    } else {
      sentences.push(`${callLabel(top, cur)} returns ${describeRef(cur.return, cur)}. Its frame will leave the stack.`);
    }
  } else if (cur.event === "exception" && cur.exception) {
    const error = `\`${cur.exception.type}: ${cur.exception.message}\``;
    if (prev && prev.frames.length > cur.frames.length) {
      sentences.push(`The error ${error} comes back to ${frameLabel(top)}, to line ${cur.line} that made the call.`);
    } else {
      sentences.push(`${error} is raised on line ${cur.line}.`);
    }
  } else if (prev && prev.event === "return" && prev.frames.length > cur.frames.length) {
    const from = topOf(prev);
    const what = from.generator ? "the yielded value" : "the returned value";
    const named = sentences.some((s) => s.includes("gets the returned value"));
    sentences.unshift(named ? `Back in ${frameLabel(top)}.` : `Back in ${frameLabel(top)} with ${what}.`);
  }

  if (sentences.length === 0 && prev && top.classBody) sentences.push(`Line ${prev.line} ran. The body of \`class ${shortName(top.name)}\` goes on.`);
  if (sentences.length === 0 && prev) sentences.push(`Line ${prev.line} ran. Nothing in memory changed.`);
  return sentences.slice(0, MAX_SENTENCES).join(" ");
}
