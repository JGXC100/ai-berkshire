"""Shared zero-dependency stdlib helpers for tools/ and evals/."""
from __future__ import annotations

import re
import shutil
import subprocess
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


def curl_bin() -> str:
    """Resolve curl via PATH across macOS/Linux/Windows; raise readable ConnectionError if missing."""
    exe = shutil.which("curl")
    if not exe:
        raise ConnectionError(
            "未找到 curl 可执行文件，请确认已安装且在 PATH 中"
            "（Windows 10+ 自带 C:\\Windows\\System32\\curl.exe）"
        )
    return exe


def curl_run(
    url: str,
    *,
    timeout: int | None = 15,
    connect_timeout: int | None = None,
    max_time: int | None = None,
    noproxy: bool = False,
    follow_redirects: bool = False,
    user_agent: str | None = "Mozilla/5.0",
    referer: str | None = None,
    output_path: str | None = None,
    check: bool = False,
    runner=None,
) -> subprocess.CompletedProcess:
    """Shared curl transport seam with PATH discovery, timeouts, and injectable runner adapter."""
    cmd = [curl_bin(), "-sL" if follow_redirects else "-s"]
    if noproxy:
        cmd.extend(["--noproxy", "*"])
    if connect_timeout is not None:
        cmd.extend(["--connect-timeout", str(connect_timeout)])
    if max_time is not None:
        cmd.extend(["--max-time", str(max_time)])
    if user_agent:
        cmd.extend(["-A", user_agent])
    if referer:
        cmd.extend(["-e", referer])
    if output_path:
        cmd.extend(["-o", str(output_path)])
    cmd.append(url)
    run_fn = runner or subprocess.run
    kwargs = {"capture_output": True, "check": check}
    if timeout is not None:
        kwargs["timeout"] = timeout
    return run_fn(cmd, **kwargs)


def curl_text(
    url: str,
    *,
    timeout: int | None = 15,
    connect_timeout: int | None = None,
    max_time: int | None = None,
    noproxy: bool = False,
    follow_redirects: bool = False,
    user_agent: str | None = "Mozilla/5.0",
    encodings: tuple[str, ...] = ("utf-8",),
    errors: str = "strict",
    require_nonempty: bool = False,
    check: bool = False,
    runner=None,
) -> str:
    """Fetch URL body as decoded text via curl_run, trying encodings in order."""
    res = curl_run(
        url,
        timeout=timeout,
        connect_timeout=connect_timeout,
        max_time=max_time,
        noproxy=noproxy,
        follow_redirects=follow_redirects,
        user_agent=user_agent,
        check=check,
        runner=runner,
    )
    if res.returncode != 0 or (require_nonempty and not res.stdout.strip()):
        raise ConnectionError(f"请求失败: {url}")
    raw = res.stdout if isinstance(res.stdout, bytes) else res.stdout.encode("utf-8")
    for idx, enc in enumerate(encodings):
        try:
            return raw.decode(enc, errors=errors if idx == len(encodings) - 1 else "strict")
        except UnicodeDecodeError:
            if idx == len(encodings) - 1:
                raise
    raise AssertionError("unreachable")
