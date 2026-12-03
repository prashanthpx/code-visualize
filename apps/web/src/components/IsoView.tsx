// The 3D (isometric) Concept view. The same scene as the flat Concept view, built as
// blocks on an isometric floor (the look of designed-to-scale):
//   - A class is a block. Its front face has a header (the name, "is a Parent") and one
//     drawer for each method that the class itself writes. An abstract method is an
//     empty, dashed drawer.
//   - A child class stands ON TOP of its parent: "a child is built on its parent". The
//     inherited methods are the floors under it, so they are not repeated.
//   - Objects are small blocks on the floor in front, with name tags above them.
//   - A method call: a message token drops into the object, then goes to its class and
//     down the stack, floor by floor, until it finds the drawer with the method.
// Pure layout from trace/concept.ts; SVG drawing; motion with CSS and WAAPI.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { beatAt, isLive, sceneAt, type Beat, type ClassTile, type ObjectTile, type Scene } from "../trace/concept";
import type { Ref, Step } from "../trace/types";
import { prefersReducedMotion } from "./motion";

// ------------------------------------------------------------------ geometry

// A dimetric view: the long axis (X, where the text runs) is flatter than true isometric,
// so the text on the blocks is easier to read and a wide tree takes less height.
const AX = Math.cos((20 * Math.PI) / 180);
const AY = Math.sin((20 * Math.PI) / 180);
const BX = Math.cos((40 * Math.PI) / 180);
const BY = Math.sin((40 * Math.PI) / 180);
const DET = AX * BY + BX * AY;
interface P {
  x: number;
  y: number;
}
/** World (X right-down, Y left-down, Z up) to screen. */
const proj = (X: number, Y: number, Z = 0): P => ({ x: X * AX - Y * BX, y: X * AY + Y * BY - Z });
/** Screen to world, on the floor. */
const unproj = (x: number, y: number) => ({ X: (x * BY + BX * y) / DET, Y: (AX * y - AY * x) / DET });

const CW = 268; // one leaf column of the family tree, along X
const GAP = 34; // between two sibling blocks
const D = 100; // the depth of a class block, along Y
const INSET = 12; // a child block is smaller than its parent by this, on each side
const HEAD = 40;
const ROW = 27;
const PAD = 10;
const OW = 180;
const OD = 84;
const OTOP = 10;
const OROW = 25;
const OBJ_DX = 270; // screen distance between two objects in a row
const PER_ROW = 4;
const CH = 8.2; // the width of one character of 13.5px mono text

interface Box3 {
  X0: number;
  X1: number;
  Y0: number;
  Y1: number;
  z0: number;
  z1: number;
}

interface Row {
  key: string;
  kind: "own" | "empty" | "data" | "attr";
  name: string;
  params?: string;
  note?: string;
  value?: string;
  part?: Ref;
}

interface IClass {
  key: string;
  /** One color for each class; its objects take the same color. */
  hue: number;
  tile: ClassTile;
  box: Box3;
  level: number;
  rows: Row[];
}

interface IObject {
  key: string;
  hue: number;
  obj: ObjectTile;
  box: Box3;
  pub: Row[];
  priv: Row[];
}

interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

interface Layout {
  classes: IClass[];
  objects: IObject[];
  /** The back-to-front order of the class blocks. */
  order: IClass[];
  plinth: Box3 | null;
  bbox: Rect;
  more: P | null;
  hidden: number;
}

const corners = (b: Box3): P[] => {
  const out: P[] = [];
  for (const X of [b.X0, b.X1]) for (const Y of [b.Y0, b.Y1]) for (const Z of [b.z0, b.z1]) out.push(proj(X, Y, Z));
  return out;
};

function grow(r: Rect, pts: P[], dy0 = 0): Rect {
  for (const p of pts) {
    r.x0 = Math.min(r.x0, p.x);
    r.x1 = Math.max(r.x1, p.x);
    r.y0 = Math.min(r.y0, p.y - dy0);
    r.y1 = Math.max(r.y1, p.y);
  }
  return r;
}

const emptyRect = (): Rect => ({ x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });

function classRows(t: ClassTile): Row[] {
  const rows: Row[] = [];
  for (const m of t.slots) {
    if (m.state === "inherited") continue;
    rows.push({ key: m.name, kind: m.state === "empty" ? "empty" : "own", name: m.name, params: m.params, note: m.state === "empty" ? "empty slot" : m.overrides ? "overrides" : undefined });
  }
  for (const d of t.data) rows.push({ key: `=${d.name}`, kind: "data", name: d.name, value: d.value });
  return rows;
}

const attrRow = (a: ObjectTile["attrs"][number]): Row => ({ key: a.key, kind: "attr", name: a.name, value: a.value, part: a.part, note: a.mangled ? "mangled" : undefined });

/** A must be drawn before B when B is in front of it (larger X, larger Y or higher). */
function behind(a: Box3, b: Box3): boolean {
  const e = 0.5;
  return b.X0 >= a.X1 - e || b.Y0 >= a.Y1 - e || b.z0 >= a.z1 - e;
}

function depthOrder(items: IClass[]): IClass[] {
  const left = [...items];
  const out: IClass[] = [];
  while (left.length) {
    // The next block: no other remaining block must be drawn before it.
    let i = left.findIndex((a) => left.every((b) => b === a || !(behind(b.box, a.box) && !behind(a.box, b.box))));
    if (i < 0) i = left.reduce((best, a, j) => (a.box.X0 + a.box.Y0 + a.box.z0 < left[best].box.X0 + left[best].box.Y0 + left[best].box.z0 ? j : best), 0);
    out.push(left.splice(i, 1)[0]);
  }
  return out;
}

export function layoutScene(scene: Scene, order: Map<Ref, number>): Layout {
  const classes: IClass[] = [];
  const byRef = new Map<Ref, IClass>();
  for (const t of scene.classes) {
    const parents = t.parents.map((p) => byRef.get(p)).filter((p): p is IClass => !!p);
    const level = parents.length ? Math.max(...parents.map((p) => p.level)) + 1 : 0;
    const z0 = parents.length ? Math.max(...parents.map((p) => p.box.z1)) : 0;
    const rows = classRows(t);
    const inset = Math.min(INSET * level, 36);
    const box: Box3 = { X0: t.col * CW + inset, X1: (t.col + t.span) * CW - GAP - inset, Y0: inset, Y1: D - inset, z0, z1: z0 + HEAD + rows.length * ROW + PAD };
    const ic: IClass = { key: `c:${t.ref}`, hue: (order.get(t.ref) ?? classes.length) % 6, tile: t, box, level, rows };
    classes.push(ic);
    byRef.set(t.ref, ic);
  }
  const roots = classes.filter((c) => c.level === 0);
  const plinth: Box3 | null = roots.length
    ? { X0: Math.min(...roots.map((r) => r.box.X0)) - 34, X1: Math.max(...roots.map((r) => r.box.X1)) + 34, Y0: -34, Y1: D + 34, z0: -16, z1: 0 }
    : null;
  const tree = emptyRect();
  for (const c of classes) grow(tree, corners(c.box));
  if (plinth) grow(tree, corners(plinth));

  // Objects stand in rows in front of the tree, straight across the screen.
  const objects: IObject[] = [];
  const cx = (tree.x0 + tree.x1) / 2 || 0;
  let top = (Number.isFinite(tree.y1) ? tree.y1 : 0) + 6;
  const half = (OW * AY + OD * BY) / 2;
  let more: P | null = null;
  for (let r = 0; r * PER_ROW < scene.objects.length; r++) {
    const chunk = scene.objects.slice(r * PER_ROW, (r + 1) * PER_ROW);
    const parts = chunk.map((o) => {
      const pub = o.attrs.filter((a) => !a.private).map(attrRow);
      const priv = o.attrs.filter((a) => a.private).map(attrRow);
      const h = Math.max(OTOP + Math.max(1, pub.length) * OROW + 8, priv.length ? OTOP + 20 + priv.length * OROW + 8 : 0);
      return { o, pub, priv, h };
    });
    const hmax = Math.max(...parts.map((p) => p.h));
    const ground = top + 30 + half + hmax;
    parts.forEach((p, k) => {
      const sx = cx + (k - (chunk.length - 1) / 2) * OBJ_DX;
      const { X: Xc, Y: Yc } = unproj(sx, ground);
      objects.push({ key: `o:${p.o.ref}`, hue: byRef.get(p.o.cls ?? "")?.hue ?? 0, obj: p.o, pub: p.pub, priv: p.priv, box: { X0: Xc - OW / 2, X1: Xc + OW / 2, Y0: Yc - OD / 2, Y1: Yc + OD / 2, z0: 0, z1: p.h } });
      if (k === chunk.length - 1) more = { x: sx + OBJ_DX * 0.62, y: ground };
    });
    top = ground + half;
  }
  const bbox = { ...tree };
  for (const o of objects) grow(bbox, corners(o.box), 44);
  if (!Number.isFinite(bbox.x0)) Object.assign(bbox, { x0: 0, y0: 0, x1: 1, y1: 1 });
  return { classes, objects, order: depthOrder(classes), plinth, bbox, more: scene.hiddenObjects ? more : null, hidden: scene.hiddenObjects };
}

// ------------------------------------------------------------------ anchor points

const dims = (b: Box3) => ({ w: b.X1 - b.X0, d: b.Y1 - b.Y0, h: b.z1 - b.z0 });
const headerPoint = (c: IClass): P => proj(c.box.X0 + Math.min(118, dims(c.box).w / 2), c.box.Y1, c.box.z1 - HEAD / 2);
const drawerPoint = (c: IClass, i: number): P => proj(c.box.X0 + dims(c.box).w / 2, c.box.Y1, c.box.z1 - (HEAD + i * ROW + ROW / 2 - 1));
const footPoint = (c: IClass): P => proj(c.box.X0 + Math.min(118, dims(c.box).w / 2), c.box.Y1, c.box.z0);
const topPoint = (o: IObject): P => proj((o.box.X0 + o.box.X1) / 2, (o.box.Y0 + o.box.Y1) / 2, o.box.z1);
const attrPoint = (o: IObject, i: number): P => proj(o.box.X1 - 14, o.box.Y1, o.box.z1 - (OTOP + i * OROW + OROW / 2));

/** The path of a message: into the object, to its class, down the stack, to the drawer. */
function messagePath(lay: Layout, beat: Beat): P[] | null {
  const obj = lay.objects.find((o) => o.obj.ref === beat.ref);
  const path = (beat.path ?? []).map((r) => lay.classes.find((c) => c.tile.ref === r)).filter((c): c is IClass => !!c);
  if (!obj || !path.length) return null;
  const t = topPoint(obj);
  const pts = [{ x: t.x + 40, y: t.y - 90 }, t];
  for (const c of path) pts.push(headerPoint(c));
  const owner = path[path.length - 1];
  const i = owner.rows.findIndex((r) => r.name === beat.method && r.kind !== "data");
  if (i >= 0) pts.push(drawerPoint(owner, i));
  return pts;
}

// ------------------------------------------------------------------ highlight state

interface Spot {
  classes: Set<Ref>;
  path: Ref[];
  object: Ref | null;
  found: { cls: Ref; method: string } | null;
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

// ------------------------------------------------------------------ drawing

const pts = (list: P[]) => list.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, Math.max(1, n - 1)) + "…" : s);
const matrix = (a: number, b: number, c: number, d: number, o: P) => `matrix(${a} ${b} ${c} ${d} ${o.x.toFixed(1)} ${o.y.toFixed(1)})`;

/** The three faces of a box, in local coordinates (the origin is the box corner X0, Y0, z0). */
function Faces({ w, d, h, children }: { w: number; d: number; h: number; children?: { top?: ReactNode; left?: ReactNode; right?: ReactNode } }) {
  const lp = (x: number, y: number, z: number) => proj(x, y, z);
  return (
    <>
      <polygon className="i-face i-top" points={pts([lp(0, 0, h), lp(w, 0, h), lp(w, d, h), lp(0, d, h)])} />
      <polygon className="i-face i-left" points={pts([lp(0, d, h), lp(w, d, h), lp(w, d, 0), lp(0, d, 0)])} />
      <polygon className="i-face i-right" points={pts([lp(w, d, h), lp(w, 0, h), lp(w, 0, 0), lp(w, d, 0)])} />
      {children?.top && <g transform={matrix(AX, AY, -BX, BY, lp(0, 0, h))}>{children.top}</g>}
      {children?.left && <g transform={matrix(AX, AY, 0, 1, lp(0, d, h))}>{children.left}</g>}
      {children?.right && <g transform={matrix(BX, -BY, 0, 1, lp(w, d, h))}>{children.right}</g>}
    </>
  );
}

function Drawer({ row, i, w, top, rowH, state }: { row: Row; i: number; w: number; top: number; rowH: number; state: string }) {
  const y = top + i * rowH + 2;
  const h = rowH - 5;
  const note = row.note ?? "";
  const room = Math.floor((w - 28 - (note ? note.length * 6.8 + 10 : 0)) / CH);
  const value = row.value !== undefined ? clip(row.value, Math.max(3, room - row.name.length - 1)) : "";
  return (
    <g className={`i-drawer ${row.kind}${state}`} data-row={row.key}>
      <rect x={10} y={y} width={w - 20} height={h} rx={5} />
      <text x={18} y={y + h / 2 + 4.5} className="i-t">
        <tspan className="b">{clip(row.name, room)}</tspan>
        {row.params && room - row.name.length > 2 && <tspan className="m">{clip(row.params, room - row.name.length)}</tspan>}
      </text>
      {value && (
        <text x={w - 18} y={y + h / 2 + 4.5} className={`i-t v${row.part ? " part" : ""}`} textAnchor="end">
          {value}
        </text>
      )}
      {note && !value && (
        <text x={w - 18} y={y + h / 2 + 4} className={`i-note${row.kind === "empty" ? " empty" : ""}`} textAnchor="end">
          {note}
        </text>
      )}
    </g>
  );
}

function ClassBlock({ c, spot, fresh, shake }: { c: IClass; spot: Spot; fresh: boolean; shake: boolean }) {
  const { w, d, h } = dims(c.box);
  const t = c.tile;
  const abstract = t.abstract.length > 0;
  const o = proj(c.box.X0, c.box.Y0, c.box.z0);
  const kind = abstract ? "abstract · contract" : t.bases.length ? `is a ${t.bases.join(", ")}` : "class";
  const nameW = t.name.length * 10.3;
  const cls = [
    "i-block i-class",
    `fam-${c.hue}`,
    abstract ? "abstract" : "",
    spot.classes.has(t.ref) ? "spot" : "",
    spot.path.includes(t.ref) ? "on-path" : "",
    spot.searched.has(t.ref) ? "searched" : "",
    spot.refused === t.ref ? "refused" : "",
    spot.stamping === t.ref ? "stamping" : "",
    fresh ? "i-drop" : "",
    shake ? "i-shake" : "",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <g className={cls} style={{ transform: `translate(${o.x}px, ${o.y}px)` }} data-cnode={c.key} data-level={c.level}>
      <g className="i-body">
        {c.level === 0 && <polygon className="i-shadow" points={pts([proj(10, 10, 0), proj(w + 16, 10, 0), proj(w + 16, d + 16, 0), proj(10, d + 16, 0)])} />}
        <Faces
          w={w}
          d={d}
          h={h}
          children={{
            left: (
              <>
                <rect className="i-head" x={0} y={0} width={w} height={HEAD} />
                <text x={14} y={27} className="i-name">
                  {t.name}
                </text>
                {14 + nameW + 10 + kind.length * 6.8 < w && (
                  <text x={14 + nameW + 10} y={26} className="i-kind">
                    {kind}
                  </text>
                )}
                {c.rows.length === 0 && (
                  <text x={14} y={HEAD + 5} className="i-note">
                    no methods of its own
                  </text>
                )}
                {c.rows.map((r, i) => {
                  const found = spot.found?.cls === t.ref && spot.found.method === r.name && r.kind !== "data";
                  return <Drawer key={r.key} row={r} i={i} w={w} top={HEAD} rowH={ROW} state={found ? " found" : ""} />;
                })}
              </>
            ),
          }}
        />
      </g>
    </g>
  );
}

function ObjectBlock({ io, spot, fresh, changed }: { io: IObject; spot: Spot; fresh: boolean; changed: Set<string> }) {
  const { w, d, h } = dims(io.box);
  const o = proj(io.box.X0, io.box.Y0, 0);
  const obj = io.obj;
  const state = (r: Row) => (changed.has(`${obj.ref}.${r.key}`) ? " changed" : "");
  const tagTop = proj(w / 2, d / 2, h);
  const tagW = obj.tags.map((t) => t.name.length * 8.4 + 22);
  const total = tagW.reduce((a, b) => a + b + 6, -6);
  let x = tagTop.x - total / 2;
  return (
    <g className={`i-block i-obj fam-${io.hue}${spot.object === obj.ref ? " active" : ""}${fresh ? " i-drop" : ""}`} style={{ transform: `translate(${o.x}px, ${o.y}px)` }} data-cnode={io.key}>
      <g className="i-body">
        <polygon className="i-shadow" points={pts([proj(8, 8, 0), proj(w + 12, 8, 0), proj(w + 12, d + 12, 0), proj(8, d + 12, 0)])} />
        <Faces
          w={w}
          d={d}
          h={h}
          children={{
            top: (
              <>
                <text x={14} y={d / 2 + 6} className="i-name small">
                  {obj.type}
                </text>
                <text x={14 + obj.type.length * 9.6 + 8} y={d / 2 + 5} className="i-kind">
                  object
                </text>
              </>
            ),
            left: (
              <>
                {io.pub.length === 0 && (
                  <text x={16} y={OTOP + 15} className="i-note">
                    no attributes
                  </text>
                )}
                {io.pub.map((r, i) => (
                  <Drawer key={r.key} row={r} i={i} w={w} top={OTOP} rowH={OROW} state={state(r)} />
                ))}
              </>
            ),
            right: io.priv.length ? (
              <g className="i-private">
                <text x={12} y={OTOP + 12} className="i-note lock">
                  🔒 inside
                </text>
                {io.priv.map((r, i) => (
                  <Drawer key={r.key} row={r} i={i} w={d} top={OTOP + 20} rowH={OROW} state={state(r)} />
                ))}
              </g>
            ) : undefined,
          }}
        />
        {obj.tags.map((t, i) => {
          const tw = tagW[i];
          const el = (
            <g key={t.name} className={`i-tag${t.self ? " self" : ""}`} transform={`translate(${x.toFixed(1)}, ${(tagTop.y - 34).toFixed(1)})`}>
              <rect width={tw} height={22} rx={11} />
              <text x={tw / 2} y={15.5}>
                {t.name}
              </text>
            </g>
          );
          x += tw + 6;
          return el;
        })}
      </g>
    </g>
  );
}

function Pill({ at, text, className }: { at: P; text: string; className?: string }) {
  const w = text.length * 6.6 + 16;
  return (
    <g className={`i-pill ${className ?? ""}`} transform={`translate(${(at.x - w / 2).toFixed(1)}, ${(at.y - 10).toFixed(1)})`}>
      <rect width={w} height={20} rx={10} />
      <text x={w / 2} y={14}>
        {text}
      </text>
    </g>
  );
}

// ------------------------------------------------------------------ motion

const LOOP_MS = 2600;
const SVG = "http://www.w3.org/2000/svg";

function along(points: P[], extra: (t: number) => Keyframe = () => ({})): Keyframe[] {
  const lens = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y));
  const total = lens.reduce((a, b) => a + b, 0) || 1;
  let acc = 0;
  return points.map((p, i) => {
    if (i > 0) acc += lens[i - 1];
    const t = acc / total;
    return { transform: `translate(${p.x}px, ${p.y}px)`, offset: t, ...extra(t) };
  });
}

function flyToken(fx: SVGGElement, points: P[], text: string): number {
  const g = document.createElementNS(SVG, "g");
  g.setAttribute("class", "i-msg");
  const w = text.length * 8 + 22;
  const r = document.createElementNS(SVG, "rect");
  Object.entries({ x: -w / 2, y: -12, width: w, height: 24, rx: 12 }).forEach(([k, v]) => r.setAttribute(k, String(v)));
  const t = document.createElementNS(SVG, "text");
  t.setAttribute("y", "4.5");
  t.textContent = text;
  g.append(r, t);
  fx.appendChild(g);
  const ms = Math.min(2400, 600 + 420 * (points.length - 2));
  const anim = g.animate(along(points, (k) => ({ opacity: k === 0 ? 0 : k === 1 ? 0.15 : 1 })), { duration: ms, easing: "cubic-bezier(0.45, 0, 0.25, 1)", fill: "forwards" });
  anim.onfinish = () => g.remove();
  return ms;
}

function loopDot(fx: SVGGElement, points: P[], t0: number, delay: number) {
  const c = document.createElementNS(SVG, "circle");
  c.setAttribute("class", "i-loop-dot");
  c.setAttribute("r", "5.5");
  fx.appendChild(c);
  const since = performance.now() - t0;
  const wait = Math.max(delay, -since);
  const anim = c.animate(along(points.slice(1)), { duration: LOOP_MS, iterations: Infinity, easing: "linear", delay: wait, fill: "backwards" });
  if (wait === 0) anim.currentTime = since % LOOP_MS;
}

// ------------------------------------------------------------------ the view

const MIN_SCALE = 0.42;
const MAX_SCALE = 1.2;

export function IsoView(props: {
  index: number;
  step: Step;
  prev: Step | undefined;
  beats: Beat[];
  order: Map<Ref, number>;
  /** All the steps of the run: the camera frames the whole story, so it does not move at each step. */
  steps: Step[];
  top?: ReactNode;
  bottom?: ReactNode;
}) {
  const { index, step, prev, beats, order } = props;
  const stageRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const fxRef = useRef<SVGGElement>(null);
  const loopRef = useRef<SVGGElement>(null);
  const [size, setSize] = useState({ W: 0, H: 0, top: 0, bottom: 0 });
  const scene = useMemo(() => sceneAt(step, order), [step, order]);
  const lay = useMemo(() => layoutScene(scene, order), [scene, order]);
  const beat = beatAt(beats, index);
  const spot = spotFor(beat, step);

  // One frame for the whole run: the union of the scenes at each beat and at the end.
  const frame = useMemo(() => {
    const r = emptyRect();
    const at = new Set<number>([props.steps.length - 1, ...beats.slice(0, 80).map((b) => b.step)]);
    for (const i of at) {
      const s = props.steps[i];
      if (!s) continue;
      const b = layoutScene(sceneAt(s, order), order).bbox;
      grow(r, [{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y1 }]);
    }
    return Number.isFinite(r.x0) ? r : lay.bbox;
  }, [props.steps, beats, order]);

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

  // Motion only on one step forward (the same rule as the other views).
  const shownIndex = useRef(-1);
  const shownStep = useRef<Step | null>(null);
  const motion = useRef<{ step: Step | null; fresh: Set<string>; now: boolean }>({ step: null, fresh: new Set(), now: false });
  if (motion.current.step !== step) {
    const forward = index === shownIndex.current + 1 && prev !== undefined && shownStep.current === prev && !prefersReducedMotion();
    const fresh = new Set<string>();
    if (forward && prev) {
      const old = sceneAt(prev, order);
      const had = new Set([...old.classes.map((c) => `c:${c.ref}`), ...old.objects.map((o) => `o:${o.ref}`)]);
      for (const k of [...lay.classes.map((c) => c.key), ...lay.objects.map((o) => o.key)]) if (!had.has(k)) fresh.add(k);
    }
    motion.current = { step, fresh, now: forward && beat?.step === index };
  }
  const { fresh, now } = motion.current;
  const loop = useRef<{ beatStep: number; t0: number } | null>(null);

  useLayoutEffect(() => {
    const fx = fxRef.current;
    const loops = loopRef.current;
    if (!fx || !loops) return;
    let flight = 0;
    if (shownStep.current !== step) {
      fx.getAnimations({ subtree: true }).forEach((a) => a.cancel());
      fx.replaceChildren();
      if (now && beat?.kind === "call") {
        const p = messagePath(lay, beat);
        if (p) flight = flyToken(fx, p, `${beat.method}()`);
      }
    }
    loops.replaceChildren();
    if (!prefersReducedMotion() && beat?.kind === "call" && isLive(beat, step)) {
      if (loop.current?.beatStep !== beat.step) loop.current = { beatStep: beat.step, t0: performance.now() + flight };
      const p = messagePath(lay, beat);
      if (p) loopDot(loops, p, loop.current.t0, flight);
    } else loop.current = null;
    shownIndex.current = index;
    shownStep.current = step;
  }, [step, index, prev, lay]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const measure = () => setSize({ W: stage.clientWidth, H: stage.clientHeight, top: topRef.current?.offsetHeight ?? 0, bottom: bottomRef.current?.offsetHeight ?? 0 });
    const ro = new ResizeObserver(measure);
    ro.observe(stage);
    if (topRef.current) ro.observe(topRef.current);
    if (bottomRef.current) ro.observe(bottomRef.current);
    measure();
    return () => ro.disconnect();
  }, []);

  // The camera.
  const bw = frame.x1 - frame.x0 + 60;
  const bh = frame.y1 - frame.y0 + 40;
  const areaH = Math.max(100, size.H - size.top - size.bottom);
  const s = size.W ? Math.max(MIN_SCALE, Math.min(MAX_SCALE, (size.W - 32) / bw, (areaH - 16) / bh)) : 1;
  const tx = (size.W - (frame.x1 - frame.x0) * s) / 2 - frame.x0 * s;
  const ty = size.top + Math.max(8, (areaH - (frame.y1 - frame.y0) * s) * 0.45) - frame.y0 * s + 20 * s;

  // Edges: "built from" (object to class) and "has a" (object to its part).
  const classOf = new Map(lay.classes.map((c) => [c.tile.ref, c]));
  const objOf = new Map(lay.objects.map((o) => [o.obj.ref, o]));
  const built = lay.objects
    .filter((o) => o.obj.cls && classOf.has(o.obj.cls))
    .map((o) => ({ id: o.key, a: topPoint(o), b: footPoint(classOf.get(o.obj.cls!)!), on: spot.object === o.obj.ref }));
  const has = lay.objects.flatMap((o) =>
    o.pub
      .map((r, i) => ({ r, i }))
      .filter(({ r }) => r.part && objOf.has(r.part))
      .map(({ r, i }) => ({ id: `${o.key}.${r.key}`, a: attrPoint(o, i), b: topPoint(objOf.get(r.part!)!) })),
  );
  const line = (a: P, b: P) => `M${a.x.toFixed(1)},${a.y.toFixed(1)} L${b.x.toFixed(1)},${b.y.toFixed(1)}`;
  const mid = (a: P, b: P): P => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const refusedTile = spot.refused ? classOf.get(spot.refused) : undefined;

  return (
    <div className="stage-wrap concept iso">
      <div className="stage" ref={stageRef}>
        {lay.classes.length === 0 ? (
          <div className="c-placeholder i-placeholder" style={{ marginTop: size.top + 40 }}>
            No classes yet. A block appears here when Python runs a <code>class</code> statement.
          </div>
        ) : (
          <svg className="i-scene" width={size.W} height={size.H} role="img" aria-label="Concept view in 3D: classes are blocks, a child class stands on its parent">
            <defs>
              <pattern id="i-grid" width="40" height="40" patternUnits="userSpaceOnUse" patternTransform={`matrix(${AX} ${AY} ${-BX} ${BY} 0 0)`}>
                <path d="M40 0H0V40" className="i-grid-line" />
              </pattern>
              <radialGradient id="i-fade">
                <stop offset="0.45" stopColor="#fff" stopOpacity="1" />
                <stop offset="1" stopColor="#fff" stopOpacity="0" />
              </radialGradient>
              <mask id="i-floor-mask" maskContentUnits="userSpaceOnUse">
                <ellipse cx={(frame.x0 + frame.x1) / 2} cy={(frame.y0 + frame.y1) / 2} rx={bw * 0.85} ry={bh * 0.85} fill="url(#i-fade)" />
              </mask>
            </defs>
            <g className="i-root" style={{ transform: `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${s.toFixed(3)})` }}>
              <rect x={frame.x0 - 2000} y={frame.y0 - 2000} width={bw + 4000} height={bh + 4000} fill="url(#i-grid)" mask="url(#i-floor-mask)" />
              {lay.plinth && (
                <g className="i-plinth" style={{ transform: `translate(${proj(lay.plinth.X0, lay.plinth.Y0, lay.plinth.z0).x}px, ${proj(lay.plinth.X0, lay.plinth.Y0, lay.plinth.z0).y}px)` }}>
                  <Faces
                    w={lay.plinth.X1 - lay.plinth.X0}
                    d={lay.plinth.Y1 - lay.plinth.Y0}
                    h={16}
                    children={{
                      left: (
                        <text x={16} y={12} className="i-zone">
                          BLUEPRINTS · CLASSES
                        </text>
                      ),
                    }}
                  />
                </g>
              )}
              {/* Under the blocks: the blocks in front cover the lines, as in 3D. */}
              {built.map((e) => (
                <path key={e.id} d={line(e.a, e.b)} className={`i-edge built${e.on ? " on" : ""}`} />
              ))}
              {lay.order.map((c) => (
                <ClassBlock key={c.key} c={c} spot={spot} fresh={fresh.has(c.key)} shake={now && spot.refused === c.tile.ref} />
              ))}
              {[...lay.objects].reverse().map((o) => (
                <ObjectBlock key={o.key} io={o} spot={spot} fresh={fresh.has(o.key)} changed={changed} />
              ))}
              {built
                .filter((e) => e.on)
                .map((e) => (
                  <Pill key={e.id} at={{ x: e.a.x + (e.b.x - e.a.x) * 0.3, y: e.a.y + (e.b.y - e.a.y) * 0.3 }} text="built from" className="on" />
                ))}
              {has.map((e) => (
                <g key={e.id}>
                  <path d={line(e.a, e.b)} className="i-edge has" />
                  <Pill at={mid(e.a, e.b)} text="has a" />
                </g>
              ))}
              {lay.objects.length > 0 && <Pill at={{ x: topPoint(lay.objects[0]).x - OBJ_DX / 2 - 20, y: topPoint(lay.objects[0]).y - 30 }} text="OBJECTS" className="zone" />}
              {lay.more && <Pill at={lay.more} text={`+${lay.hidden} more`} />}
              {refusedTile && (
                <g className={`i-stamp${now ? " slam" : ""}`} transform={`translate(${proj(refusedTile.box.X0 + dims(refusedTile.box).w / 2, refusedTile.box.Y1, refusedTile.box.z0 + dims(refusedTile.box).h / 2).x.toFixed(1)}, ${proj(refusedTile.box.X0 + dims(refusedTile.box).w / 2, refusedTile.box.Y1, refusedTile.box.z0 + dims(refusedTile.box).h / 2).y.toFixed(1)})`}>
                  <g className="i-stamp-in">
                    <rect x={-74} y={-17} width={148} height={34} rx={7} />
                    <text y={7}>CAN'T BUILD</text>
                  </g>
                </g>
              )}
              <g className="i-fx" ref={loopRef} />
              <g className="i-fx" ref={fxRef} />
            </g>
          </svg>
        )}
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
