// The course tree: Language -> Level -> Lesson, then the Playground and its examples.
// CourseTree is the tree itself. CourseRail holds it on the lesson and playground pages:
// a thin rail by default (the stage keeps its width), a pop-over when opened, or a
// pinned column when the learner pins it. The choice is kept in this browser.
import { useEffect, useRef, useState } from "react";
import { EXAMPLES } from "../examples";
import { LANGUAGES, type LangId } from "../languages";
import { LESSONS, LEVELS } from "../lessons";
import { lessonMinutes } from "../lessons/scenes";
import { useProgress } from "../progress";
import { href } from "../router";
import { SearchBox } from "./SearchBox";

export type Here = { kind: "lesson"; id: string } | { kind: "play"; example?: string } | { kind: "hub" };

export function CourseTree({
  lang,
  here,
  onNavigate,
  autoFocusSearch = false,
}: {
  lang: LangId;
  here: Here;
  onNavigate?: () => void;
  autoFocusSearch?: boolean;
}) {
  const { store } = useProgress();
  const [query, setQuery] = useState("");
  const doneAll = LESSONS.filter((l) => store[l.id]?.done).length;
  const currentLevel = here.kind === "lesson" ? LESSONS.find((l) => l.id === here.id)?.level : undefined;
  const [open, setOpen] = useState<Set<string>>(() => {
    if (here.kind === "hub") return new Set(LEVELS.map((l) => `L${l.level}`));
    if (here.kind === "play") return new Set(["play"]);
    return new Set(currentLevel ? [`L${currentLevel}`] : []);
  });
  const flip = (key: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(key)) n.delete(key);
      else n.add(key);
      return n;
    });

  return (
    <nav className="tree" aria-label="Course map">
      <div className="tree-top">
        <div className="tree-progress">
          <span>
            {doneAll}/{LESSONS.length} lessons complete
          </span>
          <progress value={doneAll} max={LESSONS.length} aria-label="Lessons complete" />
        </div>
        <SearchBox value={query} onChange={setQuery} autoFocus={autoFocusSearch} onOpen={onNavigate} placeholder="Search concepts…" />
      </div>
      {!query.trim() && (
      <ul>
        {LANGUAGES.map((language) =>
          language.status === "planned" ? (
            <li key={language.id} className="tree-lang planned" aria-disabled="true" title={`${language.name} is coming soon`}>
              <span className="tree-row">
                <span className="lang-mark small">{language.mark}</span> {language.name}
                <span className="soon">soon</span>
              </span>
            </li>
          ) : (
            <li key={language.id} className={`tree-lang${language.id === lang ? " on" : ""}`}>
              <a className="tree-row tree-lang-name" href={href.lang(language.id)} onClick={onNavigate}>
                <span className="lang-mark small">{language.mark}</span> {language.name}
              </a>
              <ul>
                {LEVELS.map((level) => {
                  const lessons = LESSONS.filter((l) => l.level === level.level);
                  const done = lessons.filter((l) => store[l.id]?.done).length;
                  const key = `L${level.level}`;
                  const isOpen = open.has(key);
                  return (
                    <li key={key} className={`tree-level${isOpen ? " open" : ""}${currentLevel === level.level ? " here" : ""}`}>
                      <button className="tree-row tree-level-row" aria-expanded={isOpen} onClick={() => flip(key)}>
                        <span className="tree-level-n">{String(level.level).padStart(2, "0")}</span>
                        <span className="tree-level-text">
                          <span className="tree-text">{level.title}</span>
                          <span className={`tree-count${done === lessons.length ? " all" : ""}`}>
                            {done}/{lessons.length} complete
                          </span>
                        </span>
                        <span className="caret" aria-hidden="true">{isOpen ? "▴" : "▾"}</span>
                      </button>
                      {isOpen && (
                        <ul>
                          {lessons.map((l) => {
                            const here_ = here.kind === "lesson" && here.id === l.id;
                            const isDone = store[l.id]?.done;
                            return (
                              <li key={l.id}>
                                <a
                                  className={`tree-row tree-lesson${here_ ? " current" : ""}${isDone ? " done" : ""}`}
                                  href={href.lesson(l.id, language.id)}
                                  aria-current={here_ ? "page" : undefined}
                                  onClick={onNavigate}
                                >
                                  <span className="tree-mark" aria-hidden="true">{isDone ? "✓" : here_ ? "●" : "○"}</span>
                                  <span className="tree-text">{l.title}</span>
                                  <span className="tree-min">{lessonMinutes(l)}m</span>
                                </a>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </li>
                  );
                })}
                <li className="tree-level tree-play">
                  <button className="tree-row tree-level-row" aria-expanded={open.has("play")} onClick={() => flip("play")}>
                    <span className="tree-level-n">▶</span>
                    <span className="tree-level-text">
                      <span className="tree-text">Playground</span>
                      <span className="tree-count">{EXAMPLES.length} examples</span>
                    </span>
                    <span className="caret" aria-hidden="true">{open.has("play") ? "▴" : "▾"}</span>
                  </button>
                  {open.has("play") && (
                    <ul>
                      {EXAMPLES.map((ex) => {
                        const here_ = here.kind === "play" && here.example === ex.id;
                        return (
                          <li key={ex.id}>
                            <a
                              className={`tree-row tree-example${here_ ? " current" : ""}`}
                              href={href.play(`ex=${ex.id}`, language.id)}
                              aria-current={here_ ? "page" : undefined}
                              onClick={onNavigate}
                            >
                              <span className="tree-mark" aria-hidden="true">{here_ ? "●" : "·"}</span>
                              <span className="tree-text">{ex.title}</span>
                            </a>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              </ul>
            </li>
          ),
        )}
      </ul>
      )}
    </nav>
  );
}

const PIN_KEY = "codeanima-tree";
/** At this width and more, the tree is open by default. */
const WIDE = 1600;

function readPinned(): boolean {
  try {
    const v = localStorage.getItem(PIN_KEY);
    if (v === "pinned") return true;
    if (v === "rail") return false;
  } catch {
    // No storage: use the default below.
  }
  // No choice yet: open on a wide screen, where the stage keeps enough width.
  return window.innerWidth >= WIDE;
}

function useNarrow(): boolean {
  const query = "(max-width: 820px)";
  const [narrow, setNarrow] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = () => setNarrow(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return narrow;
}

export function CourseRail({ lang, here }: { lang: LangId; here: Here }) {
  const [pinned, setPinnedState] = useState(readPinned);
  const [open, setOpen] = useState(false);
  const [focusSearch, setFocusSearch] = useState(false);
  const narrow = useNarrow();
  const box = useRef<HTMLDivElement>(null);
  const { store } = useProgress();
  const asColumn = pinned && !narrow;

  const setPinned = (p: boolean) => {
    setPinnedState(p);
    setOpen(false);
    try {
      localStorage.setItem(PIN_KEY, p ? "pinned" : "rail");
    } catch {
      // The choice holds only for this page.
    }
  };

  // "[" opens and closes the tree (not while the learner types). Escape closes it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest(".cm-editor, input, textarea, select")) return;
      if (e.key === "[" && !asColumn) {
        e.preventDefault();
        setFocusSearch(false);
        setOpen((o) => !o);
      } else if (e.key === "/" && !asColumn && !open) {
        // Open the tree and put the cursor in its search box.
        e.preventDefault();
        setFocusSearch(true);
        setOpen(true);
      } else if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [asColumn, open]);

  // A click outside the pop-over closes it.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [open]);

  if (asColumn) {
    return (
      <aside className="tree-col" aria-label="Course">
        <div className="tree-head">
          <strong>Course</strong>
          <button className="tree-pin" onClick={() => setPinned(false)} title="Fold the course map into the rail">
            ⇤ Fold
          </button>
        </div>
        <CourseTree lang={lang} here={here} />
      </aside>
    );
  }

  const level = here.kind === "lesson" ? LESSONS.find((l) => l.id === here.id)?.level : undefined;
  const dots = level ? LESSONS.filter((l) => l.level === level) : [];
  return (
    <div className="rail-box" ref={box}>
      <aside className="rail" aria-label="Course">
        <button
          className={`rail-open${open ? " on" : ""}`}
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          title="Course map  ( [ )"
          aria-label="Course map"
        >
          ☰
        </button>
        {level !== undefined && <span className="rail-level" title={LEVELS.find((l) => l.level === level)?.title}>L{level}</span>}
        {dots.map((l) => {
          const here_ = here.kind === "lesson" && here.id === l.id;
          const done = store[l.id]?.done;
          return (
            <a
              key={l.id}
              className={`rail-dot${here_ ? " current" : ""}${done ? " done" : ""}`}
              href={href.lesson(l.id, lang)}
              title={l.title}
              aria-label={l.title}
              aria-current={here_ ? "page" : undefined}
            >
              {done ? "✓" : here_ ? "●" : "○"}
            </a>
          );
        })}
        {here.kind === "play" && <span className="rail-level" title="Playground">▶</span>}
      </aside>
      {open && (
        <div className="tree-pop" role="dialog" aria-label="Course map">
          <div className="tree-head">
            <strong>Course</strong>
            <span className="tree-head-actions">
              {!narrow && (
                <button className="tree-pin" onClick={() => setPinned(true)} title="Keep the course map open as a column">
                  ⇥ Pin
                </button>
              )}
              <button className="tree-close" onClick={() => setOpen(false)} aria-label="Close the course map">
                ×
              </button>
            </span>
          </div>
          <CourseTree lang={lang} here={here} onNavigate={() => setOpen(false)} autoFocusSearch={focusSearch} />
        </div>
      )}
    </div>
  );
}
