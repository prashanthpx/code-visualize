// Text for a step:
//   StepCaption  the caption, as a pill on the stage. A new text crossfades with the old.
//   StepChanges  the teacher note and the "What changed" list, under the stage.
//   StepHud      the counters, on the stage above the picture.
import { useEffect, useMemo, useRef } from "react";
import { caption } from "../trace/captions";
import { changesAt, countersFor, type Counters } from "../trace/changes";
import type { Trace } from "../trace/types";
import { Rich } from "./parts";

export function StepCaption({ trace, index }: { trace: Trace; index: number }) {
  return <CaptionPill text={trace.steps[index] ? caption(trace, index) : ""} />;
}

/** The caption pill. `tag` names the idea of the step (Concept view): "Inheritance". */
export function CaptionPill({ text, tag }: { text: string; tag?: string }) {
  // The text shown before, so it can fade out while the new text fades in.
  const shown = useRef<{ text: string; gen: number }>({ text, gen: 0 });
  const prev = useRef<string | null>(null);
  if (shown.current.text !== text) {
    prev.current = shown.current.text;
    shown.current = { text, gen: shown.current.gen + 1 };
  }
  const { gen } = shown.current;
  // The old text is outside .caption, so .caption holds only the current text.
  return (
    <div className={`caption-pill${tag ? " has-tag" : ""}`}>
      {tag && (
        <span key={tag} className="caption-tag">
          {tag}
        </span>
      )}
      <div className="caption" aria-live="polite">
        <p key={`in${gen}`} className="caption-line">
          <Rich text={text} />
        </p>
      </div>
      {prev.current !== null && gen > 0 && (
        <p key={`out${gen}`} className="caption-line out" aria-hidden="true">
          <Rich text={prev.current} />
        </p>
      )}
    </div>
  );
}

export function StepChanges({ trace, index, note }: { trace: Trace | null; index: number; note?: string }) {
  const changes = trace && trace.steps[index] ? changesAt(trace, index) : [];
  return (
    <div className="step-text">
      {note && (
        <p className="teacher-note">
          <span className="note-tag">Note</span> <Rich text={note} />
        </p>
      )}
      <div className="changes" aria-label="What changed">
        <h3>What changed</h3>
        {changes.length > 0 ? (
          <ul key={index}>
            {changes.map((c, i) => (
              <li key={i} className={`chg chg-${c.mark === "+" ? "add" : c.mark === "~" ? "mod" : c.mark === "!" ? "err" : "del"}`}>
                <span className="chg-mark" aria-hidden="true">
                  {c.mark}
                </span>
                <span>
                  <Rich text={c.text} />
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <span className="muted">{trace ? "no change in memory" : "–"}</span>
        )}
      </div>
    </div>
  );
}

const CHIPS: { key: keyof Counters; label: string; title: string }[] = [
  { key: "calls", label: "calls", title: "Function calls so far" },
  { key: "depth", label: "depth", title: "Frames on the call stack, without the global frame" },
  { key: "objects", label: "objects", title: "Objects drawn as cards (not counting small values)" },
  { key: "outputLines", label: "output lines", title: "Lines printed so far" },
];

export function StepHud({ trace, index }: { trace: Trace; index: number }) {
  const counters = useMemo(() => countersFor(trace), [trace]);
  const cur = counters[index];
  const last = useRef<{ index: number; trace: Trace } | null>(null);
  const prev = last.current && last.current.trace === trace ? counters[last.current.index] : undefined;
  useEffect(() => {
    last.current = { index, trace };
  }, [index, trace]);
  if (!cur) return null;
  const step = trace.steps[index];
  return (
    <div className="hud" aria-label="Counters">
      <div className="chip">
        <span className="chip-label">line</span>
        <span className="chip-value">{step.line || "–"}</span>
      </div>
      {CHIPS.map(({ key, label, title }) => {
        const changed = prev !== undefined && prev[key] !== cur[key];
        return (
          <div key={changed ? `${key}-${index}` : key} className={`chip${changed ? " chip-changed" : ""}`} title={title}>
            <span className="chip-label">{label}</span>
            <span className="chip-value">{cur[key]}</span>
          </div>
        );
      })}
    </div>
  );
}
