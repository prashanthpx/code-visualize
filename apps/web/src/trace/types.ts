// Types for the trace JSON written by packages/tracer/codeanima_tracer/tracer.py (version 1).

export type Ref = string;

export type HeapObject =
  | { kind: "primitive"; type: string; repr: string }
  | { kind: "sequence"; type: string; items: Ref[]; more: number }
  | { kind: "set"; type: string; items: Ref[]; more: number }
  | { kind: "dict"; type: string; entries: [Ref, Ref][]; more: number }
  | {
      kind: "function";
      type: "function";
      name: string;
      params: string;
      defaults: Record<string, Ref>;
      closure: Record<string, Ref>;
      /** Marked with @abstractmethod. */
      abstract?: boolean;
    }
  | { kind: "method"; type: "method"; name: string; self: Ref }
  | {
      kind: "generator";
      type: "generator";
      name: string;
      state: string;
      line: number | null;
      locals: Record<string, Ref>;
    }
  | { kind: "module"; type: "module"; name: string }
  | {
      kind: "class";
      type: "type";
      name: string;
      bases: string[];
      /** The bases that are user classes (an arrow goes to each one). */
      baseRefs?: Ref[];
      /** Abstract methods without a body yet: the class cannot make objects. */
      abstract?: string[];
      attrs: Record<string, Ref>;
    }
  | { kind: "instance"; type: string; /** The class of the object. */ cls?: Ref; attrs: Record<string, Ref> }
  | { kind: "builtin"; type: string; repr: string }
  | { kind: "other"; type: string; repr: string };

export interface Frame {
  id: string;
  name: string;
  line: number;
  /** True for generator and coroutine frames: they pause and resume. */
  generator: boolean;
  /** True while a class body runs: its names become the class attributes. */
  classBody?: boolean;
  locals: Record<string, Ref>;
}

export interface Step {
  event: "call" | "line" | "return" | "exception";
  line: number;
  frames: Frame[];
  heap: Record<Ref, HeapObject>;
  out: number;
  return?: Ref;
  exception?: { type: string; message: string };
  elided?: boolean;
}

export interface TraceError {
  type: string;
  message: string;
  line: number | null;
}

export interface Trace {
  version: number;
  python: string;
  code: string;
  steps: Step[];
  stdout: string;
  error: TraceError | null;
  truncated: boolean;
}

/** Child references of an object, in display order. */
export function childRefs(obj: HeapObject): Ref[] {
  switch (obj.kind) {
    case "sequence":
    case "set":
      return obj.items;
    case "dict":
      return obj.entries.flat();
    case "function":
      return [...Object.values(obj.defaults), ...Object.values(obj.closure)];
    case "method":
      return [obj.self];
    case "generator":
      return Object.values(obj.locals);
    case "class":
      return [...Object.values(obj.attrs), ...(obj.baseRefs ?? [])];
    case "instance":
      return [...Object.values(obj.attrs), ...(obj.cls ? [obj.cls] : [])];
    default:
      return [];
  }
}
