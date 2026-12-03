// One lesson: Hook -> Predict -> Watch -> Tweak -> Check (BRAINSTORM.md section 7).
// The Watch and Tweak beats use the same engine as the playground.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CodePane } from "../components/CodePane";
import { CourseRail } from "../components/CourseNav";
import { Stage } from "../components/Stage";
import { SceneBar, ScenePanel } from "../components/Story";
import { Timeline } from "../components/Timeline";
import { LEVELS, findLesson } from "../lessons";
import { missOutcome } from "../lessons/outcome";
import { lessonMinutes, sceneIndexAt, sceneStarts, speakable } from "../lessons/scenes";
import type { Choice, Lesson as LessonData } from "../lessons/types";
import { useProgress } from "../progress";
import { href } from "../router";
import { MAX_STEPS, useRunner } from "../trace/RunnerContext";
import type { Ref, Trace } from "../trace/types";
import { OutputBox, Prose, Rich, TopBar, codeMarks } from "../viz/parts";
import { StepChanges } from "../viz/StepInfo";
import { useNarrator } from "../viz/useNarrator";
import { usePlayer } from "../viz/usePlayer";

const BEATS = ["Hook", "Predict", "Watch", "Tweak", "Check"] as const;
const HOOK = 0;
const PREDICT = 1;
const WATCH = 2;
const TWEAK = 3;
const CHECK = 4;

export function LessonPage({ id }: { id: string }) {
  const found = findLesson(id);
  if (!found) {
    return (
      <div className="app">
        <TopBar current="learn" />
        <main className="page">
          <p>
            There is no lesson with the name <code>{id}</code>. <a href={href.lang()}>Go to the lesson list.</a>
          </p>
        </main>
      </div>
    );
  }
  return <LessonView key={found.lesson.id} {...found} />;
}

function LessonView({
  lesson,
  next,
  prev: prevLesson,
  number,
}: {
  lesson: LessonData;
  prev?: LessonData;
  next?: LessonData;
  number: number;
}) {
  const { status, failure, run: runCode } = useRunner();
  const { update } = useProgress();
  const [beat, setBeat] = useState(HOOK);
  const [reached, setReached] = useState(HOOK);
  const [code, setCode] = useState(lesson.code);
  const [trace, setTrace] = useState<Trace | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [sawEnd, setSawEnd] = useState(false);
  const [tweakRun, setTweakRun] = useState<Trace | null>(null);
  const [answers, setAnswers] = useState<(number | null)[]>(() => lesson.check.map(() => null));
  const [hovered, setHovered] = useState<Ref | null>(null);
  const ranStarter = useRef(false);

  const go = (b: number) => {
    setBeat(b);
    setReached((r) => Math.max(r, b));
  };

  const run = useCallback(
    async (source: string) => {
      setRunError(null);
      try {
        const t = await runCode(source, lesson.stdin ?? "");
        setTrace(t);
        return t;
      } catch (err) {
        setTrace(null);
        setRunError(err instanceof Error ? err.message : String(err));
        return null;
      }
    },
    [runCode, lesson.stdin],
  );

  const runTweak = useCallback(async () => {
    const t = await run(code);
    player.reset(0);
    if (!t) return;
    setTweakRun(t);
    if (t.code !== lesson.code && !missOutcome(lesson.tweak.goal, t)) update(lesson.id, { tweakDone: true });
    // player.reset is stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, code, lesson, update]);

  const watching = beat >= WATCH;
  const player = usePlayer(trace, {
    enabled: watching,
    onRun: beat === TWEAK ? () => void runTweak() : undefined,
  });
  const { index } = player;

  // The story: written scenes over the run of the lesson code (not over a tweak).
  const story = !!lesson.scenes && trace !== null && trace.code === lesson.code;
  const scenes = lesson.scenes ?? [];
  const starts = useMemo(() => (story && trace ? sceneStarts(scenes, trace) : []), [story, trace, scenes]);
  const sceneIdx = story ? sceneIndexAt(starts, index) : 0;
  const narrator = useNarrator();
  const [guided, setGuided] = useState(false);
  const narrated = useRef(-1);

  const goScene = (i: number) => {
    setGuided(false);
    const at = starts[Math.max(0, Math.min(scenes.length - 1, i))];
    if (at !== null && at !== undefined) player.seek(at);
  };
  const toggleGuided = () => {
    if (guided) {
      setGuided(false);
      narrator.stop();
      if (player.playing) player.togglePlay();
      return;
    }
    narrated.current = -1;
    if (player.atEnd) player.reset(0);
    else if (player.playing) player.togglePlay();
    setGuided(true);
  };

  // Guided mode: tell the scene (aloud when the voice is on), then play its steps.
  // At the start of the next scene, stop and tell that scene.
  const sceneText = (i: number) => (scenes[i] ? speakable(`${scenes[i].title}. ${scenes[i].body}`) : "");
  useEffect(() => {
    if (!guided || !story) return;
    if (player.playing) {
      // seek() pauses in place. togglePlay() at the last step would start again from step 1.
      if (starts[sceneIdx] === index && narrated.current !== sceneIdx) player.seek(index);
      return;
    }
    if (narrated.current === sceneIdx) return;
    narrated.current = sceneIdx;
    narrator.speak(sceneText(sceneIdx), () => {
      if (player.atEnd) setGuided(false);
      else player.togglePlay();
    });
    // sceneText reads scenes, which come with the lesson.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guided, story, player.playing, index, sceneIdx, starts, player.atEnd]);

  // Read aloud without guided mode: tell each new scene when the learner reaches it.
  const told = useRef(-1);
  useEffect(() => {
    if (!story || guided || !narrator.voice || beat !== WATCH) return;
    if (told.current === sceneIdx) return;
    told.current = sceneIdx;
    narrator.speak(sceneText(sceneIdx));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story, guided, narrator.voice, sceneIdx, beat]);

  // Leaving Watch stops the story.
  useEffect(() => {
    if (beat !== WATCH) {
      setGuided(false);
      narrator.stop();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beat]);

  // Shift + arrow: the next or the previous scene. G: guided mode.
  useEffect(() => {
    if (!story || beat !== WATCH) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest(".cm-editor, input, textarea, select")) return;
      if (e.shiftKey && e.key === "ArrowRight") goScene(sceneIdx + 1);
      else if (e.shiftKey && e.key === "ArrowLeft") goScene(sceneIdx - 1);
      else if ((e.key === "g" || e.key === "G") && !e.ctrlKey && !e.metaKey) toggleGuided();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Trace the lesson code as soon as Python is ready, so Watch starts at once.
  useEffect(() => {
    if (status === "ready" && !ranStarter.current) {
      ranStarter.current = true;
      void run(lesson.code);
    }
  }, [status, run, lesson.code]);

  useEffect(() => {
    if (beat === WATCH && player.atEnd && trace?.code === lesson.code) setSawEnd(true);
  }, [beat, player.atEnd, trace, lesson.code]);

  const steps = trace?.steps ?? [];
  const step = steps[index];
  const prevStep = index > 0 ? steps[index - 1] : undefined;
  const stale = trace !== null && trace.code !== code;
  // Teacher notes match the lesson's own line numbers, so show them only for the lesson code.
  const note =
    watching && trace?.code === lesson.code && prevStep && prevStep.event !== "call"
      ? lesson.notes?.[prevStep.line]
      : undefined;

  const choose = (i: number) => {
    if (picked !== null) return;
    setPicked(i);
    update(lesson.id, { predicted: i, predictedRight: i === lesson.predict.answer });
  };

  const answer = (q: number, i: number) => {
    if (answers[q] !== null) return;
    const nextAnswers = answers.map((a, j) => (j === q ? i : a));
    setAnswers(nextAnswers);
    if (nextAnswers.every((a) => a !== null)) {
      const right = nextAnswers.filter((a, j) => a === lesson.check[j].answer).length;
      update(lesson.id, { checkRight: right, checkTotal: lesson.check.length, done: true });
    }
  };

  const resetCode = () => {
    setCode(lesson.code);
    setTweakRun(null);
    void run(lesson.code).then(() => player.reset(0));
  };

  const level = LEVELS.find((l) => l.level === lesson.level);
  const tweakMiss = tweakRun ? missOutcome(lesson.tweak.goal, tweakRun) : null;
  const tweakSame = tweakRun?.code === lesson.code;

  return (
    <div className="app">
      <TopBar current="learn" />

      <div className="shell">
      <CourseRail lang="python" here={{ kind: "lesson", id: lesson.id }} />
      <main className={`lesson-grid${story && beat === WATCH ? " is-story" : ""}`}>
        <header className="lesson-head">
          <div>
            <div className="crumbs">
              <a href={href.lang()}>Python</a> · <a href={href.lang()}>Level {lesson.level}</a> · {level?.title} · lesson{" "}
              {number}
            </div>
            <h1>{lesson.title}</h1>
          </div>
          <div className="lesson-badges">
            <span className="badge level-badge">Level {lesson.level}</span>
            <span className="badge">{lessonMinutes(lesson)} min</span>
            {lesson.scenes && <span className="badge">{lesson.scenes.length} scenes</span>}
          </div>
        </header>
        <section className="lesson-panel" aria-label="Lesson">
          <ol className="beats" aria-label="Lesson steps">
            {BEATS.map((name, i) => {
              const locked = i > reached || (i >= WATCH && picked === null);
              return (
                <li key={name}>
                  <button
                    className={`beat${i === beat ? " on" : ""}${i < reached || (i === reached && i !== beat) ? " seen" : ""}`}
                    onClick={() => go(i)}
                    disabled={locked}
                    aria-current={i === beat ? "step" : undefined}
                  >
                    <span className="beat-n">{i + 1}</span> {name}
                  </button>
                </li>
              );
            })}
          </ol>

          <div className="beat-body">
            {beat === HOOK && (
              <>
                <Prose text={lesson.hook} />
                <button className="primary" onClick={() => go(PREDICT)}>
                  Next: predict →
                </button>
              </>
            )}

            {beat === PREDICT && (
              <>
                <p className="lead">Read the code. Before you watch it run, make a prediction.</p>
                <ChoiceBox choice={lesson.predict} picked={picked} onPick={choose} reveal={false} />
                {picked !== null && (
                  <>
                    <p className="muted">Your prediction is saved. Now watch the program to check it.</p>
                    <button className="primary" onClick={() => go(WATCH)}>
                      Watch it run →
                    </button>
                  </>
                )}
              </>
            )}

            {beat === WATCH && story && trace && (
              <>
                <ScenePanel
                  lesson={lesson}
                  next={next}
                  scenes={scenes}
                  starts={starts}
                  current={sceneIdx}
                  trace={trace}
                  index={index}
                  onScene={goScene}
                  controls={
                    <>
                      <button className={guided ? "on" : ""} onClick={toggleGuided} aria-pressed={guided}>
                        {guided ? "❚❚ Stop guide" : "▶ Guided"}
                      </button>
                      {narrator.supported && (
                        <label className="toggle">
                          <input
                            type="checkbox"
                            checked={narrator.voice}
                            onChange={(e) => narrator.setVoice(e.target.checked)}
                          />
                          Read aloud
                        </label>
                      )}
                    </>
                  }
                >
                  {sawEnd && picked !== null && (
<div className={`verdict ${picked === lesson.predict.answer ? "is-right" : "is-wrong"}`}>
                    <p>
                      <strong>{picked === lesson.predict.answer ? "Your prediction was correct." : "Not this time."}</strong>{" "}
                      You chose <Rich text={lesson.predict.options[picked]} />. The answer is{" "}
                      <Rich text={lesson.predict.options[lesson.predict.answer]} />.
                    </p>
                    <p>
                      <Rich text={lesson.predict.explain} />
                    </p>
                  </div>
)}
                </ScenePanel>
                <button className={sawEnd ? "primary" : ""} onClick={() => go(TWEAK)}>
                  Next: change the code →
                </button>
              </>
            )}

            {beat === WATCH && !story && (
              <>
                <p className="lead">
                  Step with <kbd>→</kbd> or press <strong>Play</strong>. Read the text below the picture at each
                  step.
                </p>
                {sawEnd && picked !== null ? (
                  <div className={`verdict ${picked === lesson.predict.answer ? "is-right" : "is-wrong"}`}>
                    <p>
                      <strong>{picked === lesson.predict.answer ? "Your prediction was correct." : "Not this time."}</strong>{" "}
                      You chose <Rich text={lesson.predict.options[picked]} />. The answer is{" "}
                      <Rich text={lesson.predict.options[lesson.predict.answer]} />.
                    </p>
                    <p>
                      <Rich text={lesson.predict.explain} />
                    </p>
                  </div>
                ) : (
                  <p className="muted">Go to the last step to see if your prediction was correct.</p>
                )}
                <button className={sawEnd ? "primary" : ""} onClick={() => go(TWEAK)}>
                  Next: change the code →
                </button>
              </>
            )}

            {beat === TWEAK && (
              <>
                <p className="lead">
                  <Rich text={lesson.tweak.task} />
                </p>
                <p className="goal">
                  Goal: <Rich text={lesson.tweak.goalText} />
                </p>
                <p className="muted">Edit the code, then press Run (Ctrl+Enter). The picture shows YOUR program.</p>
                {tweakRun && !tweakSame && (
                  <div className={`verdict ${tweakMiss ? "is-wrong" : "is-right"}`} role="status">
                    {tweakMiss ? (
                      <p>
                        <strong>Not yet.</strong> {tweakMiss}
                      </p>
                    ) : (
                      <p>
                        <strong>Goal met.</strong> Step through your program to see how it works.
                      </p>
                    )}
                  </div>
                )}
                {lesson.tweak.hint && (
                  <details className="hint">
                    <summary>Hint</summary>
                    <p>
                      <Rich text={lesson.tweak.hint} />
                    </p>
                  </details>
                )}
                <details className="hint">
                  <summary>Show a solution</summary>
                  <pre className="solution">{lesson.tweak.solution}</pre>
                  <button onClick={() => setCode(lesson.tweak.solution)}>Put it in the editor</button>
                </details>
                <button className={tweakRun && !tweakMiss && !tweakSame ? "primary" : ""} onClick={() => go(CHECK)}>
                  Next: check →
                </button>
              </>
            )}

            {beat === CHECK && (
              <>
                <p className="lead">Answer these questions to finish the lesson.</p>
                {lesson.check.map((c, q) => (
                  <ChoiceBox key={q} choice={c} picked={answers[q]} onPick={(i) => answer(q, i)} reveal />
                ))}
                {answers.every((a) => a !== null) && (
                  <div className="finish">
                    <p>
                      <strong>Lesson done.</strong>{" "}
                      {answers.filter((a, j) => a === lesson.check[j].answer).length} of {lesson.check.length} answers
                      correct.
                    </p>
                    {next ? (
                      <a className="button primary" href={href.lesson(next.id)}>
                        Next lesson: {next.title} →
                      </a>
                    ) : (
                      <a className="button primary" href={href.lang()}>
                        Back to the lesson list
                      </a>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          <div className="lesson-nav">
            {prevLesson ? <a href={href.lesson(prevLesson.id)}>← {prevLesson.title}</a> : <span />}
            {next && <a href={href.lesson(next.id)}>{next.title} →</a>}
          </div>
        </section>

        <section className="left lesson-code">
          <div className="pane-head">
            <h2>Code{beat < TWEAK ? " (read only)" : ""}</h2>
            {beat === TWEAK && (
              <div className="head-actions">
                <button onClick={resetCode} disabled={code === lesson.code && trace?.code === lesson.code}>
                  Reset
                </button>
                <button className="run" onClick={runTweak} disabled={status !== "ready"} title="Run (Ctrl+Enter)">
                  ▶ Run
                </button>
              </div>
            )}
          </div>
          <CodePane
            code={code}
            onChange={setCode}
            readOnly={beat !== TWEAK}
            marks={!watching || stale ? {} : codeMarks(trace, index)}
          />
          {stale && beat === TWEAK && <div className="note">The code changed. Press Run to watch it.</div>}
          {watching && <OutputBox trace={trace} index={index} />}
        </section>

        <section className="right">
          {(runError || failure) && <div className="banner error">{runError ?? failure}</div>}
          {trace?.truncated && watching && (
            <div className="banner">
              The program ran more than {MAX_STEPS.toLocaleString()} steps. codeanima shows the first{" "}
              {MAX_STEPS.toLocaleString()}.
            </div>
          )}
          {watching && step && trace ? (
            <Stage
              trace={trace}
              index={index}
              step={step}
              prev={prevStep}
              inline={!lesson.cards}
              hovered={hovered}
              setHovered={setHovered}
              seek={player.seek}
            />
          ) : (
            <div className="placeholder">
              {status === "loading"
                ? "Loading Python in your browser…"
                : watching
                  ? "Press Run to watch the program."
                  : "Make your prediction first. Then you can watch the program run."}
            </div>
          )}
        </section>
      </main>
      </div>

      <footer className="bottom">
        {story && beat === WATCH ? (
          <SceneBar scenes={scenes} starts={starts} current={sceneIdx} onScene={goScene} />
        ) : (
          <StepChanges trace={watching ? trace : null} index={index} note={note} />
        )}
        <Timeline
          index={index}
          count={watching ? player.count : 0}
          playing={player.playing}
          speed={player.speed}
          onSeek={player.seek}
          onTogglePlay={player.togglePlay}
          onSpeed={player.setSpeed}
        />
      </footer>
    </div>
  );
}

function ChoiceBox({
  choice,
  picked,
  onPick,
  reveal,
}: {
  choice: Choice;
  picked: number | null;
  onPick: (i: number) => void;
  /** Show right / wrong and the explanation at once (Check). Predict waits for Watch. */
  reveal: boolean;
}) {
  const answered = picked !== null;
  return (
    <fieldset className="choice">
      <legend>
        <Rich text={choice.question} />
      </legend>
      <div className="options">
        {choice.options.map((opt, i) => {
          let cls = "option";
          if (answered && i === picked) cls += " picked";
          if (answered && reveal && i === choice.answer) cls += " is-right";
          if (answered && reveal && i === picked && i !== choice.answer) cls += " is-wrong";
          return (
            <button key={i} className={cls} onClick={() => onPick(i)} disabled={answered} aria-pressed={i === picked}>
              <Rich text={opt} />
            </button>
          );
        })}
      </div>
      {answered && reveal && (
        <p className={`explain ${picked === choice.answer ? "is-right" : "is-wrong"}`}>
          <strong>{picked === choice.answer ? "Correct." : "Not quite."}</strong> <Rich text={choice.explain} />
        </p>
      )}
    </fieldset>
  );
}
