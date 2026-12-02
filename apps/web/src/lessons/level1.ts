import type { Lesson } from "./types";

export const LEVEL_1: Lesson[] = [
  {
    id: "names-and-objects",
    level: 1,
    title: "Names and objects",
    summary: "A name is a tag on an object, not a box that holds a value.",
    hook: `Many books say "a variable is a box". In Python that picture fails.

A Python **name** is a tag. The tag points to an **object**. Two tags can point to the same object.`,
    code: `x = 5
y = x
x = 6
print(x, y)
`,
    cards: true,
    expect: { stdout: "6 5\n", error: null },
    predict: {
      question: "What does `print(x, y)` show?",
      options: ["6 6", "6 5", "5 6", "An error"],
      answer: 1,
      explain:
        "`y = x` makes `y` point to the object that `x` points to: the 5. Then `x = 6` moves only the `x` tag to a new object. `y` still points to 5.",
    },
    notes: {
      2: "No value is copied. `y` now points to the same object as `x`.",
      3: "Only the `x` tag moves. The object 5 does not change, and `y` still points to it.",
    },
    tweak: {
      task: "Add one line so that `y` also shows 6. Do not type the number 6 again.",
      goalText: "Prints 6 6",
      goal: { stdout: "6 6\n" },
      hint: "Point `y` to the object that `x` points to, after `x` moves.",
      solution: `x = 5
y = x
x = 6
y = x
print(x, y)
`,
    },
    check: [
      {
        question: "After `a = 'hi'` and `b = a`, how many `str` objects are there?",
        options: ["1", "2", "0"],
        answer: 0,
        explain: "`b = a` adds a second tag. It does not make a new string.",
      },
      {
        question: "What does `x = 6` do to the object 5 that `x` pointed to before?",
        options: ["It changes the 5 into a 6", "Nothing: `x` now points to a different object", "It deletes it at once"],
        answer: 1,
        explain:
          "Assignment moves the tag. Objects like 5 never change. Python removes an object later, when no name points to it.",
      },
    ],
  },
  {
    id: "strings-never-change",
    level: 1,
    title: "Strings never change",
    summary: "String methods make a NEW string. The old one stays the same.",
    hook: `\`s.upper()\` looks like it changes \`s\`. It does not.

A \`str\` is **immutable**: Python cannot change it after it is made. Watch for the new card.`,
    code: `s = "hello"
t = s
s = s.upper()
print(s)
print(t)
`,
    cards: true,
    expect: { stdout: "HELLO\nhello\n", error: null },
    predict: {
      question: "What does `print(t)` show?",
      options: ["hello", "HELLO", "An error"],
      answer: 0,
      explain:
        "`s.upper()` makes a new string \"HELLO\". The assignment moves `s` to it. `t` still points to the old \"hello\", which did not change.",
    },
    notes: {
      3: "`upper()` made a NEW string. Look for the new card: the old \"hello\" card is still there for `t`.",
    },
    tweak: {
      task: "Strings cannot change, so `s[0] = \"J\"` fails. Try it. Then make the text \"Jello\" from `s` with a slice, and print it.",
      goalText: "Prints Jello",
      goal: { contains: "Jello", error: null },
      hint: "`s[1:]` is everything after the first letter. Use `+` to join two strings.",
      solution: `s = "hello"
j = "J" + s[1:]
print(j)
`,
    },
    check: [
      {
        question: "What does `name.strip()` do to `name`?",
        options: ["Removes the spaces from `name`", "Nothing: it returns a new string", "Raises an error"],
        answer: 1,
        explain: "Every `str` method returns a new string. Assign the result if you want to keep it: `name = name.strip()`.",
      },
      {
        question: "What does `s = 'cat'; s[0] = 'b'` do?",
        options: ["`s` becomes 'bat'", "TypeError", "It makes a copy"],
        answer: 1,
        explain: "`str` does not support item assignment: TypeError: 'str' object does not support item assignment.",
      },
    ],
  },
  {
    id: "and-or-stop-early",
    level: 1,
    title: "and / or stop early",
    summary: "Python skips the right side when the left side decides the result.",
    hook: `\`and\` and \`or\` do not always look at both sides.

If the left side already decides the answer, Python **does not run** the right side. This is called short-circuit. Watch which calls happen.`,
    code: `def loud(name, value):
    print("checking", name)
    return value

result = loud("a", 0) and loud("b", 1)
print("result:", result)
`,
    expect: { stdout: "checking a\nresult: 0\n", error: null },
    predict: {
      question: "Which lines does the program print before `result:`?",
      options: ["checking a", "checking a, then checking b", "Nothing"],
      answer: 0,
      explain:
        "`0` is falsy, so `0 and anything` is already false. Python does not call `loud(\"b\", 1)`. The result of `and` is the left value, 0.",
    },
    notes: {
      5: "Count the calls: only one frame for `loud` opened on this line.",
    },
    tweak: {
      task: "Change `and` to `or`. Predict the output first, then run it.",
      goalText: "Prints checking a, checking b, result: 1",
      goal: { stdout: "checking a\nchecking b\nresult: 1\n" },
      hint: "With `or`, a falsy left side does not decide the answer, so Python must look at the right side.",
      solution: `def loud(name, value):
    print("checking", name)
    return value

result = loud("a", 0) or loud("b", 1)
print("result:", result)
`,
    },
    check: [
      {
        question: "What is the value of `[] or 'empty'`?",
        options: ["[]", "'empty'", "True"],
        answer: 1,
        explain: "An empty list is falsy, so `or` returns the right side. `and` and `or` return one of the values, not always True or False.",
      },
      {
        question: "Which values are falsy?",
        options: ["0, '', [], None", "0 and None only", "'False' and '0'"],
        answer: 0,
        explain: "Zero, empty containers, empty strings, None and False are falsy. The strings 'False' and '0' are not empty, so they are truthy.",
      },
    ],
  },
  {
    id: "loops-break-continue",
    level: 1,
    title: "Loops: break and continue",
    summary: "`break` leaves the loop. `continue` jumps to the next item.",
    hook: `A \`for\` loop runs its body one time for each item.

Two words change the path: \`break\` stops the whole loop, and \`continue\` skips the rest of the body for this item only. Watch the highlighted line jump.`,
    code: `total = 0
for n in [3, 8, -1, 5]:
    if n < 0:
        break
    total += n
print(total)
`,
    expect: { stdout: "11\n", error: null },
    predict: {
      question: "What does the program print?",
      options: ["15", "11", "16", "3"],
      answer: 1,
      explain: "3 + 8 = 11. At -1, `break` stops the loop, so Python never adds 5.",
    },
    notes: {
      4: "`break`: the next line to run is after the loop. The 5 is never used.",
    },
    tweak: {
      task: "Change one word so that the loop skips negative numbers but still adds the 5.",
      goalText: "Prints 16",
      goal: { stdout: "16\n" },
      hint: "Which word goes to the next item instead of leaving the loop?",
      solution: `total = 0
for n in [3, 8, -1, 5]:
    if n < 0:
        continue
    total += n
print(total)
`,
    },
    check: [
      {
        question: "In `for n in items:`, what does `continue` do?",
        options: ["Stops the loop", "Goes to the next item", "Runs the body again with the same item"],
        answer: 1,
        explain: "`continue` skips the rest of the body for this item. The loop goes on with the next item.",
      },
      {
        question: "How many times does `while x < 3: x += 1` run its body if `x` starts at 0?",
        options: ["2", "3", "4"],
        answer: 1,
        explain: "x is 0, 1, 2 at the check: 3 times. When x is 3, the condition is false and the loop stops.",
      },
    ],
  },
  {
    id: "reading-errors",
    level: 1,
    title: "Read an error",
    summary: "An error message names the error, the line, and the frames that were open.",
    hook: `Errors are not a failure. They are Python telling you **what** went wrong and **where**.

Read the last line first: the error type and the message. Then look at the line number.`,
    code: `def average(nums):
    return sum(nums) / len(nums)

scores = []
print(average(scores))
`,
    expect: { stdout: "", error: "ZeroDivisionError" },
    predict: {
      question: "What happens when the program runs?",
      options: ["It prints 0", "ZeroDivisionError", "TypeError", "IndexError"],
      answer: 1,
      explain: "`sum([])` is 0 and `len([])` is 0. `0 / 0` raises ZeroDivisionError on line 2, inside `average`.",
    },
    notes: {
      2: "The error starts here, inside the `average` frame. Python then closes the frames one by one, because no code catches it.",
    },
    tweak: {
      task: "Change `average` so that it returns 0 for an empty list.",
      goalText: "Prints 0",
      goal: { stdout: "0\n", error: null },
      hint: "An empty list is falsy: `if not nums:` is true for `[]`.",
      solution: `def average(nums):
    if not nums:
        return 0
    return sum(nums) / len(nums)

scores = []
print(average(scores))
`,
    },
    check: [
      {
        question: "Which part of a traceback do you read first?",
        options: ["The first line", "The last line: the error type and the message", "The middle"],
        answer: 1,
        explain: "The last line says what went wrong. The lines above it show the path of calls that led there.",
      },
      {
        question: "`int('abc')` raises which error?",
        options: ["TypeError", "ValueError", "NameError"],
        answer: 1,
        explain: "The type (str) is correct, but the value cannot become an int: ValueError.",
      },
    ],
  },
];
