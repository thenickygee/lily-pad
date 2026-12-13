#!/usr/bin/env python3
"""Render lily-pad progress in a terminal title from Codex lifecycle hooks."""

from __future__ import annotations

import hashlib
import json
import os
import re
import sys
from pathlib import Path

MENTION = re.compile(r"lily-pad(?:[^\n]*?\son)?\s+[\"'`@]*([^\n\"'`]+?\.md)\b", re.I)
BOX = re.compile(r"^\s*(?:[-*+]|\d+[.)])\s+\[([ xX])\]")


def parse_phases(markdown: str) -> list[bool]:
    phases: list[bool] = []
    fenced = False
    for line in markdown.splitlines():
        if re.match(r"^\s*(```|~~~)", line):
            fenced = not fenced
            continue
        match = BOX.match(line)
        if match and not fenced:
            phases.append(match.group(1) != " ")
    return phases


def progress_text(phases: list[bool]) -> str:
    pads = " ".join("🐸" if done else "🪷" for done in phases)
    return f"{pads} {sum(phases)}/{len(phases)}"


def state_path(cwd: str) -> Path:
    data_dir = Path(os.environ.get("PLUGIN_DATA", ".lily-pad"))
    digest = hashlib.sha256(cwd.encode()).hexdigest()[:16]
    return data_dir / f"progress-{digest}.json"


def read_input() -> dict:
    try:
        value = json.load(sys.stdin)
        return value if isinstance(value, dict) else {}
    except (json.JSONDecodeError, OSError):
        return {}


def load_state(cwd: str) -> dict:
    try:
        value = json.loads(state_path(cwd).read_text())
        return value if isinstance(value, dict) else {}
    except (OSError, json.JSONDecodeError):
        return {}


def save_state(cwd: str, plan: Path) -> None:
    path = state_path(cwd)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"plan": str(plan)}))


def find_plan(event: dict, cwd: str) -> Path | None:
    prompt = event.get("prompt")
    if not isinstance(prompt, str):
        return None
    match = MENTION.search(prompt)
    if not match:
        return None
    candidate = Path(match.group(1))
    if not candidate.is_absolute():
        candidate = Path(cwd) / candidate
    try:
        phases = parse_phases(candidate.read_text())
    except OSError:
        return None
    return candidate if phases else None


def set_terminal_title(title: str) -> None:
    """Use the terminal device so Codex's captured hook stdout stays clean."""
    try:
        with open("/dev/tty", "w") as terminal:
            terminal.write(f"\033]0;{title}\007")
    except OSError:
        pass


def main() -> None:
    event = read_input()
    cwd = event.get("cwd") if isinstance(event.get("cwd"), str) else os.getcwd()
    plan = find_plan(event, cwd)
    if plan is not None:
        save_state(cwd, plan)
    stored_plan = load_state(cwd).get("plan")
    if not isinstance(stored_plan, str):
        return
    try:
        phases = parse_phases(Path(stored_plan).read_text())
    except OSError:
        return
    if phases:
        set_terminal_title(f"{progress_text(phases)} · lily-pad")


if __name__ == "__main__":
    main()
