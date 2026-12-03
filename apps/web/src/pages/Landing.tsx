// The landing page: what codeanima is, a live animation, and the languages.
// A planned language is grayed out and is not a link.
import { useEffect, useMemo, useRef, useState } from "react";
import { SearchBox } from "../components/SearchBox";
import { Stage } from "../components/Stage";
import { conceptBeats } from "../trace/concept";
import { EXAMPLES } from "../examples";
import { LANGUAGES } from "../languages";
import { LESSONS, LEVELS } from "../lessons";
import { lessonMinutes } from "../lessons/scenes";
import { useProgress } from "../progress";
import { href } from "../router";
import { useRunner } from "../trace/RunnerContext";
import type { Ref, Trace } from "../trace/types";
import { TopBar } from "../viz/parts";
import { encodeCode } from "../viz/share";
import { usePlayer } from "../viz/usePlayer";

const DEMO = EXAMPLES.find((e) => e.id === "inherit") ?? EXAMPLES[0];

const POINTS: [string, string][] = [
  ["Real code, in your browser", "Nothing to install. The real language runtime runs in the page."],
  ["Every step, animated", "Names, objects, calls and classes move as the program runs."],
  ["Then your own code", "Change the program, press Run, and watch your version."],
];

export function Landing() {
  const { store } = useProgress();
  const done = LESSONS.filter((l) => store[l.id]?.done).length;
  const nextLesson = LESSONS.find((l) => !store[l.id]?.done) ?? LESSONS[0];
  const [query, setQuery] = useState("");
  return (
    <div className="app">
      <TopBar current="home" />
      <main className="page landing">
        <section className="land-hero">
          <div className="land-text">
            <p className="eyebrow">Code, animated</p>
            <h1>See your code run.</h1>
            <p>
              codeanima runs real programs in your browser and animates every step. You see each name, each object and
              each call. Then you change the code and watch your own version.
            </p>
            <SearchBox
              value={query}
              onChange={setQuery}
              className="land-search"
              placeholder="Search a concept: lists, recursion, closures…"
            />
            <div className="hero-actions">
              <a className="button primary" href={done > 0 ? href.lesson(nextLesson.id) : href.lang("python")}>
                {done > 0 ? `Continue: ${nextLesson.title}` : "Start with Python"} →
              </a>
              <a className="button" href={href.play()}>
                Open the playground
              </a>
            </div>
          </div>
          <HeroDemo />
        </section>

        <dl className="land-stats" aria-label="The course in numbers">
          <div>
            <dt>Levels</dt>
            <dd>{LEVELS.length}</dd>
          </div>
          <div>
            <dt>Lessons</dt>
            <dd>{LESSONS.length}</dd>
          </div>
          <div>
            <dt>Playground examples</dt>
            <dd>{EXAMPLES.length}</dd>
          </div>
          <div>
            <dt>Completed</dt>
            <dd>
              {done}/{LESSONS.length}
            </dd>
          </div>
        </dl>

        <section className="land-langs" aria-labelledby="langs-h">
          <h2 id="langs-h">Languages</h2>
          <div className="lang-grid">
            {LANGUAGES.map((lang) =>
              lang.status === "ready" ? (
                <a key={lang.id} className="lang-card" href={href.lang(lang.id)}>
                  <span className="lang-mark">{lang.mark}</span>
                  <span className="lang-body">
                    <strong>{lang.name}</strong>
                    <span className="lang-blurb">{lang.blurb}</span>
                    <span className="lang-meta">
                      {LESSONS.length} lessons · playground{done > 0 ? ` · ${done} done` : ""}
                    </span>
                  </span>
                  <span className="lang-go" aria-hidden="true">→</span>
                </a>
              ) : (
                <div key={lang.id} className="lang-card planned" aria-disabled="true">
                  <span className="lang-mark">{lang.mark}</span>
                  <span className="lang-body">
                    <strong>{lang.name}</strong>
                    <span className="lang-blurb">{lang.blurb}</span>
                    <span className="lang-meta">Coming soon</span>
                  </span>
                </div>
              ),
            )}
          </div>
        </section>

        <section className="land-course" aria-labelledby="course-h">
          <p className="eyebrow">Python course</p>
          <h2 id="course-h">From names to generators</h2>
          <div className="level-grid">
            {LEVELS.map((level) => {
              const lessons = LESSONS.filter((l) => l.level === level.level);
              const doneHere = lessons.filter((l) => store[l.id]?.done).length;
              return (
                <article key={level.level} className="level-card">
                  <header>
                    <span className="level-card-n">Level {String(level.level).padStart(2, "0")}</span>
                    <span className={`level-card-count${doneHere === lessons.length ? " all" : ""}`}>
                      {doneHere}/{lessons.length}
                    </span>
                  </header>
                  <h3>{level.title}</h3>
                  <p>{level.blurb}</p>
                  <ol>
                    {lessons.map((l) => (
                      <li key={l.id}>
                        <a href={href.lesson(l.id)} className={store[l.id]?.done ? "done" : ""}>
                          <span className="tree-mark" aria-hidden="true">{store[l.id]?.done ? "✓" : "○"}</span>
                          <span className="tree-text">{l.title}</span>
                          <span className="tree-min">{lessonMinutes(l)}m</span>
                        </a>
                      </li>
                    ))}
                  </ol>
                </article>
              );
            })}
          </div>
        </section>

        <section className="land-points" aria-label="How codeanima works">
          {POINTS.map(([title, text], i) => (
            <div key={title} className="how-step">
              <span className="beat-n">{i + 1}</span>
              <strong>{title}</strong>
              <span>{text}</span>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}

/** A short program that plays by itself, in a loop. A click on the stage can pause it. */
function HeroDemo() {
  const { status, run } = useRunner();
  const [trace, setTrace] = useState<Trace | null>(null);
  const [failed, setFailed] = useState(false);
  const [hovered, setHovered] = useState<Ref | null>(null);
  const started = useRef(false);
  // No keyboard shortcuts on the landing page: the arrow keys scroll the page.
  const player = usePlayer(trace, { enabled: false });
  const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    if (status !== "ready" || started.current) return;
    started.current = true;
    run(DEMO.code, DEMO.stdin ?? "")
      .then(setTrace)
      .catch(() => setFailed(true));
  }, [status, run]);

  // Start at the first class beat (the lines before it only define methods), play a little
  // faster than a lesson, and at the end wait, then play again from that beat.
  const start = useMemo(() => (trace ? (conceptBeats(trace)[0]?.step ?? 0) : 0), [trace]);
  const { playing, index, atEnd, togglePlay, reset, setSpeed } = player;
  useEffect(() => {
    if (!trace) return;
    setSpeed(1.5);
    reset(start);
  }, [trace, start, reset, setSpeed]);
  useEffect(() => {
    if (!trace || playing || reduce) return;
    if (atEnd) {
      const t = window.setTimeout(() => reset(start), 4500);
      return () => window.clearTimeout(t);
    }
    if (index !== start) return;
    const t = window.setTimeout(togglePlay, 900);
    return () => window.clearTimeout(t);
  }, [trace, playing, index, atEnd, togglePlay, reset, start, reduce]);

  const steps = trace?.steps ?? [];
  const step = steps[player.index];
  return (
    <figure className="hero-demo">
      <div className="right hero-stage">
        {trace && step ? (
          <Stage
            trace={trace}
            index={player.index}
            step={step}
            prev={player.index > 0 ? steps[player.index - 1] : undefined}
            inline
            hovered={hovered}
            setHovered={setHovered}
            seek={player.seek}
          />
        ) : (
          <div className="placeholder">{failed || status === "failed" ? "The demo could not start." : "Loading Python in your browser…"}</div>
        )}
      </div>
      <figcaption>
        <span>
          {trace ? `Step ${player.index + 1} / ${steps.length}` : "Live demo"} · {DEMO.title}
        </span>
        <span className="hero-demo-actions">
          {trace && (
            <button onClick={player.togglePlay} aria-label={player.playing ? "Pause the demo" : "Play the demo"}>
              {player.playing ? "❚❚ Pause" : "▶ Play"}
            </button>
          )}
          <a href={href.play(`code=${encodeCode(DEMO.code)}`)}>Open in the playground →</a>
        </span>
      </figcaption>
    </figure>
  );
}
