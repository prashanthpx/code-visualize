import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CodePane } from "../components/CodePane";
import { CourseRail } from "../components/CourseNav";
import { Stage } from "../components/Stage";
import { Timeline } from "../components/Timeline";
import { EXAMPLES } from "../examples";
import { href } from "../router";
import { MAX_STEPS, useRunner } from "../trace/RunnerContext";
import type { Ref, Trace } from "../trace/types";
import { OutputBox, TopBar, codeMarks } from "../viz/parts";
import { StepChanges } from "../viz/StepInfo";
import { usePlayer } from "../viz/usePlayer";
import { decodeCode, encodeCode } from "../viz/share";

export function Playground({ params }: { params: URLSearchParams }) {
  const initial = useMemo(() => {
    const code = params.get("code");
    const step = params.get("step");
    return {
      code: code ? (decodeCode(code) ?? undefined) : undefined,
      step: step ? Number(step) - 1 : undefined,
      example: EXAMPLES.find((e) => e.id === params.get("ex")) ?? EXAMPLES[0],
    };
    // Read the link one time, when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const { status, failure, run: runCode } = useRunner();
  const [code, setCode] = useState(initial.code ?? initial.example.code);
  const [stdin, setStdin] = useState(initial.code ? "" : (initial.example.stdin ?? ""));
  const [exampleId, setExampleId] = useState(initial.code ? "" : initial.example.id);
  const [trace, setTrace] = useState<Trace | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [inline, setInline] = useState(true);
  const [hovered, setHovered] = useState<Ref | null>(null);
  const [notice, setNotice] = useState("");
  const autoRan = useRef(false);

  const run = useCallback(async () => {
    setRunError(null);
    try {
      const t = await runCode(code, stdin);
      setTrace(t);
      player.reset(0);
      window.history.replaceState(null, "", href.play(`code=${encodeCode(code)}`));
      return t;
    } catch (err) {
      setTrace(null);
      setRunError(err instanceof Error ? err.message : String(err));
      return null;
    }
    // player.reset is stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, stdin, runCode]);

  const player = usePlayer(trace, { onRun: () => void run() });
  const { index } = player;
  const steps = trace?.steps ?? [];
  const step = steps[index];
  const prev = index > 0 ? steps[index - 1] : undefined;
  const stale = trace !== null && trace.code !== code;

  // Run the first program as soon as Python is ready, so the page is never empty.
  useEffect(() => {
    if (status === "ready" && !autoRan.current) {
      autoRan.current = true;
      void run().then((t) => {
        if (t && initial.step !== undefined) player.reset(Math.min(initial.step, t.steps.length - 1));
      });
    }
  }, [status, run, initial.step, player]);

  const chooseExample = (id: string) => {
    const ex = EXAMPLES.find((e) => e.id === id);
    if (!ex) return;
    setExampleId(id);
    setCode(ex.code);
    setStdin(ex.stdin ?? "");
    setTrace(null);
    setRunError(null);
  };

  const share = async () => {
    const url = `${window.location.origin}${window.location.pathname}${href.play(`code=${encodeCode(code)}&step=${index + 1}`)}`;
    try {
      await navigator.clipboard.writeText(url);
      setNotice("Link copied.");
    } catch {
      window.prompt("Copy this link:", url);
    }
    window.setTimeout(() => setNotice(""), 2000);
  };

  return (
    <div className="app">
      <TopBar current="play">
        <select value={exampleId} onChange={(e) => chooseExample(e.target.value)} aria-label="Examples">
          <option value="" disabled>
            Examples…
          </option>
          {EXAMPLES.map((ex) => (
            <option key={ex.id} value={ex.id}>
              {ex.title}
            </option>
          ))}
        </select>
        <label className="toggle" title="Show small immutable values (int, str, ...) inside the slots">
          <input type="checkbox" checked={inline} onChange={(e) => setInline(e.target.checked)} />
          Inline small values
        </label>
        <button onClick={share} disabled={!trace}>
          Share
        </button>
      </TopBar>

      <div className="shell">
      <CourseRail lang="python" here={{ kind: "play", example: exampleId || undefined }} />
      <main className="grid">
        <section className="left">
          <div className="pane-head">
            <h2>Code</h2>
            <button className="run" onClick={run} disabled={status !== "ready"} title="Run (Ctrl+Enter)">
              {stale || !trace ? "▶ Run" : "↻ Run again"}
            </button>
          </div>
          <CodePane code={code} onChange={setCode} marks={stale ? {} : codeMarks(trace, index)} />
          {stale && <div className="note">The code changed. Press Run to trace it again.</div>}
          <details className="stdin" open={stdin.length > 0}>
            <summary>Input for input() — one line per call</summary>
            <textarea
              value={stdin}
              onChange={(e) => setStdin(e.target.value)}
              rows={3}
              spellCheck={false}
              aria-label="Program input"
            />
          </details>
          <OutputBox trace={trace} index={index} />
        </section>

        <section className="right">
          {(runError || failure) && <div className="banner error">{runError ?? failure}</div>}
          {trace?.truncated && (
            <div className="banner">
              The program ran more than {MAX_STEPS.toLocaleString()} steps. codeanima shows the first{" "}
              {MAX_STEPS.toLocaleString()}.
            </div>
          )}
          {step && trace ? (
            <Stage
              trace={trace}
              index={index}
              step={step}
              prev={prev}
              inline={inline}
              hovered={hovered}
              setHovered={setHovered}
              seek={player.seek}
            />
          ) : (
            <div className="placeholder">
              {status === "loading" ? "Loading Python in your browser…" : "Press Run to watch the program."}
            </div>
          )}
        </section>
      </main>
      </div>

      <footer className="bottom">
        <StepChanges trace={trace} index={index} />
        <Timeline
          index={index}
          count={player.count}
          playing={player.playing}
          speed={player.speed}
          onSeek={player.seek}
          onTogglePlay={player.togglePlay}
          onSpeed={player.setSpeed}
        />
        {notice && <div className="toast">{notice}</div>}
      </footer>
    </div>
  );
}
