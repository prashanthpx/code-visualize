// Step index, playback and keyboard shortcuts for one trace.
import { useCallback, useEffect, useState } from "react";
import type { Trace } from "../trace/types";

export interface Player {
  index: number;
  count: number;
  playing: boolean;
  speed: number;
  atEnd: boolean;
  seek: (i: number) => void;
  togglePlay: () => void;
  setSpeed: (s: number) => void;
  reset: (i?: number) => void;
}

export function usePlayer(
  trace: Trace | null,
  opts: { enabled?: boolean; onRun?: () => void } = {},
): Player {
  const { enabled = true, onRun } = opts;
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const count = trace?.steps.length ?? 0;
  const atEnd = count > 0 && index === count - 1;

  const clamp = useCallback((i: number) => Math.max(0, Math.min(count - 1, i)), [count]);
  const seek = useCallback(
    (i: number) => {
      setPlaying(false);
      setIndex(clamp(i));
    },
    [clamp],
  );
  const reset = useCallback((i = 0) => {
    setPlaying(false);
    setIndex(i);
  }, []);
  const togglePlay = useCallback(() => {
    if (atEnd) setIndex(0);
    setPlaying((p) => !p);
  }, [atEnd]);

  useEffect(() => {
    if (!playing) return;
    if (atEnd) {
      setPlaying(false);
      return;
    }
    // At 1x a step holds 1.5 s: the motion (0.6 s) ends, then the learner can read.
    const timer = window.setTimeout(() => setIndex((i) => i + 1), 1500 / speed);
    return () => window.clearTimeout(timer);
  }, [playing, index, speed, atEnd]);

  // Keyboard shortcuts (not while the learner types code or input).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest(".cm-editor, input, textarea, select")) {
        if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && onRun) {
          e.preventDefault();
          onRun();
        }
        return;
      }
      if (!enabled || count === 0) return;
      // Shift + arrow and the other modifiers belong to the page (for example: next scene).
      if (e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === "ArrowRight") seek(index + 1);
      else if (e.key === "ArrowLeft") seek(index - 1);
      else if (e.key === "Home") seek(0);
      else if (e.key === "End") seek(count - 1);
      else if (e.key === " " && !target.closest("button")) togglePlay();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, count, seek, togglePlay, enabled, onRun]);

  return { index: clamp(index), count, playing, speed, atEnd, seek, togglePlay, setSpeed, reset };
}
