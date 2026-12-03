"""codeanima_tracer: run Python code and record every execution step.

The same file runs in two places:

* in normal CPython (tests, build-time traces for lessons), and
* in the browser with Pyodide (the Visualize playground).

So it must only use the standard library and must stay a single module.

Output format (version 1)::

    {
      "version": 1,
      "python": "3.12.7",
      "code": "<source>",
      "steps": [Step, ...],
      "stdout": "<all output>",
      "error": null | {"type", "message", "line"},
      "truncated": false
    }

    Step = {
      "event": "call" | "line" | "return" | "exception",
      "line": <line number in the user code>,
      "frames": [ {"id", "name", "line", "generator", "locals": {name: ref}} ],  # outermost first
      "heap": { ref: Object },
      "out": <length of stdout at this step>,
      "elided": true,                      # only when the heap walk hit max_heap
      "return": ref,                       # only for "return"
      "exception": {"type", "message"}     # only for "exception"
    }

A "line" step is recorded BEFORE that line runs (this is how sys.settrace works).
"""

from __future__ import annotations

import builtins
import collections
import inspect
import io
import sys
import types
from typing import Any

USER_FILE = "<codeanima>"
TRACE_VERSION = 1
DEFAULT_MAX_STEPS = 5000
MAX_ITEMS = 50  # items shown per container; the rest is counted in "more"
MAX_REPR = 200  # characters of a repr
MAX_HEAP_OBJECTS = 400  # objects walked per step; the rest are "elided" (cost guard)

_PRIMITIVE_TYPES = (bool, int, float, complex, str, bytes, type(None))
_SEQUENCE_TYPES = (list, tuple)
_SET_TYPES = (set, frozenset)
# Code flags for generator and coroutine functions (their frames pause and resume).
_GENERATOR_FLAGS = inspect.CO_GENERATOR | inspect.CO_COROUTINE | inspect.CO_ASYNC_GENERATOR


class _DefaultMark:
    """Stands for a default value in a shown signature: (item, bag=…)."""

    def __repr__(self) -> str:
        return "…"


_DEFAULT_MARK = _DefaultMark()


class StepLimitReached(BaseException):
    """Raised from the trace function to stop a program that runs too long.

    It is a BaseException so that ``except Exception`` in user code does not catch it.
    """


def _short(text: str) -> str:
    if len(text) > MAX_REPR:
        return text[: MAX_REPR - 1] + "…"
    return text


def _safe_repr(obj: Any) -> str:
    try:
        return _short(repr(obj))
    except Exception:  # noqa: BLE001 - user objects can raise anything
        return f"<{type(obj).__name__} object>"


def _is_dunder(name: str) -> bool:
    return name.startswith("__") and name.endswith("__")


class Tracer:
    def __init__(
        self,
        max_steps: int = DEFAULT_MAX_STEPS,
        stdin: list[str] | None = None,
        max_heap: int = MAX_HEAP_OBJECTS,
    ):
        self.max_steps = max_steps
        self.max_heap = max_heap
        self._elided = False
        self.steps: list[dict] = []
        self.stdout = io.StringIO()
        self.stdin = list(stdin or [])
        # Object ids: we keep a reference to every object we label, so CPython cannot
        # reuse its id() for a new object. Labels are stable for the whole trace.
        self._obj_labels: dict[int, str] = {}
        self._keep_alive: list[Any] = []
        self._frame_labels: dict[int, str] = {}
        self._frames_alive: list[types.FrameType] = []

    # ------------------------------------------------------------------ labels
    def _obj_label(self, obj: Any) -> str:
        key = id(obj)
        label = self._obj_labels.get(key)
        if label is None:
            label = f"o{len(self._obj_labels) + 1}"
            self._obj_labels[key] = label
            self._keep_alive.append(obj)
        return label

    def _frame_label(self, frame: types.FrameType) -> str:
        key = id(frame)
        label = self._frame_labels.get(key)
        if label is None:
            label = f"f{len(self._frame_labels) + 1}"
            self._frame_labels[key] = label
            self._frames_alive.append(frame)
        return label

    # ------------------------------------------------------------------ heap
    def _ref(self, obj: Any, heap: dict, queue: list) -> str:
        label = self._obj_label(obj)
        if label not in heap:
            if len(heap) >= self.max_heap:
                # Cost guard: the snapshot of every step walks the reachable heap.
                # Without a limit, big programs are O(steps x heap).
                self._elided = True
                return label
            heap[label] = None  # placeholder: stops cycles
            queue.append((label, obj))
        return label

    def _drain(self, heap: dict, queue: list) -> None:
        # Iterative breadth-first walk: a long linked list does not hit the recursion
        # limit, and objects near the frames are kept first when the limit is hit.
        while queue:
            label, obj = queue.popleft()
            heap[label] = self._encode(obj, heap, queue)

    def _locals_of(self, mapping: dict, heap: dict, queue: list) -> dict:
        out = {}
        for name, value in list(mapping.items()):
            if _is_dunder(name):
                continue
            out[name] = self._ref(value, heap, queue)
        return out

    def _encode(self, obj: Any, heap: dict, queue: list) -> dict:
        ref = lambda value: self._ref(value, heap, queue)  # noqa: E731
        tname = type(obj).__name__

        if isinstance(obj, _PRIMITIVE_TYPES):
            return {"kind": "primitive", "type": tname, "repr": _safe_repr(obj)}

        if isinstance(obj, _SEQUENCE_TYPES) or type(obj).__name__ == "deque":
            items = list(obj)
            return {
                "kind": "sequence",
                "type": tname,
                "items": [ref(v) for v in items[:MAX_ITEMS]],
                "more": max(0, len(items) - MAX_ITEMS),
            }

        if isinstance(obj, _SET_TYPES):
            items = list(obj)
            return {
                "kind": "set",
                "type": tname,
                "items": [ref(v) for v in items[:MAX_ITEMS]],
                "more": max(0, len(items) - MAX_ITEMS),
            }

        if isinstance(obj, dict):
            entries = list(obj.items())
            return {
                "kind": "dict",
                "type": tname,
                "entries": [[ref(k), ref(v)] for k, v in entries[:MAX_ITEMS]],
                "more": max(0, len(entries) - MAX_ITEMS),
            }

        if isinstance(obj, types.FunctionType) and obj.__code__.co_filename != USER_FILE:
            # A library function (abc.abstractmethod ...): a small value, not a card.
            return {"kind": "builtin", "type": "function", "repr": f"<function {obj.__qualname__}>"}

        if isinstance(obj, types.FunctionType):
            out: dict[str, Any] = {
                "kind": "function",
                "type": "function",
                "name": obj.__qualname__,
                "params": "(...)",
                "defaults": {},
                "closure": {},
            }
            try:
                sig = inspect.signature(obj)
                # Show "bag=…": the default value is drawn as an arrow (and it can change
                # in place, which must not look like a change of the function).
                shown = [
                    p if p.default is inspect.Parameter.empty else p.replace(default=_DEFAULT_MARK)
                    for p in sig.parameters.values()
                ]
                out["params"] = str(sig.replace(parameters=shown))
                for pname, param in sig.parameters.items():
                    if param.default is not inspect.Parameter.empty:
                        out["defaults"][pname] = ref(param.default)
            except (TypeError, ValueError):
                pass
            if getattr(obj, "__isabstractmethod__", False):
                out["abstract"] = True
            if obj.__closure__:
                for name, cell in zip(obj.__code__.co_freevars, obj.__closure__):
                    try:
                        out["closure"][name] = ref(cell.cell_contents)
                    except ValueError:  # empty cell
                        pass
            return out

        if isinstance(obj, types.MethodType):
            return {
                "kind": "method",
                "type": "method",
                "name": getattr(obj.__func__, "__qualname__", "?"),
                "self": ref(obj.__self__),
            }

        if isinstance(obj, types.GeneratorType):
            frame = obj.gi_frame
            return {
                "kind": "generator",
                "type": "generator",
                "name": obj.__qualname__,
                "state": inspect.getgeneratorstate(obj),
                "line": frame.f_lineno if frame is not None else None,
                "locals": self._locals_of(frame.f_locals, heap, queue) if frame is not None else {},
            }

        if isinstance(obj, types.ModuleType):
            return {"kind": "module", "type": "module", "name": obj.__name__}

        if isinstance(obj, type):
            if obj.__module__ == "__main__":
                attrs = {}
                for name, value in list(vars(obj).items()):
                    # Keep user-written dunder methods (__init__, __add__ ...);
                    # hide the dunder data that Python adds (__module__, __dict__ ...).
                    if _is_dunder(name) and not isinstance(value, types.FunctionType):
                        continue
                    if name.startswith("_abc_"):
                        continue  # the bookkeeping of abc.ABC
                    attrs[name] = ref(value)
                bases = [b for b in obj.__bases__ if b is not object]
                return {
                    "kind": "class",
                    "type": "type",
                    "name": obj.__qualname__,
                    "bases": [b.__name__ for b in bases],
                    # The user classes among the bases: the view draws an arrow to them.
                    "baseRefs": [ref(b) for b in bases if b.__module__ == "__main__"],
                    "abstract": sorted(getattr(obj, "__abstractmethods__", ()) or ()),
                    "attrs": attrs,
                }
            return {"kind": "builtin", "type": "type", "repr": f"<class '{obj.__name__}'>"}

        if isinstance(obj, (types.BuiltinFunctionType, types.BuiltinMethodType)):
            return {"kind": "builtin", "type": tname, "repr": f"<built-in {obj.__name__}>"}

        cls = type(obj)
        if getattr(cls, "__module__", None) == "__main__":
            attrs = {}
            if hasattr(obj, "__dict__"):
                attrs.update(self._locals_of(vars(obj), heap, queue))
            for slot in getattr(cls, "__slots__", ()):
                if hasattr(obj, slot):
                    attrs[slot] = ref(getattr(obj, slot))
            return {"kind": "instance", "type": cls.__qualname__, "cls": ref(cls), "attrs": attrs}

        # Built-in or library object: show its repr only.
        return {"kind": "other", "type": tname, "repr": _safe_repr(obj)}

    # ------------------------------------------------------------------ steps
    def _snapshot(self, frame: types.FrameType, event: str, arg: Any) -> dict:
        stack = []
        f: types.FrameType | None = frame
        while f is not None:
            if f.f_code.co_filename == USER_FILE:
                stack.append(f)
            f = f.f_back
        stack.reverse()

        heap: dict = {}
        queue: collections.deque = collections.deque()
        frames = []
        self._elided = False
        for f in stack:
            is_module = f.f_code.co_name == "<module>"
            mapping = f.f_globals if is_module else f.f_locals
            entry = {
                "id": self._frame_label(f),
                "name": "<module>" if is_module else f.f_code.co_qualname,
                "generator": bool(f.f_code.co_flags & _GENERATOR_FLAGS),
                "line": f.f_lineno,
                "locals": self._locals_of(mapping, heap, queue),
            }
            # A class body runs like a function, but its names become the class attributes.
            if not is_module and not f.f_code.co_flags & inspect.CO_OPTIMIZED:
                entry["classBody"] = True
            frames.append(entry)

        step: dict[str, Any] = {
            "event": event,
            "line": frame.f_lineno,
            "frames": frames,
            "heap": heap,
            "out": len(self.stdout.getvalue()),
        }
        if event == "return":
            step["return"] = self._ref(arg, heap, queue)
        elif event == "exception":
            exc_type, exc_value, _tb = arg
            step["exception"] = {"type": exc_type.__name__, "message": _short(str(exc_value))}
        self._drain(heap, queue)
        if self._elided:
            step["elided"] = True
        return step

    def _record(self, frame: types.FrameType, event: str, arg: Any) -> None:
        if len(self.steps) >= self.max_steps:
            raise StepLimitReached
        self.steps.append(self._snapshot(frame, event, arg))

    def global_trace(self, frame: types.FrameType, event: str, arg: Any):
        if frame.f_code.co_filename != USER_FILE:
            return None  # do not trace library code
        self._record(frame, "call", None)
        return self.local_trace

    def local_trace(self, frame: types.FrameType, event: str, arg: Any):
        if event in ("line", "return", "exception"):
            self._record(frame, event, arg)
        return self.local_trace

    # ------------------------------------------------------------------ builtins
    def make_builtins(self) -> dict:
        b = dict(vars(builtins))

        def _input(prompt: object = "") -> str:
            self.stdout.write(str(prompt))
            if not self.stdin:
                raise EOFError("no more input: add lines in the Input box")
            line = self.stdin.pop(0)
            self.stdout.write(line + "\n")
            return line

        b["input"] = _input
        return b


def _user_line(exc: BaseException) -> int | None:
    line = None
    tb = exc.__traceback__
    while tb is not None:
        if tb.tb_frame.f_code.co_filename == USER_FILE:
            line = tb.tb_lineno
        tb = tb.tb_next
    return line


def run(
    code: str,
    stdin: list[str] | None = None,
    max_steps: int = DEFAULT_MAX_STEPS,
    max_heap: int = MAX_HEAP_OBJECTS,
) -> dict:
    """Run ``code`` and return the trace (a JSON-ready dict)."""
    tracer = Tracer(max_steps=max_steps, stdin=stdin, max_heap=max_heap)
    result: dict[str, Any] = {
        "version": TRACE_VERSION,
        "python": sys.version.split()[0],
        "code": code,
        "steps": tracer.steps,
        "stdout": "",
        "error": None,
        "truncated": False,
    }
    try:
        compiled = compile(code, USER_FILE, "exec")
    except SyntaxError as exc:
        result["error"] = {"type": type(exc).__name__, "message": exc.msg, "line": exc.lineno}
        return result

    user_globals = {"__name__": "__main__", "__builtins__": tracer.make_builtins()}
    old_stdout, old_trace = sys.stdout, sys.gettrace()
    sys.stdout = tracer.stdout
    try:
        sys.settrace(tracer.global_trace)
        exec(compiled, user_globals)  # noqa: S102 - running user code is the purpose
    except StepLimitReached:
        result["truncated"] = True
    except SystemExit:
        pass
    except BaseException as exc:  # noqa: BLE001 - report every user error
        result["error"] = {
            "type": type(exc).__name__,
            "message": _short(str(exc)),
            "line": _user_line(exc),
        }
    finally:
        sys.settrace(old_trace)
        sys.stdout = old_stdout
    result["stdout"] = tracer.stdout.getvalue()
    return result
