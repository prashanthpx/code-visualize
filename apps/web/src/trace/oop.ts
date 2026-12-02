// Classes and objects, as the view draws them.
//   - A method is drawn as a row inside its class card ("def pay(self, amount)"), not as
//     a separate function card with an arrow. This keeps a class one compact card.
//   - Methods that a class gets from a base class are listed too, dimmed, with the
//     name of the base class: this is where Python finds them (the method lookup).
import type { HeapObject, Ref, Step } from "./types";

type ClassObj = Extract<HeapObject, { kind: "class" }>;
type FuncObj = Extract<HeapObject, { kind: "function" }>;

/** A function that is drawn inside its class card: no defaults or closure to point to. */
export function isInlineMethod(step: Step, ref: Ref): boolean {
  const obj = step.heap[ref];
  return obj?.kind === "function" && !Object.keys(obj.defaults).length && !Object.keys(obj.closure).length;
}

export interface MethodRow {
  name: string;
  ref: Ref;
  fn: FuncObj;
  /** The class that defines it. */
  owner: string;
  inherited: boolean;
  /** Defined here and also in a base class. */
  overrides: string | null;
}

/** The user base classes of `cls`, in the order Python searches them (depth-first, left first). */
function baseChain(step: Step, cls: ClassObj): ClassObj[] {
  const out: ClassObj[] = [];
  const seen = new Set<Ref>();
  const walk = (c: ClassObj) => {
    for (const ref of c.baseRefs ?? []) {
      const base = step.heap[ref];
      if (seen.has(ref) || base?.kind !== "class") continue;
      seen.add(ref);
      out.push(base);
      walk(base);
    }
  };
  walk(cls);
  return out;
}

function methodsDefined(step: Step, cls: ClassObj): [string, Ref, FuncObj][] {
  const out: [string, Ref, FuncObj][] = [];
  for (const [name, ref] of Object.entries(cls.attrs)) {
    const obj = step.heap[ref];
    if (obj?.kind === "function" && isInlineMethod(step, ref)) out.push([name, ref, obj]);
  }
  return out;
}

export function methodRows(step: Step, cls: ClassObj): MethodRow[] {
  const bases = baseChain(step, cls);
  const rows: MethodRow[] = [];
  const have = new Set<string>();
  for (const [name, ref, fn] of methodsDefined(step, cls)) {
    const over = bases.find((b) => name in b.attrs);
    rows.push({ name, ref, fn, owner: cls.name, inherited: false, overrides: over ? over.name : null });
    have.add(name);
  }
  for (const base of bases) {
    for (const [name, ref, fn] of methodsDefined(step, base)) {
      if (have.has(name)) continue;
      have.add(name);
      rows.push({ name, ref, fn, owner: base.name, inherited: true, overrides: null });
    }
  }
  return rows;
}

/** "(self, amount)" from the signature text of a method. */
export function paramsText(fn: FuncObj): string {
  return fn.params.replace(/\s*->.*$/, "");
}

/** The short text of a library value drawn as a chip: "class ABC", "fn abstractmethod". */
export function builtinChip(obj: HeapObject): string | null {
  if (obj.kind !== "builtin") return null;
  const m = /^<(class|function|built-in) '?([^'>]+)'?>$/.exec(obj.repr);
  if (!m) return null;
  const word = m[1] === "class" ? "class" : m[1] === "function" ? "fn" : "built-in";
  return `${word} ${m[2]}`;
}
