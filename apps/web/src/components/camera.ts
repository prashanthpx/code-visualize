// The camera of a stage: it centers the picture and scales it to fit (0.6x to 1.3x).
// The scale changes only when the picture no longer fits, or when it fits with a lot
// of space to spare, so the picture does not "breathe" at every step.
// Both views use it: the Memory view and the Concept view.
import type { RefObject } from "react";

const MIN_SCALE = 0.6;
const MAX_SCALE = 1.3;
const PAD_X = 28;
const PAD_Y = 14;

export interface Camera {
  s: number;
  x: number;
  y: number;
}

/** Fit the picture into the stage. Returns true when the scale changed. */
export function fitCamera(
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
