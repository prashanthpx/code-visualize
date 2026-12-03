import collections
import json

import pytest

from codeanima_tracer import Tracer, run


def last(trace):
    return trace["steps"][-1]


def module_locals(step):
    return step["frames"][0]["locals"]


def heap_obj(step, name, frame_index=0):
    ref = step["frames"][frame_index]["locals"][name]
    return step["heap"][ref]


def test_trace_is_json_serializable():
    trace = run("x = [1, 2]\ny = {'a': x}\n")
    json.dumps(trace)
    assert trace["version"] == 1
    assert trace["error"] is None


def test_line_step_is_recorded_before_the_line_runs():
    trace = run("x = 1\ny = 2\n")
    line_steps = [s for s in trace["steps"] if s["event"] == "line"]
    assert [s["line"] for s in line_steps] == [1, 2]
    assert "x" not in module_locals(line_steps[0])
    assert "x" in module_locals(line_steps[1])


def test_aliasing_shares_one_object():
    trace = run("a = [1, 2]\nb = a\nb.append(3)\n")
    step = last(trace)
    names = module_locals(step)
    assert names["a"] == names["b"]
    assert heap_obj(step, "a")["kind"] == "sequence"
    assert len(heap_obj(step, "a")["items"]) == 3


def test_copy_makes_a_new_object():
    trace = run("a = [1, 2]\nb = a.copy()\n")
    names = module_locals(last(trace))
    assert names["a"] != names["b"]


def test_object_labels_are_stable_across_steps():
    trace = run("a = []\na.append(1)\na.append(2)\nz = 0\n")
    refs = {module_locals(s)["a"] for s in trace["steps"] if "a" in module_locals(s)}
    assert len(refs) == 1


def test_function_call_pushes_a_frame_and_returns():
    code = "def add(x, y):\n    total = x + y\n    return total\n\nr = add(2, 3)\n"
    trace = run(code)
    events = [s["event"] for s in trace["steps"]]
    assert "call" in events and "return" in events
    call = next(s for s in trace["steps"] if s["event"] == "call" and len(s["frames"]) == 2)
    assert call["frames"][1]["name"] == "add"
    assert set(call["frames"][1]["locals"]) == {"x", "y"}
    ret = next(s for s in trace["steps"] if s["event"] == "return" and len(s["frames"]) == 2)
    assert ret["heap"][ret["return"]]["repr"] == "5"
    assert last(trace)["heap"][module_locals(last(trace))["r"]]["repr"] == "5"


def test_recursion_depth_is_visible():
    code = "def fact(n):\n    if n <= 1:\n        return 1\n    return n * fact(n - 1)\n\nfact(4)\n"
    trace = run(code)
    assert max(len(s["frames"]) for s in trace["steps"]) == 5  # module + 4 calls


def test_mutable_default_is_one_shared_list():
    code = (
        "def add(item, bucket=[]):\n"
        "    bucket.append(item)\n"
        "    return bucket\n"
        "a = add(1)\n"
        "b = add(2)\n"
    )
    trace = run(code)
    step = last(trace)
    names = module_locals(step)
    assert names["a"] == names["b"]
    func = heap_obj(step, "add")
    assert func["kind"] == "function"
    assert func["defaults"]["bucket"] == names["a"]


def test_generator_state_and_locals():
    code = (
        "def count(n):\n"
        "    i = 0\n"
        "    while i < n:\n"
        "        yield i\n"
        "        i += 1\n"
        "g = count(3)\n"
        "first = next(g)\n"
        "z = 0\n"
    )
    trace = run(code)
    gen = heap_obj(last(trace), "g")
    assert gen["kind"] == "generator"
    assert gen["state"] == "GEN_SUSPENDED"
    assert "i" in gen["locals"]


def test_closure_cells_are_recorded():
    code = "def outer():\n    n = 10\n    def inner():\n        return n\n    return inner\nf = outer()\n"
    func = heap_obj(last(run(code)), "f")
    assert func["name"] == "outer.<locals>.inner"
    assert "n" in func["closure"]


def test_class_and_instance():
    code = (
        "class Node:\n"
        "    def __init__(self, value):\n"
        "        self.value = value\n"
        "        self.next = None\n"
        "a = Node(1)\n"
        "a.next = Node(2)\n"
    )
    step = last(run(code))
    node = heap_obj(step, "a")
    assert node["kind"] == "instance" and node["type"] == "Node"
    assert set(node["attrs"]) == {"value", "next"}
    assert step["heap"][node["attrs"]["next"]]["kind"] == "instance"
    cls = heap_obj(step, "Node")
    assert cls["kind"] == "class" and "__init__" in cls["attrs"]


def test_heap_walk_of_a_long_chain_does_not_hit_recursion_limit():
    class N:
        def __init__(self, nxt):
            self.nxt = nxt

    N.__module__ = "__main__"  # treat it as a user class
    head = None
    for _ in range(3000):
        head = N(head)

    tracer = Tracer(max_heap=10_000)
    heap, queue = {}, collections.deque()
    tracer._ref(head, heap, queue)
    tracer._drain(heap, queue)
    assert sum(1 for o in heap.values() if o["kind"] == "instance") == 3000


def test_heap_limit_elides_big_structures_and_keeps_near_objects():
    code = (
        "class N:\n"
        "    def __init__(self, nxt):\n"
        "        self.nxt = nxt\n"
        "head = None\n"
        "for _ in range(300):\n"
        "    head = N(head)\n"
        "done = True\n"
    )
    trace = run(code, max_heap=50)
    assert trace["error"] is None
    step = last(trace)
    assert step.get("elided") is True
    assert len(step["heap"]) <= 50
    # The objects that names point to directly are always kept.
    assert module_locals(step)["head"] in step["heap"]


def test_big_containers_are_truncated():
    step = last(run("x = list(range(1000))\ny = 0\n"))
    obj = heap_obj(step, "x")
    assert len(obj["items"]) == 50
    assert obj["more"] == 950


def test_dict_entries():
    step = last(run("d = {'a': 1, 'b': [2]}\nz = 0\n"))
    obj = heap_obj(step, "d")
    assert obj["kind"] == "dict"
    keys = [step["heap"][k]["repr"] for k, _ in obj["entries"]]
    assert keys == ["'a'", "'b'"]


def test_stdout_and_out_index():
    trace = run("print('hi')\nprint('there')\n")
    assert trace["stdout"] == "hi\nthere\n"
    outs = [s["out"] for s in trace["steps"]]
    assert outs == sorted(outs)
    assert outs[-1] == len(trace["stdout"])


def test_input_uses_given_lines():
    trace = run("name = input('Name? ')\nprint('Hi', name)\n", stdin=["Ada"])
    assert trace["error"] is None
    assert trace["stdout"] == "Name? Ada\nHi Ada\n"


def test_input_without_lines_is_an_eof_error():
    trace = run("x = input()\n")
    assert trace["error"]["type"] == "EOFError"


def test_syntax_error():
    trace = run("x = (\n")
    assert trace["steps"] == []
    assert trace["error"]["type"] == "SyntaxError"


def test_runtime_error_has_user_line():
    trace = run("a = 1\nb = [1][5]\n")
    assert trace["error"] == {"type": "IndexError", "message": "list index out of range", "line": 2}
    assert any(s["event"] == "exception" for s in trace["steps"])


def test_caught_exception_is_recorded_and_program_continues():
    code = "try:\n    1 / 0\nexcept ZeroDivisionError:\n    ok = True\n"
    trace = run(code)
    assert trace["error"] is None
    exc = next(s for s in trace["steps"] if s["event"] == "exception")
    assert exc["exception"]["type"] == "ZeroDivisionError"


def test_step_limit_stops_an_infinite_loop():
    trace = run("while True:\n    pass\n", max_steps=200)
    assert trace["truncated"] is True
    assert len(trace["steps"]) == 200


def test_except_exception_cannot_swallow_the_step_limit():
    code = "try:\n    while True:\n        pass\nexcept Exception:\n    pass\n"
    trace = run(code, max_steps=100)
    assert trace["truncated"] is True


def test_library_code_is_not_traced_but_user_callbacks_are():
    code = "words = ['bb', 'a', 'ccc']\nout = sorted(words, key=lambda w: len(w))\n"
    trace = run(code)
    names = {f["name"] for s in trace["steps"] for f in s["frames"]}
    assert "<lambda>" in names
    assert all(n in {"<module>", "<lambda>"} for n in names)


def test_sys_exit_ends_cleanly():
    trace = run("import sys\nx = 1\nsys.exit(0)\ny = 2\n")
    assert trace["error"] is None
    assert "y" not in module_locals(last(trace))


@pytest.mark.parametrize("code", ["import math\nx = math.pi\n", "x = {1, 2, 3}\n", "x = (1, 'a', None)\n"])
def test_misc_types_encode(code):
    trace = run(code)
    assert trace["error"] is None
    json.dumps(trace)


def test_generator_frames_are_marked_and_keep_their_id():
    code = "def gen():\n    yield 1\n    yield 2\ng = gen()\na = next(g)\nb = next(g)\n"
    trace = run(code)
    gen_frames = [f for s in trace["steps"] for f in s["frames"] if f["name"] == "gen"]
    assert gen_frames and all(f["generator"] for f in gen_frames)
    assert len({f["id"] for f in gen_frames}) == 1  # the same frame resumes
    module = trace["steps"][-1]["frames"][0]
    assert module["generator"] is False


def test_function_signature_hides_default_values():
    # The default list changes in place; the function object itself must not change.
    code = "def add(item, bag=[]):\n    bag.append(item)\n    return bag\n\nadd(1)\nadd(2)\n"
    trace = run(code)
    funcs = [o for s in trace["steps"] for o in s["heap"].values() if o["kind"] == "function"]
    assert {f["params"] for f in funcs} == {"(item, bag=…)"}


def test_class_inheritance_abstract_and_class_body():
    code = (
        "from abc import ABC, abstractmethod\n"
        "class Pay(ABC):\n"
        "    @abstractmethod\n"
        "    def pay(self, n):\n"
        "        pass\n"
        "    def status(self):\n"
        "        return 1\n"
        "class Card(Pay):\n"
        "    def pay(self, n):\n"
        "        return n\n"
        "c = Card()\n"
    )
    trace = run(code)
    step = last(trace)
    base = heap_obj(step, "Pay")
    sub = heap_obj(step, "Card")
    assert base["abstract"] == ["pay"] and sub["abstract"] == []
    assert not any(k.startswith("_abc_") for k in base["attrs"])
    assert step["heap"][base["attrs"]["pay"]].get("abstract") is True
    assert sub["baseRefs"] == [module_locals(step)["Pay"]]
    assert base["baseRefs"] == [] and base["bases"] == ["ABC"]
    inst = heap_obj(step, "c")
    assert inst["cls"] == module_locals(step)["Card"]
    # abstractmethod is a library function: a small value, not a function card.
    assert heap_obj(step, "abstractmethod")["kind"] == "builtin"
    bodies = [f for s in trace["steps"] for f in s["frames"] if f.get("classBody")]
    assert {f["name"] for f in bodies} == {"Pay", "Card"}
    funcs = [f for s in trace["steps"] for f in s["frames"] if f["name"] == "Card.pay"]
    assert not funcs or not funcs[0].get("classBody")
