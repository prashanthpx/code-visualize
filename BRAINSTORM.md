# codeanima — Learn Python by Watching It Run

Status: Draft v0.3 (2026-11-30)
Scope: **All of Python**, from "what is a variable" to internals, taught with animations.
The AI/ML roadmap (https://claude.ai/artifact/5cmyCrkE9FT7eSLoCYr8W1) is only a reference
for one applied track (section 6.9). It does not limit the scope.

---

## 1. The core idea

**Show what Python really does, one step at a time, from real execution — on lesson code
AND on the learner's own code — and make the learner predict before they watch.**

Most Python confusion is not syntax. It is the *mental model*:

- Names are labels on objects, not boxes that hold values.
- Mutability and aliasing (`b = a; b.append(1)` changes `a`).
- Scope, closures, the call stack, recursion.
- Iteration: iterators, generators that pause and resume.
- The data model: why `len(x)` calls `x.__len__()`, why `a + b` can call `b.__radd__`.
- Cost: why `list.insert(0, x)` is slow and `deque.appendleft(x)` is fast.

Text explains these badly. A good animation explains them in 20 seconds.

codeanima has **two products on one engine**:

| Product | What it is | Who uses it |
|---|---|---|
| **Learn** | A full Python curriculum. Each lesson = hook → predict → watch → tweak → check | Newcomers, structured learning |
| **Visualize** | A playground: paste or write ANY program, watch it run, step back and forward | Everyone: learners, mentors explaining a bug, interview prep |

The **Visualize** product is the answer to "can we animate the user's own programs?".
Yes — see section 4. It is also what makes the Learn product cheap to author.

---

## 2. What we learn from the reference sites

| Pattern | Source | Keep? | Python twist |
|---|---|---|---|
| Lesson "plays like a film": play, pause, step back, speed, scrubber | dsaanimator | Yes | Same controls over a real execution trace |
| Running line highlights in sync with the visual | dsaanimator | Yes | Also frames, heap objects, arrows from names |
| Preset inputs + "your input" ("break it on purpose") | dsaanimator | Yes | Fully editable code, run in the browser |
| Textbook paragraph mapped to each step | dsaanimator | Yes | Caption bound to each trace step |
| ✓ ✗ ? markers for filters | dsaanimator SQL | Yes | `if`, comprehensions, `filter`, pandas masks |
| Live playground before any login | dsaanimator | Yes | The landing page IS the Visualize product |
| Login wall, interview focus, Java-first | dsaanimator | No | Free, fundamentals-first, Python-idiomatic |
| Client-only SPA, empty HTML without JS | designed-to-scale | No | Pre-render lesson text |


### 2.1 Animation study (2026-11-30, headless Chromium)

Method: `apps/e2e/research/*.mjs` opened both sites in the Playwright container, took frames
during each step, and listed the running animations (`document.getAnimations()`).
Screenshots: `research/shots/` (local only).

**Tech, both sites:** plain DOM/SVG + CSS transitions and keyframes. No canvas, no GSAP,
no Three.js. Our stack (React + SVG + CSS/Framer Motion) is enough.

**dsaanimator (playground: binary search, quick sort, BST insert, BFS)**

| What they do | Why it works |
|---|---|
| Data-shaped views: cells with index labels, bars for numbers, tree nodes | The picture looks like the idea, not like memory |
| Pointer badges `lo` / `mid` / `hi` under the cells; they glide (520 ms, `cubic-bezier(0.22, 1, 0.36, 1)`) | The eye follows the index; motion = the index changed |
| Cells outside the search window fade | Shows the problem getting smaller |
| State colors with a legend: compared, pivot, locked | One color = one meaning |
| A value token (70) travels down the tree to its place | The data moves, not only the highlight |
| One-line caption with real values: `70 ≥ 50 → go right` | Explains the decision, not the binding |
| Input box + Random / Shuffle / Insert; it autoplays | "Break it yourself" in one click |

**designed-to-scale (lesson "How a Request Travels", 10 steps)**

| What they do | Why it works |
|---|---|
| One scene that grows step by step; the camera re-frames when actors are added | A persistent world; nothing resets between steps |
| Packets loop along the edges during a step (Replay / Pause) | Ambient motion shows "this is happening now" |
| Metric chips on top (DNS 20 ms, CONNECT 60 ms, TOTAL 275 ms) that flash when they change | A running cost meter |
| "What changed" list per step with `+` (new) and `~` (changed) | The diff in words, next to the picture |
| Step type tag (PROBLEM, TECHNIQUE), KEY IDEA and GOOD TO KNOW callouts | The text has a clear role at each step |
| Named chapter timeline (Hit Enter, Find address, …) and a "You'll learn" list that ticks | The learner sees the shape of the lesson |
| Text enters with a 360 ms rise and fade; a spotlight ring (1.5 s) marks the new thing | The eye goes to what is new |
| Strong art direction: paper grid background, isometric objects, mono font | It looks like a product, not a debugger |

**Gaps in codeanima v0.1 (honest):** steps jump (cards appear, arrows only fade); every value
looks like a generic card (Python Tutor look); captions describe bindings, not decisions;
no "what changed" list; no cost meter; no persistent scene.

**Plan: Motion v2** (before more lessons). Status 2026-12-01: items 1–3 are built
(`components/motion.ts`, `components/fx.ts`, `components/Arrows.tsx`, `trace/decisions.ts`,
`trace/changes.ts`, `viz/StepInfo.tsx`). Items 4–5 are next. Motion v3 (2026-12-01): lit stage, camera fit, FLIP engine in fx.ts, caption pill, code band; framer-motion removed.

1. Motion grammar: arrows re-point by moving their end; new objects grow in with a
   spotlight ring; argument values fly into the new frame on a call; the return value flies
   back to its name; `append` slides a new cell in; unreachable objects shrink and fade.
   One easing for moves (520 ms, `cubic-bezier(0.22, 1, 0.36, 1)`), 360 ms for text.
2. "What changed" list (`+` new name / object, `~` changed, `−` gone) and metric chips
   (steps, calls, stack depth, objects), from the trace diff.
3. Decision captions: for `if` / `while` / `for` lines, show the result from the next line
   that runs, for example "`n < 0` is False → skip the body".
4. First lenses: list strip with index pointers (an int name in the same frame that is a
   valid index gets a badge under that cell, like `lo` / `mid` / `hi`); a two-pointer
   window fades the cells outside; bars for a list of numbers; a tree for objects with
   `left` / `right`.
5. Art direction pass: a codeanima identity (background, type, color) in light and dark.

Closest prior art: **Python Tutor** (pythontutor.com). It proves that "run any code, show
frames and heap" works and that learners love it. Its weaknesses: static boxes with no
motion, every data structure looks the same (a list of 1,000 items is a long row of boxes),
no narration, no curriculum, dated UX. codeanima = Python Tutor's idea + **smart layouts**
(section 4.3) + motion design + a curriculum.

---

## 3. One visual language for all of Python

Every animation uses the same small set of visual metaphors. A learner who learns them
in lesson 1 can read every later animation, and every program they write.

| Python concept | Visual | Motion that means something |
|---|---|---|
| Name (variable) | A tag with the name, inside a frame | Arrow re-points = rebinding |
| Object | A card on the "heap" with a type-color stripe | Card fades out = garbage collected |
| Mutable vs immutable | Solid border vs dashed border with a lock | A "new card" appears when an immutable object "changes" |
| Frame (function call) | A panel that stacks on the call stack | Slides in on call, slides out on return |
| Return value | A token that flies from the frame to the caller | — |
| Exception | A red token that falls through frames | Each frame flashes as it is skipped, until `except` catches it |
| Iterator | A cursor on a sequence | Cursor moves one item per `next()` |
| Generator | A frame that can freeze (ice / pause icon) | Freezes at `yield`, thaws on `next()` |
| Condition | ✓ / ✗ marker on the item | Items with ✗ drop out of a pipeline |
| Cost | A small step counter / "work" meter | Counter jumps for O(n) operations |

Color = type family (number, text, sequence, mapping, set, callable, class instance,
None/bool). The same color everywhere, in light and dark themes.

---

## 4. Animate the learner's own programs (dynamic visualization)

### 4.1 Short answer

**Yes, it is possible. It is not expensive to run, and it is medium effort to build.**

- **Run cost is about zero.** The code runs in the learner's browser with Pyodide
  (CPython compiled to WebAssembly). There is no server that runs user code, so there
  are no compute costs and no sandbox for untrusted code on our side.
- **Build cost is medium.** The tracer is small. The hard part is the renderer: a layout
  that stays stable and is readable for any program. See section 4.5.
- **This is the right core, not an extra.** If we can animate any program, every lesson
  becomes "a program + captions". Hand-made animations are needed only for concepts
  that are not visible in execution (section 5.2).

### 4.2 How it works

```
 learner code (CodeMirror editor)
        │
        ▼
 Web Worker: Pyodide (real CPython 3.12+) + codeanima_tracer (sys.settrace / sys.monitoring)
        │   records one step per line / call / return / exception
        ▼
 Trace JSON: [ step0, step1, ... ]   ← each step = line, frames, names → object ids, heap
        │
        ▼
 Lens picker (4.3): "this list is used like a stack", "this object is a tree node", ...
        │
        ▼
 Renderer (React + SVG + Motion): animate the DIFFERENCE between step N and step N+1
```

Important design points:

- **Record first, then play.** The program runs to the end (or to a limit) and the full
  trace is stored. Because of this, "step back" and the scrubber are free. We do not have
  to undo Python.
- **Diff-based animation.** The renderer compares two states and animates only what
  changed: a new arrow, a new item, a frame push. No animation is hand-made per program.
- **Same tracer at build time.** For lessons, CI runs the same tracer in normal CPython
  and stores the trace JSON. Lesson pages load instantly; Pyodide loads only when the
  learner edits the code.

### 4.3 Smart layouts ("lenses") — the key differentiator

Python Tutor draws everything as boxes and arrows. That does not scale and it does not
look like the learner's mental picture. codeanima picks a **lens** for each object from its
type and from how the program uses it:

| Detected in the trace | Lens (how we draw it) |
|---|---|
| `list` with a loop index `i` / `j` used on it | Array strip with index pointers `i`, `j` that move (DSA style) |
| `list` that only gets `append` / `pop()` | Stack (vertical, top grows) |
| `deque` with `append` / `popleft` | Queue (left exit, right entry) |
| `list` of `list`s with equal lengths | Grid / matrix with cell highlight |
| `dict` | Two-column table; a changed row flashes |
| Object with `.next` attribute | Linked list, laid out left to right |
| Object with `.left` / `.right` (or `.children`) | Tree layout |
| `dict` of lists (adjacency list) | Graph with nodes and edges |
| `heapq` used on a list | The list AND its binary-tree view |
| A function that calls itself | Recursion tree (beside the call stack) |
| `functools.lru_cache` / a memo `dict` | Memo table that fills up |
| String with an index loop | Character strip with a cursor |
| NumPy array (opaque C object) | Shape + dtype + small value grid; shapes only for big arrays |
| Large collection (> 50 items) | Collapsed: `[0, 1, 2, … 997 more]`, expand on click |
| Anything else | Default: card with fields (Python Tutor style) |

The learner can switch the lens by hand ("show as boxes", "show as tree"). The lens rules
are small plugins, so the list can grow over time. This is what makes a learner's own
binary-tree program look like a textbook diagram without any work from them.

### 4.4 Controls for real programs

Real programs have many more steps than lesson snippets. The UI needs tools to stay
readable:

- **Step over / step into / step out** of function calls (like a debugger).
- **Breakpoints** on a line: "play until line 12".
- **Watch a name**: "show only steps where `total` changes".
- **Hide library internals**: steps inside imported modules are collapsed by default.
- **Loop folding**: "iteration 3 of 1,000" with a slider for the loop counter.
- **Program input**: `input()` values come from a small input box or a preset list
  before the run (the trace runs to the end before playback).
- **Output panel**: `print` output appears at the step that wrote it.
- **Error mode**: an uncaught exception shows the stack as it was at the moment of the
  error, with a plain-English caption ("`items` is `None` here because …").

### 4.5 What is hard, and the cost

| Part | Difficulty | Why | Estimate (1 senior engineer) |
|---|---|---|---|
| Tracer (`codeanima_tracer`) | Low | `sys.settrace` gives every line/call/return; walk reachable objects from frames | 1–2 weeks |
| Pyodide worker + limits | Low–medium | Load in a Web Worker; step limit; kill a runaway loop; `input()` | 1–2 weeks |
| Code editor + sync highlight | Low | CodeMirror 6 line decorations | 1 week |
| Default renderer (frames + heap cards + arrows) | Medium | Stable layout: objects must not jump between steps | 3–4 weeks |
| Diff animation | Medium | Match objects across steps by id; animate enter / move / exit | 2 weeks |
| Lenses (array, stack, grid, tree, linked list, dict) | Medium each | Detection rules + one layout each | 1 week each, 6–8 weeks for the first set |
| Debugger controls (step over, breakpoints, watch) | Medium | Index the trace by frame depth and by name | 2 weeks |
| Big-program performance | Medium–high | 100k-step traces, huge heaps | Ongoing; use limits + collapsing |

These are **unverified estimates** for planning only.

- **Dynamic visualizer MVP** (tracer + worker + editor + default renderer + 3 lenses):
  about 10–14 engineer-weeks.
- **Run cost**: static hosting only. The Pyodide download is several MB. The browser
  caches it after the first visit, and a CDN can serve it.
- **Main risks**: layout quality, and step counts on real programs. Both have known
  mitigations: limits, collapsing, step-over, and "watch a name".

Things that are limited or not possible in the browser (be honest in the UI):

- C extensions are opaque. We see a NumPy array as one object, not its C internals.
  Lenses show the shape and the values.
- Packages: pure-Python packages and the Pyodide-built packages (NumPy, pandas and
  others) are available. Arbitrary packages with C code are not.
- Real threads are limited in Pyodide. Threading and multiprocessing lessons use
  simulated scenes (section 5.2). asyncio runs in one thread, so it traces well.
- No real network or file system by default. Give a virtual file system for file
  lessons; mock HTTP for request lessons.

Server-side execution is a fallback only if we need packages that Pyodide cannot run.
It adds sandboxing (gVisor / Firecracker) and per-run cost, so it is not in the MVP.

### 4.6 Optional: plain-English narration for the user's code

Lesson captions are written by authors. For the learner's own code, two options:

1. **Rule-based captions** (free, always correct): "`b` now points to the same list as
   `a`", "`append` changed the list in place", "`x` is rebound to a new int". These come
   from the step diff and cover most beginner steps.
2. **LLM explanation on request** (costs per call): "Why did this happen?" sends the
   current step and the diff (not the whole program) to an LLM. Ground it on the trace
   so that it cannot invent behaviour. Socratic mode: hints first.

Start with option 1. Add option 2 later.

---

## 5. Two ways to make an animation

### 5.1 Trace-driven (about 80% of content)

Lesson = code + captions keyed to steps + an optional lens choice. The author writes no
animation code. CI re-runs every lesson and fails if the output or the trace changes, so
content cannot go out of date when the Python version changes.

### 5.2 Bespoke "explainer scenes" (about 20%)

Some concepts are not visible in a trace. They need a scripted scene with the same visual
language:

- Inside a `dict`: hash → bucket → probe → resize.
- `list` over-allocation and why `append` is fast on average.
- Timsort runs and merges; `sort` stability.
- Float representation: why `0.1 + 0.2 != 0.3`.
- Unicode: `str` vs `bytes`, code points vs UTF-8 bytes.
- The import system: finders, loaders, `sys.modules`.
- The GIL and threads; free-threaded Python (3.13t).
- `multiprocessing`: separate processes, pickling data between them.
- The evaluation loop and bytecode.
- Reference counting vs the cycle garbage collector.
- NumPy memory: strides, views vs copies, broadcasting.

A scene is a script of states. It uses the same renderer, so it looks the same as traces.

---

## 6. The curriculum: Python as a whole

Levels are a path. Tracks are optional branches after Level 4.
Every topic has a **signature animation**: the one scene that the learner remembers.
Engine: **T** = trace-driven, **S** = bespoke scene, **T+S** = both.

### 6.1 Level 1 — First steps (absolute beginner)

| Topic | Signature animation | Engine |
|---|---|---|
| What happens when you run Python | Source → interpreter → output; REPL vs script | S |
| Names and objects | Tags on cards; `x = 5` then `x = 6` re-points the tag, the 5 card fades | T |
| Numbers | `int` grows without limit (digit card gets longer); `/` vs `//` vs `%` | T |
| Floats | `0.1 + 0.2` shown in binary; the tiny error appears | S |
| Strings | Immutable: `s.upper()` makes a NEW card; slicing as a window on the strip | T |
| f-strings and formatting | Placeholders fill in from names | T |
| Booleans and truthiness | Values drop into a "truthy / falsy" sorter | T |
| `and` / `or` short-circuit | Evaluation stops early; the right side greys out | T |
| `if` / `elif` / `else` | Flow path lights up; skipped branches dim | T |
| `while` and `for` loops | Loop counter + the body replays; `break` / `continue` jump arrows | T |
| `input()` and `print()` | Data enters from the keyboard box, leaves to the console | T |
| Reading errors | A traceback mapped to the code lines and frames | T |

### 6.2 Level 2 — Data structures

| Topic | Signature animation | Engine |
|---|---|---|
| `list` basics | Array strip; index pointers; negative indices count from the right | T |
| `list` cost | `append` (fast) vs `insert(0, x)` (every item shifts right) | T+S |
| Slicing | Window `[start:stop:step]` slides over the strip; slice = a NEW list | T |
| Aliasing | Two tags on one list; change through one, see it through both | T |
| Shallow vs deep copy | `copy()` copies the outer card; inner cards stay shared | T |
| `tuple` | Locked card; "change" a tuple that holds a list (the list still changes) | T |
| Unpacking | `a, b = b, a`: values fly to new tags at the same time | T |
| `dict` | Table lens; key lookup jumps straight to the row | T |
| Inside a `dict` | Hash → bucket → collision → probe → resize | S |
| `set` | Duplicates bounce off; union / intersection as overlap | T+S |
| Comprehensions | Conveyor belt: items → filter ✓/✗ → transform → new list | T |
| Sorting | `sorted` vs `.sort()`; `key=` function shown per item; stability | T+S |
| `collections` | `deque` (both ends), `Counter` (tally bars), `defaultdict` (auto-create row) | T |
| `heapq` | List + tree view; sift up / sift down | T |
| Big-O by feel | Operation counter for `in list` vs `in set` on growing sizes | T |

### 6.3 Level 3 — Functions

| Topic | Signature animation | Engine |
|---|---|---|
| Calling a function | Frame slides onto the stack; arguments bind; return token flies back | T |
| Arguments | Positional, keyword, defaults, `*args` / `**kwargs` packing into a tuple / dict | T |
| The mutable default trap | ONE list made at `def` time, shared by every call | T |
| Scope (LEGB) | Name lookup searches Local → Enclosing → Global → Built-in rings | T |
| `global` / `nonlocal` | The arrow writes into an outer ring | T |
| Functions are objects | A function card; pass it around; store it in a list | T |
| Lambdas and higher-order | `map` / `filter` as conveyors; `key=` functions | T |
| Recursion | Call stack + recursion tree; base case stops the growth | T |
| Memoization | `lru_cache` memo table fills; the tree gets pruned | T |
| Closures | Inner function carries its "backpack" (cell objects) | T |
| Late-binding closure trap | All lambdas in a loop see the LAST `i` | T |
| Decorators | Gift-box: the wrapper surrounds the function; the call goes through it | T |
| `functools` | `partial` pre-fills arguments; `wraps` copies the name tag | T |

### 6.4 Level 4 — Iteration, errors, resources

| Topic | Signature animation | Engine |
|---|---|---|
| Iterator protocol | `for` = `iter()` then `next()` until `StopIteration` | T |
| Iterables vs iterators | One list, two cursors; an exhausted iterator gives nothing | T |
| Generators | Frame freezes at `yield`, thaws on `next()` | T |
| Generator pipelines | Lazy conveyor: only one item in flight; memory stays flat | T |
| `itertools` | `chain`, `zip`, `groupby`, `islice` as conveyor parts | T |
| Exceptions | Red token falls through frames until `except` | T |
| `try` / `except` / `else` / `finally` | Paths for "no error", "caught", "not caught"; `finally` always runs | T |
| Custom exceptions | Exception class tree; `except` matches by class | T |
| Exception groups | Several red tokens; `except*` splits them | T |
| Context managers | `__enter__` / `__exit__` wrap the block, also on error | T |
| Files | Virtual file system; the cursor moves as you read | T |

### 6.5 Level 5 — Objects and the data model

Built (2026-12-02): a second "Concept" view for OOP code, next to the Memory view. See OOP_CONCEPT_VIEW.md §9.

| Topic | Signature animation | Engine |
|---|---|---|
| Classes and instances | Class card (blueprint) and instance cards with their own `__dict__` | T |
| `self` and bound methods | `obj.method()` becomes `Class.method(obj)` | T |
| Attribute lookup | Instance → class → parents (MRO) search path | T |
| Inheritance and `super()` | MRO chain; `super()` moves one step along it | T |
| Multiple inheritance | C3 linearization built step by step | S |
| Dunder methods | `a + b` → `a.__add__(b)` → `NotImplemented` → `b.__radd__(a)` | T |
| Making your own container | `__len__`, `__getitem__`, `__iter__`: `for` and `len` "plug in" | T |
| Properties and descriptors | Attribute access goes through a getter "gate" | T |
| `dataclass` | The decorator writes `__init__`, `__repr__`, `__eq__` for you (code appears) | T |
| `__slots__` | Fixed slots vs a `__dict__`; memory comparison | T+S |
| ABCs and Protocols | Shape-matching: does this object "fit" the interface? | S |
| Metaclasses (advanced) | `type` builds a class card at `class` statement time | T |

### 6.6 Level 6 — Programs, packages, quality

| Topic | Signature animation | Engine |
|---|---|---|
| Modules and imports | First `import` runs the file and caches it in `sys.modules`; the second is free | T+S |
| `if __name__ == "__main__"` | Same file, two roles: run vs imported | T |
| Packages | Folder tree → dotted import paths | S |
| Virtual environments, pip / uv | Each project gets its own box of packages | S |
| Type hints | Hints are not checked at runtime; the type checker runs before | S |
| Testing with pytest | Collect → run → assert → report; fixtures wrap each test | T+S |
| Mocks | A fake object stands in for the network call | T |
| Logging vs print | Log records flow through logger → handler → output | S |
| Debugging | codeanima itself as a debugger: breakpoints, watch, step over | T |

### 6.7 Level 7 — Concurrency

| Topic | Signature animation | Engine |
|---|---|---|
| Why concurrency | One cook waits on the oven vs prepares the next dish | S |
| `asyncio` event loop | Task queue; `await` hands control back to the loop; timeline lanes | T |
| `asyncio.gather` / `TaskGroup` | 20 requests overlap on a timeline | T |
| Threads and the GIL | Thread lanes; only one holds the GIL; I/O releases it | S |
| Race conditions | Two threads read-modify-write a counter; an update is lost | S |
| Locks | The lock token prevents the lost update | S |
| `multiprocessing` | Separate processes; data is pickled across; true parallel lanes | S |
| Free-threaded Python (3.13t) | The same race scene without the GIL | S |

### 6.8 Level 8 — Under the hood

| Topic | Signature animation | Engine |
|---|---|---|
| Bytecode | Source line ↔ `dis` instructions; the value stack pushes and pops | T |
| The evaluation loop | Instruction pointer walks the bytecode | T+S |
| Reference counting | Counter on each card; the card fades at 0 | T |
| Cycle garbage collector | Two cards point at each other; the GC finds the island | S |
| Identity details (CPython) | Small int cache, string interning; `is` vs `==` (with a "CPython detail" badge) | T |
| Profiling | Flame graph built from the trace; where the time goes | T |

### 6.9 Applied tracks (after Level 4)

| Track | Example scenes |
|---|---|
| **DSA in Python** | Two pointers, sliding window, BFS / DFS, binary search, DP tables — all from the learner's own code via lenses (section 4.3) |
| **Data** | NumPy shapes, broadcasting, views vs copies, loop vs vectorized race; pandas `groupby` = split → apply → combine; boolean masks |
| **AI / ML** (aligns with the roadmap Phase 0–4) | Matrix as a transform; gradient checker; micrograd autograd graph; PyTorch tensor shape tracer; attention block shapes (B, T, C) |
| **Web and APIs** | HTTP request lifecycle; a FastAPI route call; JSON → Pydantic model with ✓/✗ per field |
| **Automation** | `pathlib` walking a folder tree; `subprocess`; regex engine walking a string (state machine + backtracking) |

---

## 7. UX: the lesson anatomy

Every lesson uses the same 5-beat loop:

| Beat | What the learner does | Why |
|---|---|---|
| 1. Hook | Read a 2-line problem or a surprising output | Create curiosity |
| 2. **Predict** | Choose or type what happens *before* the animation | Prediction makes the "aha" stick |
| 3. Watch | Step through: code + memory + caption in sync | The explanation |
| 4. Tweak | Type their own change; the animation re-runs on THEIR code | Transfer; "break it on purpose" |
| 5. Check | 1–3 quick questions; saved for spaced review | Retention |

Beat 4 uses the Visualize engine. So the Learn and Visualize products are the same screen
in two modes.

### 7.1 Screen layout (desktop)

```
┌──────────────────────────────────────────────────────────────────┐
│  Level 2 › Aliasing                    [Py 3.12] [Lens ▾] [◐]    │
├───────────────────────┬──────────────────────────────────────────┤
│  CODE (CodeMirror)    │  MEMORY VIEW                              │
│   1 a = [1, 2]        │   Frames            Heap                  │
│ ▶ 2 b = a             │   ┌─<module>─┐      ┌── list ──┐          │
│   3 b.append(3)       │   │ a ●──────┼────► │ 1 │ 2 │  │          │
│   4 print(a)          │   │ b ●──────┼────► └──────────┘          │
│                       │   └──────────┘                            │
├───────────────────────┴──────────────────────────────────────────┤
│  "b = a does not copy. It adds a second tag to the same list."   │
├──────────────────────────────────────────────────────────────────┤
│  ⏮  ◀  ▶ Play  ▶|  ⏭   ━━━━━━●━━━━━━━━  step 2/4   1x   [Output]  │
└──────────────────────────────────────────────────────────────────┘
```

- Mobile: code over memory view; the controls stay fixed at the bottom.
- Keyboard: `←` / `→` step, `Space` play/pause, `R` restart, `E` edit.
- Hover a name → its arrow and object highlight. Hover an object → every name that
  points to it highlights.

### 7.2 Motion rules

- Motion must mean something (section 3). No decoration.
- 200–400 ms per step, ease-out; the learner controls the pace.
- `prefers-reduced-motion`: cross-fades only; step controls stay.
- Every step has a text caption that screen readers read.

### 7.3 Detail modes

- **Beginner**: no ids or refcounts; simple tags and cards.
- **Detail**: `id()`, refcount, `__dict__`, type objects.
- **Under the hood**: bytecode beside the source, one step per instruction.

---

## 8. More product ideas (ranked by value / effort)

**MVP:**

1. Landing page = Visualize: "Paste any Python. Watch it run." No login.
2. Level 1–2 lessons on the trace engine.
3. Predict-then-watch in every lesson.
4. Share link: code + step in the URL. Mentors paste it in chat to explain a bug.

**Next:**

5. **Bug Museum**: famous gotchas as exhibits (mutable default, late-binding closures,
   `is` vs `==`, modifying a list while iterating it, `0.1 + 0.2`, shallow copy of a 2D
   list `[[0]*3]*3`).
6. **Compare mode**: two programs in lockstep (`a += [1]` vs `a = a + [1]`; list vs
   generator memory; recursion vs loop).
7. **Performance race**: loop vs comprehension vs NumPy with real timings.
8. **Traceback explainer**: paste an error and its code; codeanima replays the run to the
   error.
9. **Embeddable widget**: `<codeanima-viz code="...">` for blogs, docs and internal wikis.

**Later:**

10. Bytecode mode.
11. Spaced-repetition review queue.
12. Socratic AI helper grounded on the trace (hints first).
13. Author mode: write a lesson in MDX; the build makes the trace.
14. Cohort / team progress for internal onboarding.

---

## 9. Tech stack

| Layer | Choice | Reason |
|---|---|---|
| Site | Astro (static) + React islands + MDX lessons | Pre-rendered text; interactive parts only where needed |
| Editor | CodeMirror 6 | Small, Python mode, line decorations |
| Runtime | Pyodide in a Web Worker | Real CPython in the browser; no server cost; kill runaway code |
| Tracer | `codeanima_tracer` (Python, `sys.settrace`; `sys.monitoring` where available) | Same code at build time (CPython) and in the browser |
| Renderer | SVG + Motion (Framer Motion) | State → animated diff; crisp; accessible |
| Layout | elkjs for graphs + custom layouts per lens | Stable positions across steps |
| Progress | `localStorage` first | No login wall |
| Tests | pytest (tracer), Playwright (pages), CI runs every lesson | Content correctness |
| Hosting | Static host + CDN | No compute cost |

### 9.1 Trace step schema (draft)

```json
{
  "step": 7,
  "line": 3,
  "event": "line",
  "stdout": "",
  "frames": [
    {"id": "f0", "name": "<module>", "locals": {"a": "o1", "b": "o1"}},
    {"id": "f1", "name": "add_item", "locals": {"lst": "o1", "x": "o2"}}
  ],
  "heap": {
    "o1": {"type": "list", "items": ["o2"]},
    "o2": {"type": "int", "value": 42}
  }
}
```

Store only the changes between steps (a delta) for large traces. Rebuild full states on
the client when the learner scrubs.

### 9.2 Safety limits in the browser

- Step limit (for example 5,000) and time limit; show "trace stopped at step 5,000".
- Heap view limit; collapse big collections.
- Virtual file system; no real network.

### 9.3 Repo layout

```
codeanima/
├── BRAINSTORM.md
├── apps/web/                # Astro site: Learn + Visualize
│   ├── src/lessons/         # MDX lessons by level
│   ├── src/viz/             # CodePane, MemoryView, Timeline, Caption
│   ├── src/lenses/          # array, stack, queue, grid, tree, linked-list, dict, graph
│   └── src/scenes/          # bespoke scenes (dict internals, GIL, floats, ...)
├── packages/tracer/         # codeanima_tracer + pytest tests
├── packages/trace-schema/   # JSON schema + TS types
└── tools/build-traces/      # run every lesson in CI; fail on drift
```

---

## 10. How to go about it (phased plan)

1. **Spike (1–2 weeks)**: `codeanima_tracer` in CPython. Trace 5 programs: aliasing, a function
   call, recursion (factorial), a generator, a linked list. Write the trace JSON.
2. **Engine proof (2–3 weeks)**: Pyodide worker + editor + default renderer with diff
   animation. Goal: paste any small program and step through it.
3. **First lenses (2–3 weeks)**: array with index pointers, stack, recursion tree.
   Goal: a learner's own bubble sort and binary search look like DSA animations.
4. **User test 1**: 5–8 newcomers use the playground. Watch where they get lost.
5. **Lesson shell (1–2 weeks)**: the 5-beat lesson template in MDX.
6. **Content wave 1**: Level 1 + Level 2 (about 25 lessons) + Bug Museum v1.
7. **User test 2**: measure prediction accuracy before and after each lesson.
8. **Content waves 2–4**: Levels 3–5, more lenses (tree, linked list, grid, dict, graph).
9. **Bespoke scenes**: dict internals, floats, GIL, NumPy memory.
10. **Tracks**: DSA, Data, AI/ML, Web, Automation.

Steps 1–3 are about 6–8 engineer-weeks and answer the main technical risk early.
These are estimates only.

---

## 11. How we measure success

- Prediction accuracy: first try vs after the animation.
- Lesson completion rate and the step where people quit.
- Visualize usage: programs run per learner, share links made.
- Time to the first "Tweak".
- Review accuracy after 3 and 7 days.

---

## 12. Risks

| Risk | Mitigation |
|---|---|
| Layout jumps on real programs | Stable layout; keep object positions across steps; lenses |
| Too many steps in real programs | Step over, breakpoints, watch a name, loop folding, step limit |
| Pyodide download size | Pre-computed traces for lessons; lazy-load Pyodide; CDN cache |
| Threads / C extensions not traceable | Bespoke scenes; honest "not visible here" message |
| Teaching CPython details as rules | "CPython detail" badge; expert review |
| Passive watching | Mandatory Predict beat; Tweak beat with the learner's own code |
| Content volume (about 120 topics) | Trace engine makes most lessons "code + captions"; community contributions later |

---

## 13. Open questions

1. Audience: internal onboarding only, or public?
2. Which comes first: the **Visualize** playground or the **Learn** curriculum?
   (Recommendation: Visualize first. It proves the engine and is useful on day 1.)
3. Python version to pin: 3.12 or 3.13?
4. Login and progress sync in v1, or `localStorage` only?
5. Who reviews content for technical accuracy?
