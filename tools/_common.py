"""Shared zero-dependency stdlib helpers for tools/ and evals/."""
from __future__ import annotations

import re
import sys

_FENCE_OPEN_RE = re.compile(r"^ {0,3}(`{3,}|~{3,})(.*)$")
_UNESCAPED_PIPE_RE = re.compile(r"(?<!\\)\|")


def force_utf8_stdio() -> None:
    """Force stdout/stderr to UTF-8 with errors='replace' for GBK consoles."""
    for stream in (sys.stdout, sys.stderr):
        reconfigure = getattr(stream, "reconfigure", None)
        if reconfigure is not None:
            try:
                reconfigure(encoding="utf-8", errors="replace")
            except Exception:
                pass


def mask_fenced_code_lines(lines: list[str]) -> list[str]:
    """Replace fenced code blocks with empty lines, preserving exact line numbers."""
    masked: list[str] = []
    fence = ""
    for line in lines:
        match = _FENCE_OPEN_RE.match(line)
        if fence:
            if match:
                marker, suffix = match.groups()
                if marker.startswith(fence) and not suffix.strip():
                    fence = ""
            masked.append("")
        elif match and (match.group(1)[0] == "~" or "`" not in match.group(2)):
            fence = match.group(1)
            masked.append("")
        else:
            masked.append(line)
    return masked


def strip_fenced_blocks(text: str) -> str:
    """Blank fenced code blocks while preserving line count and line indices."""
    return "\n".join(mask_fenced_code_lines(text.splitlines()))


def split_table_cells(line: str) -> list[str]:
    """Remove optional outer pipes and split on unescaped '|' preserving empty cells."""
    s = line.strip()
    if s.startswith("|"):
        s = s[1:]
    if s.endswith("|"):
        s = s[:-1]
    return _UNESCAPED_PIPE_RE.split(s)


def count_table_cols(line: str) -> int:
    """Count columns in a Markdown table row, ignoring escaped pipes."""
    return len(split_table_cells(line))
