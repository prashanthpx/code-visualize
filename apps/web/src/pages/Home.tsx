import { CourseTree } from "../components/CourseNav";
import { LESSONS, LEVELS } from "../lessons";
import { useProgress } from "../progress";
import { href } from "../router";
import { Rich, TopBar } from "../viz/parts";

const BEATS: [string, string][] = [
  ["Hook", "A short problem or a surprise."],
  ["Predict", "Choose what will happen, before you see it."],
  ["Watch", "Step through the run: code, memory and text in sync."],
  ["Tweak", "Change the code. The picture shows YOUR program."],
  ["Check", "Two quick questions."],
];

export function Home() {
  const { store, clear } = useProgress();
  const doneCount = LESSONS.filter((l) => store[l.id]?.done).length;
  const nextLesson = LESSONS.find((l) => !store[l.id]?.done) ?? LESSONS[0];

  return (
    <div className="app">
      <TopBar current="learn" />
      <div className="hub">
        <aside className="tree-col hub-tree" aria-label="Course">
          <CourseTree lang="python" here={{ kind: "hub" }} />
        </aside>
      <main className="page home">
        <section className="hero">
          <p className="crumbs">
            <a href={href.home}>All languages</a> · Python
          </p>
          <h1>Learn Python by watching it run.</h1>
          <p>
            Every lesson runs real Python in your browser. You see each name, each object and each call, one step at a
            time, and then you change the code and watch your own version.
          </p>
          <div className="hero-actions">
            <a className="button primary" href={href.lesson(nextLesson.id)}>
              {doneCount === 0 ? "Start lesson 1" : `Continue: ${nextLesson.title}`} →
            </a>
            <a className="button" href={href.play()}>
              Open the playground
            </a>
          </div>
        </section>

        <section className="how" aria-label="How a lesson works">
          {BEATS.map(([name, text], i) => (
            <div key={name} className="how-step">
              <span className="beat-n">{i + 1}</span>
              <strong>{name}</strong>
              <span>{text}</span>
            </div>
          ))}
        </section>

        <div className="progress-line">
          <span>
            {doneCount} of {LESSONS.length} lessons done
          </span>
          <progress value={doneCount} max={LESSONS.length} aria-label="Lessons done" />
          {doneCount > 0 && (
            <button
              onClick={() => {
                if (window.confirm("Remove your progress for all lessons in this browser?")) clear();
              }}
            >
              Reset progress
            </button>
          )}
        </div>

        {LEVELS.map((level) => {
          const lessons = LESSONS.filter((l) => l.level === level.level);
          return (
            <section key={level.level} className="level">
              <h2>
                <span className="level-n">Level {level.level}</span> {level.title}
              </h2>
              <p className="muted">{level.blurb}</p>
              <ol className="lesson-list">
                {lessons.map((l) => {
                  const p = store[l.id];
                  return (
                    <li key={l.id}>
                      <a className={`lesson-card${p?.done ? " done" : ""}`} href={href.lesson(l.id)}>
                        <span className="lesson-title">{l.title}</span>
                        <span className="lesson-summary">
                          <Rich text={l.summary} />
                        </span>
                        {p?.done && (
                          <span className="done-tag">
                            ✓ Done · {p.checkRight}/{p.checkTotal}
                          </span>
                        )}
                      </a>
                    </li>
                  );
                })}
              </ol>
            </section>
          );
        })}
        <p className="muted footnote">Progress is saved in this browser only.</p>
      </main>
      </div>
    </div>
  );
}
