// The story of a lesson run: the scene card in the explain panel and the scene bar
// above the timeline. The scenes are written in the lesson data (lessons/types.ts).
import type { ReactNode } from "react";
import type { Lesson, Scene, SceneTag } from "../lessons/types";
import { changesAt, type Change } from "../trace/changes";
import type { Trace } from "../trace/types";
import { href } from "../router";
import { Prose, Rich } from "../viz/parts";

const TAG_TEXT: Record<SceneTag, string> = {
  setup: "Setup",
  concept: "Concept",
  flow: "Flow",
  surprise: "Surprise",
  result: "Result",
};

/** The changes from the start of the scene up to this step, without repeats. */
function sceneChanges(trace: Trace, from: number, to: number): Change[] {
  const out: Change[] = [];
  const seen = new Set<string>();
  for (let i = Math.max(1, from); i <= to; i++) {
    for (const c of changesAt(trace, i)) {
      const key = c.mark + c.text;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(c);
    }
  }
  return out.slice(-6);
}

export function ChangeList({ changes, empty }: { changes: Change[]; empty: string }) {
  if (changes.length === 0) return <span className="muted">{empty}</span>;
  return (
    <ul>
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
  );
}

export function ScenePanel(props: {
  lesson: Lesson;
  next?: Lesson;
  scenes: Scene[];
  starts: (number | null)[];
  current: number;
  trace: Trace;
  index: number;
  onScene: (scene: number) => void;
  /** The guided-mode and read-aloud buttons. */
  controls: ReactNode;
  /** The prediction verdict, after the last step. */
  children?: ReactNode;
}) {
  const { lesson, next, scenes, starts, current, trace, index, onScene, controls, children } = props;
  const scene = scenes[current];
  const from = starts[current] ?? 0;
  const last = current === scenes.length - 1;
  return (
    <div className="scene" aria-live="polite">
      <div className="scene-head">
        <span className={`scene-tag tag-${scene.tag}`}>{TAG_TEXT[scene.tag]}</span>
        <span className="scene-count">
          Scene {current + 1} / {scenes.length}
        </span>
      </div>
      <h2 key={`t${current}`} className="scene-title">
        <Rich text={scene.title} />
      </h2>
      <div key={`b${current}`} className="scene-body">
        <Prose text={scene.body} />
      </div>
      {current === 0 && lesson.goals && (
        <div className="scene-goals">
          <h3>In this lesson you will</h3>
          <ol>
            {lesson.goals.map((g) => (
              <li key={g}>
                <Rich text={g} />
              </li>
            ))}
          </ol>
        </div>
      )}
      {scene.key && (
        <div className="scene-key">
          <h3>
            <span aria-hidden="true">◆</span> Key idea
          </h3>
          <p>
            <Rich text={scene.key} />
          </p>
        </div>
      )}
      {last && next && (
        <a className="scene-next" href={href.lesson(next.id)}>
          <span className="scene-next-tag">Up next</span>
          <strong>{next.title}</strong>
          <span>
            <Rich text={next.summary} />
          </span>
        </a>
      )}
      {children}
      <div className="changes scene-changes" aria-label="What changed in this scene">
        <h3>What changed in this scene</h3>
        <ChangeList changes={sceneChanges(trace, from, index)} empty="No change in memory yet." />
      </div>
      <div className="scene-nav">
        <button onClick={() => onScene(current - 1)} disabled={current === 0}>
          ← Previous
        </button>
        <button className="primary" onClick={() => onScene(current + 1)} disabled={last}>
          Next scene →
        </button>
      </div>
      <div className="scene-controls">{controls}</div>
      <p className="scene-keys muted">
        <kbd>→</kbd> step · <kbd>Shift</kbd>+<kbd>→</kbd> scene · <kbd>G</kbd> guided
      </p>
    </div>
  );
}

/** The named scenes above the step slider. A click goes to the start of a scene. */
export function SceneBar({
  scenes,
  starts,
  current,
  onScene,
}: {
  scenes: Scene[];
  starts: (number | null)[];
  current: number;
  onScene: (scene: number) => void;
}) {
  return (
    <ol className="scene-bar" aria-label="Scenes">
      {scenes.map((s, i) => (
        <li key={i} className={`${i < current ? "past" : ""}${i === current ? " on" : ""}`}>
          <button
            onClick={() => onScene(i)}
            disabled={starts[i] === null}
            aria-current={i === current ? "step" : undefined}
            title={s.title.replace(/`/g, "")}
          >
            <span className="scene-dot">{i < current ? "✓" : i + 1}</span>
            <span className="scene-label">{s.label}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}
