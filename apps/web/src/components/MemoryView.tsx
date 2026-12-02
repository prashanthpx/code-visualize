// The picture of one step, on a lit "stage".
//   - The camera centers the picture and scales it to fit the stage (0.6x to 1.3x).
//     The scale changes only when the picture no longer fits, or when it fits with a
//     lot of space to spare, so the picture does not "breathe" at every step.
//   - One motion engine (components/fx.ts) moves everything: FLIP for frames and cards,
//     tokens for values, ghosts for what went away.
//   - A highlight shows what changed in this step. It stays while the step is on the
//     screen; only the motion is short.
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import { describeRef } from "../trace/captions";
import { changedBindings, changedObjects, layoutHeap } from "../trace/layout";
import { builtinChip, isInlineMethod, methodRows, paramsText } from "../trace/oop";
import type { Frame, HeapObject, Ref, Step } from "../trace/types";
import { Arrows } from "./Arrows";
import { clearEffects, playEffects, takeSnapshot, type Snapshot } from "./fx";
import { prefersReducedMotion } from "./motion";

interface ViewCtx {
  step: Step;
  prev: Step | undefined;
  /** True when this step is the one right after the step shown before (animate it). */
  forward: boolean;
  stepIndex: number;
  inline: boolean;
  hovered: Ref | null;
  setHovered: (ref: Ref | null) => void;
}

const Ctx = createContext<ViewCtx | null>(null);
const useView = () => useContext(Ctx)!;

/** One value slot: an inline primitive, or a dot that an arrow starts from. */
function Value({ refId, from }: { refId: Ref; from: string }) {
  const { step, inline, hovered, setHovered } = useView();
  const obj = step.heap[refId];
  if (!obj) return <span className="elided" title="Hidden: too many objects in this step">…</span>;
  if (inline && obj.kind === "primitive") {
    return (
      <span className={`prim t-${obj.type}`} title={obj.type}>
        {obj.repr}
      </span>
    );
  }
  const chip = inline ? builtinChip(obj) : null;
  if (chip) {
    return (
      <span className="prim lib" title="Comes from Python or a library module">
        {chip}
      </span>
    );
  }
  return (
    <span
      className={`ptr${hovered === refId ? " hl" : ""}`}
      data-from={from}
      data-to={refId}
      title={describeRef(refId, step)}
      onMouseEnter={() => setHovered(refId)}
      onMouseLeave={() => setHovered(null)}
    />
  );
}

/** The start of a dashed "is a" arrow: a class to its base class, an object to its class. */
function LinkDot({ to, from, title }: { to: Ref; from: string; title: string }) {
  const { hovered, setHovered } = useView();
  return (
    <span
      className={`ptr link${hovered === to ? " hl" : ""}`}
      data-from={from}
      data-to={to}
      data-kind="link"
      title={title}
      onMouseEnter={() => setHovered(to)}
      onMouseLeave={() => setHovered(null)}
    />
  );
}

/** Draw object → class arrows only when they stay readable (or on hover). */
const MAX_CLASS_LINKS = 4;

function ClassBody({ id, obj }: { id: Ref; obj: Extract<HeapObject, { kind: "class" }> }) {
  const { step } = useView();
  const methods = methodRows(step, obj);
  const data = Object.entries(obj.attrs).filter(([, r]) => !isInlineMethod(step, r));
  // The methods that run now: the frame name is the qualified name of the function.
  const running = (fnName: string, inherited: boolean) =>
    step.frames.some((f) => {
      if (f.name !== fnName) return false;
      if (!inherited) return true;
      const self = f.locals.self ? step.heap[f.locals.self] : undefined;
      return self?.kind === "instance" && self.type === obj.name;
    });
  return (
    <>
      <div className="class-sig">
        <span>
          <span className="kw">class</span> <span className="cls-name">{obj.name}</span>
          {obj.bases.length > 0 && <span className="cls-bases">({obj.bases.join(", ")})</span>}
        </span>
        {(obj.baseRefs ?? []).map((b, i) => {
          const base = step.heap[b];
          return (
            <LinkDot key={b} to={b} from={`${id}^${i}`} title={`${obj.name} inherits from ${base?.kind === "class" ? base.name : "its base"}`} />
          );
        })}
      </div>
      {methods.length > 0 && (
        <div className="methods">
          {methods.map((m) => (
            <div
              key={m.name}
              className={`method${m.inherited ? " inherited" : ""}${running(m.fn.name, m.inherited) ? " running" : ""}`}
              title={m.inherited ? `Not in ${obj.name}: Python finds it in ${m.owner}` : undefined}
            >
              <span className="kw">def</span> <span className="m-name">{m.name}</span>
              <span className="m-params">{paramsText(m.fn)}</span>
              {m.fn.abstract && <span className="tag abstract">abstract</span>}
              {m.overrides && <span className="tag over">overrides {m.overrides}</span>}
              {m.inherited && <span className="tag from">from {m.owner}</span>}
            </div>
          ))}
        </div>
      )}
      {data.length > 0 && (
        <>
          <div className="sub">class attributes</div>
          <Rows owner={id} entries={data} />
        </>
      )}
    </>
  );
}

function InstanceBody({ id, obj }: { id: Ref; obj: Extract<HeapObject, { kind: "instance" }> }) {
  const { step, hovered } = useView();
  const count = Object.values(step.heap).filter((o) => o?.kind === "instance").length;
  const link = obj.cls && (count <= MAX_CLASS_LINKS || hovered === id || hovered === obj.cls);
  const attrs = Object.entries(obj.attrs);
  return (
    <>
      <div className="inst-class">
        <span className="kv-key">__class__</span>
        <span className="inst-cls">
          {obj.type}
          {link && obj.cls && <LinkDot to={obj.cls} from={`${id}^cls`} title={`This object is a ${obj.type}`} />}
        </span>
      </div>
      {attrs.length ? <Rows owner={id} entries={attrs} /> : <span className="empty">no attributes</span>}
    </>
  );
}

/** A part that can change: `on` keeps a highlight; a step forward also plays the motion. */
function Changed({
  on,
  children,
  className,
  slot,
  refId,
}: {
  on: boolean;
  children: ReactNode;
  className?: string;
  slot?: string;
  refId?: Ref;
}) {
  const { stepIndex, forward } = useView();
  // Re-keying on the step replays the CSS animation for changed parts only.
  return (
    <div
      key={on ? `f${stepIndex}` : "still"}
      className={`${className ?? ""}${on ? " is-changed" : ""}${on && forward ? " flash" : ""}`}
      data-slot={slot}
      data-ref={refId}
    >
      {children}
    </div>
  );
}

function Rows({ owner, entries }: { owner: string; entries: [string, Ref][] }) {
  if (!entries.length) return null;
  return (
    <div className="kv">
      {entries.map(([name, ref]) => (
        <div className="kv-row" key={name}>
          <span className="kv-key">{name}</span>
          <Value refId={ref} from={`${owner}.${name}`} />
        </div>
      ))}
    </div>
  );
}

function ObjectBody({ id, obj }: { id: Ref; obj: HeapObject }) {
  const { prev, forward, stepIndex } = useView();
  const old = prev?.heap[id];
  switch (obj.kind) {
    case "sequence":
    case "set": {
      const before = old && (old.kind === "sequence" || old.kind === "set") ? old.items : null;
      const state = (ref: Ref, i: number): "" | "new" | "changed" => {
        if (!before) return "";
        if (obj.kind === "set") return before.includes(ref) ? "" : "new";
        if (i >= before.length) return "new";
        return before[i] !== ref ? "changed" : "";
      };
      return (
        <div className={`cells${obj.kind === "set" ? " set" : ""}`}>
          {obj.items.length === 0 && <span className="empty">empty</span>}
          {obj.items.map((ref, i) => {
            const st = state(ref, i);
            const anim = st && forward ? ` anim` : "";
            return (
              <div className={`cell${st ? ` cell-${st}` : ""}${anim}`} key={anim ? `${i}-${stepIndex}` : i}>
                <Value refId={ref} from={`${id}[${i}]`} />
                {obj.kind === "sequence" && <span className="idx">{i}</span>}
              </div>
            );
          })}
          {obj.more > 0 && <div className="cell more">+{obj.more}</div>}
        </div>
      );
    }
    case "dict": {
      const before = old && old.kind === "dict" ? new Map(old.entries) : null;
      return (
        <div className="dict">
          {obj.entries.length === 0 && <span className="empty">empty</span>}
          {obj.entries.map(([k, v], i) => {
            const st = !before ? "" : !before.has(k) ? "new" : before.get(k) !== v ? "changed" : "";
            const anim = st && forward ? " anim" : "";
            return (
              <div className={`dict-row${st ? ` row-${st}` : ""}${anim}`} key={anim ? `${k}-${stepIndex}` : k}>
                <Value refId={k} from={`${id}{k${i}}`} />
                <span className="colon">:</span>
                <Value refId={v} from={`${id}{v${i}}`} />
              </div>
            );
          })}
          {obj.more > 0 && <div className="more">+{obj.more} more</div>}
        </div>
      );
    }
    case "function":
      return (
        <>
          <div className="sig">
            {obj.name}
            {obj.params}
          </div>
          {Object.keys(obj.defaults).length > 0 && <div className="sub">defaults</div>}
          <Rows owner={`${id}.d`} entries={Object.entries(obj.defaults)} />
          {Object.keys(obj.closure).length > 0 && <div className="sub">closure</div>}
          <Rows owner={`${id}.c`} entries={Object.entries(obj.closure)} />
        </>
      );
    case "method":
      return (
        <>
          <div className="sig">{obj.name}</div>
          <Rows owner={id} entries={[["self", obj.self]]} />
        </>
      );
    case "generator":
      return (
        <>
          <div className="sig">
            {obj.name}{" "}
            <span className={`badge ${obj.state}`}>
              {obj.state.replace("GEN_", "").toLowerCase()}
              {obj.line ? ` at line ${obj.line}` : ""}
            </span>
          </div>
          <Rows owner={id} entries={Object.entries(obj.locals)} />
        </>
      );
    case "class":
      return <ClassBody id={id} obj={obj} />;
    case "instance":
      return <InstanceBody id={id} obj={obj} />;
    case "module":
      return <div className="sig">{obj.name}</div>;
    case "primitive":
      return <div className={`prim big t-${obj.type}`}>{obj.repr}</div>;
    default:
      return <div className="repr">{obj.repr}</div>;
  }
}

const CELLS = new Set(["sequence", "set", "dict"]);
const MUTABLE = new Set(["sequence", "set", "dict", "instance", "class", "function", "generator"]);

function typeLabel(obj: HeapObject): string {
  if (obj.kind === "instance") return `${obj.type} object`;
  // The signature in the card already says "class Name".
  if (obj.kind === "class") return "";
  return obj.type;
}

function HeapCard({ id, changed }: { id: Ref; changed: boolean }) {
  const { step, hovered, setHovered } = useView();
  const obj = step.heap[id];
  const mutable = MUTABLE.has(obj.kind) && obj.type !== "tuple" && obj.type !== "frozenset";
  return (
    <div
      className={`card k-${obj.kind} t-${obj.type}${mutable ? "" : " immutable"}${hovered === id ? " hl" : ""}${changed ? " card-changed" : ""}`}
      data-obj={id}
      data-flip={`o:${id}`}
      onMouseEnter={() => setHovered(id)}
      onMouseLeave={() => setHovered(null)}
    >
      <div className="card-head">
        <span className="type">{typeLabel(obj)}</span>
        {!mutable && <span className="lock" title="This object cannot change">immutable</span>}
        {obj.kind === "class" && (obj.abstract?.length ?? 0) > 0 && (
          <span className="tag abstract" title={`No objects: ${obj.abstract!.join(", ")} has no body yet`}>
            abstract class
          </span>
        )}
      </div>
      <Changed on={changed && !CELLS.has(obj.kind)} className="card-body">
        <ObjectBody id={id} obj={obj} />
      </Changed>
    </div>
  );
}

function FrameBox({ frame, isTop, changed }: { frame: Frame; isTop: boolean; changed: Set<string> }) {
  const { step, prev } = useView();
  // A return right after an exception in the same frame: the frame closes because of
  // the error. There is no real return value to show.
  const unwinding =
    isTop && step.event === "return" && prev?.event === "exception" && prev.frames[prev.frames.length - 1]?.id === frame.id;
  const raising = isTop && step.event === "exception";
  const names = Object.entries(frame.locals);
  return (
    <div
      className={`frame${isTop ? " current" : ""}${frame.classBody ? " class-body" : ""}${raising || unwinding ? " in-error" : ""}`}
      data-frame={frame.id}
      data-flip={`f:${frame.id}`}
    >
      <div className="frame-head">
        {frame.classBody ? (
          <span title="The class body runs once. Its names become the attributes of the class.">
            <span className="kw">class</span> {frame.name} <span className="tag from">body</span>
          </span>
        ) : (
          <span>{frame.name === "<module>" ? "Global frame" : frame.name}</span>
        )}
        {frame.line > 0 && <span className="frame-line">line {frame.line}</span>}
      </div>
      {names.length === 0 && <div className="empty">no names yet</div>}
      {names.map(([name, ref]) => (
        <Changed key={name} on={changed.has(`${frame.id}:${name}`)} className="kv-row" slot={`${frame.id}:${name}`} refId={ref}>
          <span className="kv-key">{name}</span>
          <Value refId={ref} from={`${frame.id}:${name}`} />
        </Changed>
      ))}
      {isTop && step.event === "return" && step.return && frame.name !== "<module>" && !frame.classBody && !unwinding && (
        <div className="kv-row return-row" data-slot={`${frame.id}:return`} data-ref={step.return}>
          <span className="kv-key">return</span>
          <Value refId={step.return} from={`${frame.id}:return`} />
        </div>
      )}
      {isTop && step.event === "exception" && step.exception && (
        <div className="raised">
          {step.exception.type}: {step.exception.message}
        </div>
      )}
      {unwinding && <div className="raised">not caught here: the error goes to the caller</div>}
    </div>
  );
}

// ------------------------------------------------------------------ camera

const MIN_SCALE = 0.6;
const MAX_SCALE = 1.3;
const PAD_X = 28;
const PAD_Y = 14;

interface Camera {
  s: number;
  x: number;
  y: number;
}

/** Fit the picture into the stage. Returns true when the scale changed. */
function fitCamera(
  stage: HTMLElement,
  camera: HTMLElement,
  over: { top: RefObject<HTMLElement>; bottom: RefObject<HTMLElement> },
  cam: Camera,
): boolean {
  const W = stage.clientWidth;
  const H = stage.clientHeight;
  const topH = over.top.current?.offsetHeight ?? 0;
  const botH = over.bottom.current?.offsetHeight ?? 0;
  const w = camera.offsetWidth;
  const h = camera.offsetHeight;
  if (!W || !H || !w || !h) return false;
  const areaH = H - topH - botH;
  const ideal = Math.max(MIN_SCALE, Math.min(MAX_SCALE, (W - 2 * PAD_X) / w, (areaH - 2 * PAD_Y) / h));
  let s = cam.s;
  // Change the scale when the picture does not fit, or when it could be 18% larger.
  if (!s || ideal < s - 0.001 || ideal > s * 1.18) s = Math.max(MIN_SCALE, Math.floor(ideal * 20) / 20);
  const x = Math.max(PAD_X, (W - w * s) / 2);
  // A little above the middle: the eye reads from the top.
  const y = topH + Math.max(PAD_Y, (areaH - h * s) * 0.42);
  const changed = s !== cam.s;
  if (changed || Math.abs(x - cam.x) > 0.5 || Math.abs(y - cam.y) > 0.5) {
    Object.assign(cam, { s, x, y });
    camera.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
  }
  stage.classList.toggle("scrolls", w * s > W - PAD_X || h * s > areaH);
  return changed;
}

export function MemoryView(props: {
  step: Step;
  prev: Step | undefined;
  stepIndex: number;
  inline: boolean;
  hovered: Ref | null;
  setHovered: (ref: Ref | null) => void;
  /** The program source, for the motion rules that look at the line that ran. */
  code?: string;
  /** On the stage, above the picture (the counters). */
  top?: ReactNode;
  /** On the stage, below the picture (the caption). */
  bottom?: ReactNode;
}) {
  const { step, prev, stepIndex, inline } = props;
  const stageRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const cam = useRef<Camera>({ s: 0, x: 0, y: 0 });
  const rows = useMemo(() => layoutHeap(step, inline), [step, inline]);
  const changedObjs = useMemo(() => changedObjects(prev, step), [prev, step]);
  const changedNames = useMemo(() => changedBindings(prev, step), [prev, step]);

  // Animate only a single step forward. A jump (slider, Home, End, back) shows the
  // new state with a short fade.
  const shownIndex = useRef(-1);
  const shownStep = useRef<Step | null>(null);
  const forward = stepIndex === shownIndex.current + 1 && prev !== undefined && shownStep.current === prev;
  // While React renders this step, the DOM still shows the old one: record it now.
  const snapshot = useRef<{ step: Step; snap: Snapshot | null } | null>(null);
  if (shownStep.current !== step && snapshot.current?.step !== step) {
    snapshot.current = { step, snap: forward && !prefersReducedMotion() ? takeSnapshot(containerRef.current) : null };
  }
  useLayoutEffect(() => {
    const snap = snapshot.current?.step === step ? snapshot.current.snap : null;
    const el = containerRef.current;
    const stage = stageRef.current;
    if (!el || !stage) return;
    const first = cam.current.s === 0;
    const rescaled = fitCamera(stage, el, { top: topRef, bottom: bottomRef }, cam.current);
    if (shownStep.current !== step) {
      const calm = prefersReducedMotion();
      if (snap && prev && !rescaled) playEffects(el, snap, prev, step, props.code ?? "");
      else {
        clearEffects(el);
        // A new scale or a jump: one soft cut, not a lot of small moves.
        if (!first && !calm) el.animate([{ opacity: rescaled ? 0.2 : 0.5 }, { opacity: 1 }], { duration: rescaled ? 420 : 240, easing: "ease-out" });
      }
    }
    shownIndex.current = stepIndex;
    shownStep.current = step;
  }, [step, stepIndex, prev, inline]);

  // Fit again when the stage or the overlays change size.
  useEffect(() => {
    const stage = stageRef.current;
    const el = containerRef.current;
    if (!stage || !el) return;
    const ro = new ResizeObserver(() => fitCamera(stage, el, { top: topRef, bottom: bottomRef }, cam.current));
    ro.observe(stage);
    if (topRef.current) ro.observe(topRef.current);
    if (bottomRef.current) ro.observe(bottomRef.current);
    return () => ro.disconnect();
  }, []);

  return (
    <Ctx.Provider value={{ ...props, stepIndex, forward }}>
      <div className="stage-wrap">
        <div className="stage" ref={stageRef}>
          <div className="camera" ref={containerRef}>
            <section className="frames-col" aria-label="Call stack">
              <h3 data-flip="h:frames">Frames</h3>
              {step.frames.map((frame, i) => (
                <FrameBox key={frame.id} frame={frame} isTop={i === step.frames.length - 1} changed={changedNames} />
              ))}
            </section>
            <section className="heap-col" aria-label="Objects">
              <h3 data-flip="h:objects">Objects</h3>
              {rows.length === 0 && <div className="empty">No objects yet.</div>}
              {rows.map((row) => (
                <div className="heap-row" key={row[0]}>
                  {row.map((ref) => (
                    <HeapCard key={ref} id={ref} changed={changedObjs.has(ref)} />
                  ))}
                </div>
              ))}
              {step.elided && <div className="note">More than 400 objects: some are hidden (shown as …).</div>}
            </section>
            <Arrows container={containerRef} hovered={props.hovered} />
          </div>
        </div>
        <div className="stage-top" ref={topRef}>
          {props.top}
        </div>
        <div className="stage-bottom" ref={bottomRef}>
          {props.bottom}
        </div>
      </div>
    </Ctx.Provider>
  );
}
