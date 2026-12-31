#!/usr/bin/env python3
"""Lists the warnings hk reports for a pull request's changed files, for its reviewer.

Usage: hk check --from-ref BASE --to-ref HEAD --step STEP... --format json \\
         | scripts/list-hk-warnings.py

Reads hk's JSON run result (`--format json`) from standard input and prints a Markdown report
for the CI job summary. Steps that hk allows to fail (`allow_failure`) report findings as
warnings while the build passes, so a PR that ignores them would otherwise merge without
anyone seeing them. The report lists each such warning under its step, with its file, line,
rule and message and the text of the line it points to, read from the working tree; a step
that reports no diagnostics shows its output instead. Steps that failed without being
allowed to, and hk's own run failure, are listed too, so the summary explains a failed run. A
run with none says so.

The script needs only Python 3.9 or later, so it can be copied unchanged into any repository.
It exits 0 when it produces the report, whatever it lists; hk's own exit status says whether
the run failed. When standard input holds no hk run result, it prints the problem under the
same heading, so the summary shows it, and exits 2.
"""

import json
import re
import sys
from pathlib import Path

HEADING = "## hk warnings"
MAX_DIAGNOSTICS = 50
MAX_OUTPUT_LINES = 40
MAX_LINE_LENGTH = 300


# `text` as a Markdown code span that survives any backticks inside it.
def code(text):
    if len(text) > MAX_LINE_LENGTH:
        text = text[:MAX_LINE_LENGTH] + "…"
    longest = max((len(run) for run in re.findall(r"`+", text)), default=0)
    fence = "`" * (longest + 1)
    if longest:
        return f"{fence} {text} {fence}"
    return f"{fence}{text}{fence}"


# `text` as a fenced Markdown block, cut to MAX_OUTPUT_LINES lines.
def text_block(text):
    lines = text.rstrip("\n").splitlines()
    note = ""
    if len(lines) > MAX_OUTPUT_LINES:
        note = f"\n\n({len(lines) - MAX_OUTPUT_LINES} more lines not shown)"
        lines = lines[:MAX_OUTPUT_LINES]
    body = "\n".join(lines)
    longest = max((len(run) for run in re.findall(r"`+", body)), default=0)
    fence = "`" * max(3, longest + 1)
    return f"{fence}text\n{body}\n{fence}{note}"


# The stripped text of 1-based `line` of the file at `path`, or "" when it cannot be read.
def line_text(path, line):
    if not path or not line:
        return ""
    try:
        lines = Path(path).read_text(errors="replace").splitlines()
    except OSError:
        return ""
    return lines[line - 1].strip() if 0 < line <= len(lines) else ""


# One diagnostic as a Markdown list item: location, rule and message, then the line's text.
def diagnostic_item(diagnostic):
    start = (diagnostic.get("range") or {}).get("start") or {}
    location = ":".join(
        str(part)
        for part in (diagnostic.get("path"), start.get("line"), start.get("column"))
        if part is not None
    )
    rule = diagnostic.get("rule")
    severity = diagnostic.get("severity") or "error"
    item = f"- {code(location or diagnostic.get('step', 'run'))} ({rule or severity}): "
    item += (diagnostic.get("message") or "").strip()
    source = line_text(diagnostic.get("path"), start.get("line"))
    if source:
        item += f"\n  {code(source)}"
    return item


# The Markdown section for one step that failed, allowed to or not.
def step_section(step):
    allowed = step.get("failure_allowed") is True
    title = f"### {step.get('name', 'unnamed step')}"
    if not allowed:
        title += " (failed the run)"
    diagnostics = step.get("diagnostics") or []
    parts = [title]
    if diagnostics:
        items = [diagnostic_item(d) for d in diagnostics[:MAX_DIAGNOSTICS]]
        if len(diagnostics) > MAX_DIAGNOSTICS:
            items.append(f"- ({len(diagnostics) - MAX_DIAGNOSTICS} more not shown)")
        parts.append("\n".join(items))
    elif (step.get("output") or "").strip():
        parts.append(text_block(step["output"]))
    else:
        parts.append("The step failed without output.")
    return "\n\n".join(parts)


# The Markdown report for hk's run result `result`.
def report(result):
    failed = [s for s in result.get("steps") or [] if s.get("status") == "failed"]
    failure = (result.get("failure") or "").strip()
    if not failed and not failure:
        return f"{HEADING}\n\nhk reported no warnings for the files this PR changes.\n"
    parts = [
        HEADING,
        (
            "These steps may fail without failing the build, so only review catches a warning "
            "the PR leaves in place. Fix each warning, or say in the PR why it does not apply."
        ),
    ]
    if failure:
        parts.append(f"hk could not complete the run:\n\n{text_block(failure)}")
    parts.extend(step_section(step) for step in failed)
    return "\n\n".join(parts) + "\n"


# Prints the report for the hk run result on standard input; when there is none, prints the
# problem under the report's heading and returns 2.
def main():
    raw = sys.stdin.read()
    try:
        result = json.loads(raw)
        if not isinstance(result, dict) or result.get("kind") != "run_result":
            raise ValueError("the input is not an hk run result")
    except ValueError as error:
        print(f"{HEADING}\n\nThe script could not read hk's run result: {error}\n")
        print(text_block(raw or "(no input)"))
        print(f"list-hk-warnings: {error}", file=sys.stderr)
        return 2
    print(report(result), end="")
    return 0


if __name__ == "__main__":
    sys.exit(main())
