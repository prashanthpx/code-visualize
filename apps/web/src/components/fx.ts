// Step motion that React cannot draw by itself, because it needs the OLD screen.
//   - FLIP: every frame and card that is on both screens glides from its old place to
//     its new place (this also hides the camera re-centering);
//   - a value token flies from where the value was to the name that gets it
//     (arguments into a new frame, a return value back to its name, `y = x`);
//   - a card or a frame that went away shrinks and fades where it was ("ghost");
//   - a new card or frame comes in, and a new card gets a ring.
// takeSnapshot() runs while React renders the new step (the DOM still shows the old
// step). playEffects() runs after the new step is in the DOM, before the browser paints.
//
// Coordinates: the snapshot keeps SCREEN boxes relative to the stage. The camera can
// move and scale between two steps, so playEffects() converts them to camera-local
// boxes with the NEW camera: local = (screen - camera offset) / scale.
import type { Frame, Ref, Step } from "../trace/types";
import { EASE_OUT, MOVE_MS, RING_MS } from "./motion";

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Snapshot {
  slots: Map<string, Box & { ref: string }>;
  /** Every [data-flip] element: frames ("f:<id>"), cards ("o:<ref>") and the headings. */
  items: Map<string, Box & { html: string }>;
  /** False when there were too many cards to record (no FLIP, ghosts or rings then). */
  complete: boolean;
  scale: number;
}

const MAX_GHOSTS = 12;
const MAX_FLIGHTS = 6;
const MAX_ITEMS = 160;

/** The scale of the camera transform (1 when there is none). */
export function scaleOf(el: HTMLElement): number {
  const w = el.offsetWidth;
  return w ? el.getBoundingClientRect().width / w : 1;
}

export function screenBox(el: Element, stage: DOMRect): Box {
  const r = el.getBoundingClientRect();
  return { x: r.left - stage.left, y: r.top - stage.top, w: r.width, h: r.height };
}

/** Camera-local box of an element inside the camera. */
export function localBox(el: Element, camera: HTMLElement): Box {
  const c = camera.getBoundingClientRect();
  const s = scaleOf(camera);
  const r = el.getBoundingClientRect();
  return { x: (r.left - c.left) / s, y: (r.top - c.top) / s, w: r.width / s, h: r.height / s };
}

export function takeSnapshot(camera: HTMLElement | null): Snapshot | null {
  const stage = camera?.parentElement;
  if (!camera || !stage) return null;
  const sr = stage.getBoundingClientRect();
  const snap: Snapshot = { slots: new Map(), items: new Map(), complete: true, scale: scaleOf(camera) };
  camera.querySelectorAll<HTMLElement>("[data-slot]").forEach((el) => {
    snap.slots.set(el.dataset.slot!, { ...screenBox(el, sr), ref: el.dataset.ref ?? "" });
  });
  const items = camera.querySelectorAll<HTMLElement>("[data-flip]");
  if (items.length <= MAX_ITEMS) {
    items.forEach((el) => snap.items.set(el.dataset.flip!, { ...screenBox(el, sr), html: el.outerHTML }));
  } else snap.complete = false;
  return snap;
}

export function layer(camera: HTMLElement): HTMLElement {
  let fx = camera.querySelector<HTMLElement>(":scope > .fx");
  if (!fx) {
    fx = document.createElement("div");
    fx.className = "fx";
    fx.setAttribute("aria-hidden", "true");
    camera.appendChild(fx);
  }
  return fx;
}

const MARKS = ["landing", "born", "enter", "enter-frame", "c-rise", "c-landed", "c-refused-anim"];

/** Stop every running effect (the learner jumped to another step). */
export function clearEffects(camera: HTMLElement) {
  camera.querySelector(":scope > .fx")?.replaceChildren();
  camera.querySelectorAll<HTMLElement>("[data-flip]").forEach((el) => el.getAnimations().forEach((a) => a.id === "flip" && a.cancel()));
  camera.querySelectorAll(MARKS.map((m) => `.${m}`).join(",")).forEach((el) => el.classList.remove(...MARKS));
}

function tokenText(ref: Ref, step: Step): { text: string; cls: string } {
  const obj = step.heap[ref];
  if (!obj) return { text: "…", cls: "" };
  if (obj.kind === "primitive") {
    const t = obj.repr.length > 14 ? obj.repr.slice(0, 13) + "…" : obj.repr;
    return { text: t, cls: `t-${obj.type}` };
  }
  return { text: obj.type, cls: "ref" };
}

function fly(fx: HTMLElement, from: Box, to: Box, text: string, cls: string) {
  const el = document.createElement("div");
  el.className = `fx-token ${cls}`;
  el.textContent = text;
  fx.appendChild(el);
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  const sx = from.x + from.w / 2 - w / 2;
  const sy = from.y + from.h / 2 - h / 2;
  // Land on the right end of the slot, where the value is drawn.
  const ex = to.x + to.w - w - 6;
  const ey = to.y + to.h / 2 - h / 2;
  const lift = Math.min(70, 20 + Math.hypot(ex - sx, ey - sy) / 5);
  const anim = el.animate(
    [
      { transform: `translate(${sx}px, ${sy}px) scale(0.85)`, opacity: 0 },
      { transform: `translate(${sx}px, ${sy - 4}px) scale(1)`, opacity: 1, offset: 0.12 },
      { transform: `translate(${(sx + ex) / 2}px, ${(sy + ey) / 2 - lift}px) scale(1.1)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${ex}px, ${ey}px) scale(1)`, opacity: 1 },
    ],
    { duration: MOVE_MS + 120, easing: "cubic-bezier(0.45, 0, 0.25, 1)" },
  );
  anim.onfinish = () => el.remove();
}

export function ghost(fx: HTMLElement, box: Box, html: string, frame: boolean) {
  const tpl = document.createElement("template");
  tpl.innerHTML = html;
  const el = tpl.content.firstElementChild as HTMLElement | null;
  if (!el) return;
  // A ghost is only a picture: no arrow may start or end on it.
  [el, ...el.querySelectorAll<HTMLElement>("*")].forEach((n) => {
    for (const a of [...n.attributes]) if (a.name.startsWith("data-") || a.name === "style") n.removeAttribute(a.name);
    n.classList.remove(...MARKS);
  });
  el.classList.add("fx-ghost");
  Object.assign(el.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px` });
  fx.appendChild(el);
  const anim = el.animate(
    frame
      ? [
          { transform: "none", opacity: 0.85 },
          { transform: "translate(-18px, 10px) scale(0.96)", opacity: 0 },
        ]
      : [
          { transform: "scale(1)", opacity: 0.9, filter: "blur(0)" },
          { transform: "scale(0.7)", opacity: 0, filter: "blur(3px)" },
        ],
    { duration: frame ? 300 : 340, easing: "cubic-bezier(0.4, 0, 1, 1)" },
  );
  anim.onfinish = () => el.remove();
}

function top(step: Step): Frame | undefined {
  return step.frames[step.frames.length - 1];
}

export function mark(el: Element, cls: string, ms: number) {
  el.classList.add(cls);
  window.setTimeout(() => el.classList.remove(cls), ms);
}

/** FLIP: every [data-flip] element that was on the old screen glides to its new place. Returns the new elements by key. */
export function flipFrom(camera: HTMLElement, snap: Snapshot): Map<string, HTMLElement> {
  const sr = camera.parentElement!.getBoundingClientRect();
  const s = scaleOf(camera);
  const now = new Map<string, HTMLElement>();
  camera.querySelectorAll<HTMLElement>("[data-flip]").forEach((el) => now.set(el.dataset.flip!, el));
  if (!snap.complete) return now;
  for (const [key, el] of now) {
    const old = snap.items.get(key);
    if (!old) continue;
    const nb = screenBox(el, sr);
    const dx = (old.x - nb.x) / s;
    const dy = (old.y - nb.y) / s;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;
    el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: MOVE_MS, easing: EASE_OUT, id: "flip" });
  }
  return now;
}

export function playEffects(camera: HTMLElement, snap: Snapshot, prev: Step, step: Step, code: string) {
  const stage = camera.parentElement!;
  const fx = layer(camera);
  // Stop the motion of the step before, so the new boxes are the real layout.
  clearEffects(camera);

  const sr = stage.getBoundingClientRect();
  const cr = camera.getBoundingClientRect();
  const s = scaleOf(camera);
  const toLocal = (b: Box): Box => ({ x: (b.x - (cr.left - sr.left)) / s, y: (b.y - (cr.top - sr.top)) / s, w: b.w / s, h: b.h / s });

  // 1. FLIP: frames and cards glide from the old place to the new place.
  const now = flipFrom(camera, snap);

  // 2. Values that travel to a name.
  // The line that ran: a value may fly from another name only if that name is in it.
  const ran = code.split("\n")[prev.line - 1] ?? "";
  const mentions = (name: string) => new RegExp(`(?<![\\w.])${name.replace(/[^\w]/g, "")}(?!\\w)`).test(ran);
  const slotEl = (key: string) => camera.querySelector<HTMLElement>(`[data-slot="${CSS.escape(key)}"]`);
  const flights: { from: Box; key: string; ref: Ref }[] = [];
  const prevTop = top(prev);
  const returned = prev.event === "return" && prevTop ? snap.slots.get(`${prevTop.id}:return`) : undefined;
  for (const frame of step.frames) {
    const before = prev.frames.find((f) => f.id === frame.id);
    const isNewCall = !before && frame === top(step) && step.event === "call";
    if (!before && !isNewCall) continue;
    for (const [name, ref] of Object.entries(frame.locals)) {
      if (before && before.locals[name] === ref) continue;
      let from: Box | undefined;
      if (returned && returned.ref === ref) from = returned;
      // For an object, a plain `y = x` is shown by the new arrow; fly only small values.
      if (!from && !isNewCall && step.heap[ref]?.kind !== "primitive") continue;
      if (!from) {
        for (const [key, slot] of snap.slots) {
          const other = key.slice(key.indexOf(":") + 1);
          if (slot.ref === ref && key !== `${frame.id}:${name}` && other !== "return" && mentions(other)) {
            from = slot;
            break;
          }
        }
      }
      if (!from && isNewCall && prevTop) from = snap.items.get(`f:${prevTop.id}`);
      if (from) flights.push({ from, key: `${frame.id}:${name}`, ref });
    }
  }
  for (const f of flights.slice(0, MAX_FLIGHTS)) {
    const dest = slotEl(f.key);
    if (!dest) continue;
    const { text, cls } = tokenText(f.ref, step);
    fly(fx, toLocal(f.from), localBox(dest, camera), text, cls);
    mark(dest, "landing", MOVE_MS + 40);
  }

  if (!snap.complete) return;

  // 3. Frames and cards that left: they fade where they were.
  let ghosts = 0;
  for (const [key, item] of snap.items) {
    if (now.has(key) || ghosts >= MAX_GHOSTS || key.startsWith("h:")) continue;
    ghost(fx, toLocal(item), item.html, key.startsWith("f:"));
    ghosts += 1;
  }

  // 4. New frames and cards come in (not on the first step: there was no screen before).
  if (snap.items.size) {
    for (const [key, el] of now) {
      if (snap.items.has(key)) continue;
      if (key.startsWith("f:")) mark(el, "enter-frame", MOVE_MS + 100);
      else if (key.startsWith("o:")) {
        mark(el, "enter", MOVE_MS + 100);
        mark(el, "born", RING_MS + 200);
      }
    }
  }
}
