# Python tools for the tracer: tests and build-time traces.
# Python 3.12 matches the Python version inside Pyodide 0.27.
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    HOME=/tmp

RUN pip install pytest==8.3.4

WORKDIR /repo/packages/tracer
ENV PYTHONPATH=/repo/packages/tracer
