"""AI provider settings, skill discovery, and async skill runner for the workbench.

Stores all mutable state strictly inside gitignored `local/`:
- `local/workbench_config.json` (mode 0600): API endpoint / model settings
- `local/workbench_runs/{run_id}.json`: run records, per-role outputs, and L1 checks
"""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import sys
from threading import Event, Lock, Thread
import time
from typing import Any
import urllib.error
import urllib.request
import uuid

REPO_ROOT = Path(__file__).resolve().parents[3]
SKILLS_DIR = REPO_ROOT / "skills"
SCRIPTS_DIR = REPO_ROOT / "scripts"
EVALS_DIR = REPO_ROOT / "evals"
TOOLS_DIR = REPO_ROOT / "tools"
LOCAL_DIR = REPO_ROOT / "local"
CONFIG_PATH = LOCAL_DIR / "workbench_config.json"
RUNS_DIR = LOCAL_DIR / "workbench_runs"

for _p in (str(SCRIPTS_DIR), str(EVALS_DIR), str(TOOLS_DIR)):
    if _p not in sys.path:
        sys.path.insert(0, _p)

import _codex_sync_common as sync_common  # noqa: E402
import adapters  # noqa: E402
import checks_l1  # noqa: E402

SKILL_CATEGORIES: dict[str, tuple[str, str, str]] = {
    # skill_id: (category, short_label, profile)
    "investment-team": ("公司研究", "四角色投研团队", "deep-research"),
    "investment-research": ("公司研究", "深度投资研究", "deep-research"),
    "investment-research-lite": ("公司研究", "轻量速判研究", "deep-research"),
    "deep-company-series": ("公司研究", "公司深度系列", "deep-research"),
    "private-company-research": ("公司研究", "未上市公司研究", "deep-research"),
    "management-deep-dive": ("公司研究", "管理层深挖", "deep-research"),
    "investment-checklist": ("公司研究", "投资检查清单", "checklist"),
    "earnings-review": ("财报与跟踪", "财报精读", "earnings"),
    "earnings-team": ("财报与跟踪", "四视角财报团队", "earnings"),
    "thesis-tracker": ("财报与跟踪", "投资论文跟踪", "deep-research"),
    "thesis-drift": ("财报与跟踪", "论文漂移检测", "deep-research"),
    "news-pulse": ("财报与跟踪", "新闻脉搏追踪", "deep-research"),
    "industry-research": ("行业与筛股", "行业全景研究", "deep-research"),
    "industry-funnel": ("行业与筛股", "行业漏斗筛选", "deep-research"),
    "bottleneck-hunter": ("行业与筛股", "产业链瓶颈猎手", "deep-research"),
    "quality-screen": ("行业与筛股", "高质量筛股", "checklist"),
    "era-alpha": ("行业与筛股", "时代阿尔法", "deep-research"),
    "financial-data": ("行业与筛股", "取数与交叉核验", "deep-research"),
    "dyp-ask": ("大师与组合", "段永平问答", "deep-research"),
    "income-investment": ("大师与组合", "股息与收益投资", "deep-research"),
    "portfolio-review": ("大师与组合", "持仓组合审视", "deep-research"),
    "wechat-article": ("写作与评测", "公众号文章改写", "wechat"),
    "eval-bench": ("写作与评测", "评测基准说明", "deep-research"),
}

TEAM_ROLES: dict[str, list[tuple[str, str, str]]] = {
    "investment-team": [
        ("business-analyst", "段永平视角 · 商业模式与护城河", "聚焦生意本质、护城河、商业模式可预测性与不做什么清单。"),
        ("financial-analyst", "巴菲特视角 · 财务报表与估值", "聚焦自由现金流、ROE/ROIC、资产负债表安全边际与三情景估值。"),
        ("industry-analyst", "芒格视角 · 行业竞争与反方论证", "聚焦行业结构、竞争格局、反向思考（什么会毁掉这门生意）。"),
        ("risk-analyst", "李录视角 · 风险与管理层评估", "聚焦资本配置历史、治理结构、长期文化、政策与尾端风险。"),
    ],
    "earnings-team": [
        ("duan-lens", "段永平视角 · 生意变化", "这份财报是否强化或削弱了核心护城河与长期赚钱能力？"),
        ("buffett-lens", "巴菲特视角 · 现金流与盈利质量", "收入/利润/现金流是否匹配，资本开支、回购分红与利润率如何变化？"),
        ("munger-lens", "芒格视角 · 预期差与反证", "有哪些反常信号、口径变动、隐藏风险或需要证伪的市场叙事？"),
        ("lilu-lens", "李录视角 · 长期周期与管理层", "管理层言行是否一致，竞争与行业周期处于哪一阶段？"),
    ],
}

CORE_PRINCIPLES = (
    "【核心投研纪律（来自 AGENTS.md）】\n"
    "1. 严格区分「事实」与「观点/推测」，禁止主观武断表述（禁用“我认为”“我觉得”“显然”）。\n"
    "2. 不预设立场，先摆数据再推逻辑最后得结论；每个核心判断必须附带反面论据（“但另一方面...”）。\n"
    "3. 无法核实的数据必须诚实标注「数据不足」或「不确定」，严禁凭记忆编造最新股价/财报数字。\n"
    "4. 保留原生披露币种，不混用币种；估计值必须明确标注“估计”。\n"
    "5. 仅供学习研究，不构成投资建议。全程使用中文，直接犀利不说废话。"
)


def _now_iso() -> str:
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def _mask_secret(secret: str) -> str:
    s = (secret or "").strip()
    if not s:
        return ""
    if len(s) <= 8:
        return "••••"
    return f"{s[:3]}••••{s[-4:]}"


def _atomic_write_json(path: Path, payload: dict[str, Any], mode: int | None = None) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if mode is not None:
        os.chmod(tmp, mode)
    tmp.replace(path)


def _safe_run_id(run_id: str) -> str:
    if not re.fullmatch(r"[0-9a-zA-Z_-]{6,64}", run_id):
        raise ValueError("非法的 run_id")
    return run_id


def _load_raw_config() -> dict[str, Any]:
    if CONFIG_PATH.is_file():
        try:
            data = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                return data
        except Exception:
            pass
    return {}


def resolve_ai_config() -> dict[str, Any]:
    """Effective AI config merging local/workbench_config.json over env vars."""
    saved = _load_raw_config()
    backend = (saved.get("backend") or "mock").strip()
    if backend not in adapters.BACKENDS:
        backend = "mock"
    base_url = (saved.get("base_url") or "").strip()
    api_key = (saved.get("api_key") or "").strip()
    model = (saved.get("model") or "").strip()
    timeout = int(saved.get("timeout") or 180)
    timeout = max(15, min(900, timeout))

    if backend == "openai":
        if not api_key:
            api_key = (os.environ.get("OPENAI_API_KEY") or os.environ.get("OPENROUTER_API_KEY") or "").strip()
        if not base_url:
            if os.environ.get("OPENAI_BASE_URL"):
                base_url = os.environ["OPENAI_BASE_URL"].strip()
            elif os.environ.get("OPENROUTER_API_KEY") and not os.environ.get("OPENAI_API_KEY"):
                base_url = "https://openrouter.ai/api/v1"
            else:
                base_url = "https://api.openai.com/v1"
        if not model:
            model = (os.environ.get("EVAL_JUDGE_MODEL") or "gpt-4o-mini").strip()
    elif backend == "anthropic":
        if not api_key:
            api_key = (os.environ.get("ANTHROPIC_API_KEY") or "").strip()
        if not base_url:
            base_url = (os.environ.get("ANTHROPIC_BASE_URL") or "https://api.anthropic.com").strip()
        if not model:
            model = (os.environ.get("EVAL_JUDGE_MODEL") or "claude-sonnet-4-5").strip()

    return {
        "backend": backend,
        "base_url": base_url,
        "api_key": api_key,
        "model": model,
        "timeout": timeout,
        "key_source": "local" if (saved.get("api_key") or "").strip() else ("env" if api_key else "none"),
    }


def public_ai_config() -> dict[str, Any]:
    """Masked config safe to expose to the frontend, plus detected CLI availability."""
    cfg = resolve_ai_config()
    available: dict[str, bool] = {}
    for name in ("mock", "openai", "anthropic", "agy", "claude", "claude-mm", "claude-unified", "codex"):
        if name == "mock":
            available[name] = True
        elif name in ("openai", "anthropic"):
            available[name] = bool(cfg["api_key"]) if cfg["backend"] == name else bool(
                (os.environ.get("OPENAI_API_KEY") or os.environ.get("OPENROUTER_API_KEY"))
                if name == "openai"
                else os.environ.get("ANTHROPIC_API_KEY")
            )
        else:
            try:
                adapters.preflight_backend(name)
                available[name] = True
            except ValueError:
                available[name] = False
    return {
        "backend": cfg["backend"],
        "base_url": cfg["base_url"],
        "model": cfg["model"],
        "timeout": cfg["timeout"],
        "has_api_key": bool(cfg["api_key"]),
        "api_key_masked": _mask_secret(cfg["api_key"]),
        "key_source": cfg["key_source"],
        "available_backends": available,
        "config_path": "local/workbench_config.json",
    }


def save_ai_config(payload: dict[str, Any]) -> dict[str, Any]:
    saved = _load_raw_config()
    backend = str(payload.get("backend") or saved.get("backend") or "mock").strip()
    if backend not in adapters.BACKENDS:
        raise ValueError(f"不支持的 backend：{backend}")
    base_url = str(payload.get("base_url") if payload.get("base_url") is not None else saved.get("base_url", "")).strip()
    if base_url and not re.match(r"^https?://", base_url, re.I):
        raise ValueError("Base URL 必须以 http:// 或 https:// 开头")
    model = str(payload.get("model") if payload.get("model") is not None else saved.get("model", "")).strip()
    timeout = int(payload.get("timeout") if payload.get("timeout") is not None else saved.get("timeout", 180))
    if not 15 <= timeout <= 900:
        raise ValueError("timeout 须在 15–900 秒之间")

    new_key = payload.get("api_key")
    clear_key = bool(payload.get("clear_api_key"))
    api_key = "" if clear_key else (
        str(new_key).strip() if (new_key is not None and str(new_key).strip()) else str(saved.get("api_key") or "").strip()
    )

    _atomic_write_json(
        CONFIG_PATH,
        {
            "backend": backend,
            "base_url": base_url,
            "api_key": api_key,
            "model": model,
            "timeout": timeout,
            "updated_at": _now_iso(),
        },
        mode=0o600,
    )
    return public_ai_config()


def _call_model_explicit(
    prompt: str,
    *,
    system_prompt: str,
    cfg: dict[str, Any],
    skill_label: str = "",
) -> dict[str, Any]:
    """Thread-safe model invocation using explicit config (never mutates os.environ)."""
    backend = cfg["backend"]
    timeout = int(cfg["timeout"])
    t0 = time.monotonic()

    if backend == "mock":
        time.sleep(0.25)
        today = datetime.now().strftime("%Y-%m-%d")
        excerpt = prompt.strip()[:260].replace("\n", " ")
        text = (
            f"# [Mock 演示输出] {skill_label or 'AI 投研分析'}\n\n"
            f"> **提示**：当前处于 **Mock 演示模式**，以下内容为离线示例，不包含真实投资分析。请在右上角「AI 接口设置」配置真实 OpenAI 兼容或 Anthropic 接口。\n\n"
            f"**数据截止日**：{today}（Mock 演示）  \n"
            f"**数据来源**：用户输入上下文（离线演示桩）\n\n"
            f"## 1. 核心结论与输入摘要\n\n"
            f"本次任务已成功跑通 `skills/*.md` 提示词组装、异步后台任务、实时状态轮询与 `checks_l1` 确定性检查链路。\n\n"
            f"## 2. 事实与反方论据（示例）\n\n"
            f"- **正面要点**：数据充足性待真实模型接入一手财报后核验。\n"
            f"- **但另一方面**：当前未连接外部行情与财报数据源，所有估值数字均标为「数据不足」。\n\n"
            f"## 3. 请求摘录\n\n"
            f"`{excerpt}`\n"
        )
        return {"text": text, "duration_s": round(time.monotonic() - t0, 2), "usage": {"mock": True}}

    if backend == "openai":
        api_key = cfg.get("api_key") or ""
        if not api_key:
            raise adapters.AdapterError("未配置 OpenAI 兼容 API Key，请先在「AI 接口设置」中填写")
        base_url = (cfg.get("base_url") or "https://api.openai.com/v1").rstrip("/")
        model = cfg.get("model") or "gpt-4o-mini"
        payload = {
            "model": model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": prompt},
            ],
            "temperature": 0.2,
        }
        req = urllib.request.Request(
            f"{base_url}/chat/completions",
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json", "Authorization": f"Bearer {api_key}"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                body = json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode("utf-8", errors="replace")[:400]
            raise adapters.AdapterError(f"OpenAI 兼容接口 HTTP {exc.code}：{detail}") from exc
        except (TimeoutError, urllib.error.URLError) as exc:
            raise adapters.AdapterError(f"接口请求失败：{exc}") from exc
        content = body["choices"][0]["message"]["content"]
        return {"text": str(content), "duration_s": round(time.monotonic() - t0, 2), "usage": body.get("usage") or {}}

    if backend == "anthropic":
        api_key = cfg.get("api_key") or ""
        if not api_key:
            raise adapters.AdapterError("未配置 Anthropic API Key，请先在「AI 接口设置」中填写")
        base_url = (cfg.get("base_url") or "https://api.anthropic.com").rstrip("/")
        model = cfg.get("model") or "claude-sonnet-4-5"
        payload = {
            "model": model,
            "max_tokens": 4096,
            "temperature": 0.2,
            "system": system_prompt,
            "messages": [{"role": "user", "content": prompt}],
        }
        req = urllib.request.Request(
            f"{base_url}/v1/messages",
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "Content-Type": "application/json",
                "x-api-key": api_key,
                "anthropic-version": "2023-06-01",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                body = json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode("utf-8", errors="replace")[:400]
            raise adapters.AdapterError(f"Anthropic 接口 HTTP {exc.code}：{detail}") from exc
        except (TimeoutError, urllib.error.URLError) as exc:
            raise adapters.AdapterError(f"接口请求失败：{exc}") from exc
        blocks = [b.get("text", "") for b in body.get("content", []) if isinstance(b, dict) and b.get("type") == "text"]
        return {"text": "\n".join(blocks), "duration_s": round(time.monotonic() - t0, 2), "usage": body.get("usage") or {}}

    return adapters.call_llm(
        prompt=prompt,
        system_prompt=system_prompt,
        backend=backend,
        model=cfg.get("model") or None,
        timeout=timeout,
        allow_tools=False,
    )


def test_ai_connection() -> dict[str, Any]:
    cfg = resolve_ai_config()
    if cfg["backend"] in ("agy", "claude", "claude-mm", "claude-unified", "codex"):
        adapters.preflight_backend(cfg["backend"])
    res = _call_model_explicit(
        "请只回复：OK",
        system_prompt="连接测试。只输出两个字母 OK。",
        cfg=cfg,
        skill_label="连接测试",
    )
    return {
        "ok": True,
        "backend": cfg["backend"],
        "model": cfg["model"] or "default",
        "duration_s": res["duration_s"],
        "reply_preview": res["text"].strip()[:120],
    }


def list_skills() -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    for path in sorted(SKILLS_DIR.glob("*.md")):
        sid = path.stem
        text = path.read_text(encoding="utf-8", errors="replace")
        _, body = sync_common.split_frontmatter(text)
        heading = sync_common.first_heading(body, sid)
        category, label, profile = SKILL_CATEGORIES.get(sid, ("其他", heading, "deep-research"))
        is_team = sid in TEAM_ROLES
        items.append({
            "id": sid,
            "label": label,
            "title": heading,
            "category": category,
            "profile": profile,
            "is_team": is_team,
            "roles": [{"id": r[0], "name": r[1]} for r in TEAM_ROLES.get(sid, [])],
            "uses_arguments": "$ARGUMENTS" in text,
            "char_count": len(body),
            "source_path": f"skills/{path.name}",
        })
    order = {"公司研究": 0, "财报与跟踪": 1, "行业与筛股": 2, "大师与组合": 3, "写作与评测": 4, "其他": 5}
    items.sort(key=lambda x: (order.get(x["category"], 9), not x["is_team"], x["id"]))
    return items


def get_skill(skill_id: str) -> dict[str, Any]:
    if not re.fullmatch(r"[a-z0-9-]+", skill_id):
        raise ValueError("非法的 skill_id")
    path = SKILLS_DIR / f"{skill_id}.md"
    if not path.is_file():
        raise FileNotFoundError(f"Skill 不存在：{skill_id}")
    raw = path.read_text(encoding="utf-8", errors="replace")
    _, body = sync_common.split_frontmatter(raw)
    heading = sync_common.first_heading(body, skill_id)
    category, label, profile = SKILL_CATEGORIES.get(skill_id, ("其他", heading, "deep-research"))
    return {
        "id": skill_id,
        "label": label,
        "title": heading,
        "category": category,
        "profile": profile,
        "is_team": skill_id in TEAM_ROLES,
        "roles": [{"id": r[0], "name": r[1], "focus": r[2]} for r in TEAM_ROLES.get(skill_id, [])],
        "source_path": f"skills/{path.name}",
        "content": body,
    }


def _build_skill_prompt(
    skill_body: str,
    arguments: str,
    *,
    extra_context: str = "",
    quote_context: str = "",
) -> str:
    today = datetime.now().strftime("%Y-%m-%d")
    body = skill_body.replace("$ARGUMENTS", arguments.strip())
    parts = [
        f"## 运行上下文\n- 当前日期（基准日）：{today}\n- 分析对象 / 输入参数：{arguments.strip()}",
    ]
    if quote_context:
        parts.append(f"## 实时行情参考快照（来自仓库工具，可作为当前价格与估值基准）\n{quote_context}")
    if extra_context.strip():
        parts.append(f"## 用户附加参考材料\n{extra_context.strip()}")
    parts.append("## Skill 工作流指令\n" + body)
    return "\n\n".join(parts)


class SkillRunManager:
    """In-process async background runner persisting history to local/workbench_runs/."""

    def __init__(self) -> None:
        self._lock = Lock()
        self._cancels: dict[str, Event] = {}

    def _run_path(self, run_id: str) -> Path:
        return RUNS_DIR / f"{_safe_run_id(run_id)}.json"

    def _save(self, record: dict[str, Any]) -> None:
        _atomic_write_json(self._run_path(record["id"]), record)

    def list_runs(self, limit: int = 30) -> list[dict[str, Any]]:
        if not RUNS_DIR.is_dir():
            return []
        files = sorted(RUNS_DIR.glob("*.json"), key=lambda p: p.stat().st_mtime, reverse=True)[: max(1, min(100, limit))]
        out = []
        for f in files:
            try:
                rec = json.loads(f.read_text(encoding="utf-8"))
                out.append({
                    "id": rec["id"],
                    "skill_id": rec["skill_id"],
                    "skill_label": rec.get("skill_label", rec["skill_id"]),
                    "arguments": rec["arguments"],
                    "status": rec["status"],
                    "backend": rec.get("backend"),
                    "model": rec.get("model"),
                    "is_team": rec.get("is_team", False),
                    "created_at": rec.get("created_at"),
                    "duration_s": rec.get("duration_s"),
                    "l1_status": (rec.get("l1_summary") or {}).get("verdict_hint"),
                })
            except Exception:
                continue
        return out

    def get_run(self, run_id: str) -> dict[str, Any]:
        path = self._run_path(run_id)
        if not path.is_file():
            raise FileNotFoundError(f"运行记录不存在：{run_id}")
        return json.loads(path.read_text(encoding="utf-8"))

    def cancel_run(self, run_id: str) -> dict[str, Any]:
        safe_id = _safe_run_id(run_id)
        with self._lock:
            ev = self._cancels.get(safe_id)
            if ev:
                ev.set()
        rec = self.get_run(safe_id)
        if rec["status"] in ("queued", "running"):
            rec["status"] = "cancelled"
            rec["finished_at"] = _now_iso()
            self._save(rec)
        return rec

    def start_run(
        self,
        *,
        skill_id: str,
        arguments: str,
        extra_context: str = "",
        quote_context: str = "",
    ) -> dict[str, Any]:
        if not arguments.strip():
            raise ValueError("请输入分析对象（如公司名、代码或行业主题）")
        skill = get_skill(skill_id)
        cfg = resolve_ai_config()
        if cfg["backend"] in ("openai", "anthropic") and not cfg["api_key"]:
            raise ValueError("当前选择的 AI 接口尚未配置 API Key，请先点击「AI 接口设置」完成配置（或切换为 Mock 演示模式）")
        if cfg["backend"] in ("agy", "claude", "claude-mm", "claude-unified", "codex"):
            adapters.preflight_backend(cfg["backend"])

        run_id = f"{datetime.now().strftime('%Y%m%d-%H%M%S')}-{uuid.uuid4().hex[:6]}"
        role_states = [
            {"id": r["id"], "name": r["name"], "status": "pending", "duration_s": None, "output": "", "error": ""}
            for r in skill["roles"]
        ]
        record: dict[str, Any] = {
            "id": run_id,
            "skill_id": skill["id"],
            "skill_label": skill["label"],
            "skill_title": skill["title"],
            "profile": skill["profile"],
            "arguments": arguments.strip(),
            "extra_context_len": len(extra_context),
            "has_quote_context": bool(quote_context),
            "backend": cfg["backend"],
            "model": cfg["model"] or "default",
            "is_team": skill["is_team"],
            "status": "running",
            "stage": "准备提示词与上下文",
            "roles": role_states,
            "output": "",
            "error": "",
            "usage": {},
            "l1_summary": None,
            "created_at": _now_iso(),
            "finished_at": None,
            "duration_s": None,
        }
        cancel_ev = Event()
        with self._lock:
            self._cancels[run_id] = cancel_ev
        self._save(record)

        worker = Thread(
            target=self._execute,
            args=(record, skill, cfg, extra_context, quote_context, cancel_ev),
            daemon=True,
        )
        worker.start()
        return record

    def _summarize_l1(self, text: str, profile: str) -> dict[str, Any]:
        l1 = checks_l1.run_l1_checks(text=text, profile=profile, min_chars=300)
        fails = [
            {"id": rid, "status": info.get("status"), "reason": (info.get("findings") or [{}])[0].get("reason", "")}
            for rid, info in l1["checks"].items()
            if info.get("status") == "FAIL"
        ]
        p0_like = [f for f in fails if f["id"] in ("R-S01", "R-S02", "R-S03", "R-D01")]
        verdict = "REJECT" if p0_like else ("REVISE" if fails else "PASS")
        return {
            "verdict_hint": verdict,
            "fail_count": len(fails),
            "fails": fails,
            "signals": l1.get("signals", {}),
            "char_count": len(text),
        }

    def _execute(
        self,
        record: dict[str, Any],
        skill: dict[str, Any],
        cfg: dict[str, Any],
        extra_context: str,
        quote_context: str,
        cancel_ev: Event,
    ) -> None:
        t0 = time.monotonic()
        try:
            prompt = _build_skill_prompt(
                skill["content"], record["arguments"], extra_context=extra_context, quote_context=quote_context
            )
            if not skill["is_team"]:
                record["stage"] = f"正在调用 {cfg['backend']} ({cfg['model'] or 'default'})..."
                self._save(record)
                res = _call_model_explicit(prompt, system_prompt=CORE_PRINCIPLES, cfg=cfg, skill_label=skill["label"])
                if cancel_ev.is_set():
                    return
                final_text = res["text"]
                record["usage"] = res.get("usage") or {}
            else:
                record["stage"] = "并行执行 4 个大师视角分析..."
                self._save(record)
                roles = skill["roles"]
                lock = Lock()

                def _run_role(idx: int, role: dict[str, str]) -> tuple[int, str]:
                    if cancel_ev.is_set():
                        raise RuntimeError("任务已取消")
                    with lock:
                        record["roles"][idx]["status"] = "running"
                        self._save(record)
                    role_prompt = (
                        f"你正在担任投研团队中的「{role['name']}」。\n"
                        f"职责重点：{role['focus']}\n\n"
                        f"请针对以下任务完成你负责视角的独立完整分析（输出中文 Markdown，包含正反论据与不确定项）：\n\n"
                        f"{prompt}"
                    )
                    res = _call_model_explicit(
                        role_prompt,
                        system_prompt=CORE_PRINCIPLES,
                        cfg=cfg,
                        skill_label=f"{skill['label']} · {role['name']}",
                    )
                    with lock:
                        record["roles"][idx]["status"] = "done"
                        record["roles"][idx]["duration_s"] = res["duration_s"]
                        record["roles"][idx]["output"] = res["text"]
                        self._save(record)
                    return idx, res["text"]

                collected: dict[int, str] = {}
                with ThreadPoolExecutor(max_workers=4) as pool:
                    futs = {pool.submit(_run_role, i, r): i for i, r in enumerate(roles)}
                    for fut in as_completed(futs):
                        idx = futs[fut]
                        try:
                            i, txt = fut.result()
                            collected[i] = txt
                        except Exception as exc:
                            with lock:
                                record["roles"][idx]["status"] = "error"
                                record["roles"][idx]["error"] = str(exc)
                                self._save(record)
                            raise

                if cancel_ev.is_set():
                    return
                record["stage"] = "4 个视角完成，正在由 Team Lead 综合汇总..."
                self._save(record)
                role_digest = "\n\n---\n\n".join(
                    f"## 视角 {i + 1}：{roles[i]['name']}\n\n{collected[i]}"
                    for i in range(len(roles))
                )
                lead_prompt = (
                    f"你是投研团队 Team Lead。请综合以下 4 个大师视角的独立报告，围绕「{record['arguments']}」输出最终综合研报（中文 Markdown）。\n"
                    "要求：保留共识与核心分歧，列出正面论据与反面风险，明确不确定项与下一步验证清单。\n\n"
                    f"{role_digest}"
                )
                lead_res = _call_model_explicit(
                    lead_prompt, system_prompt=CORE_PRINCIPLES, cfg=cfg, skill_label=f"{skill['label']} · Team Lead 汇总"
                )
                final_text = lead_res["text"]
                record["usage"] = lead_res.get("usage") or {}

            if cancel_ev.is_set():
                return
            record["output"] = final_text
            record["l1_summary"] = self._summarize_l1(final_text, skill["profile"])
            record["status"] = "done"
            record["stage"] = "已完成"
        except Exception as exc:
            if not cancel_ev.is_set():
                record["status"] = "error"
                record["stage"] = "执行失败"
                record["error"] = str(exc)
        finally:
            record["duration_s"] = round(time.monotonic() - t0, 2)
            record["finished_at"] = _now_iso()
            self._save(record)
            with self._lock:
                self._cancels.pop(record["id"], None)
