// One motion language for codeanima (BRAINSTORM.md sections 2.1 and 7.2).
//   MOVE: something travels (an arrow end, a value, a card)   600 ms, ease-out
//   TEXT: text and small parts come in                         360 ms
//   RING: a ring marks a new object                            1200 ms
// The ease-out is soft at the start (not a jump) and long at the end (a calm landing).
export const MOVE_MS = 600;
export const TEXT_MS = 360;
export const RING_MS = 1200;
export const EASE_OUT = "cubic-bezier(0.25, 1, 0.5, 1)";

/** A close match of EASE_OUT for JS tweens (ease-out quart). */
export function easeOut(t: number): number {
  return 1 - Math.pow(1 - t, 4);
}

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
