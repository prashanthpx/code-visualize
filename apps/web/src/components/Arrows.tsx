// SVG arrows from each pointer dot to the object card it points to.
// The positions are measured from the DOM on every animation frame, so the arrows
// follow the cards while FLIP (fx.ts) moves them. State changes only when a
// path really moves, so a still screen costs almost nothing.
//
// Motion: when a name points to a different object, the END of its arrow slides from
// the old object to the new one. A new arrow grows out of its dot.
import { useEffect, useState, type RefObject } from "react";
import { scaleOf } from "./fx";
import { MOVE_MS, easeOut } from "./motion";

interface Arrow {
  key: string;
  to: string;
  d: string;
  link: boolean;
}

interface Target {
  key: string;
  to: string;
  sx: number;
  sy: number;
  ex: number;
  ey: number;
  /** Enter the card from its left side (true) or from the top (false). */
  side: boolean;
  /** A dashed "is a" arrow to a card that is not to the right: it goes around the right side. */
  bracket: boolean;
  link: boolean;
}

// The container is the camera: it can be scaled. All positions are camera-local
// (screen distance / scale), because the SVG is inside the camera.
function measure(container: HTMLElement): { targets: Target[]; width: number; height: number } {
  const box = container.getBoundingClientRect();
  const s = scaleOf(container);
  const targets: Target[] = [];

  container.querySelectorAll<HTMLElement>(".ptr[data-to]").forEach((dot) => {
    const to = dot.dataset.to!;
    const card = container.querySelector<HTMLElement>(`[data-obj="${to}"] .card-body`) ?? container.querySelector<HTMLElement>(`[data-obj="${to}"]`);
    if (!card) return;
    const a = dot.getBoundingClientRect();
    const r = card.getBoundingClientRect();
    const b = { left: (r.left - box.left) / s, top: (r.top - box.top) / s, width: r.width / s, height: r.height / s };
    const sx = (a.left + a.width / 2 - box.left) / s;
    const sy = (a.top + a.height / 2 - box.top) / s;
    const link = dot.dataset.kind === "link";
    const side = b.left >= sx + 12;
    const bracket = link && !side;
    const ex = side ? b.left - 3 : bracket ? b.left + b.width + 3 : b.left + Math.min(26, b.width / 2);
    const ey = side || bracket ? b.top + Math.min(22, b.height / 2) : b.top - 3;
    targets.push({ key: dot.dataset.from ?? to, to, sx, sy, ex, ey, side, bracket, link });
  });
  return { targets, width: container.offsetWidth, height: container.offsetHeight };
}

function pathFor(t: Target, ex: number, ey: number): string {
  const { sx, sy } = t;
  if (t.bracket) {
    const cx = Math.max(sx, ex) + 30 + Math.min(50, Math.abs(ey - sy) / 5);
    return `M${sx},${sy} C${cx},${sy} ${cx},${ey} ${ex},${ey}`;
  }
  if (t.side) {
    const dx = Math.max(24, (ex - sx) / 2);
    return `M${sx},${sy} C${sx + dx},${sy} ${ex - dx},${ey} ${ex},${ey}`;
  }
  const lift = Math.max(30, Math.abs(sy - ey) / 2);
  // A card below the dot (the stacked phone layout): leave to the right, then go down.
  if (ey > sy) return `M${sx},${sy} C${sx + 48},${sy} ${ex},${ey - lift} ${ex},${ey}`;
  return `M${sx},${sy} C${sx + 30},${sy - lift} ${ex},${ey - lift} ${ex},${ey}`;
}

interface Tween {
  to: string;
  fromX: number;
  fromY: number;
  t0: number;
}

export function Arrows({ container, hovered }: { container: RefObject<HTMLElement>; hovered: string | null }) {
  const [state, setState] = useState<{ arrows: Arrow[]; width: number; height: number }>({
    arrows: [],
    width: 0,
    height: 0,
  });

  useEffect(() => {
    let raf = 0;
    let lastKey = "";
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Where each arrow end is drawn now, and the running end tweens.
    const shown = new Map<string, { to: string; x: number; y: number }>();
    const tweens = new Map<string, Tween>();
    let first = true;

    const tick = (now: number) => {
      const el = container.current;
      if (el) {
        const m = measure(el);
        const arrows: Arrow[] = [];
        const alive = new Set<string>();
        for (const t of m.targets) {
          alive.add(t.key);
          const before = shown.get(t.key);
          if (!reduce && !first) {
            if (!before) tweens.set(t.key, { to: t.to, fromX: t.sx, fromY: t.sy, t0: now });
            else if (before.to !== t.to) tweens.set(t.key, { to: t.to, fromX: before.x, fromY: before.y, t0: now });
          }
          let ex = t.ex;
          let ey = t.ey;
          const tw = tweens.get(t.key);
          if (tw) {
            const k = Math.min(1, (now - tw.t0) / MOVE_MS);
            if (k >= 1 || tw.to !== t.to) tweens.delete(t.key);
            else {
              const e = easeOut(k);
              ex = tw.fromX + (t.ex - tw.fromX) * e;
              ey = tw.fromY + (t.ey - tw.fromY) * e;
            }
          }
          shown.set(t.key, { to: t.to, x: ex, y: ey });
          arrows.push({ key: t.key, to: t.to, d: pathFor(t, ex, ey), link: t.link });
        }
        for (const key of [...shown.keys()]) if (!alive.has(key)) shown.delete(key);
        first = false;
        const key = `${m.width}x${m.height}|` + arrows.map((a) => a.key + a.d).join("|");
        if (key !== lastKey) {
          lastKey = key;
          setState({ arrows, width: m.width, height: m.height });
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [container]);

  return (
    <svg className="arrows" width={state.width} height={state.height} aria-hidden="true">
      <defs>
        <marker id="head" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" className="arrow-head" />
        </marker>
        <marker id="head-link" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" className="arrow-head link" />
        </marker>
        <marker id="head-hl" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" className="arrow-head hl" />
        </marker>
      </defs>
      {state.arrows.map((a) => (
        <path
          key={a.key}
          d={a.d}
          className={`arrow${a.link ? " link" : ""}${hovered === a.to ? " hl" : ""}`}
          markerEnd={`url(#${hovered === a.to ? "head-hl" : a.link ? "head-link" : "head"})`}
        />
      ))}
    </svg>
  );
}
