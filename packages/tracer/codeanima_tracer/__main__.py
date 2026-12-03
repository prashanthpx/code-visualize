"""Command line: python -m codeanima_tracer program.py [--max-steps N] [--input LINE ...]

Writes the trace JSON to stdout. Used for build-time lesson traces.
"""

import argparse
import json
import sys

from .tracer import DEFAULT_MAX_STEPS, run


def main() -> int:
    parser = argparse.ArgumentParser(prog="codeanima_tracer")
    parser.add_argument("program", help="Python file to trace, or - for stdin")
    parser.add_argument("--max-steps", type=int, default=DEFAULT_MAX_STEPS)
    parser.add_argument("--input", action="append", default=[], help="one line for input()")
    parser.add_argument("--indent", type=int, default=None)
    args = parser.parse_args()

    code = sys.stdin.read() if args.program == "-" else open(args.program, encoding="utf-8").read()
    trace = run(code, stdin=args.input, max_steps=args.max_steps)
    json.dump(trace, sys.stdout, indent=args.indent)
    sys.stdout.write("\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
