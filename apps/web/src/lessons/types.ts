// A lesson is data. The 5 beats (BRAINSTORM.md section 7):
//   1 Hook -> 2 Predict -> 3 Watch -> 4 Tweak -> 5 Check
// `npm run lessons` runs every lesson in Pyodide and fails when `expect` or a
// tweak `solution` no longer matches what Python does.

export interface Choice {
  question: string;
  options: string[];
  /** Index into options. */
  answer: number;
  /** Shown after the learner answers. */
  explain: string;
}

/** What a run must produce. Every given field must match. */
export interface Outcome {
  /** Exact stdout. */
  stdout?: string;
  /** stdout must contain this text. */
  contains?: string;
  /** Uncaught exception type, for example "TypeError". Use null for "no error". */
  error?: string | null;
}

/** The kind of a scene. It shows as a tag on the scene card. */
export type SceneTag = "setup" | "concept" | "flow" | "surprise" | "result";

/**
 * Beat 3 is told as a short story: 3 to 8 written scenes over the run of the lesson code.
 * A scene starts at a step of the trace and lasts until the next scene starts.
 * The scenes belong to the lesson code only. After a tweak, the page uses the step text.
 */
export interface Scene {
  /**
   * The scene starts right after this line has run (the same rule as `notes`).
   * 0 is the first step. "end" is the last step.
   */
  after: number | "end";
  /** When the line runs more than one time: start after run number `nth` (default 1). */
  nth?: number;
  tag: SceneTag;
  /** One or two words for the scene bar, for example "Base case". */
  label: string;
  title: string;
  /** One or two short paragraphs. Supports `code` and **bold**. */
  body: string;
  /** A "Key idea" box under the text. */
  key?: string;
}

export interface Lesson {
  id: string;
  level: number;
  title: string;
  /** One line for the lesson list. */
  summary: string;
  /** Beat 1: a short problem or a surprise. Supports `code` and **bold**. */
  hook: string;
  code: string;
  stdin?: string;
  /** Show small ints and strs as their own cards (default: inline in the slot). */
  cards?: boolean;
  /** Proved by the lesson check script. */
  expect: Outcome;
  /** Beat 2. */
  predict: Choice;
  /** About how long the lesson takes, in minutes. */
  minutes?: number;
  /** "In this lesson you will…": 2 or 3 short goals, shown in the first scene. */
  goals?: string[];
  /** Beat 3: the story of the run. Lessons without scenes use the step text only. */
  scenes?: Scene[];
  /** Beat 3: an extra note when a line has just run (key = line number). */
  notes?: Record<number, string>;
  /** Beat 4. */
  tweak: {
    task: string;
    goal: Outcome;
    /** Text that tells the learner what the goal is, for example "Prints [1, 2]". */
    goalText: string;
    hint?: string;
    /** A program that meets the goal. The check script runs it. */
    solution: string;
  };
  /** Beat 5. */
  check: Choice[];
}

export interface Level {
  level: number;
  title: string;
  blurb: string;
}
