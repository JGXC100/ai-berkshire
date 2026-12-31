#!/usr/bin/env python3
"""Generate Codex skills from AI Berkshire Claude command files."""

from __future__ import annotations

import re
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

CODEX_SKILLS = ROOT / "codex-skills"


def metadata_for(name: str, source_name: str, source_text: str) -> str:
    existing, body = split_frontmatter(source_text)
    if existing:
        has_name = re.search(r"(?m)^name:\s*", existing) is not None
        has_description = re.search(r"(?m)^description:\s*", existing) is not None
        lines = []
        if not has_name:
            lines.append(f"name: {name}")
        if not has_description:
            title = first_heading(body, name)
            lines.append(
                "description: "
                + yaml_quote(f"AI Berkshire skill: {title}. Source: skills/{source_name}.")
            )
        lines.append(existing.rstrip())
        return "---\n" + "\n".join(lines) + "\n---\n\n"

    title = first_heading(source_text, name)
    description = f"AI Berkshire skill: {title}. Source: skills/{source_name}."
    return (
        "---\n"
        f"name: {name}\n"
        f"description: {yaml_quote(description)}\n"
        "---\n\n"
    )


def codex_body(name: str, source_name: str, source_text: str) -> str:
    _, body = split_frontmatter(source_text)
    note = (
        "## Codex adapter note\n\n"
        f"This skill is generated from `skills/{source_name}` so Claude Code "
        "and Codex users share one canonical workflow.\n\n"
        "- Treat `$ARGUMENTS` as the user's request in the current Codex thread.\n"
        "- When the source mentions Claude-only surfaces such as Task, Agent, "
        "WebSearch, Bash, Read, or Write, use the closest Codex capability "
        "available in this session: subagents when available, web search when "
        "needed, shell commands for local tools, and normal file edits for "
        "workspace files.\n"
        "- If the source uses Claude Code team orchestration (TeamCreate, "
        "TaskCreate, TaskUpdate, SendMessage, TeamDelete) and this client "
        "has no equivalent, run each role as an independent parallel "
        "subagent (or sequentially if subagents are unavailable), collect "
        "each role's full report directly, and skip team creation, "
        "messaging, shutdown and cleanup steps. Keep every role's research "
        "requirements unchanged.\n"
        "- Use shared project tools from `tools/` in this repository. Prefer "
        "running commands from the repository root with paths like "
        "`python3 tools/financial_rigor.py ...`; if the current thread starts "
        "outside the repo, locate the actual checkout path first instead of "
        "assuming a fixed home-directory path.\n"
        "- Before starting research, run the `date` command to confirm "
        "today's date; treat it as the baseline for \"latest\" data and state "
        "the data cutoff date in the report header. Never assume the current "
        "date from training data.\n"
        "- Preserve the research quality rules from `AGENTS.md`: cross-check "
        "financial data, use exact arithmetic tools for valuation/math, and "
        "clearly label uncertainty and source gaps.\n\n"
    )
    return note + body.rstrip() + "\n"


def render_skill(source: Path) -> str:
    source_text = source.read_text(encoding="utf-8")
    return metadata_for(source.stem, source.name, source_text) + codex_body(
        source.stem, source.name, source_text
    )


def main() -> None:
    sync_entries(
        sys.argv[1:],
        label="skills",
        source_dir=CLAUDE_SKILLS,
        target_dir=CODEX_SKILLS,
        target_for=lambda source: CODEX_SKILLS / source.stem / "SKILL.md",
        render_for=render_skill,
        root=ROOT,
    )


if __name__ == "__main__":
    main()
