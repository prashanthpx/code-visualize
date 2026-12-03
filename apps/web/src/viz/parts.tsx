// Pieces that the playground and the lessons share.
import { useState, type ReactNode } from "react";
import type { LineMarks } from "../components/CodePane";
import type { Trace } from "../trace/types";
import { useRunner } from "../trace/RunnerContext";
import { href } from "../router";

/** Text with `code` spans and **bold** spans. */
export function Rich({ text }: { text: string }) {
  const out: ReactNode[] = [];
  const re = /`([^`]+)`|\*\*([^*]+)\*\*/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(m[1] !== undefined ? <code key={m.index}>{m[1]}</code> : <strong key={m.index}>{m[2]}</strong>);
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return <>{out}</>;
}

/** Paragraphs split on blank lines. */
export function Prose({ text }: { text: string }) {
  return (
    <>
      {text
        .trim()
        .split(/\n\s*\n/)
        .map((p, i) => (
          <p key={i}>
            <Rich text={p.replace(/\s*\n\s*/g, " ")} />
          </p>
        ))}
    </>
  );
}


/** Highlights for the code pane at one step. */
export function codeMarks(trace: Trace | null, index: number): LineMarks {
  if (!trace) return {};
  const steps = trace.steps;
  const count = steps.length;
  const step = steps[index];
  const prev = index > 0 ? steps[index - 1] : undefined;
  const atEnd = count > 0 && index === count - 1;
  const marks: LineMarks = {
    next: step && !(atEnd && step.event === "return" && step.frames.length === 1) ? step.line : undefined,
    ran: prev?.line,
    error: atEnd && trace.error?.line ? trace.error.line : undefined,
  };
  if (count === 0 && trace.error?.line) marks.error = trace.error.line;
  return marks;
}

export function OutputBox({ trace, index }: { trace: Trace | null; index: number }) {
  const steps = trace?.steps ?? [];
  const step = steps[index];
  const atEnd = steps.length > 0 && index === steps.length - 1;
  const output = trace ? trace.stdout.slice(0, step ? step.out : trace.stdout.length) : "";
  const showError = trace?.error && (atEnd || steps.length === 0);
  return (
    <div className="output" aria-label="Program output">
      <div className="pane-head small">
        <h2>Output</h2>
      </div>
      <pre>
        {output}
        {showError && trace?.error && (
          <span className="err">
            {trace.error.type}: {trace.error.message}
            {trace.error.line ? ` (line ${trace.error.line})` : ""}
          </span>
        )}
      </pre>
    </div>
  );
}

type Theme = "dark" | "light";

function readTheme(): Theme {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

/** Dark is the default. The choice is kept in this browser (index.html applies it before the first paint). */
function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(readTheme);
  const next: Theme = theme === "dark" ? "light" : "dark";
  const flip = () => {
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("codeanima-theme", next);
    } catch {
      // Private mode: the choice lasts until the page reloads.
    }
    setTheme(next);
  };
  return (
    <button className="theme-toggle" onClick={flip} title={`Switch to the ${next} theme`} aria-label={`Switch to the ${next} theme`}>
      {theme === "dark" ? "\u263E" : "\u2600"}
    </button>
  );
}

export function TopBar({ children, current }: { children?: ReactNode; current: "home" | "learn" | "play" }) {
  const { status, python } = useRunner();
  return (
    <header className="top">
      <nav className="brand">
        <a className="logo" href={href.home}>
          codeanima
        </a>
        <a className={`nav${current === "learn" ? " on" : ""}`} href={href.lang()}>
          Learn
        </a>
        <a className={`nav${current === "play" ? " on" : ""}`} href={href.play()}>
          Playground
        </a>
      </nav>
      <div className="top-actions">
        {children}
        <span className="status" data-status={status}>
          {status === "loading" && "Loading Python…"}
          {status === "ready" && `Python ${python}`}
          {status === "running" && "Running…"}
          {status === "failed" && "Python failed to load"}
        </span>
        <ThemeToggle />
      </div>
    </header>
  );
}
