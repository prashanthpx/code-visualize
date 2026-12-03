// The stage of the playground and the lessons. For code with classes it has two views
// of the same run, on the same step:
//   Concept  what the code is trying to achieve (blueprints, family tree, messages);
//   Memory   how Python does it (frames, objects, arrows).
// Concept opens first for code with classes. The step slider, the code band and the
// caption are shared, so the two views always show the same moment.
import { useMemo, useState } from "react";
import { beatAt, classOrder, conceptBeats, conceptCaption, hasUserClasses, ideaSteps, IDEAS, sceneAt, type Beat } from "../trace/concept";
import type { Ref, Step, Trace } from "../trace/types";
import { CaptionPill, StepCaption, StepHud } from "../viz/StepInfo";
import { ConceptView } from "./ConceptView";
import { IsoView } from "./IsoView";
import { MemoryView } from "./MemoryView";

type Lens = "concept" | "memory";

function LensSwitch({ lens, onChange }: { lens: Lens; onChange: (l: Lens) => void }) {
  return (
    <div className="lens-switch" role="tablist" aria-label="View">
      {(["concept", "memory"] as Lens[]).map((l) => (
        <button
          key={l}
          role="tab"
          aria-selected={lens === l}
          className={lens === l ? "on" : ""}
          onClick={() => onChange(l)}
          title={l === "concept" ? "What the code is trying to achieve" : "How Python runs it: frames, objects, arrows"}
        >
          {l === "concept" ? "Concept" : "Memory"}
        </button>
      ))}
    </div>
  );
}

type Dim = "3d" | "flat";
const DIM_KEY = "codeanima-concept-dim";

function readDim(): Dim {
  try {
    const saved = localStorage.getItem(DIM_KEY);
    if (saved === "flat" || saved === "3d") return saved;
  } catch {
    // No storage: use the default.
  }
  // 3D needs room: on a phone the text on the blocks is too small, so the flat cards come first.
  return typeof window !== "undefined" && window.innerWidth < 720 ? "flat" : "3d";
}

/** 3D blocks on an isometric floor, or the flat cards. */
function DimSwitch({ dim, onChange }: { dim: Dim; onChange: (d: Dim) => void }) {
  return (
    <div className="lens-switch dim-switch" role="tablist" aria-label="Concept style">
      {(["3d", "flat"] as Dim[]).map((d) => (
        <button key={d} role="tab" aria-selected={dim === d} className={dim === d ? "on" : ""} onClick={() => onChange(d)} title={d === "3d" ? "Blocks on an isometric floor: a child class stands on its parent" : "Flat cards in a family tree"}>
          {d === "3d" ? "3D" : "Flat"}
        </button>
      ))}
    </div>
  );
}

const MAX_SHOWN = 8;

/** The story of the program as a numbered timeline. A click jumps to that moment. */
function StoryLine({ beats, index, seek }: { beats: Beat[]; index: number; seek: (i: number) => void }) {
  const current = beats.indexOf(beatAt(beats, index)!);
  const start = Math.max(0, Math.min(beats.length - MAX_SHOWN, current - Math.floor(MAX_SHOWN / 2)));
  const shown = beats.slice(start, start + MAX_SHOWN);
  if (!beats.length) return <div className="story" />;
  return (
    <ol className="story" aria-label="The story of the program">
      {start > 0 && <li className="story-more">…</li>}
      {shown.map((b, i) => {
        const n = start + i;
        const state = n === current ? "now" : n < current ? "done" : "next";
        return (
          <li key={b.step + b.label} className={`story-beat ${state} k-${b.kind}`}>
            <button onClick={() => seek(b.step)} title={`Go to step ${b.step + 1}`}>
              <span className="story-n">{n + 1}</span>
              <span className="story-label">{b.label}</span>
            </button>
          </li>
        );
      })}
      {start + MAX_SHOWN < beats.length && <li className="story-more">…</li>}
    </ol>
  );
}

/** The OOP ideas that this program shows. An idea gets a tick when the run reaches it. */
function IdeaList({ steps, index }: { steps: Map<string, number>; index: number }) {
  const ideas = IDEAS.filter((i) => steps.has(i.id));
  if (!ideas.length) return null;
  return (
    <ul className="ideas" aria-label="Ideas in this program">
      {ideas.map((i) => {
        const seen = steps.get(i.id)! <= index;
        return (
          <li key={i.id} className={`idea${seen ? " seen" : ""}`} title={i.hint}>
            <span className="idea-box" aria-hidden="true">
              {seen ? "✓" : ""}
            </span>
            {i.label}
          </li>
        );
      })}
    </ul>
  );
}

export function Stage(props: {
  trace: Trace;
  index: number;
  step: Step;
  prev: Step | undefined;
  inline: boolean;
  hovered: Ref | null;
  setHovered: (ref: Ref | null) => void;
  seek: (i: number) => void;
}) {
  const { trace, index, step, prev } = props;
  const oop = useMemo(() => hasUserClasses(trace), [trace]);
  const [choice, setChoice] = useState<{ code: string; lens: Lens } | null>(null);
  const [dim, setDimState] = useState<Dim>(readDim);
  const setDim = (d: Dim) => {
    setDimState(d);
    try {
      localStorage.setItem(DIM_KEY, d);
    } catch {
      // The choice holds only for this page.
    }
  };
  const beats = useMemo(() => (oop ? conceptBeats(trace) : []), [trace, oop]);
  // Concept opens first when the program is about OOP: inheritance, or a method call on
  // an object. A class that only holds data (a linked-list Node) opens in Memory.
  const conceptFirst = useMemo(
    () => beats.some((b) => b.kind === "call" || b.kind === "refused" || (b.kind === "class" && (trace.steps[b.step].heap[b.ref!] as { baseRefs?: string[] }).baseRefs?.length)),
    [beats, trace],
  );
  // The learner's choice holds for this program; a new program starts with its default.
  const picked = choice && choice.code === trace.code ? choice.lens : null;
  const lens: Lens = oop ? (picked ?? (conceptFirst ? "concept" : "memory")) : "memory";
  const order = useMemo(() => classOrder(trace), [trace]);
  const ideas = useMemo(() => ideaSteps(trace, beats), [trace, beats]);
  // The layout comes from the end of the run, so it does not change in the middle of it.
  const side = useMemo(() => oop && sceneAt(trace.steps[trace.steps.length - 1], order).rows >= 3, [trace, order, oop]);
  const switcher = oop ? <LensSwitch lens={lens} onChange={(l) => setChoice({ code: trace.code, lens: l })} /> : null;

  if (lens === "memory") {
    return (
      <MemoryView
        code={trace.code}
        step={step}
        prev={prev}
        stepIndex={index}
        inline={props.inline}
        hovered={props.hovered}
        setHovered={props.setHovered}
        top={
          <div className="stage-head">
            <StepHud trace={trace} index={index} />
            {switcher}
          </div>
        }
        bottom={<StepCaption trace={trace} index={index} />}
      />
    );
  }
  const text = conceptCaption(trace, index, beats);
  const top = (
    <div className="concept-head">
      <div className="stage-head">
        <StoryLine beats={beats} index={index} seek={props.seek} />
        <div className="switches">
          <DimSwitch dim={dim} onChange={setDim} />
          {switcher}
        </div>
      </div>
      <IdeaList steps={ideas} index={index} />
    </div>
  );
  const bottom = <CaptionPill text={text.text} tag={text.tag} />;
  if (dim === "3d") return <IsoView index={index} step={step} prev={prev} beats={beats} order={order} steps={trace.steps} top={top} bottom={bottom} />;
  return <ConceptView index={index} step={step} prev={prev} beats={beats} order={order} side={side} top={top} bottom={bottom} />;
}
