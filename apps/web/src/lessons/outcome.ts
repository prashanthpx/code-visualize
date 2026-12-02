// Does a run meet an Outcome? Used by the Tweak beat and by the lesson check script.
import type { Outcome } from "./types";

export interface RunResult {
  stdout: string;
  error: { type: string } | null;
  truncated?: boolean;
}

/** Returns null when the run meets the outcome, or the first reason why it does not. */
export function missOutcome(goal: Outcome, run: RunResult): string | null {
  if (run.truncated) return "The program did not finish (it ran too many steps).";
  if (goal.error !== undefined) {
    const got = run.error?.type ?? null;
    if (got !== goal.error) {
      if (goal.error === null) return `The program raised ${got}.`;
      return got ? `The program raised ${got}, not ${goal.error}.` : `The program must raise ${goal.error}.`;
    }
  }
  if (goal.stdout !== undefined && run.stdout !== goal.stdout) return "The output is not the same as the goal.";
  if (goal.contains !== undefined && !run.stdout.includes(goal.contains))
    return `The output does not contain ${JSON.stringify(goal.contains)}.`;
  return null;
}
