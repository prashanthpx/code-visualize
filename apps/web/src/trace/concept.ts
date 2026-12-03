// The Concept view of object-oriented code: what the code is trying to achieve.
// The Memory view shows HOW Python runs a class; this file reads the same trace and
// finds the IDEAS in it:
//   - beats: the meaningful moments of the story (a class is defined, an object is
//     built, a message is sent to an object, Python refuses to build an object);
//   - the scene at a step: the family tree of the classes and the objects on the floor;
//   - the ideas that the program shows (class, object, inheritance, override, ...);
//   - a caption for each beat, with the metaphor first and the Python term after it.
// Everything is computed from the trace, so it works for the learner's own code too.
import { shortValue } from "./captions";
import type { HeapObject, Ref, Step, Trace } from "./types";

type ClassObj = Extract<HeapObject, { kind: "class" }>;
type InstObj = Extract<HeapObject, { kind: "instance" }>;

export type Idea =
  | "class"
  | "object"
  | "inheritance"
  | "override"
  | "abstract"
  | "polymorphism"
  | "encapsulation"
  | "composition";

export const IDEAS: { id: Idea; label: string; hint: string }[] = [
  { id: "class", label: "Class", hint: "A blueprint: it describes what its objects can do" },
  { id: "object", label: "Object", hint: "A thing built from a blueprint, with its own attributes" },
  { id: "inheritance", label: "Inheritance", hint: "A child class gets everything its parent has" },
  { id: "override", label: "Override", hint: "A child class replaces a method of its parent" },
  { id: "abstract", label: "Abstraction", hint: "An abstract class is a contract: the children must fill its empty slots" },
  { id: "polymorphism", label: "Polymorphism", hint: "The same message gets a different answer from each kind of object" },
  { id: "encapsulation", label: "Encapsulation", hint: "Names that start with _ stay inside the object" },
  { id: "composition", label: "Composition", hint: "An object has another object as a part" },
];

export type BeatKind = "class" | "object" | "call" | "refused";

export interface Beat {
  kind: BeatKind;
  /** The step where the beat starts. */
  step: number;
  /** Short text for the story timeline: "class Dog", "build rex", "rex.speak()". */
  label: string;
  /** The class (class, object and refused beats) or the object (call beat). */
  ref?: Ref;
  /** call: the class of the object, the class that has the method, and the search path. */
  cls?: Ref;
  ownerRef?: Ref;
  path?: Ref[];
  method?: string;
  /** call: own = found in the class of the object; inherited = found in a parent; super = super() call. */
  via?: "own" | "inherited" | "super";
  /** call: the same message went to an object of another class before, with another answer. */
  poly?: boolean;
  /** call / object with __init__: the frame of the method (the beat is "live" while it is open). */
  frameId?: string;
  /** call: the name of the object as the caller sees it ("rex", "self"). */
  who?: string | null;
  /** refused: the abstract methods that have no body. */
  missing?: string[];
  className?: string;
}

// ------------------------------------------------------------------ helpers

function userClasses(step: Step): [Ref, ClassObj][] {
  const out: [Ref, ClassObj][] = [];
  for (const [ref, obj] of Object.entries(step.heap)) if (obj?.kind === "class") out.push([ref, obj]);
  return out;
}

export function hasUserClasses(trace: Trace | null): boolean {
  return !!trace && trace.steps.some((s) => Object.values(s.heap).some((o) => o?.kind === "class"));
}

/** The classes that Python searches for a method, in order, from `start` (depth-first, left first). */
export function lookupOrder(step: Step, start: Ref): Ref[] {
  const out: Ref[] = [];
  const walk = (ref: Ref) => {
    const c = step.heap[ref];
    if (out.includes(ref) || c?.kind !== "class") return;
    out.push(ref);
    for (const b of c.baseRefs ?? []) walk(b);
  };
  walk(start);
  return out;
}

/** The search path for `method` from the class `start`: up to (and with) the class that has it. */
function searchPath(step: Step, start: Ref, method: string, ownerName: string): Ref[] {
  const order = lookupOrder(step, start);
  // The frame name says which class really answered (also for `super()`): stop there.
  const owner = order.findIndex((r) => (step.heap[r] as ClassObj).name === ownerName);
  if (owner >= 0) return order.slice(0, owner + 1);
  const has = order.findIndex((r) => method in (step.heap[r] as ClassObj).attrs);
  return order.slice(0, has >= 0 ? has + 1 : 1);
}

function namesFor(step: Step, ref: Ref, frameIndex?: number): string[] {
  const frames = frameIndex === undefined ? step.frames : [step.frames[frameIndex]].filter(Boolean);
  const out: string[] = [];
  for (const f of frames) for (const [n, r] of Object.entries(f.locals)) if (r === ref) out.push(n);
  return out;
}

/**
 * The name that the statement which built `ref` gives to it (`cc = CreditCard()` → "cc").
 * Only that statement counts: an object in a list gets no name, even if a loop variable
 * points to it later.
 */
function laterName(trace: Trace, from: number, ref: Ref): string | null {
  const start = trace.steps[from];
  const depth = Math.max(1, start.frames.length - (start.event === "call" ? 1 : 0));
  const caller = start.frames[depth - 1];
  for (let i = from; i < Math.min(trace.steps.length, from + 400); i++) {
    const s = trace.steps[i];
    const f = s.frames[depth - 1];
    if (!f || f.id !== caller?.id) return null;
    const n = Object.entries(f.locals).find(([, r]) => r === ref)?.[0];
    if (n) return n;
    // The statement is over when the caller is on top again, on another line.
    if (s.frames.length === depth && i > from && f.line !== caller.line) return null;
  }
  return null;
}

export function isPrivate(attr: string): boolean {
  return attr.startsWith("_") && !(attr.startsWith("__") && attr.endsWith("__"));
}

/** `_Account__pin` (a name-mangled `__pin`) → `__pin`. */
export function shownAttr(attr: string): { name: string; mangled: boolean } {
  const m = /^_[A-Za-z]\w*?(__\w+)$/.exec(attr);
  return m && !m[1].endsWith("__") ? { name: m[1], mangled: true } : { name: attr, mangled: false };
}

// ------------------------------------------------------------------ beats

/** The story of the program: one beat for each meaningful moment, in order. */
export function conceptBeats(trace: Trace): Beat[] {
  const beats: Beat[] = [];
  const seenClass = new Set<Ref>();
  const seenObj = new Set<Ref>();
  const lines = trace.code.split("\n");
  /** method name → the classes that answered it so far. */
  const answered = new Map<string, Set<Ref>>();
  let lastError = "";

  trace.steps.forEach((step, i) => {
    // A new class: it appears when its `class` statement ends.
    for (const [ref, c] of userClasses(step)) {
      if (seenClass.has(ref)) continue;
      seenClass.add(ref);
      beats.push({ kind: "class", step: i, ref, label: `class ${c.name}`, className: c.name });
    }

    const top = step.frames[step.frames.length - 1];
    // A new object: it appears when Python builds it (inside __init__, or at the call).
    for (const [ref, obj] of Object.entries(step.heap)) {
      if (obj?.kind !== "instance" || seenObj.has(ref)) continue;
      seenObj.add(ref);
      const inInit = step.event === "call" && top?.name.endsWith(".__init__") && top.locals.self === ref;
      const name = laterName(trace, i, ref);
      beats.push({
        kind: "object",
        step: i,
        ref,
        cls: obj.cls,
        label: name ? `build ${name}` : `new ${obj.type}`,
        frameId: inInit ? top.id : undefined,
        who: name,
        className: obj.type,
      });
    }

    // A message to an object: a method call with `self`.
    if (step.event === "call" && top && top.name.includes(".")) {
      const dot = top.name.lastIndexOf(".");
      const method = top.name.slice(dot + 1);
      const ownerName = top.name.slice(0, dot).split(".").pop()!;
      const selfRef = top.locals.self;
      const self = selfRef ? step.heap[selfRef] : undefined;
      const caller = step.frames[step.frames.length - 2];
      const callerLine = caller ? (lines[caller.line - 1] ?? "") : "";
      const viaSuper = !!selfRef && caller?.locals.self === selfRef && /\bsuper\(\s*\)/.test(callerLine);
      // A plain __init__ is part of the "build" beat; `super().__init__()` is a message of its own.
      if ((method !== "__init__" || viaSuper) && self?.kind === "instance" && self.cls) {
        const ownerRef = userClasses(step).find(([, c]) => c.name === ownerName)?.[0];
        const path = searchPath(step, self.cls, method, ownerName);
        const who = caller?.locals.self === selfRef ? "self" : (caller ? namesFor(step, selfRef, step.frames.length - 2)[0] : null) ?? null;
        const before = answered.get(method);
        const poly = !!ownerRef && !!before && [...before].some((r) => r !== ownerRef);
        if (ownerRef) answered.set(method, new Set([...(before ?? []), ownerRef]));
        beats.push({
          kind: "call",
          step: i,
          ref: selfRef,
          cls: self.cls,
          ownerRef,
          path,
          method,
          via: viaSuper ? "super" : path.length > 1 ? "inherited" : "own",
          poly,
          frameId: top.id,
          who,
          label: `${viaSuper ? "super()" : (who ?? self.type.toLowerCase())}.${method}()`,
          className: self.type,
        });
      }
    }

    // Python refuses to build an object of an abstract class.
    if (step.event === "exception" && step.exception?.type === "TypeError") {
      const m = /instantiate abstract class (\w+)(?:.*?methods? (.+))?$/.exec(step.exception.message);
      const key = step.exception.message;
      if (m && key !== lastError) {
        const ref = userClasses(step).find(([, c]) => c.name === m[1])?.[0];
        beats.push({
          kind: "refused",
          step: i,
          ref,
          label: `${m[1]}() refused`,
          className: m[1],
          missing: m[2] ? m[2].split(/,\s*|\s+and\s+/).map((s) => s.replace(/['"]/g, "").trim()).filter(Boolean) : [],
        });
      }
    }
    lastError = step.event === "exception" ? (step.exception?.message ?? "") : "";
  });
  return beats;
}

/** The beat on the screen at `index`: the last one that started at or before it. */
export function beatAt(beats: Beat[], index: number): Beat | null {
  let b: Beat | null = null;
  for (const beat of beats) {
    if (beat.step > index) break;
    b = beat;
  }
  return b;
}

/** A call beat is "live" while its method frame is open. */
export function isLive(beat: Beat | null, step: Step): boolean {
  if (!beat) return false;
  if (beat.kind !== "call" && !(beat.kind === "object" && beat.frameId)) return true;
  return step.frames.some((f) => f.id === beat.frameId);
}

// ------------------------------------------------------------------ ideas

/** The first step that shows each idea. Only the ideas in this program are listed. */
export function ideaSteps(trace: Trace, beats: Beat[]): Map<Idea, number> {
  const out = new Map<Idea, number>();
  const set = (idea: Idea, i: number) => {
    if (!out.has(idea) || out.get(idea)! > i) out.set(idea, i);
  };
  for (const b of beats) {
    const step = trace.steps[b.step];
    if (b.kind === "class" && b.ref) {
      set("class", b.step);
      const c = step.heap[b.ref] as ClassObj;
      if ((c.baseRefs ?? []).length) set("inheritance", b.step);
      if ((c.abstract ?? []).length) set("abstract", b.step);
      const ancestors = lookupOrder(step, b.ref).slice(1);
      if (Object.keys(c.attrs).some((n) => ancestors.some((a) => n in (step.heap[a] as ClassObj).attrs))) set("override", b.step);
    }
    if (b.kind === "object") set("object", b.step);
    if (b.kind === "call" && b.via !== "own") set("inheritance", b.step);
    if (b.kind === "call" && b.poly) set("polymorphism", b.step);
    if (b.kind === "refused") set("abstract", b.step);
  }
  trace.steps.forEach((step, i) => {
    if (out.has("encapsulation") && out.has("composition")) return;
    for (const obj of Object.values(step.heap)) {
      if (obj?.kind !== "instance") continue;
      const attrs = Object.entries(obj.attrs);
      if (attrs.some(([n]) => isPrivate(n))) set("encapsulation", i);
      if (attrs.some(([, r]) => step.heap[r]?.kind === "instance")) set("composition", i);
    }
  });
  return out;
}

// ------------------------------------------------------------------ the scene

export interface MethodSlot {
  name: string;
  params: string;
  /** "own": defined here; "inherited": from a parent; "empty": abstract, no body yet. */
  state: "own" | "inherited" | "empty";
  /** inherited: the class that has it. own: the parent version it replaces. */
  from?: string;
  overrides?: string;
}

export interface ClassTile {
  ref: Ref;
  name: string;
  /** Grid place: the generation (row) and the leaf columns that the subtree uses. */
  row: number;
  col: number;
  span: number;
  /** The family: one color for a root class and all its children. */
  family: number;
  parents: Ref[];
  slots: MethodSlot[];
  data: { name: string; value: string }[];
  abstract: string[];
  bases: string[];
}

export interface AttrRow {
  key: string;
  name: string;
  value: string;
  private: boolean;
  mangled: boolean;
  /** The attribute is another object (composition): an edge goes to it. */
  part?: Ref;
}

export interface ObjectTile {
  ref: Ref;
  cls?: Ref;
  type: string;
  family: number;
  /** Name tags: the names that point to the object now ("self" while a method runs on it). */
  tags: { name: string; self: boolean }[];
  attrs: AttrRow[];
}

export interface Scene {
  classes: ClassTile[];
  columns: number;
  rows: number;
  objects: ObjectTile[];
  hiddenObjects: number;
}

const MAX_OBJECTS = 12;

function valueText(step: Step, ref: Ref): string {
  const obj = step.heap[ref];
  if (!obj) return "…";
  if (obj.kind === "instance") return `${obj.type} object`;
  if (obj.kind === "sequence") return `${obj.type}[${obj.items.length + obj.more}]`;
  if (obj.kind === "dict") return `dict{${obj.entries.length + obj.more}}`;
  if (obj.kind === "set") return `${obj.type}{${obj.items.length + obj.more}}`;
  if (obj.kind === "function") return `fn ${obj.name.split(".").pop()}`;
  const v = shortValue(ref, step);
  if (v !== null) return v.length > 16 ? v.slice(0, 15) + "…" : v;
  return obj.type;
}

function paramsOf(step: Step, ref: Ref): string {
  const fn = step.heap[ref];
  return fn?.kind === "function" ? fn.params.replace(/\s*->.*$/, "") : "(…)";
}

/**
 * @param order the first-seen order of classes in the whole trace, so the tree keeps
 *   its places from step to step.
 */
export function sceneAt(step: Step, order: Map<Ref, number>): Scene {
  const all = userClasses(step).sort((a, b) => (order.get(a[0]) ?? 0) - (order.get(b[0]) ?? 0));
  const byRef = new Map(all);
  const parentOf = (c: ClassObj) => (c.baseRefs ?? []).find((b) => byRef.has(b));
  const children = new Map<Ref, Ref[]>();
  const roots: Ref[] = [];
  for (const [ref, c] of all) {
    const p = parentOf(c);
    if (p) children.set(p, [...(children.get(p) ?? []), ref]);
    else roots.push(ref);
  }

  // A tidy tree on a grid: a class spans the leaf columns of its subtree and sits in
  // the middle of them, so a parent is always above its children.
  const tiles: ClassTile[] = [];
  const familyOf = new Map<Ref, number>();
  let col = 0;
  let rows = 0;
  const place = (ref: Ref, row: number, family: number): number => {
    const kids = children.get(ref) ?? [];
    const start = col;
    familyOf.set(ref, family);
    if (!kids.length) col += 1;
    else for (const k of kids) place(k, row + 1, family);
    const span = Math.max(1, col - start);
    rows = Math.max(rows, row + 1);
    const c = byRef.get(ref)!;
    tiles.push({ ref, name: c.name, row, col: start, span, family, parents: (c.baseRefs ?? []).filter((b) => byRef.has(b)), slots: [], data: [], abstract: c.abstract ?? [], bases: c.bases });
    return span;
  };
  roots.forEach((r, i) => place(r, 0, i));

  for (const t of tiles) {
    const c = byRef.get(t.ref)!;
    const ancestors = lookupOrder(step, t.ref).slice(1);
    const have = new Set<string>();
    for (const [name, ref] of Object.entries(c.attrs)) {
      const v = step.heap[ref];
      if (v?.kind !== "function") {
        t.data.push({ name, value: valueText(step, ref) });
        continue;
      }
      have.add(name);
      const over = ancestors.map((a) => byRef.get(a)).find((a) => a && name in a.attrs);
      t.slots.push({
        name,
        params: paramsOf(step, ref),
        state: v.abstract ? "empty" : "own",
        overrides: over ? over.name : undefined,
      });
    }
    for (const a of ancestors) {
      const ac = byRef.get(a);
      if (!ac) continue;
      for (const [name, ref] of Object.entries(ac.attrs)) {
        if (have.has(name) || step.heap[ref]?.kind !== "function") continue;
        have.add(name);
        const fn = step.heap[ref];
        t.slots.push({ name, params: paramsOf(step, ref), state: fn?.kind === "function" && fn.abstract ? "empty" : "inherited", from: ac.name });
      }
    }
  }
  tiles.sort((a, b) => a.row - b.row || a.col - b.col);

  // The objects on the floor, in the order of their classes.
  const top = step.frames[step.frames.length - 1];
  const insts = Object.entries(step.heap).filter((e): e is [Ref, InstObj] => e[1]?.kind === "instance");
  const colOf = (cls?: Ref) => tiles.find((t) => t.ref === cls)?.col ?? 0;
  insts.sort((a, b) => colOf(a[1].cls) - colOf(b[1].cls) || Number(a[0].slice(1)) - Number(b[0].slice(1)));
  const objects: ObjectTile[] = insts.slice(0, MAX_OBJECTS).map(([ref, obj]) => {
    const tags: { name: string; self: boolean }[] = [];
    if (top && top.locals.self === ref && top.name.includes(".")) tags.push({ name: "self", self: true });
    for (const n of namesFor(step, ref, 0)) tags.push({ name: n, self: false });
    if (top && step.frames.length > 1) for (const n of namesFor(step, ref, step.frames.length - 1)) if (n !== "self") tags.push({ name: n, self: false });
    const attrs: AttrRow[] = Object.entries(obj.attrs).map(([name, r]) => {
      const s = shownAttr(name);
      const part = step.heap[r]?.kind === "instance" ? r : undefined;
      return { key: name, name: s.name, value: valueText(step, r), private: isPrivate(name), mangled: s.mangled, part };
    });
    return { ref, cls: obj.cls, type: obj.type, family: familyOf.get(obj.cls ?? "") ?? 0, tags: tags.slice(0, 3), attrs };
  });

  return { classes: tiles, columns: Math.max(1, col), rows, objects, hiddenObjects: Math.max(0, insts.length - MAX_OBJECTS) };
}

/** The first-seen order of every class in the trace (keeps the tree stable). */
export function classOrder(trace: Trace): Map<Ref, number> {
  const out = new Map<Ref, number>();
  for (const step of trace.steps) for (const [ref] of userClasses(step)) if (!out.has(ref)) out.set(ref, out.size);
  return out;
}

// ------------------------------------------------------------------ captions

export interface ConceptText {
  tag: string;
  text: string;
}

const list = (names: string[]) => names.map((n) => `\`${n}\``).join(", ");

export function conceptCaption(trace: Trace, index: number, beats: Beat[]): ConceptText {
  const step = trace.steps[index];
  const beat = beatAt(beats, index);
  if (!step) return { tag: "", text: "" };
  if (!beat) {
    return { tag: "Start", text: "The program starts. Blueprints (classes) appear at the top, and the objects built from them stand on the floor." };
  }
  const at = trace.steps[beat.step];
  switch (beat.kind) {
    case "class": {
      const c = at.heap[beat.ref!] as ClassObj;
      const parents = (c.baseRefs ?? []).map((r) => (at.heap[r] as ClassObj | undefined)?.name).filter(Boolean) as string[];
      const own = Object.entries(c.attrs).filter(([, r]) => at.heap[r]?.kind === "function").map(([n]) => n);
      const ancestors = lookupOrder(at, beat.ref!).slice(1).map((r) => at.heap[r] as ClassObj);
      const overrides = own.filter((n) => ancestors.some((a) => n in a.attrs));
      const fills = overrides.filter((n) => ancestors.some((a) => (a.abstract ?? []).includes(n)));
      if ((c.abstract ?? []).length && !parents.length) {
        return {
          tag: "Abstraction",
          text: `\`${c.name}\` is an **abstract** blueprint: a contract. It has empty slots (${list(c.abstract!)}) that every child class must fill. Python will not build a \`${c.name}\` itself.`,
        };
      }
      if (parents.length) {
        let text = `\`${c.name}\` **is a** \`${parents.join("` and `")}\` (inheritance): it gets every method of its parent for free.`;
        if (fills.length) text += ` It fills the empty slot ${list(fills)} of the contract, so Python can build \`${c.name}\` objects.`;
        else if (overrides.length) text += ` It replaces ${list(overrides)} with its own version (override).`;
        if ((c.abstract ?? []).length) text += ` It still has empty slots (${list(c.abstract!)}), so it is abstract too.`;
        return { tag: fills.length ? "Abstraction" : overrides.length ? "Override" : "Inheritance", text };
      }
      return {
        tag: "Class",
        text: `\`class ${c.name}\` is a **blueprint**: it describes what every ${c.name} object can do${own.length ? ` (${list(own)})` : ""}. It is not an object yet.`,
      };
    }
    case "object": {
      const obj = step.heap[beat.ref!] as InstObj | undefined;
      const who = beat.who ? `The name \`${beat.who}\` is a tag on it.` : "";
      const priv = obj ? Object.keys(obj.attrs).filter(isPrivate).map((n) => shownAttr(n).name) : [];
      if (priv.length) {
        return {
          tag: "Encapsulation",
          text: `${list(priv)} ${priv.length === 1 ? "starts" : "start"} with \`_\`: by convention, ${priv.length === 1 ? "it stays" : "they stay"} **inside** the object. Code outside should use the methods, the doors of the object.`,
        };
      }
      const parts = obj ? Object.entries(obj.attrs).filter(([, r]) => step.heap[r]?.kind === "instance").map(([n]) => n) : [];
      if (parts.length) {
        return { tag: "Composition", text: `A \`${beat.className}\` **has a** part: ${list(parts)} is another object (composition), not a copy of its blueprint.` };
      }
      const live = isLive(beat, step);
      const attrs = obj ? Object.keys(obj.attrs) : [];
      if (live && beat.frameId) {
        return {
          tag: "Object",
          text: `\`${beat.className}(…)\` **builds** a new object from the blueprint. \`__init__\` runs to fill in its own attributes${attrs.length ? `: ${list(attrs)}` : ""}. Inside, the new object is called \`self\`.`,
        };
      }
      return {
        tag: "Object",
        text: `A new \`${beat.className}\` object is **built** from the blueprint. ${who} It shares the methods of its class, but its attributes${attrs.length ? ` (${list(attrs)})` : ""} are its own.`.replace(/\s+/g, " ").trim(),
      };
    }
    case "call": {
      const path = (beat.path ?? []).map((r) => (at.heap[r] as ClassObj | undefined)?.name ?? "?");
      const owner = path[path.length - 1];
      const msg = `\`${beat.label}\``;
      if (!isLive(beat, step)) return { tag: "Message", text: `${msg} is done. The answer went back to the caller.` };
      if (beat.via === "super") {
        return { tag: "Inheritance", text: `${msg}: \`super()\` skips the own class and asks the parent \`${owner}\` directly. The object is the same \`self\`.` };
      }
      if (beat.poly) {
        return {
          tag: "Polymorphism",
          text: `Same message, different answer: ${msg} runs the \`${beat.method}\` of \`${owner}\`. Each kind of object answers \`${beat.method}\` in its own way (polymorphism).`,
        };
      }
      if (beat.via === "inherited") {
        return {
          tag: "Inheritance",
          text: `${msg} sends the message **${beat.method}** to the object. \`${path[0]}\` has no \`${beat.method}\`, so Python climbs to ${path.slice(1).map((p) => `\`${p}\``).join(" then ")} and uses its version.`,
        };
      }
      return {
        tag: "Message",
        text: `${msg} sends the message **${beat.method}** to the object. Python looks in its class first: \`${owner}\` has \`${beat.method}\`, so that version runs.`,
      };
    }
    case "refused":
      return {
        tag: "Abstraction",
        text: `Python **refuses** to build a \`${beat.className}\`: ${beat.missing?.length ? `the slot ${list(beat.missing)} is` : "its slots are"} still empty. An abstract class is only a contract; build one of its children.`,
      };
  }
}
