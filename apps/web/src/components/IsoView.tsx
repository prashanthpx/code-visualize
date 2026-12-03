// The 3D Concept view: soft isometric blocks on a floor, after a close study of
// designed-to-scale (2026-12-03), drawn in codeanima's own way.
//   - A class is a rounded block (gradient faces, a cream outline, a white rim where
//     the top meets the sides, a blurred shadow, a sheen on the top). Its name is flat
//     text on the front edge, never slanted. Its own methods are rows in a flat card next
//     to the block (an abstract method is an empty, dashed row).
//   - The family tree is on the floor: a parent above its children, joined by "is a"
//     links that run on the iso axes with one rounded bend and an arrowhead.
//   - Objects are smaller blocks in the color of their class, with name tags above and
//     an attribute card below. A dashed "built from" link goes to the class.
//   - A method call: a message token travels from the object along the links, up the
//     tree, to the row of the method that answers. A green ring pops when it arrives.
//     Python refusing an abstract class: a red burst and a "can't build" pill.
// Pure layout from trace/concept.ts; SVG drawing; motion with CSS and WAAPI.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { beatAt, isLive, sceneAt, type Beat, type ClassTile, type ObjectTile, type Scene } from "../trace/concept";
import type { Ref, Step } from "../trace/types";
import { prefersReducedMotion } from "./motion";

// ------------------------------------------------------------------ geometry

interface P {
  x: number;
  y: number;
}

/** A block in 2:1 isometric: the top vertex at (cx, y0), half width a, side height h. */
interface Cube {
  cx: number;
  y0: number;
  a: number;
  h: number;
}

const A = 54; // a class block
const H = 36;
const OA = 44; // an object block
const OH = 30;
const CARD_W = 214;
const CARD_HEAD = 30;
const CROW = 23;
const CELL_W = 390; // one leaf column of the family tree: a block and its card
const ROW_GAP = 52;
const OCELL = 214;
const OPER = 4;
const OCARD_W = 178;
const CH = 7.5; // the width of one character of 12.5px mono text

/** The corners of a block, in local coordinates (the top vertex is 0,0). */
function corners(a: number, h: number) {
  return {
    T: { x: 0, y: 0 },
    R: { x: a, y: a / 2 },
    C: { x: 0, y: a },
    L: { x: -a, y: a / 2 },
    R2: { x: a, y: a / 2 + h },
    B: { x: 0, y: a + h },
    L2: { x: -a, y: a / 2 + h },
  };
}

const dist = (p: P, q: P) => Math.hypot(p.x - q.x, p.y - q.y);
const toward = (p: P, q: P, d: number): P => {
  const l = dist(p, q) || 1;
  return { x: p.x + ((q.x - p.x) * d) / l, y: p.y + ((q.y - p.y) * d) / l };
};
const f = (p: P) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`;

/** A path through the points with rounded corners (closed: a shape; open: a line). */
function rounded(pts: P[], r: number, closed = true): string {
  const n = pts.length;
  if (!closed) {
    let d = `M${f(pts[0])}`;
    for (let i = 1; i < n - 1; i++) {
      const p = pts[i];
      const ra = Math.min(r, dist(p, pts[i - 1]) / 2);
      const rb = Math.min(r, dist(p, pts[i + 1]) / 2);
      d += ` L${f(toward(p, pts[i - 1], ra))} Q${f(p)} ${f(toward(p, pts[i + 1], rb))}`;
    }
    return d + ` L${f(pts[n - 1])}`;
  }
  let d = "";
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const a = pts[(i - 1 + n) % n];
    const b = pts[(i + 1) % n];
    const p1 = toward(p, a, Math.min(r, dist(p, a) / 2));
    const p2 = toward(p, b, Math.min(r, dist(p, b) / 2));
    d += `${i === 0 ? "M" : " L"}${f(p1)} Q${f(p)} ${f(p2)}`;
  }
  return d + " Z";
}

function silhouette(c: Cube): P[] {
  const k = corners(c.a, c.h);
  return [k.T, k.R, k.R2, k.B, k.L2, k.L].map((p) => ({ x: p.x + c.cx, y: p.y + c.y0 }));
}

function inside(poly: P[], p: P): boolean {
  let sign = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const cr = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
    if (cr === 0) continue;
    if (!sign) sign = Math.sign(cr);
    else if (Math.sign(cr) !== sign) return false;
  }
  return true;
}

/** Cut the end of a line where it goes into a shape, and leave a small gap. */
function trimEnd(pts: P[], shape: P[] | null, gap: number): P[] {
  if (!shape) return pts;
  const out = [...pts];
  while (out.length > 2 && inside(shape, out[out.length - 2])) out.pop();
  const a = out[out.length - 2];
  const b = out[out.length - 1];
  if (inside(shape, a) || !inside(shape, b)) return out;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const m = (lo + hi) / 2;
    if (inside(shape, { x: a.x + (b.x - a.x) * m, y: a.y + (b.y - a.y) * m })) hi = m;
    else lo = m;
  }
  const edge = { x: a.x + (b.x - a.x) * lo, y: a.y + (b.y - a.y) * lo };
  out[out.length - 1] = toward(edge, a, Math.min(gap, dist(edge, a) / 2));
  return out;
}

/**
 * A link on the iso axes: two straight runs (slopes +1/2 and -1/2) with one bend. The
 * bend is on the left, because the cards are on the right of the blocks.
 */
function isoLink(a: P, b: P): P[] {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const v1 = (dx - 2 * dy) / 2; // first run along (1, -1/2), then (1, 1/2)
  const v2 = (dx + 2 * dy) / 2; // first run along (1, 1/2), then (1, -1/2)
  const m1 = { x: a.x + v1, y: a.y - v1 / 2 };
  const m2 = { x: a.x + v2, y: a.y + v2 / 2 };
  // Use the bend that stays between the two ends; if neither does, the one on the left.
  const lo = Math.min(a.x, b.x) - 1;
  const hi = Math.max(a.x, b.x) + 1;
  const ok = (m: P) => m.x >= lo && m.x <= hi;
  if (ok(m1) !== ok(m2)) return [a, ok(m1) ? m1 : m2, b];
  return [a, m1.x <= m2.x ? m1 : m2, b];
}

function along(points: P[], t: number): P {
  const lens = points.slice(1).map((p, i) => dist(p, points[i]));
  let left = lens.reduce((x, y) => x + y, 0) * t;
  for (let i = 0; i < lens.length; i++) {
    if (left <= lens[i]) return toward(points[i], points[i + 1], left);
    left -= lens[i];
  }
  return points[points.length - 1];
}

// ------------------------------------------------------------------ layout

interface Row {
  key: string;
  kind: "own" | "empty" | "data" | "attr";
  name: string;
  params?: string;
  note?: string;
  value?: string;
  part?: Ref;
}

interface Card {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface IClass {
  key: string;
  hue: number;
  tile: ClassTile;
  cube: Cube;
  card: Card;
  rows: Row[];
}

interface IObject {
  key: string;
  hue: number;
  obj: ObjectTile;
  cube: Cube;
  card: Card;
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
  bbox: Rect;
  treeBottom: number;
  more: P | null;
  hidden: number;
}

function classRows(t: ClassTile): Row[] {
  const rows: Row[] = [];
  for (const m of t.slots) {
    if (m.state === "inherited") continue;
    rows.push({ key: m.name, kind: m.state === "empty" ? "empty" : "own", name: m.name, params: m.params, note: m.state === "empty" ? "empty" : m.overrides ? "overrides" : undefined });
  }
  for (const d of t.data) rows.push({ key: `=${d.name}`, kind: "data", name: d.name, value: d.value });
  return rows;
}

const attrRow = (a: ObjectTile["attrs"][number]): Row => ({ key: a.key, kind: "attr", name: a.name, value: a.value, part: a.part, note: a.mangled ? "mangled" : undefined });

const classCardH = (rows: number) => CARD_HEAD + Math.max(1, rows) * CROW + 8;
const objCardH = (pub: number, priv: number) => 8 + Math.max(1, pub) * CROW + (priv ? 22 + priv * CROW : 0) + 6;

const grow = (r: Rect, x0: number, y0: number, x1: number, y1: number) => {
  r.x0 = Math.min(r.x0, x0);
  r.y0 = Math.min(r.y0, y0);
  r.x1 = Math.max(r.x1, x1);
  r.y1 = Math.max(r.y1, y1);
};

export function layoutScene(scene: Scene, order: Map<Ref, number>): Layout {
  // The rows of the tree: each row is as tall as its tallest block or card.
  const rows = scene.rows;
  const rowH = new Array(rows).fill(A + H);
  const rowsOf = new Map(scene.classes.map((t) => [t.ref, classRows(t)]));
  for (const t of scene.classes) rowH[t.row] = Math.max(rowH[t.row], classCardH(rowsOf.get(t.ref)!.length) + 4);
  const rowTop: number[] = [];
  let y = 0;
  for (let r = 0; r < rows; r++) {
    rowTop.push(y);
    y += rowH[r] + ROW_GAP;
  }

  const bbox: Rect = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const classes: IClass[] = scene.classes.map((t, i) => {
    const cellLeft = (t.col + t.span / 2 - 0.5) * CELL_W;
    const cube: Cube = { cx: cellLeft + A, y0: rowTop[t.row], a: A, h: H };
    const r = rowsOf.get(t.ref)!;
    const card: Card = { x: cube.cx + A + 22, y: cube.y0 - 4, w: CARD_W, h: classCardH(r.length) };
    grow(bbox, cube.cx - A, cube.y0, card.x + card.w, Math.max(cube.y0 + A + H, card.y + card.h));
    return { key: `c:${t.ref}`, hue: (order.get(t.ref) ?? i) % 6, tile: t, cube, card, rows: r };
  });
  // The "is a" links can bend out to the left of the tree: keep them in the frame.
  const cubeOf = new Map(classes.map((c) => [c.tile.ref, c.cube]));
  for (const c of classes) for (const p of c.tile.parents) if (cubeOf.has(p)) for (const q of isoLink(centerOf(c.cube), centerOf(cubeOf.get(p)!))) grow(bbox, q.x - 16, q.y, q.x, q.y);
  const hueOf = new Map(classes.map((c) => [c.tile.ref, c.hue]));
  const treeBottom = Number.isFinite(bbox.y1) ? bbox.y1 : 0;
  const mid = Number.isFinite(bbox.x0) ? (bbox.x0 + bbox.x1) / 2 - 40 : 0;

  // Objects stand in rows under the tree: name tags, the block, the attribute card.
  const objects: IObject[] = [];
  let more: P | null = null;
  let top = treeBottom + 64;
  for (let r = 0; r * OPER < scene.objects.length; r++) {
    const chunk = scene.objects.slice(r * OPER, (r + 1) * OPER);
    let tallest = 0;
    chunk.forEach((o, k) => {
      const pub = o.attrs.filter((a) => !a.private).map(attrRow);
      const priv = o.attrs.filter((a) => a.private).map(attrRow);
      const cube: Cube = { cx: mid + (k - (chunk.length - 1) / 2) * OCELL, y0: top + 30, a: OA, h: OH };
      const card: Card = { x: cube.cx - OCARD_W / 2, y: cube.y0 + OA + OH + 14, w: OCARD_W, h: objCardH(pub.length, priv.length) };
      tallest = Math.max(tallest, card.y + card.h - top);
      grow(bbox, card.x, top, card.x + card.w, card.y + card.h);
      objects.push({ key: `o:${o.ref}`, hue: hueOf.get(o.cls ?? "") ?? 0, obj: o, cube, card, pub, priv });
      if (k === chunk.length - 1) more = { x: cube.cx + OCELL * 0.62, y: cube.y0 + OA };
    });
    top += tallest + 56;
  }
  if (!Number.isFinite(bbox.x0)) Object.assign(bbox, { x0: 0, y0: 0, x1: 1, y1: 1 });
  return { classes, objects, bbox, treeBottom, more: scene.hiddenObjects ? more : null, hidden: scene.hiddenObjects };
}

// ------------------------------------------------------------------ anchors and links

const centerOf = (c: Cube): P => ({ x: c.cx, y: c.y0 + (c.a + c.h) / 2 });
const topOf = (c: Cube): P => ({ x: c.cx, y: c.y0 + c.a / 2 });
const rowPoint = (card: Card, i: number, head: number): P => ({ x: card.x + 14, y: card.y + head + i * CROW + CROW / 2 });

function link(from: Cube, to: Cube): P[] {
  const pts = isoLink(centerOf(from), centerOf(to));
  const start = trimEnd([...pts].reverse(), silhouette(from), 3).reverse();
  return trimEnd(start, silhouette(to), 7);
}

/** The path of a message: into the object, along "built from", up the tree, to the row. */
function messagePath(lay: Layout, beat: Beat): P[] | null {
  const obj = lay.objects.find((o) => o.obj.ref === beat.ref);
  const path = (beat.path ?? []).map((r) => lay.classes.find((c) => c.tile.ref === r)).filter((c): c is IClass => !!c);
  if (!obj || !path.length) return null;
  const t = topOf(obj.cube);
  const pts: P[] = [{ x: t.x + 50, y: t.y - 90 }, t];
  pts.push(...link(obj.cube, path[0].cube), topOf(path[0].cube));
  for (let i = 1; i < path.length; i++) pts.push(...link(path[i - 1].cube, path[i].cube), topOf(path[i].cube));
  const owner = path[path.length - 1];
  const i = owner.rows.findIndex((r) => r.name === beat.method && r.kind !== "data");
  if (i >= 0) pts.push(rowPoint(owner.card, i, CARD_HEAD));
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

// ------------------------------------------------------------------ the palette

/** Six pastel families: top-face gradient, side gradient (light to deep). */
const HUES: { top: [string, string]; side: [string, string] }[] = [
  { top: ["#f1eafc", "#e3d8f6"], side: ["#d6c8f1", "#c3b0ea"] }, // lavender
  { top: ["#e5effb", "#d2e3f6"], side: ["#c0d6f1", "#a8c5ea"] }, // sky
  { top: ["#feecd9", "#fcdcbf"], side: ["#f9cba2", "#f1b684"] }, // peach
  { top: ["#e6f3dd", "#d4eac7"], side: ["#c4e1b3", "#aed49a"] }, // sage
  { top: ["#fbe7ef", "#f6d5e1"], side: ["#efc1d2", "#e5a9bf"] }, // rose
  { top: ["#fcf2da", "#f6e5ba"], side: ["#f0d69e", "#e6c580"] }, // sand
];

function Gradients() {
  return (
    <>
      {HUES.map((h, i) => (
        <g key={i}>
          <linearGradient id={`i-top-${i}`} x1="0" y1="0" x2="0.35" y2="1">
            <stop offset="0" stopColor={h.top[0]} />
            <stop offset="1" stopColor={h.top[1]} />
          </linearGradient>
          <linearGradient id={`i-side-${i}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={h.side[0]} />
            <stop offset="1" stopColor={h.side[1]} />
          </linearGradient>
        </g>
      ))}
      <filter id="i-blur-sm" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="2.2" />
      </filter>
      <filter id="i-blur-lg" x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="6.5" />
      </filter>
      <marker id="i-arrow" viewBox="0 0 10 10" refX="8.6" refY="5" markerWidth="5.4" markerHeight="5.4" orient="auto-start-reverse" markerUnits="strokeWidth">
        <path d="M1,1.2 L9,5 L1,8.8 Z" className="i-arrow-head" />
      </marker>
      <marker id="i-arrow-on" viewBox="0 0 10 10" refX="8.6" refY="5" markerWidth="5.4" markerHeight="5.4" orient="auto-start-reverse" markerUnits="strokeWidth">
        <path d="M1,1.2 L9,5 L1,8.8 Z" className="i-arrow-head on" />
      </marker>
      <pattern id="i-grid" patternUnits="userSpaceOnUse" x="0" y="-7" width="28" height="14">
        <path d="M0 7 L14 0 L28 7 L14 14 Z" className="i-grid-line" />
      </pattern>
      <radialGradient id="i-fade">
        <stop offset="0" stopColor="#fff" />
        <stop offset="0.45" stopColor="#fff" stopOpacity="0.9" />
        <stop offset="0.8" stopColor="#fff" stopOpacity="0.3" />
        <stop offset="1" stopColor="#fff" stopOpacity="0" />
      </radialGradient>
    </>
  );
}

// ------------------------------------------------------------------ drawing

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, Math.max(1, n - 1)) + "…" : s);

/** A soft block: shadow, side gradient, a darker right side, top gradient, sheen, rim, outline. */
function Block({ a, h, hue }: { a: number; h: number; hue: number }) {
  const k = corners(a, h);
  const sil = rounded([k.T, k.R, k.R2, k.B, k.L2, k.L], 9);
  const top = rounded([k.T, k.R, k.C, k.L], 9);
  const right = rounded([k.C, k.R, k.R2, k.B], 6);
  const sheen = rounded(
    [k.T, k.R, k.C, k.L].map((p) => ({ x: p.x * 0.86, y: (p.y - a / 2) * 0.62 + a / 2 - 4 })),
    9,
  );
  // The rim starts and ends a little inside the rounded corners.
  const rim = rounded([toward(k.L, k.C, 6), k.C, toward(k.R, k.C, 6)], 8, false);
  return (
    <>
      <path d={sil} className="i-shadow" transform="translate(0 9)" filter="url(#i-blur-lg)" />
      <path d={sil} fill={`url(#i-side-${hue})`} className="i-fill" />
      <path d={right} className="i-dark" />
      <path d={top} fill={`url(#i-top-${hue})`} className="i-fill" />
      <path d={sheen} className="i-sheen" filter="url(#i-blur-sm)" />
      <path d={rim} className="i-rim" transform="translate(0 1.4)" />
      <path d={rim} className="i-rim-dark" transform="translate(0 3.4)" />
      <path d={sil} className="i-outline" />
    </>
  );
}

function ClassIcon({ y }: { y: number }) {
  return (
    <g className="i-icon" transform={`translate(-10 ${y - 9})`}>
      <rect x="1" y="2" width="18" height="15" rx="2.5" />
      <path d="M1 7.5h18M7 2v15M13 7.5v9.5" />
    </g>
  );
}

function ObjIcon({ y }: { y: number }) {
  return (
    <g className="i-icon" transform={`translate(-9 ${y - 9})`}>
      <path d="M9 1.5 16 5.3v7.4L9 16.5 2 12.7V5.3z" />
      <path d="M2 5.3 9 9l7-3.7M9 9v7.5" />
    </g>
  );
}

function CardRow({ row, i, w, head, state }: { row: Row; i: number; w: number; head: number; state: string }) {
  const y = head + i * CROW;
  const note = row.note ?? "";
  const room = Math.floor((w - 26 - (note ? note.length * 6.6 + 10 : 0)) / CH);
  const value = row.value !== undefined ? clip(row.value, Math.max(4, room - row.name.length - 1)) : "";
  return (
    <g className={`i-drawer ${row.kind}${state}`} data-row={row.key}>
      <rect x={6} y={y + 1} width={w - 12} height={CROW - 3} rx={6} />
      <text x={14} y={y + CROW / 2 + 4.5} className="i-t">
        <tspan className="b">{clip(row.name, room)}</tspan>
        {row.params && room - row.name.length > 2 && <tspan className="m">{clip(row.params, room - row.name.length)}</tspan>}
      </text>
      {value && (
        <text x={w - 14} y={y + CROW / 2 + 4.5} className={`i-t v${row.part ? " part" : ""}`} textAnchor="end">
          {value}
        </text>
      )}
      {note && !value && (
        <text x={w - 14} y={y + CROW / 2 + 4} className={`i-note${row.kind === "empty" ? " empty" : ""}`} textAnchor="end">
          {note}
        </text>
      )}
    </g>
  );
}

function classState(t: ClassTile, spot: Spot): string {
  return [
    t.abstract.length ? "abstract" : "",
    spot.classes.has(t.ref) ? "spot" : "",
    spot.path.includes(t.ref) ? "on-path" : "",
    spot.searched.has(t.ref) ? "searched" : "",
    spot.refused === t.ref ? "refused" : "",
    spot.stamping === t.ref ? "stamping" : "",
  ]
    .filter(Boolean)
    .join(" ");
}

function ClassBlock({ c, spot, fresh, shake }: { c: IClass; spot: Spot; fresh: boolean; shake: boolean }) {
  const t = c.tile;
  return (
    <g className={`i-block i-class ${classState(t, spot)}${fresh ? " i-drop" : ""}${shake ? " i-shake" : ""}`} style={{ transform: `translate(${c.cube.cx}px, ${c.cube.y0}px)` }} data-cnode={c.key} data-level={t.row}>
      <g className="i-body">
        <Block a={A} h={H} hue={c.hue} />
        <ClassIcon y={A / 2} />
        <text x={0} y={A + H * 0.4 + 5} className="i-label">
          {clip(t.name, 13)}
        </text>
      </g>
    </g>
  );
}

function ClassCard({ c, spot, fresh }: { c: IClass; spot: Spot; fresh: boolean }) {
  const t = c.tile;
  const kind = t.abstract.length ? "abstract · contract" : t.bases.length ? `is a ${t.bases.join(", ")}` : "class";
  return (
    <g className={`i-ccard ${classState(t, spot)}${fresh ? " i-fade-in" : ""}`} style={{ transform: `translate(${c.card.x}px, ${c.card.y}px)` }}>
      <rect className="i-card" width={c.card.w} height={c.card.h} rx={11} />
      <rect className="i-card-bar" x={-1} y={9} width={3} height={c.card.h - 18} rx={1.5} />
      <text x={14} y={19} className="i-card-head">
        {clip(`${t.name} · ${kind}`, Math.floor((c.card.w - 26) / 7.4)).toUpperCase()}
      </text>
      <path d={`M10 ${CARD_HEAD - 3}H${c.card.w - 10}`} className="i-card-rule" />
      {c.rows.length === 0 && (
        <text x={14} y={CARD_HEAD + 15} className="i-note">
          no methods of its own
        </text>
      )}
      {c.rows.map((r, i) => {
        const found = spot.found?.cls === t.ref && spot.found.method === r.name && r.kind !== "data";
        return <CardRow key={r.key} row={r} i={i} w={c.card.w} head={CARD_HEAD} state={found ? " found" : ""} />;
      })}
    </g>
  );
}

function ObjectBlock({ io, spot, fresh }: { io: IObject; spot: Spot; fresh: boolean }) {
  const obj = io.obj;
  const tagW = obj.tags.map((t) => t.name.length * 7.9 + 24);
  const total = tagW.reduce((x, y) => x + y + 6, -6);
  let x = -total / 2;
  return (
    <g className={`i-block i-obj${spot.object === obj.ref ? " active" : ""}${fresh ? " i-drop" : ""}`} style={{ transform: `translate(${io.cube.cx}px, ${io.cube.y0}px)` }} data-cnode={io.key}>
      <g className="i-body">
        <Block a={OA} h={OH} hue={io.hue} />
        <ObjIcon y={OA / 2} />
        <text x={0} y={OA + OH * 0.4 + 4} className="i-label small">
          {clip(obj.type, 11)}
        </text>
        {obj.tags.map((t, i) => {
          const tw = tagW[i];
          const el = (
            <g key={t.name} className={`i-tag${t.self ? " self" : ""}`} transform={`translate(${x.toFixed(1)}, -30)`}>
              <rect width={tw} height={22} rx={11} />
              <text x={tw / 2} y={15}>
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

function ObjectCard({ io, changed, fresh }: { io: IObject; changed: Set<string>; fresh: boolean }) {
  const state = (r: Row) => (changed.has(`${io.obj.ref}.${r.key}`) ? " changed" : "");
  const privTop = 8 + Math.max(1, io.pub.length) * CROW;
  return (
    <g className={`i-ocard${fresh ? " i-fade-in" : ""}`} style={{ transform: `translate(${io.card.x}px, ${io.card.y}px)` }}>
      <rect className="i-card" width={io.card.w} height={io.card.h} rx={10} />
      {io.pub.length === 0 && (
        <text x={14} y={8 + 15} className="i-note">
          no attributes
        </text>
      )}
      {io.pub.map((r, i) => (
        <CardRow key={r.key} row={r} i={i} w={io.card.w} head={8} state={state(r)} />
      ))}
      {io.priv.length > 0 && (
        <g className="i-private">
          <path d={`M10 ${privTop + 4}H${io.card.w - 10}`} className="i-card-rule dashed" />
          <text x={14} y={privTop + 17} className="i-card-head">
            🔒 INSIDE
          </text>
          {io.priv.map((r, i) => (
            <CardRow key={r.key} row={r} i={i} w={io.card.w} head={privTop + 22} state={state(r)} />
          ))}
        </g>
      )}
    </g>
  );
}

function Pill({ at, text, className }: { at: P; text: string; className?: string }) {
  const w = text.length * 7 + 18;
  return (
    <g className={`i-pill ${className ?? ""}`} transform={`translate(${(at.x - w / 2).toFixed(1)}, ${(at.y - 11).toFixed(1)})`}>
      <rect width={w} height={22} rx={11} />
      <text x={w / 2} y={15}>
        {text}
      </text>
    </g>
  );
}

/** Text that lies flat on the floor (along an iso axis). */
function FloorText({ at, text }: { at: P; text: string }) {
  return (
    <text className="i-floor-text" transform={`matrix(1 0.5 -1 0.5 ${at.x.toFixed(1)} ${at.y.toFixed(1)})`}>
      {text}
    </text>
  );
}

// ------------------------------------------------------------------ motion

const LOOP_MS = 2600;
const SVG = "http://www.w3.org/2000/svg";

function keyframes(points: P[], extra: (t: number) => Keyframe = () => ({})): Keyframe[] {
  const lens = points.slice(1).map((p, i) => dist(p, points[i]));
  const total = lens.reduce((x, y) => x + y, 0) || 1;
  let acc = 0;
  return points.map((p, i) => {
    if (i > 0) acc += lens[i - 1];
    const t = acc / total;
    return { transform: `translate(${p.x}px, ${p.y}px)`, offset: t, ...extra(t) };
  });
}

function svgEl(tag: string, attrs: Record<string, string | number>, cls?: string): SVGElement {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  if (cls) el.setAttribute("class", cls);
  return el;
}

/** A ring that pops at a point: green when a message arrives, red when Python refuses. */
function popRing(fx: SVGGElement, at: P, kind: "ok" | "fail", delay = 0) {
  const g = svgEl("g", { transform: `translate(${at.x} ${at.y})` }, `i-ring ${kind}`);
  g.appendChild(svgEl("circle", { r: kind === "ok" ? 7 : 12 }));
  if (kind === "fail") g.appendChild(svgEl("path", { d: "M-4.5,-4.5 L4.5,4.5 M4.5,-4.5 L-4.5,4.5" }, "i-ring-x"));
  (g as SVGGElement).style.animationDelay = `${delay}ms`;
  fx.appendChild(g);
  window.setTimeout(() => g.remove(), delay + 1200);
}

function flyToken(fx: SVGGElement, points: P[], text: string): number {
  const g = svgEl("g", {}, "i-msg");
  const w = text.length * 7.8 + 24;
  g.append(svgEl("rect", { x: -w / 2, y: -12, width: w, height: 24, rx: 7 }), svgEl("text", { y: 4.5 }));
  g.lastChild!.textContent = text;
  fx.appendChild(g);
  const ms = Math.min(2600, 700 + 430 * (points.length - 2));
  const anim = g.animate(keyframes(points, (k) => ({ opacity: k === 0 ? 0 : k > 0.97 ? 0 : 1 })), { duration: ms, easing: "cubic-bezier(0.45, 0, 0.25, 1)", fill: "forwards" });
  anim.onfinish = () => g.remove();
  popRing(fx, points[points.length - 1], "ok", ms - 80);
  return ms;
}

function loopDot(fx: SVGGElement, points: P[], t0: number, delay: number) {
  const c = svgEl("rect", { x: -4.8, y: -4.8, width: 9.6, height: 9.6, rx: 2.4 }, "i-loop-dot");
  fx.appendChild(c);
  const since = performance.now() - t0;
  const wait = Math.max(delay, -since);
  const anim = c.animate(keyframes(points.slice(1)), { duration: LOOP_MS, iterations: Infinity, easing: "linear", delay: wait, fill: "backwards" });
  if (wait === 0) anim.currentTime = since % LOOP_MS;
}

// ------------------------------------------------------------------ the view

const MIN_SCALE = 0.45;
const MAX_SCALE = 1.25;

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
  const svgRef = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ W: 0, H: 0, top: 0, bottom: 0 });
  const [replay, setReplay] = useState(0);
  const scene = useMemo(() => sceneAt(step, order), [step, order]);
  const lay = useMemo(() => layoutScene(scene, order), [scene, order]);
  const beat = beatAt(beats, index);
  const spot = spotFor(beat, step);

  // One frame for the whole run: the union of the scenes at each beat and at the end.
  const frame = useMemo(() => {
    const r: Rect = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    const at = new Set<number>([props.steps.length - 1, ...beats.slice(0, 80).map((b) => b.step)]);
    for (const i of at) {
      const s = props.steps[i];
      if (!s) continue;
      const b = layoutScene(sceneAt(s, order), order).bbox;
      grow(r, b.x0, b.y0, b.x1, b.y1);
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
  const lastReplay = useRef(0);

  useLayoutEffect(() => {
    const fx = fxRef.current;
    const loops = loopRef.current;
    if (!fx || !loops) return;
    const replaying = replay !== lastReplay.current;
    lastReplay.current = replay;
    let flight = 0;
    if (shownStep.current !== step || replaying) {
      fx.getAnimations({ subtree: true }).forEach((a) => a.cancel());
      fx.replaceChildren();
      if ((now || replaying) && beat) {
        if (beat.kind === "call") {
          const p = messagePath(lay, beat);
          if (p) flight = flyToken(fx, p, `${beat.method}()`);
        }
        const refused = beat.kind === "refused" ? lay.classes.find((c) => c.tile.ref === beat.ref) : undefined;
        if (refused) popRing(fx, centerOf(refused.cube), "fail");
        if (replaying) {
          // Play the entry motion of the block of this beat again.
          const key = beat.kind === "class" ? `c:${beat.ref}` : beat.kind === "object" ? `o:${beat.ref}` : beat.kind === "refused" ? `c:${beat.ref}` : null;
          const el = key ? svgRef.current?.querySelector(`[data-cnode="${CSS.escape(key)}"]`) : null;
          const cls = beat.kind === "refused" ? "i-shake" : "i-drop";
          if (el) {
            el.classList.remove(cls);
            void (el as SVGGElement).getBoundingClientRect();
            el.classList.add(cls);
            window.setTimeout(() => el.classList.remove(cls), 900);
          }
        }
      }
    }
    loops.replaceChildren();
    if (!prefersReducedMotion() && beat?.kind === "call" && isLive(beat, step)) {
      if (loop.current?.beatStep !== beat.step || replaying) loop.current = { beatStep: beat.step, t0: performance.now() + flight };
      const p = messagePath(lay, beat);
      if (p) loopDot(loops, p, loop.current.t0, flight);
    } else loop.current = null;
    shownIndex.current = index;
    shownStep.current = step;
  }, [step, index, prev, lay, replay]);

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
  const LEGEND_H = 30;
  const bw = frame.x1 - frame.x0;
  const bh = frame.y1 - frame.y0 + 40;
  const areaH = Math.max(100, size.H - size.top - size.bottom - LEGEND_H);
  const s = size.W ? Math.max(MIN_SCALE, Math.min(MAX_SCALE, (size.W - 56) / bw, (areaH - 16) / bh)) : 1;
  const tx = (size.W - bw * s) / 2 - frame.x0 * s;
  const ty = size.top + LEGEND_H + Math.max(8, (areaH - bh * s) * 0.45) - frame.y0 * s + 30 * s;

  // Links.
  const classOf = new Map(lay.classes.map((c) => [c.tile.ref, c]));
  const objOf = new Map(lay.objects.map((o) => [o.obj.ref, o]));
  const pathPairs = new Set<string>();
  for (let i = 0; i + 1 < spot.path.length; i++) pathPairs.add(`${spot.path[i]}>${spot.path[i + 1]}`);
  const isa = lay.classes.flatMap((c) =>
    c.tile.parents
      .filter((p) => classOf.has(p))
      .map((p) => ({ id: `isa:${c.tile.ref}>${p}`, pts: link(c.cube, classOf.get(p)!.cube), on: pathPairs.has(`${c.tile.ref}>${p}`) })),
  );
  // "Built from" only for the object of this moment: the color of an object already shows its class.
  const built = lay.objects
    .filter((o) => o.obj.cls && classOf.has(o.obj.cls) && spot.object === o.obj.ref)
    .map((o) => ({ id: o.key, pts: link(o.cube, classOf.get(o.obj.cls!)!.cube), on: spot.object === o.obj.ref }));
  const has = lay.objects.flatMap((o) =>
    o.pub
      .map((r, i) => ({ r, i }))
      .filter(({ r }) => r.part && objOf.has(r.part))
      .map(({ r, i }) => {
        const part = objOf.get(r.part!)!;
        const a = { x: o.card.x + o.card.w, y: o.card.y + 8 + i * CROW + CROW / 2 };
        return { id: `${o.key}.${r.key}`, pts: trimEnd(isoLink(a, centerOf(part.cube)), silhouette(part.cube), 7) };
      }),
  );
  const refusedTile = spot.refused ? classOf.get(spot.refused) : undefined;
  /** The middle of the longest run of a link: the place for its label. */
  const labelAt = (pts: P[]): P => {
    let best = 0;
    for (let i = 1; i + 1 < pts.length; i++) if (dist(pts[i], pts[i + 1]) > dist(pts[best], pts[best + 1])) best = i;
    return { x: (pts[best].x + pts[best + 1].x) / 2, y: (pts[best].y + pts[best + 1].y) / 2 };
  };
  const firstObj = lay.objects[0];

  return (
    <div className="stage-wrap concept iso">
      <div className="stage" ref={stageRef}>
        {lay.classes.length === 0 ? (
          <div className="c-placeholder i-placeholder" style={{ marginTop: size.top + 40 }}>
            No classes yet. A block appears here when Python runs a <code>class</code> statement.
          </div>
        ) : (
          <svg ref={svgRef} className="i-scene" width={size.W} height={size.H} role="img" aria-label="Concept view in 3D: classes are blocks in a family tree, objects stand under them">
            <defs>
              <Gradients />
              <mask id="i-floor-mask" maskContentUnits="userSpaceOnUse">
                <ellipse cx={(frame.x0 + frame.x1) / 2} cy={(frame.y0 + frame.y1) / 2} rx={bw * 0.78} ry={bh * 0.72} fill="url(#i-fade)" />
              </mask>
            </defs>
            <g className="i-root" style={{ transform: `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${s.toFixed(3)})` }}>
              <rect x={frame.x0 - 3000} y={frame.y0 - 3000} width={bw + 6000} height={bh + 6000} fill="url(#i-grid)" mask="url(#i-floor-mask)" />
              {lay.classes[0] && <FloorText at={{ x: lay.classes[0].cube.cx - 170, y: lay.classes[0].cube.y0 + 10 }} text="CLASSES" />}
              {firstObj && <FloorText at={{ x: firstObj.cube.cx - 150, y: firstObj.cube.y0 + 10 }} text="OBJECTS" />}

              {/* Links lie on the floor, under the blocks. */}
              <g className="i-links">
                {built.map((e) => (
                  <path key={e.id} d={rounded(e.pts, 14, false)} className={`i-edge built${e.on ? " on" : ""}`} markerEnd={`url(#${e.on ? "i-arrow-on" : "i-arrow"})`} />
                ))}
                {isa.map((e) => (
                  <path key={e.id} d={rounded(e.pts, 14, false)} className={`i-edge isa${e.on ? " on" : ""}`} markerEnd={`url(#${e.on ? "i-arrow-on" : "i-arrow"})`} />
                ))}
                {has.map((e) => (
                  <path key={e.id} d={rounded(e.pts, 14, false)} className="i-edge has" markerEnd="url(#i-arrow)" />
                ))}
              </g>

              {[...lay.classes]
                .sort((p, q) => p.cube.y0 - q.cube.y0 || p.cube.cx - q.cube.cx)
                .map((c) => (
                  <ClassBlock key={c.key} c={c} spot={spot} fresh={fresh.has(c.key)} shake={now && spot.refused === c.tile.ref} />
                ))}
              {lay.objects.map((o) => (
                <ObjectBlock key={o.key} io={o} spot={spot} fresh={fresh.has(o.key)} />
              ))}
              {lay.classes.map((c) => (
                <ClassCard key={c.key} c={c} spot={spot} fresh={fresh.has(c.key)} />
              ))}
              {lay.objects.map((o) => (
                <ObjectCard key={o.key} io={o} changed={changed} fresh={fresh.has(o.key)} />
              ))}

              {isa.map((e) => (
                <Pill key={`l${e.id}`} at={labelAt(e.pts)} text="is a" className={e.on ? "on" : ""} />
              ))}
              {built
                .filter((e) => e.on)
                .map((e) => (
                  <Pill key={`l${e.id}`} at={along(e.pts, 0.5)} text="built from" className="on" />
                ))}
              {has.map((e) => (
                <Pill key={`l${e.id}`} at={along(e.pts, 0.5)} text="has a" />
              ))}
              {lay.more && <Pill at={lay.more} text={`+${lay.hidden} more`} />}
              {refusedTile && (
                <g className={`i-stamp${now ? " slam" : ""}`} transform={`translate(${refusedTile.cube.cx} ${refusedTile.cube.y0 - 22})`}>
                  <g className="i-stamp-in">
                    <rect x={-62} y={-13} width={124} height={26} rx={13} />
                    <text y={5}>can't build</text>
                  </g>
                </g>
              )}
              <g className="i-fx" ref={loopRef} />
              <g className="i-fx" ref={fxRef} />
            </g>
          </svg>
        )}
        {lay.classes.length > 0 && (
          <div className="i-legend" style={{ top: size.top + 4 }}>
            <span>
              <i className="lg-msg" /> message
            </span>
            <span>
              <i className="lg-run" /> running
            </span>
            <span>
              <i className="lg-isa" /> is a
            </span>
            <span>
              <i className="lg-built" /> built from
            </span>
            {beat && (
              <button className="i-replay" onClick={() => setReplay((n) => n + 1)} title="Play the motion of this moment again">
                ↻ Replay
              </button>
            )}
          </div>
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
