// Client for public/pyodide-worker.js. One worker; if a run takes too long we
// terminate the worker (the only safe way to stop Python) and start a new one.
import type { Trace } from "./types";

export type RunnerStatus = "loading" | "ready" | "running" | "failed";

interface Pending {
  resolve: (trace: Trace) => void;
  reject: (err: Error) => void;
  timer: number;
}

export class PyRunner {
  private worker!: Worker;
  private nextId = 1;
  private pending = new Map<number, Pending>();
  private onStatus: (status: RunnerStatus, detail?: string) => void;

  constructor(onStatus: (status: RunnerStatus, detail?: string) => void) {
    this.onStatus = onStatus;
    this.start();
  }

  private start() {
    this.onStatus("loading");
    this.worker = new Worker("/pyodide-worker.js");
    this.worker.onmessage = (event: MessageEvent) => {
      const msg = event.data;
      if (msg.type === "ready") {
        this.onStatus("ready", msg.python);
        return;
      }
      if (msg.type === "fatal") {
        this.onStatus("failed", msg.message);
        return;
      }
      const job = this.pending.get(msg.id);
      if (!job) return;
      this.pending.delete(msg.id);
      window.clearTimeout(job.timer);
      this.onStatus("ready");
      if (msg.type === "result") job.resolve(msg.trace as Trace);
      else job.reject(new Error(msg.message));
    };
  }

  dispose() {
    this.onStatus = () => {};
    this.worker.terminate();
    for (const job of this.pending.values()) window.clearTimeout(job.timer);
    this.pending.clear();
  }

  run(code: string, stdin: string[], maxSteps = 5000, timeoutMs = 15000): Promise<Trace> {
    const id = this.nextId++;
    this.onStatus("running");
    return new Promise<Trace>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.pending.delete(id);
        this.worker.terminate();
        reject(
          new Error(
            `The program ran for more than ${timeoutMs / 1000} s and was stopped. ` +
              "Look for a loop that never ends.",
          ),
        );
        this.start();
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.worker.postMessage({ id, code, stdin, maxSteps });
    });
  }
}
