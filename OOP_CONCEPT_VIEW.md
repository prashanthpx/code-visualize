# OOP Concept View — design idea

Status: Phase 1 and most of phase 2 built (2026-12-02). See §9 for what was built and the decisions taken.
Related: BRAINSTORM.md §4.3 (lenses), §5.2 (explainer scenes), §6.5 (Level 5 — Objects and the data model).

## 1. The problem

The Memory view (frames, object cards, arrows) shows **how** Python runs class code. It does not show **what** the code is
trying to achieve. With an OOP program, the learner sees boxes and arrows, but not the ideas: a blueprint, a family of
classes, a contract, one message with many answers, or a protected inside.

Example that showed the gap: the `Payment(ABC)` / `CreditCard` / `UPI` program in the playground (2026-12-01).

## 2. The idea: two views of one run

| View | Question it answers | Content |
|---|---|---|
| **Memory** (exists) | How does Python do it? | Frames, objects, arrows, class cards with method rows |
| **Concept** (new) | What is the code trying to achieve? | Blueprints, family tree, contracts, messages, capsules |

- Both views read the **same trace**. The Concept view also works for the learner's own code, not only for lessons.
- Both views use the same step slider, code band and caption, so they always show the same moment.
- The Concept view is the first "concept lens" (BRAINSTORM.md §4.3). The same frame can later hold a recursion-tree lens and an array-pointer lens.

## 3. Scenes: one for each OOP idea

Each scene uses facts that the tracer already records (see `packages/tracer/codeanima_tracer/tracer.py` and `apps/web/src/trace/types.ts`).

| Idea | Scene | Trace fact that drives it |
|---|---|---|
| Class and object | A class is a **blueprint**. On `CreditCard()`, the blueprint "stamps" out a new object, which drops onto the floor with its name tag `cc`. | An `__init__` call, or a new instance with `cls` |
| Inheritance | A **family tree**, from the top down: `Payment` at the top, `CreditCard` and `UPI` under it. The parent rows flow down into each child. | `baseRefs` on a class |
| Abstraction | The abstract class is a **contract** with empty dashed slots (`pay ▢`). Each subclass fills the slot with its own version. `Payment()` gets a red stamp: "cannot build: `pay` is not filled". | `abstract` on a class, `abstract` on a function, and the `TypeError` |
| Polymorphism | A **message token** `pay(1000)` flies to the object, then climbs the tree until it finds the method. The method glows. Then `upi.pay(500)` runs next to it: the same message gets a different answer. | A method call event: frame qualified name and `self` |
| Encapsulation | The object is a **capsule**. Public methods are doors on its edge, and `_private` names are inside. Calls go in only through a door. | Attribute names that start with `_` or `__` (name mangling) |
| `super()` (phase 2) | The message climbs exactly one level up the tree. | A call frame whose owner is a base class of `self`'s class, made from a subclass method |

## 4. Mock-up: step `cc.payment_status()`

```
              ┌──────────── Payment ─────────────────┐  contract
              │  pay ▢ (abstract)   payment_status ✓  │◄──┐ ② not in CreditCard,
              └───────────────┬──────────────────────┘   │    so it climbs up
                    ┌─────────┴─────────┐                │
              ┌─ CreditCard ─┐     ┌──── UPI ────┐        │
              │  pay ■        │     │  pay ■       │        │
              └──────┬────────┘     └──────┬───────┘        │
                  stamped                stamped            │
              ( cc )  ◄── payment_status() ── ① message ─────┘
                                         ( upi )

   Caption: "cc asks for payment_status. CreditCard does not have it,
             so Python uses the one from Payment."
```

## 5. Story pacing

- The Concept view moves only on **meaningful beats**:
  1. A class is defined.
  2. An object is made.
  3. A method is called.
  4. A method is found (the lookup).
  5. An attribute is set.
- On all other line steps, it holds the last scene.
- This keeps it calm and slow, like the dsaanimator revision videos (BRAINSTORM.md §2.1).
- The motion uses the existing engine (`apps/web/src/components/fx.ts`): FLIP for the tree, tokens for messages, ghosts for what goes away.

## 6. How the two views sit together

| Option | Description | Cost |
|---|---|---|
| **A (recommended)** | A `Concept \| Memory` switch at the top of the stage. When the code has user classes, Concept opens first. | Low. One stage, two renderers. |
| B | On wide screens, both views at the same time, one above the other. | The text gets small on laptops. Can come after A. |
| C | Concept only in the OOP lessons. Memory only in the playground. | Simplest, but the learner's own code gets no Concept view. |

## 7. Plan (when we build it)

1. **Phase 1:** the switch, the family tree, object stamping and the message lookup. This covers the Payment example.
2. **Phase 2:** the abstract contract (including the failed `Payment()`), the encapsulation capsule, and `super()`.
3. **Phase 3:** Level 5 lessons (5–6) that use the Concept view first: blueprint and object, inheritance, overriding, abstract classes, polymorphism, encapsulation.

Each phase must pass `make check` and `make e2e`, with new e2e checks for each scene.

## 8. Open questions

1. Placement: option A, B or C (§6)?
2. Words in the concept captions: metaphors ("blueprint", "contract", "message"), or only the Python terms (class, abstract method, method call)? A mix is possible: the metaphor first, then the Python term.
3. Should a lesson author be able to add notes to a concept scene (as the lesson "teacher notes" do now)?
4. What does the Concept view show for code without classes: hide the switch, or show the Memory view only?

## 9. What was built (2026-12-02)

Decisions on the open questions (§8):
1. Placement: option A. A `Concept | Memory` switch on the stage. Concept opens first when the program uses inheritance, calls a method on an object, or makes Python refuse an abstract class. A class that only holds data (a linked-list `Node`) opens in Memory. The learner's choice holds until a new program runs.
2. Words: the metaphor first, then the Python term: "`Dog` **is a** `Animal` (inheritance)".
3. Teacher notes on concept scenes: not built yet.
4. Code without classes: the switch is hidden.

| Part | File |
|---|---|
| Beats, family tree layout, objects, ideas, captions (pure functions of the trace) | `apps/web/src/trace/concept.ts` |
| Tiles, edges, message flight, stamping, looping dot | `apps/web/src/components/ConceptView.tsx` |
| Switch, story timeline, ideas checklist | `apps/web/src/components/Stage.tsx` |
| Shared camera | `apps/web/src/components/camera.ts` |
| Look (paper floor in light, night blueprint in dark, isometric grid) | `apps/web/src/styles.css`, section "concept view" |

Scenes that work now: blueprint and object (with stamping), family tree with "is a" edges, inherited and overridden methods, the abstract contract with empty slots and the "can't build" stamp, the message lookup up the tree (also `super()`), polymorphism, private `_names` inside the object (and name-mangled `__names`), and "has a" edges between objects (composition).

Ideas from designed-to-scale that are in: outlined tiles with a slab shadow and pastel tops, label pills on edges, a numbered story timeline (click to jump), an ideas checklist that ticks, an idea tag on the caption, and a dot that loops along the path while a method runs.

3D style (2026-12-02, redone 2026-12-03 after a close study of designed-to-scale): a `3D | Flat` switch. In 3D (`apps/web/src/components/IsoView.tsx`), a class is a soft 2:1 isometric block: rounded corners, gradient faces (the right side only 5% darker), one cream outline, a white rim where the top meets the sides, a blurred shadow and a sheen on the top. Text is never slanted: the block carries the class name, and the methods that the class writes are rows in a flat card next to it (an abstract method is an empty, dashed row). The family tree lies on the floor, joined by "is a" links on the iso axes with one rounded bend. Objects are smaller blocks in the color of their class, with name tags and an attribute card; "built from" shows only for the object of the moment. The message token travels along the links to the row that answers, and a green ring pops there. A refused abstract class gets a red burst and a "can't build" pill. The camera frames the whole run. Flat is the default on screens below 720 px.

Not built yet: teacher notes on scenes, option B (both views at once), Level 5 lessons, multiple-inheritance (C3) order shown step by step.
