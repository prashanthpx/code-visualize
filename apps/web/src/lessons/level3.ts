import type { Lesson } from "./types";

export const LEVEL_3: Lesson[] = [
  {
    id: "calling-a-function",
    level: 3,
    title: "Calling a function",
    summary: "Each call gets a new frame. The frame goes away when the call returns.",
    hook: `When you call a function, Python opens a new **frame**: a private space for the names of that call.

When the function returns, the frame closes. Only the **return value** comes back.`,
    code: `def greet(name):
    message = "Hi " + name
    return message

text = greet("Ada")
print(text)
`,
    expect: { stdout: "Hi Ada\n", error: null },
    predict: {
      question: "After `greet` returns, does the name `message` still exist?",
      options: ["Yes, in the module", "No: it was in greet's frame, and that frame closed", "Yes, but only inside `text`"],
      answer: 1,
      explain:
        "`message` was a local name of the `greet` frame. The frame closed at the return. The string object lives on, because `text` now points to it.",
    },
    notes: {
      1: "`def` makes a function object and points `greet` to it. The body does not run yet.",
      3: "The return value goes back to the caller. Watch the `greet` frame close.",
    },
    tweak: {
      task: "Call `greet` two times, with \"Ada\" and with \"Bo\", and print both results.",
      goalText: "Prints Hi Ada, then Hi Bo",
      goal: { stdout: "Hi Ada\nHi Bo\n" },
      hint: "Each call opens its own frame with its own `name`.",
      solution: `def greet(name):
    message = "Hi " + name
    return message

print(greet("Ada"))
print(greet("Bo"))
`,
    },
    check: [
      {
        question: "What does a function return if it has no `return` line?",
        options: ["0", "None", "An error"],
        answer: 1,
        explain: "A function without `return` returns None.",
      },
      {
        question: "Two calls of the same function: do they share their local names?",
        options: ["Yes", "No, each call has its own frame"],
        answer: 1,
        explain: "Every call makes a new frame. This is what makes recursion work.",
      },
    ],
  },
  {
    id: "mutable-default-trap",
    level: 3,
    title: "The mutable default trap",
    summary: "A default value is made ONE time, when `def` runs, and shared by every call.",
    hook: `This function looks like it starts with an empty bag on every call.

It does not. Python makes the default list **one time**, when the \`def\` line runs. Every call that uses the default gets the **same** list.`,
    code: `def add_item(item, bag=[]):
    bag.append(item)
    return bag

print(add_item("pen"))
print(add_item("cup"))
`,
    expect: { stdout: "['pen']\n['pen', 'cup']\n", error: null },
    predict: {
      question: "What does the second call print?",
      options: ["['cup']", "['pen', 'cup']", "An error"],
      answer: 1,
      explain: "Both calls use the one default list that was made at `def` time. The first call left \"pen\" in it.",
    },
    notes: {
      1: "Look at the function card: the default list is already there, made one time.",
      2: "This is the default list from the function card, not a new list.",
    },
    tweak: {
      task: "Fix it: use `bag=None` and make a new list inside the function.",
      goalText: "Prints ['pen'], then ['cup']",
      goal: { stdout: "['pen']\n['cup']\n" },
      hint: "`if bag is None: bag = []`",
      solution: `def add_item(item, bag=None):
    if bag is None:
        bag = []
    bag.append(item)
    return bag

print(add_item("pen"))
print(add_item("cup"))
`,
    },
    check: [
      {
        question: "When does Python make the value of a default argument?",
        options: ["On every call", "One time, when `def` runs", "When the program ends"],
        answer: 1,
        explain: "Defaults are made one time. A mutable default (list, dict, set) is shared by all calls.",
      },
      {
        question: "Which default is safe?",
        options: ["`items=[]`", "`items=None`", "`items={}`"],
        answer: 1,
        explain: "None is immutable. Make the list inside the function when the argument is None.",
      },
    ],
  },
  {
    id: "recursion",
    level: 3,
    title: "Recursion and the call stack",
    summary: "A function that calls itself. Frames stack up, then close one by one.",
    hook: `A recursive function calls itself with a smaller problem.

Each call waits for the call below it. The frames **stack up** until the base case. Then the answers come back up, one frame at a time.`,
    code: `def fact(n):
    if n <= 1:
        return 1
    return n * fact(n - 1)

print(fact(4))
`,
    expect: { stdout: "24\n", error: null },
    predict: {
      question: "What is the largest number of `fact` frames open at the same time?",
      options: ["1", "4", "24"],
      answer: 1,
      explain: "fact(4) calls fact(3), which calls fact(2), which calls fact(1). That is 4 frames. fact(1) is the base case and returns without a new call.",
    },
    minutes: 8,
    goals: ["See a function call itself", "Watch frames stack up and close", "Find the base case that stops it"],
    scenes: [
      {
        after: 0,
        tag: "setup",
        label: "The setup",
        title: "A function that calls itself",
        body: `\`fact(n)\` gives n × (n − 1) × … × 1. It uses a smaller copy of the same problem: \`fact(4)\` is \`4 * fact(3)\`.

Watch the frames. Each call gets its own frame and its own \`n\`.`,
        key: "A recursive function needs a base case: a value where it stops calling itself.",
      },
      {
        after: 1,
        tag: "concept",
        label: "def",
        title: "`def` only makes the function",
        body: `The body on lines 2 to 4 does not run yet. \`def\` makes a function object and binds the name \`fact\` to it.

The body runs only when something calls \`fact\`.`,
      },
      {
        after: 6,
        tag: "flow",
        label: "First call",
        title: "`fact(4)` opens a frame",
        body: `Line 6 calls \`fact(4)\`. Python puts a new frame on the stack with \`n = 4\`.

\`4 <= 1\` is False, so line 4 needs the value of \`fact(3)\` before it can multiply.`,
      },
      {
        after: 4,
        tag: "flow",
        label: "Going down",
        title: "Each call waits for the next",
        body: `\`fact(4)\` pauses on line 4 and calls \`fact(3)\`. That call calls \`fact(2)\`, and \`fact(2)\` calls \`fact(1)\`.

Each frame waits on the stack with its own \`n\`. Count the frames as they appear.`,
        key: "The frames stack up. Only the top frame runs. The frames below it wait.",
      },
      {
        after: 2,
        nth: 4,
        tag: "surprise",
        label: "Base case",
        title: "The base case stops the calls",
        body: `In \`fact(1)\`, the test \`1 <= 1\` is True. This frame does not call \`fact\` again.

This is the deepest point: four \`fact\` frames are open at the same time.`,
      },
      {
        after: 3,
        tag: "flow",
        label: "Coming back",
        title: "The answers come back up",
        body: `\`fact(1)\` returns 1, and its frame leaves the stack. Now \`fact(2)\` can do its multiply: 2 × 1 = 2.

Each frame gives its answer to the frame below it: 2, then 6, then 24.`,
      },
      {
        after: "end",
        tag: "result",
        label: "Result",
        title: "24, one frame at a time",
        body: `The last frame, \`fact(4)\`, returns 4 × 6 = 24, and line 6 prints it.

The stack grew to four frames and then went back to one. Every recursive call works this way.`,
        key: "Without a base case, the stack grows until Python stops it with a RecursionError.",
      },
    ],
    notes: {
      3: "The base case. No new call: this frame returns 1 and the stack starts to get smaller.",
    },
    tweak: {
      task: "Write a recursive `sum_to(n)` that gives 1 + 2 + ... + n. Print `sum_to(4)`.",
      goalText: "Prints 10",
      goal: { stdout: "10\n" },
      hint: "Base case: `sum_to(0)` is 0. Otherwise `n + sum_to(n - 1)`.",
      solution: `def sum_to(n):
    if n == 0:
        return 0
    return n + sum_to(n - 1)

print(sum_to(4))
`,
    },
    check: [
      {
        question: "What happens if a recursive function has no base case?",
        options: ["It returns None", "RecursionError: the stack gets too deep", "It loops forever without error"],
        answer: 1,
        explain: "Python limits the depth of the stack (about 1000 frames by default) and raises RecursionError.",
      },
      {
        question: "In `return n * fact(n - 1)`, when does the multiply happen?",
        options: ["Before the inner call", "After the inner call returns"],
        answer: 1,
        explain: "Python needs the value of `fact(n - 1)` first. The frame waits for it.",
      },
    ],
  },
  {
    id: "closures",
    level: 3,
    title: "Closures remember",
    summary: "An inner function keeps the names of the function that made it.",
    hook: `\`make_counter\` returns, so its frame closes. But the inner function still uses \`count\`.

The inner function carries the names it needs with it. This is a **closure**. Look at the function card.`,
    code: `def make_counter():
    count = 0
    def step():
        nonlocal count
        count += 1
        return count
    return step

tick = make_counter()
tick()
print(tick())
`,
    expect: { stdout: "2\n", error: null },
    predict: {
      question: "What does `print(tick())` show?",
      options: ["1", "2", "An error: `count` is gone"],
      answer: 1,
      explain: "`step` keeps `count` alive in its closure. The first call made it 1; the second call makes it 2.",
    },
    notes: {
      7: "The `make_counter` frame closes, but the `step` function keeps `count` in its closure.",
    },
    tweak: {
      task: "Make two counters, `a` and `b`. Call each one time and print both results.",
      goalText: "Prints 1 1",
      goal: { stdout: "1 1\n" },
      hint: "Each call of `make_counter` makes a new `count`.",
      solution: `def make_counter():
    count = 0
    def step():
        nonlocal count
        count += 1
        return count
    return step

a = make_counter()
b = make_counter()
print(a(), b())
`,
    },
    check: [
      {
        question: "Why does `step` need `nonlocal count`?",
        options: [
          "Without it, `count += 1` makes a new local name and fails",
          "To make it faster",
          "To print the count",
        ],
        answer: 0,
        explain: "Assignment makes a local name. `nonlocal` says: use the name of the outer function.",
      },
      {
        question: "Do two counters from `make_counter()` share one `count`?",
        options: ["Yes", "No"],
        answer: 1,
        explain: "Each call of `make_counter` has its own frame, so each closure has its own `count`.",
      },
    ],
  },
];
