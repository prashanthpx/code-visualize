import type { Lesson } from "./types";

export const LEVEL_2: Lesson[] = [
  {
    id: "lists-and-indexes",
    level: 2,
    title: "Lists and indexes",
    summary: "A list is a row of slots. Index 0 is the first; -1 is the last.",
    hook: `A \`list\` is a row of numbered slots. Each slot points to an object.

The first slot is index **0**. Negative indexes count from the right: **-1** is the last slot.`,
    code: `letters = ["a", "b", "c", "d"]
first = letters[0]
last = letters[-1]
letters[1] = "B"
letters.append("e")
print(first, last, letters)
`,
    expect: { stdout: "a d ['a', 'B', 'c', 'd', 'e']\n", error: null },
    predict: {
      question: "What is `letters[-1]` on line 3?",
      options: ['"a"', '"d"', "An IndexError"],
      answer: 1,
      explain: "-1 means the last slot. At line 3 the list is a, b, c, d, so `letters[-1]` is \"d\".",
    },
    notes: {
      4: "`letters[1] = \"B\"` puts a new object in slot 1. The list is the same object; only one slot changed.",
      5: "`append` adds a slot at the end. The list object is still the same.",
    },
    tweak: {
      task: "Print the middle part of the final list, \"B\" and \"c\", with a slice: `letters[start:stop]`.",
      goalText: "Prints ['B', 'c']",
      goal: { contains: "['B', 'c']", error: null },
      hint: "A slice stops BEFORE the stop index. \"B\" is at index 1 and \"c\" is at index 2.",
      solution: `letters = ["a", "b", "c", "d"]
letters[1] = "B"
letters.append("e")
print(letters[1:3])
`,
    },
    check: [
      {
        question: "For `nums = [10, 20, 30]`, what is `nums[3]`?",
        options: ["30", "IndexError", "None"],
        answer: 1,
        explain: "The indexes are 0, 1 and 2. Index 3 does not exist: IndexError: list index out of range.",
      },
      {
        question: "What does `nums[1:]` give for `[10, 20, 30]`?",
        options: ["[20, 30]", "[10]", "[10, 20]"],
        answer: 0,
        explain: "From index 1 to the end. A slice is a NEW list.",
      },
    ],
  },
  {
    id: "two-names-one-list",
    level: 2,
    title: "Two names, one list",
    summary: "`b = a` does not copy a list. Both names see every change.",
    hook: `This is the most common surprise in Python.

\`b = a\` does **not** copy the list. It adds a second tag to the **same** list. A change through \`b\` is a change you also see through \`a\`.`,
    code: `a = [1, 2]
b = a
b.append(3)
print(a)
`,
    expect: { stdout: "[1, 2, 3]\n", error: null },
    predict: {
      question: "What does `print(a)` show?",
      options: ["[1, 2]", "[1, 2, 3]", "An error"],
      answer: 1,
      explain: "`a` and `b` point to one list. `b.append(3)` changes that list, so `a` shows the 3 too.",
    },
    minutes: 6,
    goals: ["See what `b = a` really does", "Watch one list change through two names", "Learn when you need a copy"],
    scenes: [
      {
        after: 0,
        tag: "setup",
        label: "The setup",
        title: "Two names, one question",
        body: `This program makes one list and gives it two names. Then it changes the list through one name and prints the other name.

Keep your prediction in mind. The picture will show you if it was correct.`,
        key: "In Python, a name is a tag on an object. A name is not a box that holds its own copy.",
      },
      {
        after: 1,
        tag: "concept",
        label: "A list",
        title: "A name points to a list",
        body: `Line 1 makes a list object with two slots, and the name \`a\` points to it.

The name lives in the frame on the left. The list lives with the objects on the right. The arrow joins them.`,
      },
      {
        after: 2,
        tag: "surprise",
        label: "b = a",
        title: "`b = a` copies nothing",
        body: `Line 2 does not make a new list. It adds a second arrow to the **same** list.

Count the lists on the right: there is still only one.`,
        key: "Assignment never copies an object. It only binds a name to an object.",
      },
      {
        after: 3,
        tag: "flow",
        label: "Append",
        title: "A change through `b`",
        body: `\`b.append(3)\` adds a slot to the list that \`b\` points to. \`a\` points to that same list.

The list changes in place. Neither arrow moves.`,
      },
      {
        after: "end",
        tag: "result",
        label: "Result",
        title: "`a` sees the 3",
        body: `\`print(a)\` follows the arrow from \`a\` and finds \`[1, 2, 3]\`.

For two separate lists, make a copy: \`b = a.copy()\`. You will try that in the next step.`,
        key: "Two names that point to one mutable object see each other's changes.",
      },
    ],
    notes: {
      2: "Two arrows, one list. Nothing was copied.",
      3: "The list changed in place. Both arrows still point to it.",
    },
    tweak: {
      task: "Change line 2 so that `b` is a COPY. Then `a` must stay [1, 2].",
      goalText: "Prints [1, 2]",
      goal: { stdout: "[1, 2]\n" },
      hint: "Lists have a `.copy()` method. `list(a)` and `a[:]` also make a copy.",
      solution: `a = [1, 2]
b = a.copy()
b.append(3)
print(a)
`,
    },
    check: [
      {
        question: "After `b = a`, what does `a is b` give?",
        options: ["True", "False"],
        answer: 0,
        explain: "`is` checks if two names point to the same object. They do.",
      },
      {
        question: "A function does `items.append(1)` on a list that you passed in. Does your list change?",
        options: ["Yes", "No, the function gets a copy"],
        answer: 0,
        explain: "Python passes the object, not a copy. The parameter is one more tag on your list.",
      },
    ],
  },
  {
    id: "shallow-and-deep-copy",
    level: 2,
    title: "Shallow and deep copy",
    summary: "`copy()` copies the outer list only. The inner lists stay shared.",
    hook: `You made a copy, so you are safe. Are you?

\`copy()\` makes a new **outer** list. Its slots still point to the **same** inner lists. Follow the arrows.`,
    code: `grid = [[0, 0], [0, 0]]
dup = grid.copy()
dup[0][0] = 9
print(grid)
`,
    expect: { stdout: "[[9, 0], [0, 0]]\n", error: null },
    predict: {
      question: "What does `print(grid)` show?",
      options: ["[[0, 0], [0, 0]]", "[[9, 0], [0, 0]]", "An error"],
      answer: 1,
      explain: "`dup` is a new outer list, but `dup[0]` and `grid[0]` are the same inner list. Changing it shows through both.",
    },
    minutes: 7,
    goals: ["See how a list of lists is built", "Find out what `copy()` copies", "Learn when you need `deepcopy`"],
    scenes: [
      {
        after: 0,
        tag: "setup",
        label: "The setup",
        title: "A copy that is not safe",
        body: `This program makes a grid: a list of two rows. It copies the grid with \`copy()\`, changes the copy and prints the original.

If the copy were complete, \`grid\` would not change.`,
        key: "A list holds arrows to objects. It does not hold the objects themselves.",
      },
      {
        after: 1,
        tag: "concept",
        label: "Nested lists",
        title: "A list of lists",
        body: `Line 1 makes three lists: one outer list and two inner rows. Each slot of the outer list points to a row.

Follow the two arrows that leave the outer list.`,
      },
      {
        after: 2,
        tag: "surprise",
        label: "copy()",
        title: "`copy()` copies one level",
        body: `\`grid.copy()\` makes a **new outer list**. Its slots are copies of the old slots, so they point to the **same** two rows.

There are now two outer lists, but still only two rows.`,
        key: "A shallow copy copies the arrows. It does not copy the objects at the end of the arrows.",
      },
      {
        after: 3,
        tag: "flow",
        label: "Change",
        title: "`dup[0][0] = 9`",
        body: `Python follows \`dup[0]\` to the first row. That row is shared, so the 9 goes into the row that \`grid[0]\` also points to.

The outer lists did not change. Only the shared row changed.`,
      },
      {
        after: "end",
        tag: "result",
        label: "Result",
        title: "`grid` changed too",
        body: `\`print(grid)\` shows \`[[9, 0], [0, 0]]\`. The copy did not protect the rows.

\`copy.deepcopy(grid)\` copies every level, so the copy gets its own rows. You will try it in the next step.`,
      },
    ],
    notes: {
      2: "Two outer lists now. Look at their slots: the arrows go to the SAME two inner lists.",
    },
    tweak: {
      task: "Use `copy.deepcopy` so that `grid` does not change. Add `import copy` at the top.",
      goalText: "Prints [[0, 0], [0, 0]]",
      goal: { stdout: "[[0, 0], [0, 0]]\n" },
      hint: "`dup = copy.deepcopy(grid)` copies the inner lists too.",
      solution: `import copy

grid = [[0, 0], [0, 0]]
dup = copy.deepcopy(grid)
dup[0][0] = 9
print(grid)
`,
    },
    check: [
      {
        question: "`rows = [[0] * 2] * 2` and then `rows[0][0] = 1`. What is `rows`?",
        options: ["[[1, 0], [0, 0]]", "[[1, 0], [1, 0]]", "An error"],
        answer: 1,
        explain: "`* 2` on the outer list repeats the same inner list two times. Use `[[0] * 2 for _ in range(2)]` for two different rows.",
      },
      {
        question: "Which call copies the inner lists too?",
        options: ["`grid.copy()`", "`grid[:]`", "`copy.deepcopy(grid)`"],
        answer: 2,
        explain: "`copy()` and `[:]` are shallow. `deepcopy` copies every level.",
      },
    ],
  },
  {
    id: "tuple-that-changes",
    level: 2,
    title: "A tuple that changes?",
    summary: "A tuple cannot change its slots, but an object in a slot can change.",
    hook: `A \`tuple\` is immutable. So how can this tuple print a different value?

The tuple's **slots** cannot change. But a slot can point to a **mutable** object, like a list.`,
    code: `t = (1, [2, 3])
t[1].append(4)
print(t)
`,
    expect: { stdout: "(1, [2, 3, 4])\n", error: null },
    predict: {
      question: "What happens on line 2?",
      options: ["TypeError: a tuple cannot change", "The list inside changes: (1, [2, 3, 4])", "Nothing changes"],
      answer: 1,
      explain: "`t[1]` reads the slot; it does not write it. Then `.append` changes the list. The tuple still points to the same list.",
    },
    notes: {
      2: "The tuple card did not change: its slot points to the same list. Only the list grew.",
    },
    tweak: {
      task: "Now try to WRITE a slot of the tuple: `t[1] = [9]`. Read the error.",
      goalText: "Raises TypeError",
      goal: { error: "TypeError" },
      hint: "Replace line 2 with `t[1] = [9]`.",
      solution: `t = (1, [2, 3])
t[1] = [9]
print(t)
`,
    },
    check: [
      {
        question: "Which of these can be a dict key?",
        options: ["`(1, 2)`", "`(1, [2])`", "`[1, 2]`"],
        answer: 0,
        explain: "A key must be hashable. A tuple is hashable only if all its items are hashable. A list is not.",
      },
      {
        question: "Why use a tuple instead of a list?",
        options: ["It is faster to append to", "It shows that the slots must not change", "It can hold more items"],
        answer: 1,
        explain: "A tuple is a fixed record, for example a point `(x, y)`. It also can be a dict key or a set item.",
      },
    ],
  },
  {
    id: "swap-with-unpacking",
    level: 2,
    title: "Swap with unpacking",
    summary: "`a, b = b, a` reads the right side first, then assigns.",
    hook: `In many languages a swap needs a temporary name.

In Python, \`a, b = b, a\` does it in one line. Python reads **all** of the right side first. Then it assigns the names, left to right.`,
    code: `a = 1
b = 2
a, b = b, a
print(a, b)
`,
    cards: true,
    expect: { stdout: "2 1\n", error: null },
    predict: {
      question: "What does `print(a, b)` show?",
      options: ["2 1", "2 2", "1 1"],
      answer: 0,
      explain: "Python makes the pair (2, 1) from the right side first. Then `a` gets 2 and `b` gets 1.",
    },
    notes: {
      3: "Both arrows moved in one step. No object changed; only the tags moved.",
    },
    tweak: {
      task: "Rotate three names: start with `x, y, z = 1, 2, 3` and make them 2, 3, 1 in one line.",
      goalText: "Prints 2 3 1",
      goal: { stdout: "2 3 1\n" },
      hint: "`x, y, z = y, z, x`",
      solution: `x, y, z = 1, 2, 3
x, y, z = y, z, x
print(x, y, z)
`,
    },
    check: [
      {
        question: "What does `first, *rest = [1, 2, 3]` give for `rest`?",
        options: ["[2, 3]", "(2, 3)", "3"],
        answer: 0,
        explain: "The starred name collects the remaining items into a list.",
      },
      {
        question: "What does `a, b = [1, 2, 3]` do?",
        options: ["a=1, b=2", "a=1, b=[2, 3]", "ValueError: too many values to unpack"],
        answer: 2,
        explain: "The counts must match, unless you use a starred name.",
      },
    ],
  },
  {
    id: "dictionaries",
    level: 2,
    title: "Dictionaries",
    summary: "A dict maps keys to values. Look up by key, not by position.",
    hook: `A \`dict\` is a table of **key → value** rows. You find a value by its key.

\`d[key]\` fails if the key is missing. \`d.get(key, default)\` gives the default instead.`,
    code: `ages = {"ana": 31, "bo": 25}
ages["cy"] = 40
ages["bo"] += 1
print(ages.get("dee", 0))
print(ages)
`,
    expect: { stdout: "0\n{'ana': 31, 'bo': 26, 'cy': 40}\n", error: null },
    predict: {
      question: "What does `ages.get(\"dee\", 0)` give?",
      options: ["0", "KeyError", "None"],
      answer: 0,
      explain: "\"dee\" is not a key, so `get` returns the default that you gave: 0. `ages[\"dee\"]` would raise KeyError.",
    },
    notes: {
      2: "A new key adds a new row. The dict is still the same object.",
      3: "`+=` reads the old value 25, makes 26, and puts it in the same row.",
    },
    tweak: {
      task: "Count the letters in \"banana\" with a dict: one row for each letter. Print the dict.",
      goalText: "Prints {'b': 1, 'a': 3, 'n': 2}",
      goal: { stdout: "{'b': 1, 'a': 3, 'n': 2}\n" },
      hint: "For each letter: `counts[ch] = counts.get(ch, 0) + 1`.",
      solution: `counts = {}
for ch in "banana":
    counts[ch] = counts.get(ch, 0) + 1
print(counts)
`,
    },
    check: [
      {
        question: "In which order does a dict keep its keys (Python 3.7 and later)?",
        options: ["Sorted order", "The order you added them", "No fixed order"],
        answer: 1,
        explain: "A dict keeps insertion order. Changing a value does not move its key.",
      },
      {
        question: "What does `\"ana\" in ages` check?",
        options: ["If \"ana\" is a key", "If \"ana\" is a value", "Both"],
        answer: 0,
        explain: "`in` on a dict checks the keys. Use `in ages.values()` for the values.",
      },
    ],
  },
  {
    id: "list-comprehensions",
    level: 2,
    title: "List comprehensions",
    summary: "One line that loops, filters and builds a new list.",
    hook: `A list comprehension is a short way to write a common loop: start empty, loop, filter, append.

The first part of this program is the long loop. Watch it build the list. The last line does the same work in one expression.`,
    code: `nums = [1, 2, 3, 4, 5, 6]
evens = []
for n in nums:
    if n % 2 == 0:
        evens.append(n * n)

short = [n * n for n in nums if n % 2 == 0]
print(evens, short)
`,
    expect: { stdout: "[4, 16, 36] [4, 16, 36]\n", error: null },
    predict: {
      question: "What does the comprehension on line 7 make?",
      options: ["[4, 16, 36]", "[1, 9, 25]", "[2, 4, 6]"],
      answer: 0,
      explain: "It keeps the even numbers (2, 4, 6) and squares them: 4, 16, 36. It is the same as the loop above it.",
    },
    notes: {
      5: "One more item in `evens`. The loop body runs only for even numbers.",
      7: "The whole loop runs inside this one line, so the step stays on line 7. When the line ends, `short` points to a NEW list.",
    },
    tweak: {
      task: "Write one comprehension that makes the lengths of the words in `[\"hi\", \"hello\", \"hey\"]`.",
      goalText: "Prints [2, 5, 3]",
      goal: { stdout: "[2, 5, 3]\n" },
      hint: "`[len(w) for w in words]`",
      solution: `words = ["hi", "hello", "hey"]
print([len(w) for w in words])
`,
    },
    check: [
      {
        question: "In `[f(x) for x in xs if g(x)]`, which part filters?",
        options: ["`f(x)`", "`if g(x)`", "`for x in xs`"],
        answer: 1,
        explain: "The `if` part decides which items go in. The first part decides what goes in.",
      },
      {
        question: "What does `{w: len(w) for w in [\"a\", \"bb\"]}` make?",
        options: ["A set", "A dict {'a': 1, 'bb': 2}", "A list of pairs"],
        answer: 1,
        explain: "With `key: value` in braces, it is a dict comprehension.",
      },
    ],
  },
];
