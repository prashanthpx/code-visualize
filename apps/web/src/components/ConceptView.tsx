// The Concept view: what object-oriented code is trying to achieve.
//   - Classes are blueprint tiles in a family tree: a parent above its children,
//     joined by "is a" edges.
//   - Objects stand on the floor, joined to their blueprint by a dashed "built from" edge.
//     Name tags (`rex`, `self`) hang on top of them.
//   - A method call sends a message token: it flies to the object, then climbs the tree
//     until it finds the class that has the method. While the method runs, a small dot
//     loops along that path ("this is happening now").
// The data comes from trace/concept.ts. The look and the motion follow the Memory view:
// the same stage, camera and FLIP engine.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { beatAt, isLive, sceneAt, type Beat, type ClassTile, type ObjectTile } from "../trace/concept";
import type { Ref, Step } from "../trace/types";
import { fitCamera, type Camera } from "./camera";
import { clearEffects, flipFrom, ghost, layer, localBox, mark, scaleOf, takeSnapshot, type Box, type Snapshot } from "./fx";
import { EASE_OUT, prefersReducedMotion } from "./motion";

// ------------------------------------------------------------------ icons

function BlueprintIcon() {
  return (
    <svg className="c-icon" viewBox="0 0 20 20" aria-hidden="true">
      <rect x="2.5" y="3" width="15" height="14" rx="2" />
      <path d="M2.5 8h15M8 3v14M12.5 8v9" />
    </svg>
  );
}

function CubeIcon() {
  return (
    <svg className="c-icon" viewBox="0 0 20 20" aria-hidden="true">
      <path d="M10 2.5 17 6.3v7.4L10 17.5 3 13.7V6.3z" />
      <path d="M3 6.3 10 10l7-3.7M10 10v7.5" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg className="c-lock" viewBox="0 0 16 16" aria-hidden="true">
      <rect x="3" y="7" width="10" height="7" rx="1.5" />
      <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
    </svg>
  );
}

// ------------------------------------------------------------------ highlight state

interface Spot {
  classes: Set<Ref>;
  path: Ref[];
  object: Ref | null;
  /** The class and method that answer the message. */
  found: { cls: Ref; method: string } | null;
  /** Classes that were searched and did not have the method. */
  searched: Set<Ref>;
  refused: Ref | null;
  stamping: Ref | null;
}

function spotFor(beat: Beat | null, step: Step): Spot {
  const s: Spot = { classes: new Set(), path: [], object: null, found: null, searched: new Set(), refused: null, stamping: null };
  if (!beat) return s;
  const live = isLive(beat, step);
  if (beat.kind === "class" && beat.ref) s.classes.add(beat.ref);
  if (beat.kind === "object" && beat.ref) {
    s.object = beat.ref;
    if (beat.cls && live) s.stamping = beat.cls;
  }
  if (beat.kind === "call" && live && beat.ref) {
    s.object = beat.ref;
    s.path = beat.path ?? [];
    const owner = s.path[s.path.length - 1];
    if (owner && beat.method) s.found = { cls: owner, method: beat.method };
    s.path.slice(0, -1).forEach((r) => s.searched.add(r));
  }
  if (beat.kind === "refused" && beat.ref) s.refused = beat.ref;
  return s;
}

// ------------------------------------------------------------------ tiles

function ClassTileView({ tile, spot }: { tile: ClassTile; spot: Spot }) {
  const abstract = tile.abstract.length > 0;
  const onPath = spot.path.includes(tile.ref);
  const cls = [
    "c-class",
    `fam-${tile.family % 6}`,
    abstract ? "abstract" : "",
    spot.classes.has(tile.ref) ? "spot" : "",
    onPath ? "on-path" : "",
    spot.searched.has(tile.ref) ? "searched" : "",
    spot.refused === tile.ref ? "refused" : "",
    spot.stamping === tile.ref ? "stamping" : "",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <div
      className={cls}
      style={{ gridRow: tile.row + 1, gridColumn: `${tile.col + 1} / span ${tile.span}` }}
      data-flip={`c:${tile.ref}`}
      data-cnode={`c:${tile.ref}`}
    >
      <div className="c-class-head">
        <BlueprintIcon />
        <div className="c-title">
          <span className="c-name">{tile.name}</span>
          <span className="c-kind">{abstract ? "abstract blueprint · contract" : tile.bases.length ? `blueprint · child of ${tile.bases.join(", ")}` : "blueprint"}</span>
        </div>
      </div>
      <div className="c-slots">
        {tile.slots.length === 0 && <div className="c-empty">no methods</div>}
        {tile.slots.map((m) => {
          const found = spot.found?.cls === tile.ref && spot.found.method === m.name;
          const looked = spot.searched.has(tile.ref) && spot.found?.method === m.name;
          return (
            <div
              key={m.name}
              className={`c-slot ${m.state}${found ? " found" : ""}${looked ? " looked" : ""}`}
              data-cnode={`m:${tile.ref}.${m.name}`}
              title={
                m.state === "empty"
                  ? "Empty slot: a child class must fill it"
                  : m.state === "inherited"
                    ? `Not written here: it comes from ${m.from}`
                    : m.overrides
                      ? `Replaces the version in ${m.overrides}`
                      : undefined
              }
            >
              <span className="c-mname">{m.name}</span>
              <span className="c-params">{m.params}</span>
              {m.state === "empty" && <span className="c-note">empty slot</span>}
              {m.state === "inherited" && <span className="c-note">↑ {m.from}</span>}
              {m.state === "own" && m.overrides && <span className="c-note over">overrides</span>}
            </div>
          );
        })}
      </div>
      {tile.data.length > 0 && (
        <div className="c-data">
          {tile.data.map((d) => (
            <div key={d.name} className="c-attr shared" title="A class attribute: all objects share it">
              <span>{d.name}</span>
              <span className="c-val">{d.value}</span>
            </div>
          ))}
        </div>
      )}
      {spot.refused === tile.ref && (
        <div className="c-stamp" aria-label="Python cannot build this class">
          can't build
        </div>
      )}
    </div>
  );
}

function ObjectTileView({ obj, spot, changed }: { obj: ObjectTile; spot: Spot; changed: Set<string> }) {
  const pub = obj.attrs.filter((a) => !a.private);
  const priv = obj.attrs.filter((a) => a.private);
  const row = (a: ObjectTile["attrs"][number]) => (
    <div
      key={a.key}
      className={`c-attr${changed.has(`${obj.ref}.${a.key}`) ? " changed" : ""}`}
      data-cnode={a.part ? `a:${obj.ref}.${a.key}` : undefined}
    >
      <span>
        {a.name}
        {a.mangled && <span className="c-note">name-mangled</span>}
      </span>
      <span className="c-val">{a.part ? <span className="c-part">{a.value}</span> : a.value}</span>
    </div>
  );
  return (
    <div className="c-obj-wrap" data-flip={`o:${obj.ref}`}>
      <div className="c-tags">
        {obj.tags.map((t) => (
          <span key={t.name} className={`c-tag${t.self ? " self" : ""}`}>
            {t.name}
          </span>
        ))}
      </div>
      <div className={`c-obj fam-${obj.family % 6}${spot.object === obj.ref ? " active" : ""}`} data-cnode={`o:${obj.ref}`}>
        <div className="c-obj-head">
          <CubeIcon />
          <span className="c-name">{obj.type}</span>
          <span className="c-kind">object</span>
        </div>
        {obj.attrs.length === 0 && <div className="c-empty">no attributes</div>}
        {pub.length > 0 && <div className="c-attrs">{pub.map(row)}</div>}
        {priv.length > 0 && (
          <div className="c-private" title="Names that start with _ are private by convention">
            <div className="c-private-head">
              <LockIcon /> inside
            </div>
            {priv.map(row)}
          </div>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ edges

interface Edge {
  id: string;
  from: string;
  to: string;
  kind: "isa" | "built" | "has";
  on: boolean;
}

interface DrawnEdge extends Edge {
  d: string;
  lx: number;
  ly: number;
  label: string;
  fresh: boolean;
}

function edgePath(e: Edge, a: Box, b: Box, offset: number): { d: string; lx: number; ly: number } {
  if (e.kind === "has") {
    // From the attribute row to the part object: out of the right side.
    const sx = a.x + a.w;
    const sy = a.y + a.h / 2;
    const ex = b.x - 4;
    const ey = b.y + Math.min(24, b.h / 2);
    const dx = Math.max(30, (ex - sx) / 2);
    return { d: `M${sx},${sy} C${sx + dx},${sy} ${ex - dx},${ey} ${ex},${ey}`, lx: (sx + ex) / 2, ly: (sy + ey) / 2 };
  }
  // The side layout: the object is to the right of its class. Go left, into the right side.
  if (e.kind === "built" && a.x > b.x + b.w) {
    const sx = a.x;
    const sy = a.y + Math.min(30, a.h / 2);
    const ex = b.x + b.w + 4;
    const ey = b.y + b.h / 2 + offset;
    const dx = Math.max(30, (sx - ex) / 2);
    return { d: `M${sx},${sy} C${sx - dx},${sy} ${ex + dx},${ey} ${ex},${ey}`, lx: (sx + ex) / 2, ly: (sy + ey) / 2 };
  }
  // isa and built go up: from the top of the child (or object) to the bottom of the parent.
  const sx = a.x + a.w / 2;
  const sy = a.y;
  const ex = b.x + b.w / 2 + offset;
  const ey = b.y + b.h + (e.kind === "isa" ? 10 : 4);
  const dy = Math.max(24, (sy - ey) / 2);
  return { d: `M${sx},${sy} C${sx},${sy - dy} ${ex},${ey + dy} ${ex},${ey}`, lx: (sx + ex) / 2, ly: (sy + ey) / 2 };
}

const LABEL: Record<Edge["kind"], string> = { isa: "is a", built: "built from", has: "has a" };

function ConceptEdges({ container, edges }: { container: RefObject<HTMLElement>; edges: Edge[] }) {
  const [state, setState] = useState<{ drawn: DrawnEdge[]; w: number; h: number }>({ drawn: [], w: 0, h: 0 });
  const edgesRef = useRef(edges);
  edgesRef.current = edges;

  useEffect(() => {
    let raf = 0;
    let last = "";
    const born = new Map<string, number>();
    let first = true;
    const tick = (now: number) => {
      const el = container.current;
      if (el) {
        const box = (key: string) => {
          const n = el.querySelector(`[data-cnode="${CSS.escape(key)}"]`);
          return n ? localBox(n, el) : null;
        };
        // Several objects of one class: spread the ends of their edges a little.
        const groups = new Map<string, string[]>();
        for (const e of edgesRef.current) if (e.kind === "built") groups.set(e.to, [...(groups.get(e.to) ?? []), e.id]);
        const drawn: DrawnEdge[] = [];
        for (const e of edgesRef.current) {
          const a = box(e.from);
          const b = box(e.to);
          if (!a || !b) continue;
          const g = e.kind === "built" ? groups.get(e.to)! : [e.id];
          const offset = (g.indexOf(e.id) - (g.length - 1) / 2) * 16;
          if (!born.has(e.id)) born.set(e.id, first ? -1e9 : now);
          const p = edgePath(e, a, b, offset);
          drawn.push({ ...e, ...p, label: LABEL[e.kind], fresh: now - born.get(e.id)! < 900 });
        }
        first = false;
        const key = `${el.offsetWidth}x${el.offsetHeight}|` + drawn.map((d) => d.id + d.d + d.on + d.fresh).join("|");
        if (key !== last) {
          last = key;
          setState({ drawn, w: el.offsetWidth, h: el.offsetHeight });
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [container]);

  return (
    <svg className="c-edges" width={state.w} height={state.h} aria-hidden="true">
      <defs>
        <marker id="c-isa" viewBox="0 0 12 12" refX="10" refY="6" markerWidth="11" markerHeight="11" orient="auto-start-reverse">
          <path d="M1,1 L11,6 L1,11 z" className="c-isa-head" />
        </marker>
        <marker id="c-isa-on" viewBox="0 0 12 12" refX="10" refY="6" markerWidth="11" markerHeight="11" orient="auto-start-reverse">
          <path d="M1,1 L11,6 L1,11 z" className="c-isa-head on" />
        </marker>
        <marker id="c-dot" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6">
          <circle cx="5" cy="5" r="4" className="c-dot-head" />
        </marker>
      </defs>
      {state.drawn.map((e) => (
        <path
          key={e.id}
          d={e.d}
          pathLength={e.kind === "isa" ? 1 : undefined}
          className={`c-edge ${e.kind}${e.on ? " on" : ""}${e.fresh ? " fresh" : ""}`}
          markerEnd={e.kind === "isa" ? `url(#${e.on ? "c-isa-on" : "c-isa"})` : "url(#c-dot)"}
        />
      ))}
      {state.drawn
        .filter((e) => e.kind !== "built" || e.on)
        .map((e) => {
          const w = e.label.length * 6.6 + 14;
          return (
            <g key={`l${e.id}`} className={`c-edge-label${e.on ? " on" : ""}`} transform={`translate(${e.lx - w / 2}, ${e.ly - 10})`}>
              <rect width={w} height={20} rx={10} />
              <text x={w / 2} y={14}>
                {e.label}
              </text>
            </g>
          );
        })}
    </svg>
  );
}

// ------------------------------------------------------------------ motion

/** The points of a message: from the code, into the object, up the search path, to the method. */
function messagePoints(camera: HTMLElement, beat: Beat): { x: number; y: number }[] | null {
  const q = (key: string) => {
    const n = camera.querySelector(`[data-cnode="${CSS.escape(key)}"]`);
    return n ? localBox(n, camera) : null;
  };
  const obj = beat.ref ? q(`o:${beat.ref}`) : null;
  const path = beat.path ?? [];
  if (!obj || !path.length) return null;
  const pts = [
    { x: obj.x + obj.w / 2 + 30, y: obj.y - 70 },
    { x: obj.x + obj.w / 2, y: obj.y + 12 },
  ];
  for (const ref of path) {
    const c = q(`c:${ref}`);
    if (c) pts.push({ x: c.x + c.w / 2, y: c.y + c.h - 8 });
  }
  const owner = path[path.length - 1];
  const slot = q(`m:${owner}.${beat.method}`);
  if (slot) pts.push({ x: slot.x + slot.w / 2, y: slot.y + slot.h / 2 });
  return pts;
}

function keyframesAlong(pts: { x: number; y: number }[], w: number, h: number, extra: (t: number) => Keyframe = () => ({})) {
  const lens = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i].x, p.y - pts[i].y));
  const total = lens.reduce((a, b) => a + b, 0) || 1;
  let acc = 0;
  return pts.map((p, i) => {
    if (i > 0) acc += lens[i - 1];
    const t = acc / total;
    return { transform: `translate(${p.x - w / 2}px, ${p.y - h / 2}px)`, offset: t, ...extra(t) };
  });
}

/** The message token: it flies along the path, then the found method glows. Returns its duration. */
function flyMessage(fx: HTMLElement, pts: { x: number; y: number }[], text: string): number {
  const el = document.createElement("div");
  el.className = "c-msg";
  el.textContent = text;
  fx.appendChild(el);
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  const ms = Math.min(2200, 520 + 380 * (pts.length - 2));
  const frames = keyframesAlong(pts, w, h, (t) => ({ opacity: t === 0 ? 0 : t === 1 ? 0.2 : 1 }));
  const anim = el.animate(frames, { duration: ms, easing: "cubic-bezier(0.45, 0, 0.25, 1)" });
  anim.onfinish = () => el.remove();
  return ms;
}

const LOOP_MS = 2600;

/** The dot that loops along the message path while the method runs. */
function loopDot(loops: HTMLElement, pts: { x: number; y: number }[], t0: number, delay: number) {
  const el = document.createElement("div");
  el.className = "c-loop-dot";
  loops.appendChild(el);
  const since = performance.now() - t0;
  // Wait for the message token to land first (fill: backwards hides the dot until then).
  const wait = Math.max(delay, -since);
  const anim = el.animate(keyframesAlong(pts.slice(1), 10, 10), { duration: LOOP_MS, iterations: Infinity, easing: "linear", delay: wait, fill: "backwards" });
  // Keep the phase when the dot is made again at the next step (the layout can move).
  if (wait === 0) anim.currentTime = since % LOOP_MS;
}

function loopLayer(camera: HTMLElement): HTMLElement {
  let el = camera.querySelector<HTMLElement>(":scope > .fx-loop");
  if (!el) {
    el = document.createElement("div");
    el.className = "fx-loop";
    el.setAttribute("aria-hidden", "true");
    camera.appendChild(el);
  }
  return el;
}

function playConcept(camera: HTMLElement, snap: Snapshot, beat: Beat | null, startsHere: boolean): number {
  const fx = layer(camera);
  clearEffects(camera);
  const now = flipFrom(camera, snap);
  const sr = camera.parentElement!.getBoundingClientRect();
  const cr = camera.getBoundingClientRect();
  const s = scaleOf(camera);
  const toLocal = (b: Box): Box => ({ x: (b.x - (cr.left - sr.left)) / s, y: (b.y - (cr.top - sr.top)) / s, w: b.w / s, h: b.h / s });

  if (snap.complete && snap.items.size) {
    for (const [key, el] of now) {
      if (snap.items.has(key)) continue;
      if (key.startsWith("c:")) mark(el, "c-rise", 900);
      if (key.startsWith("o:")) {
        // Stamped out of its blueprint: the object grows out of its class tile.
        const clsRef = beat?.kind === "object" && `o:${beat.ref}` === key ? beat.cls : undefined;
        const from = clsRef ? camera.querySelector(`[data-flip="c:${CSS.escape(clsRef)}"]`) : null;
        if (from) {
          const a = localBox(from, camera);
          const b = localBox(el, camera);
          const dx = a.x + a.w / 2 - (b.x + b.w / 2);
          const dy = a.y + a.h / 2 - (b.y + b.h / 2);
          el.animate(
            [
              { transform: `translate(${dx}px, ${dy}px) scale(0.3)`, opacity: 0 },
              { transform: `translate(${dx * 0.15}px, ${dy * 0.15 - 18}px) scale(1.05)`, opacity: 1, offset: 0.7 },
              { transform: "none", opacity: 1 },
            ],
            { duration: 900, easing: EASE_OUT, id: "flip" },
          );
          mark(from, "c-press", 600);
        }
        mark(el, "c-landed", 1500);
      }
    }
    // Objects that went away (no name points to them any more) fade where they were.
    for (const [key, item] of snap.items) if (key.startsWith("o:") && !now.has(key)) ghost(fx, toLocal(item), item.html, false);
  }

  if (!beat || !startsHere) return 0;
  if (beat.kind === "refused" && beat.ref) {
    const tile = camera.querySelector(`[data-flip="c:${CSS.escape(beat.ref)}"]`);
    if (tile) mark(tile, "c-refused-anim", 900);
  }
  if (beat.kind === "call") {
    const pts = messagePoints(camera, beat);
    if (pts) return flyMessage(fx, pts, `${beat.method}()`);
  }
  return 0;
}

// ------------------------------------------------------------------ the view

export function ConceptView(props: {
  index: number;
  step: Step;
  prev: Step | undefined;
  beats: Beat[];
  order: Map<Ref, number>;
  /** A tall family tree (3 levels or more): the objects stand to the right of it, not under it. */
  side?: boolean;
  top?: ReactNode;
  bottom?: ReactNode;
}) {
  const { index, step, prev, beats, order } = props;
  const stageRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const cam = useRef<Camera>({ s: 0, x: 0, y: 0 });
  const scene = useMemo(() => sceneAt(step, order), [step, order]);
  const beat = beatAt(beats, index);
  const spot = spotFor(beat, step);
  const side = !!props.side;

  // Attributes that are new or changed in this step.
  const changed = useMemo(() => {
    const out = new Set<string>();
    if (!prev) return out;
    for (const [ref, obj] of Object.entries(step.heap)) {
      if (obj?.kind !== "instance") continue;
      const old = prev.heap[ref];
      if (old?.kind !== "instance") continue;
      for (const [k, v] of Object.entries(obj.attrs)) if (old.attrs[k] !== v) out.add(`${ref}.${k}`);
    }
    return out;
  }, [prev, step]);

  const edges = useMemo(() => {
    const out: Edge[] = [];
    const pathPairs = new Set<string>();
    for (let i = 0; i + 1 < spot.path.length; i++) pathPairs.add(`${spot.path[i]}>${spot.path[i + 1]}`);
    for (const t of scene.classes)
      for (const p of t.parents)
        out.push({ id: `isa:${t.ref}>${p}`, from: `c:${t.ref}`, to: `c:${p}`, kind: "isa", on: pathPairs.has(`${t.ref}>${p}`) || spot.classes.has(t.ref) });
    const shown = new Set(scene.objects.map((o) => o.ref));
    for (const o of scene.objects) {
      if (o.cls) out.push({ id: `blt:${o.ref}`, from: `o:${o.ref}`, to: `c:${o.cls}`, kind: "built", on: spot.object === o.ref });
      for (const a of o.attrs) if (a.part && shown.has(a.part)) out.push({ id: `has:${o.ref}.${a.key}`, from: `a:${o.ref}.${a.key}`, to: `o:${a.part}`, kind: "has", on: false });
    }
    return out;
  }, [scene, spot.path.join(), spot.object, [...spot.classes].join()]);

  // The same rules as the Memory view: motion only on one step forward.
  const shownIndex = useRef(-1);
  const shownStep = useRef<Step | null>(null);
  const forward = index === shownIndex.current + 1 && prev !== undefined && shownStep.current === prev;
  const snapshot = useRef<{ step: Step; snap: Snapshot | null } | null>(null);
  if (shownStep.current !== step && snapshot.current?.step !== step) {
    snapshot.current = { step, snap: forward && !prefersReducedMotion() ? takeSnapshot(containerRef.current) : null };
  }
  const loop = useRef<{ beatStep: number; t0: number } | null>(null);

  useLayoutEffect(() => {
    const snap = snapshot.current?.step === step ? snapshot.current.snap : null;
    const el = containerRef.current;
    const stage = stageRef.current;
    if (!el || !stage) return;
    const first = cam.current.s === 0;
    const rescaled = fitCamera(stage, el, { top: topRef, bottom: bottomRef }, cam.current);
    const calm = prefersReducedMotion();
    let flight = 0;
    if (shownStep.current !== step) {
      if (snap && !rescaled) flight = playConcept(el, snap, beat, beat?.step === index);
      else {
        clearEffects(el);
        if (!first && !calm) el.animate([{ opacity: rescaled ? 0.2 : 0.5 }, { opacity: 1 }], { duration: rescaled ? 420 : 240, easing: "ease-out" });
      }
    }
    // The looping dot, while a method runs.
    const loops = loopLayer(el);
    loops.replaceChildren();
    if (!calm && beat?.kind === "call" && isLive(beat, step)) {
      if (loop.current?.beatStep !== beat.step) loop.current = { beatStep: beat.step, t0: performance.now() + flight };
      const pts = messagePoints(el, beat);
      if (pts) loopDot(loops, pts, loop.current.t0, flight);
    } else loop.current = null;
    shownIndex.current = index;
    shownStep.current = step;
  }, [step, index, prev]);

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
    <div className="stage-wrap concept">
      <div className="stage" ref={stageRef}>
        <div className={`camera c-camera${side ? " side" : ""}`} ref={containerRef} aria-label="Concept view: classes and objects">
          {scene.classes.length === 0 ? (
            <div className="c-placeholder">
              <BlueprintIcon />
              No classes yet. A blueprint appears here when Python runs a <code>class</code> statement.
            </div>
          ) : (
            <>
              <div className="c-zone">
              <div className="c-zone-label">Blueprints · classes</div>
              <div className="c-tree" style={{ gridTemplateColumns: `repeat(${scene.columns}, var(--c-slot))` }}>
                {scene.classes.map((t) => (
                  <ClassTileView key={t.ref} tile={t} spot={spot} />
                ))}
              </div>
              </div>
              <div className="c-zone">
              <div className="c-zone-label floor">Objects · built from the blueprints</div>
              <div className="c-floor" style={side ? { gridTemplateColumns: `repeat(${scene.objects.length > 4 ? 2 : 1}, auto)` } : undefined}>
                {scene.objects.length === 0 && <div className="c-empty">No objects yet.</div>}
                {scene.objects.map((o) => (
                  <ObjectTileView key={o.ref} obj={o} spot={spot} changed={changed} />
                ))}
                {scene.hiddenObjects > 0 && <div className="c-more">+{scene.hiddenObjects} more objects</div>}
              </div>
              </div>
            </>
          )}
          <ConceptEdges container={containerRef} edges={edges} />
        </div>
      </div>
      <div className="stage-top" ref={topRef}>
        {props.top}
      </div>
      <div className="stage-bottom" ref={bottomRef}>
        {props.bottom}
      </div>
    </div>
  );
}
