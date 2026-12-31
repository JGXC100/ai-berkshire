#!/usr/bin/env python3
"""Generate Codex custom prompts from AI Berkshire skills.

Codex custom prompts are deprecated in favor of skills, but they provide the
slash-command style entry point that Claude Code users expect.
"""

from __future__ import annotations

import sys
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parent
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

from _codex_sync_common import (  # noqa: E402
    CLAUDE_SKILLS,
    ROOT,
    first_heading,
    split_frontmatter,
    sync_entries,
    yaml_quote,
)

CODEX_PROMPTS = ROOT / "codex-prompts"


def prompt_for(source: Path) -> str:
    name = source.stem
    source_text = source.read_text(encoding="utf-8")
    _, body = split_frontmatter(source_text)
    title = first_heading(body, name)
    description = f"AI Berkshire slash entry for {title}."
    return (
        "---\n"
        f"description: {yaml_quote(description)}\n"
        "argument-hint: $ARGUMENTS\n"
        "---\n\n"
        f"Use the installed AI Berkshire Codex skill `{name}` for this request.\n\n"
        f"If the skill is not already loaded, read and follow "
        f"`~/ai-berkshire/codex-skills/{name}/SKILL.md`.\n\n"
        "User arguments:\n"
        "$ARGUMENTS\n"
    )


def main() -> None:
    sync_entries(
        sys.argv[1:],
        label="prompts",
        source_dir=CLAUDE_SKILLS,
        target_dir=CODEX_PROMPTS,
        target_for=lambda source: CODEX_PROMPTS / source.name,
        render_for=prompt_for,
        root=ROOT,
    )


if __name__ == "__main__":
    main()
