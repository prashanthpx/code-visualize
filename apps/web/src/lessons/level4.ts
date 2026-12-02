import type { Lesson } from "./types";

export const LEVEL_4: Lesson[] = [
  {
    id: "generators-pause",
    level: 4,
    title: "Generators pause",
    summary: "`yield` gives a value and freezes the function until the next `next()`.",
    hook: `A function with \`yield\` is a **generator** function. Calling it does not run the body.

Each \`next()\` runs the body until the next \`yield\`. Then the frame **freezes**, and keeps its names, until the next \`next()\`.`,
    code: `def countdown(n):
    while n > 0:
        yield n
        n -= 1

gen = countdown(3)
print(next(gen))
print(next(gen))
`,
    expect: { stdout: "3\n2\n", error: null },
    predict: {
      question: "When does line 2 (`while n > 0`) run for the first time?",
      options: ["On `gen = countdown(3)`", "On the first `next(gen)`", "Never"],
      answer: 1,
      explain: "`countdown(3)` only makes a generator object. The body starts on the first `next()`.",
    },
    notes: {
      6: "Look: no `countdown` frame opened. `gen` points to a generator object that has not started.",
      3: "`yield` sends `n` out and freezes the frame. The value of `n` is kept for later.",
    },
    tweak: {
      task: "Use a `for` loop over `countdown(3)` to print all the values.",
      goalText: "Prints 3, 2, 1",
      goal: { stdout: "3\n2\n1\n" },
      hint: "`for x in countdown(3): print(x)`. The `for` loop calls `next()` for you.",
      solution: `def countdown(n):
    while n > 0:
        yield n
        n -= 1

for x in countdown(3):
    print(x)
`,
    },
    check: [
      {
        question: "What does `next()` do when the generator has no more values?",
        options: ["Returns None", "Raises StopIteration", "Starts again"],
        answer: 1,
        explain: "A `for` loop catches StopIteration and ends. A direct `next()` call raises it.",
      },
      {
        question: "Why use a generator instead of a list?",
        options: ["It makes the values one at a time, so it uses little memory", "It is always faster", "It can be sorted"],
        answer: 0,
        explain: "A generator holds only its frame, not all the values. It can even be endless.",
      },
    ],
  },
  {
    id: "try-except-finally",
    level: 4,
    title: "try / except / finally",
    summary: "`except` catches an error. `finally` runs on every path, even after `return`.",
    hook: `\`try\` marks code that can fail. \`except\` says what to do if it fails.

\`finally\` runs **always**: after success, after a caught error, and even after a \`return\`. Watch the order of the output.`,
    code: `def parse(text):
    try:
        return int(text)
    except ValueError:
        print("bad:", text)
        return 0
    finally:
        print("done", text)

print(parse("42"))
print(parse("x"))
`,
    expect: { stdout: "done 42\n42\nbad: x\ndone x\n0\n", error: null },
    predict: {
      question: "What are the first two lines of output?",
      options: ["42, then done 42", "done 42, then 42", "only 42"],
      answer: 1,
      explain: "`return int(text)` gets the value 42, but before the function returns, `finally` runs and prints \"done 42\". Then the caller prints 42.",
    },
    notes: {
      3: "The `return` waits: `finally` must run first.",
      4: "`int(\"x\")` raised ValueError. This `except` matches, so the error stops here.",
    },
    tweak: {
      task: "Change `parse` so that bad text gives -1 instead of 0.",
      goalText: "The last line prints -1",
      goal: { stdout: "done 42\n42\nbad: x\ndone x\n-1\n" },
      hint: "Change the `return` in the `except` block.",
      solution: `def parse(text):
    try:
        return int(text)
    except ValueError:
        print("bad:", text)
        return -1
    finally:
        print("done", text)

print(parse("42"))
print(parse("x"))
`,
    },
    check: [
      {
        question: "When does the `else` block of a `try` run?",
        options: ["When an error occurs", "When no error occurs", "Always"],
        answer: 1,
        explain: "`else` runs only if the `try` block finished without an error. `finally` runs on every path.",
      },
      {
        question: "Why not write a bare `except:`?",
        options: ["It is slower", "It also catches errors you did not expect, and hides bugs", "It is a syntax error"],
        answer: 1,
        explain: "Catch the specific error that you can handle, for example `except ValueError`.",
      },
    ],
  },
];
