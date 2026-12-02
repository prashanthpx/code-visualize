# OOP Concept View — design idea

Status: Idea only, not implemented (2026-12-01). Do not build until the open questions are answered.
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

Each scene uses facts that the tracer already records (see `packages/tracer/pyni_tracer/tracer.py` and `apps/web/src/trace/types.ts`).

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
