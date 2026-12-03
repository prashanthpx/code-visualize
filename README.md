# codeanima — see your code run

codeanima animates real programs, step by step. Python works today; Go is planned (it shows
grayed out on the landing page and in the course tree).

- **Landing page** (`#/`): what codeanima is, a live demo that plays by itself (the
  inheritance example in the 3D concept view), a course search, the course in numbers, one
  card for each language, and one card for each level with its lessons.
- **Learn** (`#/python`): lessons in 5 beats — Hook, Predict, Watch, Tweak, Check. 18 lessons in
  Levels 1–4 now. Watch can be told as a **story**: 3 to 8 written scenes (a tag, a title,
  short text, a key idea, "what changed in this scene" and "up next"), a named scene bar above
  the step slider, and **Guided** mode (`G`), which tells a scene, plays its steps and stops at
  the next scene. **Read aloud** uses the browser's own voice (Web Speech API; key
  `codeanima-voice`). Three lessons have scenes now: `two-names-one-list`,
  `shallow-and-deep-copy` and `recursion`. The other lessons use the step text.
- **Playground** (`#/python/play`, also `?ex=<example id>`): paste any Python program and watch it run step by step:
  frames, objects, arrows from names to objects, and a plain-English caption for every
  step.
- **Course tree**: Language → Level → Lesson, then the Playground and its examples, with ✓ for
  a lesson that is done, "x/y complete" for each level, minutes for each lesson, a progress bar
  and a search box (`/`). It is an open column on the course page. On the lesson and playground
  pages it is open by default on a screen 1600 px or wider; on a smaller screen it is a 44 px
  rail (the stage keeps its width): ☰ or `[` opens it over the page, `/` opens it with the
  cursor in the search box, and **Pin** keeps it open as a column (kept in `localStorage`, key
  `codeanima-tree`).
- Old links (`#/learn/<id>`, `#/play`, `#code=…`) still work: they move to the `#/python/…` routes.

Python runs in the browser (Pyodide), so there is no server that executes code.

Design notes and the roadmap: [BRAINSTORM.md](BRAINSTORM.md).

## Build philosophy: everything in containers

The host needs only **Docker (with Compose v2)** and **make**. No Python, Node or
browsers on the host. Every tool runs in a container, and containers run as your
user, so the files they write in this folder belong to you. To move codeanima to another
machine, copy this folder (or clone it) and run `make setup`.

## Quick start

```sh
make setup     # build the dev images, install web dependencies (in a container)
make dev       # start the playground
```

Open `http://<this-host>:5173` (landing page), `#/python` (lessons) or `#/python/play` (playground). To use a different port: `CODEANIMA_PORT=5200 make dev`.

## Commands

| Command | What it does |
|---|---|
| `make setup` | Build the dev images and install web dependencies |
| `make dev` | Start the dev server (foreground). `make dev-bg` starts it in the background |
| `make stop` | Stop all codeanima containers |
| `make test` | Run the tracer tests (pytest, Python 3.12) |
| `make typecheck` | TypeScript check |
| `make build` | Production build into `apps/web/dist` |
| `make smoke` | Run the tracer inside real Pyodide (Node) |
| `make captions LESSON=<id>` | Print the caption of every step of a lesson (all lessons without `LESSON`) |
| `make lessons` | Run every lesson in Pyodide. Fails when a lesson answer, a tweak solution or a note line does not match what Python does |
| `make check` | `test` + `typecheck` + `build` + `smoke` + `lessons` |
| `make e2e` | Browser test in headless Chromium (Playwright container). Screenshots go to `apps/e2e/screenshots/` |
| `make trace FILE=x.py` | Print the trace JSON of a program |
| `make prod` / `make prod-down` | Build and run the production image (nginx) on port 8380 (`CODEANIMA_PROD_PORT` changes it) |
| `make shell-py` / `make shell-node` | Open a shell in a dev container |
| `make clean` | Remove `node_modules`, build output and copied assets |

## How it works

```
CodeMirror editor ──► Web Worker: Pyodide (CPython 3.12) + codeanima_tracer (sys.settrace)
                                   │ one step per line / call / return / exception
                                   ▼
                      trace JSON (frames, heap objects, output per step)
                                   │
                                   ▼
          React + SVG + Framer Motion: animate the difference between two steps
```

- The program runs to the end (or to the step limit) first. The trace is stored, so
  step back and the timeline slider are free.
- The same `codeanima_tracer` runs in CPython (tests, build-time traces) and in Pyodide.
- Captions are rule-based (from the trace diff), so they cannot invent behaviour.

## Layout

```
codeanima/
├── Makefile, compose.yaml     # every command runs in a container
├── docker/                    # dev images (Python, Node), production image (nginx)
├── packages/tracer/           # codeanima_tracer (Python) + pytest tests
└── apps/
    ├── web/                   # Vite + React + TypeScript app (lessons + playground)
    │   ├── public/pyodide-worker.js
    │   ├── scripts/           # sync-assets (Pyodide + tracer into public/), Pyodide smoke test
    │   └── src/
    │       ├── lessons/       # lesson data (one file per level), schema, outcome check
    │       ├── pages/         # Landing, Home (Python course), Lesson (5 beats), Playground
    │       ├── viz/           # player hook, shared view parts, share links
    │       ├── trace/         # types, worker client + runner context, captions, heap layout
    │       └── components/    # CodePane, MemoryView, Arrows, Timeline
    └── e2e/                   # Playwright browser smoke test
```

## Limits (current version)

| Limit | Value | Where |
|---|---|---|
| Steps per run | 5,000 | `MAX_STEPS` in `apps/web/src/App.tsx` |
| Heap objects per step | 400 (the rest show as `…`) | `MAX_HEAP_OBJECTS` in `tracer.py` |
| Items per container | 50 (the rest are counted) | `MAX_ITEMS` in `tracer.py` |
| Run time | 15 s, then the worker is stopped and restarted | `PyRunner.run` in `runner.ts` |

- Only the standard library is available in the playground. NumPy and other Pyodide
  packages are not loaded yet.
- Threads are limited in Pyodide.
- Library code is not traced, but user callbacks from library code are (for example a
  `key=` lambda that `sorted` calls).
- The tracer keeps a reference to every object that it shows, so `id()` values stay
  unique in the trace. Objects that the program releases stay alive until the run
  ends. This can change behaviour only for code that uses `__del__` or `weakref`.

## Add a lesson

1. Add an object to a level file in `apps/web/src/lessons/` (`level1.ts` … `level4.ts`).
   The fields are documented in `apps/web/src/lessons/types.ts`.
2. Give `expect` (what the lesson code prints or raises) and a tweak `solution`.
3. Run `make lessons`. It runs the code and the solution in Pyodide and checks:
   - the code meets `expect`, and the solution meets the tweak `goal`;
   - the starter code does NOT already meet the goal;
   - every `notes` line runs, and every `answer` index is a real option;
   - every scene starts at a step (`after` = the line that has just run, `nth` = which run of
     that line, `0` = the first step, `"end"` = the last step), the scenes go forward, and
     there are 3 to 8 of them. The output shows the step where each scene starts.
4. Run `make e2e` to check the lesson flow in a browser.

The order of the lessons is the order in `apps/web/src/lessons/index.ts`. Learner progress
is kept in the browser only (`localStorage`, key `codeanima.progress.v1`).

## Motion rules

The picture sits on a lit **stage**: a dark floor with two slow glows and a dot grid. A
**camera** centers the picture and scales it to fit (0.6x to 1.3x). The scale changes only
when the picture no longer fits, or when it could be 18% larger; then the stage crossfades.

One motion engine (`apps/web/src/components/fx.ts`) and one motion language
(`apps/web/src/components/motion.ts`): things that travel take 600 ms with
`cubic-bezier(0.25, 1, 0.5, 1)`, text comes in over 360 ms, and a ring marks a new object
for 1.2 s. Only a single step forward animates; a jump (slider, Home, End, back) shows the
new state with a short fade and stops running effects. Autoplay holds each step 1.5 s at 1x.
`prefers-reduced-motion` turns the motion off.

| What happens in Python | What moves |
|---|---|
| Anything changes the layout | Every frame and card glides from its old place to its new place (FLIP) |
| A name points to a different object | The end of its arrow slides to the new object |
| A new name or a new arrow | The arrow grows out of its dot |
| A call | The new frame slides in; the argument values fly from the caller into it |
| A return | The return value flies back to the name that gets it; the frame fades out |
| `y = x` with a small value | The value flies from `x` to `y` (only if `x` is in the line that ran) |
| A list grows / a dict gets a key | The new cell grows in / the new row slides down |
| A slot or a value changes | The new value rolls in; a green highlight stays for the whole step |
| Nothing points to an object any more | Its card shrinks, blurs and fades |
| An error in a frame | The frame turns red and shakes |
| The next line changes | A band in the code pane slides to it |

On the stage: the counters (line, calls, stack depth, objects, output lines) at the top, and
the caption as a pill at the bottom. A new caption crossfades with the old one. The caption
also explains decisions, for example "`n < 0` → `-1 < 0` is True → run the `if` block".
Under the stage: the teacher note (in lessons) and the "What changed" list.

`make captions LESSON=<id>` prints the caption of every step of a lesson, for review.
`apps/e2e/research/filmstrip.mjs` films the motion of a program (frames at 60, 200, 400
and 900 ms after each step) into `apps/e2e/screenshots/film-<name>.png`.

## Classes and objects

- A class is one card: `class Dog(Animal)`, then one row for each method (`def speak(self)`). Methods do not get their own function cards. A method with defaults or a closure is the exception: it keeps a card, because its arrows matter.
- A subclass also lists the methods that it inherits, dimmed, with `from Animal`. A method that replaces a base method has the `overrides Animal` tag. A method marked with `@abstractmethod` has the `abstract` tag, and its class has the `abstract class` tag.
- Dashed amber arrows mean "is a": a class to its base class, and an object (`__class__`) to its class. When a step has more than 4 objects, the object arrows show only on hover.
- While a method runs, its row is lit. The caption says where Python found the method: in the class of the object, or in a base class.
- A class body runs in a dashed amber frame, `class Dog body`. Its names become the class attributes when the frame closes.
- Library values (`ABC`, `abstractmethod`, `print`) are small grey chips in their slot, not cards. The tracer hides the `_abc_*` bookkeeping of `abc.ABC`.

## Theme

Dark is the default. The moon/sun button in the top bar switches to light. The choice is kept in `localStorage` (`codeanima-theme`), and `index.html` applies it before the first paint. All colors are tokens in `styles.css`: `:root` is light, `:root[data-theme="dark"]` is dark.

The look (2026-12-02), inspired by designed-to-scale but with its own hues: dark is warm charcoal with cream text; light is warm paper. Accents are pastel: lavender (the accent), sage (changed), peach, sky. The UI font is JetBrains Mono and prose (captions, lesson text) is Inter; both come from npm (`@fontsource-variable/*`) and are bundled by Vite, so no font CDN is needed. Ligatures are off, so `<=` shows as two characters. In the 3D Concept view, blocks use six pastel hues (`.fam-0` to `.fam-5`, each with a deep `--edge` color) with dark text on them in both themes.

## Concept view (OOP)

For code with classes, the stage has a `Concept | Memory` switch. Concept shows what the code is trying to achieve; Memory shows how Python runs it. Both show the same step. Design: OOP_CONCEPT_VIEW.md.

- Classes are blueprint tiles in a family tree ("is a" edges). Abstract classes are dashed contracts with empty slots. A tall tree (3 levels or more) puts the objects to the right of it.
- Objects stand on the floor, "built from" their blueprint, with name tags (`self` while a method runs). `_private` names sit in an "inside" box.
- A method call sends a message token: into the object, up the tree, to the class that answers. A dot loops along that path while the method runs.
- The story timeline (top) lists the beats of the program; a click jumps to one. The ideas checklist ticks each idea when the run reaches it. The caption has an idea tag (Inheritance, Polymorphism, ...).
- Everything comes from the trace (`trace/concept.ts`), so it also works for the learner's own code. Try the "OOP tour" example.
- A `3D | Flat` switch picks the style. 3D (`components/IsoView.tsx`, the default on wide screens) follows a close study of designed-to-scale (2026-12-03): soft 2:1 isometric blocks with rounded corners, gradient faces, one cream outline, a white rim, a blurred shadow and a sheen. All text is flat. A class block carries its name; its own methods are rows in a flat card next to it. The family tree lies on a diamond-grid floor, with "is a" links on the iso axes (one rounded bend, an arrowhead, a label pill). Objects are smaller blocks in the color of their class, with name tags above and an attribute card below. A method call sends an orange token along the links, up the tree, to the row that answers, and a green ring pops there; Python refusing an abstract class gives a red burst and a "can't build" pill. A legend and a Replay button sit at the top of the stage. Flat is the default below 720 px width. The choice is kept in localStorage (`codeanima-concept-dim`).
