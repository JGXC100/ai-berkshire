"""Shared frontmatter, heading, YAML quoting, and sync loop for Codex generators."""
from __future__ import annotations

from pathlib import Path
from typing import Callable

ROOT = Path(__file__).resolve().parents[1]
CLAUDE_SKILLS = ROOT / "skills"


def split_frontmatter(text: str) -> tuple[str | None, str]:
    if not text.startswith("---\n"):
        return None, text
    end = text.find("\n---\n", 4)
    if end == -1:
        return None, text
    return text[4:end], text[end + 5 :].lstrip("\n")


def first_heading(text: str, fallback: str) -> str:
    for line in text.splitlines():
        if line.startswith("# "):
            return line[2:].strip()
    return fallback


def yaml_quote(value: str) -> str:
    value = value.replace("\\", "\\\\").replace('"', '\\"')
    return f'"{value}"'


def sync_entries(
    argv: list[str],
    *,
    label: str,
    source_dir: Path,
    target_dir: Path,
    target_for: Callable[[Path], Path],
    render_for: Callable[[Path], str],
    root: Path = ROOT,
) -> int:
    check = "--check" in argv
    unknown_args = [arg for arg in argv if arg != "--check"]
    if unknown_args:
        raise SystemExit(f"Unknown argument(s): {', '.join(unknown_args)}")
    if not check:
        target_dir.mkdir(exist_ok=True)
    count = 0
    stale: list[str] = []
    for source in sorted(source_dir.glob("*.md")):
        target = target_for(source)
        content = render_for(source)
        if check:
            if not target.exists() or target.read_text(encoding="utf-8") != content:
                stale.append(str(target.relative_to(root)))
        else:
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(content, encoding="utf-8")
        count += 1
    rel_target = target_dir.relative_to(root)
    if check:
        if stale:
            print(f"Codex {label} are out of date:")
            for path in stale:
                print(f"  {path}")
            raise SystemExit(1)
        print(f"Checked {count} Codex {label} in {rel_target}")
        return count
    print(f"Generated {count} Codex {label} in {rel_target}")
    return count
