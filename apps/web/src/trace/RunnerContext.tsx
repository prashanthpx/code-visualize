// One Python worker for the whole app. Pages call run(); the worker survives
// navigation between the lessons and the playground.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { PyRunner, type RunnerStatus } from "./runner";
import type { Trace } from "./types";

export const MAX_STEPS = 5000;

interface RunnerApi {
  status: RunnerStatus;
  python: string;
  failure: string | null;
  run: (code: string, stdin: string) => Promise<Trace>;
}

const Ctx = createContext<RunnerApi | null>(null);

export function RunnerProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<RunnerStatus>("loading");
  const [python, setPython] = useState("");
  const [failure, setFailure] = useState<string | null>(null);
  const runner = useRef<PyRunner | null>(null);

  useEffect(() => {
    const r = new PyRunner((s, detail) => {
      setStatus(s);
      if (s === "ready" && detail) setPython(detail);
      if (s === "failed") setFailure(`Python could not start: ${detail}`);
    });
    runner.current = r;
    return () => r.dispose();
  }, []);

  const run = useCallback(async (code: string, stdin: string) => {
    if (!runner.current) throw new Error("Python is not ready.");
    const lines = stdin.length ? stdin.split("\n") : [];
    return runner.current.run(code, lines, MAX_STEPS);
  }, []);

  return <Ctx.Provider value={{ status, python, failure, run }}>{children}</Ctx.Provider>;
}

export function useRunner(): RunnerApi {
  const api = useContext(Ctx);
  if (!api) throw new Error("useRunner needs <RunnerProvider>");
  return api;
}
