"""Shared Git-backed report catalog, front-matter, alias, and draft rules (stdlib-only)."""
from __future__ import annotations

import json
import os
import re
import subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REPORTS = os.path.join(ROOT, "reports")
CONFIG = os.path.join(REPORTS, "_index", "config.json")

DATE_IN_NAME = re.compile(r"(20[2-3]\d)(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])")
DATE_IN_BODY = re.compile(r"(20[2-3]\d)[-/年](\d{1,2})[-/月](\d{1,2})")
H1 = re.compile(r"^#\s+(.+?)\s*$")
FRONT_RE = re.compile(r"\A---\s*\n.*?\n---\s*\n", re.S)


def load_config(config_path: str | None = None) -> dict:
    with open(config_path or CONFIG, encoding="utf-8") as fh:
        return json.load(fh)


def git_tracked_paths(prefix: str = "reports/", root: str = ROOT) -> set[str]:
    """Return staged/tracked paths under prefix, excluding intent-to-add ('git add -N')."""
    try:
        raw = subprocess.check_output(
            ["git", "ls-files", "--cached", "-z", "--", prefix],
            cwd=root, stderr=subprocess.DEVNULL,
        )
        intent = subprocess.check_output(
            ["git", "diff", "--name-only", "--diff-filter=A", "-z", "--", prefix],
            cwd=root, stderr=subprocess.DEVNULL,
        )
    except (OSError, subprocess.CalledProcessError) as exc:
        raise RuntimeError("无法读取 Git 暂存区，已停止生成，避免发布未提交的本地文件") from exc
    paths = {os.fsdecode(p) for p in raw.split(b"\0") if p}
    return paths - {os.fsdecode(p) for p in intent.split(b"\0") if p}


def git_dates(root: str = ROOT) -> tuple[dict[str, str], dict[str, int]]:
    """Single git log traversal returning (latest commit YYYY-MM-DD, first-added unix ts)."""
    out: dict[str, str] = {}
    first_ts: dict[str, int] = {}
    try:
        raw = subprocess.check_output(
            ["git", "-c", "core.quotePath=false", "log",
             "--pretty=format:__D__%ad|%ct", "--date=short", "--name-only"],
            cwd=root, stderr=subprocess.DEVNULL,
        ).decode("utf-8", "replace")
    except Exception:
        return out, first_ts
    cur_d: str | None = None
    cur_ts = 0
    for line in raw.splitlines():
        if line.startswith("__D__"):
            parts = line[5:].strip().split("|", 1)
            cur_d = parts[0]
            cur_ts = int(parts[1]) if len(parts) > 1 and parts[1].isdigit() else 0
        elif line.strip() and cur_d:
            if line not in out:
                out[line] = cur_d
            first_ts[line] = cur_ts
    return out, first_ts


def parse_front_matter(lines: list[str]) -> tuple[dict[str, str], int]:
    """Minimal YAML front-matter parser: key: value lines between leading --- markers."""
    if not lines or lines[0].strip() != "---":
        return {}, 0
    meta: dict[str, str] = {}
    for i, line in enumerate(lines[1:], start=1):
        if line.strip() == "---":
            return meta, i + 1
        if ":" in line:
            k, v = line.split(":", 1)
            meta[k.strip().lower()] = v.strip().strip("\"'")
    return {}, 0


def strip_front_matter(text: str) -> str:
    return FRONT_RE.sub("", text)


def display_name(name: str) -> str:
    return re.sub(r"-20[2-3]\d[01]\d[0-3]\d$", "", name) or name


def resolve_alias(name: str, cfg: dict) -> str:
    return (cfg.get("aliases") or {}).get(name, name)


def is_draft(rel_under_reports: str, cfg: dict) -> bool:
    """Classify intermediate workpapers/evidence/audit drafts from config.json."""
    rules = cfg.get("drafts") or {}
    parts = rel_under_reports.split("/")
    stem = re.sub(r"\.md$", "", parts[-1])
    if "公众号" in stem:
        return False
    dirs = [d.lower() for d in parts[:-1]]
    draft_dirs = {d.lower() for d in rules.get("dirs", [])}
    if any(d in draft_dirs for d in dirs):
        return True
    for d in parts[:-1]:
        base = display_name(d)
        if any(base.endswith(suf) for suf in rules.get("dir_suffixes", [])):
            return True
    stem = display_name(stem).lower()
    return any(re.search(pat, stem) for pat in rules.get("file_patterns", []))


def bucket_of(top: str, cfg: dict) -> tuple[str, str]:
    top = resolve_alias(top, cfg)
    if top in cfg["screens"]:
        return "筛选池", top
    if top in cfg["themes"]:
        return "专题", top
    if top in cfg["masters"]:
        return "大师研究", top
    if top in cfg["other"]:
        return "其他", top
    return "公司", top
