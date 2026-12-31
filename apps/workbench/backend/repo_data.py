"""Strictly read-only repository data & tool adapter for the workbench backend.

Reuses the refactored stdlib-only modules in tools/ and evals/ without mutating
any repository files or triggering Git operations.
"""
from __future__ import annotations

from collections import Counter, defaultdict
import csv
from datetime import datetime, timezone
from decimal import Decimal
import json
from pathlib import Path
import re
import sys
from threading import Lock
import time
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[3]
TOOLS_DIR = REPO_ROOT / "tools"
EVALS_DIR = REPO_ROOT / "evals"
for _p in (str(TOOLS_DIR), str(EVALS_DIR)):
    if _p not in sys.path:
        sys.path.insert(0, _p)

import _catalog as catalog  # noqa: E402
import ashare_data  # noqa: E402
import build_site  # noqa: E402
import financial_rigor  # noqa: E402
import forecast  # noqa: E402
import report_audit  # noqa: E402
import terminal_value  # noqa: E402
import twstock_data  # noqa: E402

LIBRARY_PREFIXES = ("reports/", "投资炼丹/", "筛选公司/")
ALLOWED_READ_PREFIXES = (*LIBRARY_PREFIXES, "assets/", "data/")
QUOTE_TTL_SECONDS = 60.0


def _iso_now() -> str:
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def safe_repo_path(rel_path: str) -> Path:
    """Resolve a repository-relative path within strictly allowlisted read roots."""
    norm = rel_path.replace("\\", "/").lstrip("/")
    if not norm or ".." in norm.split("/") or not norm.startswith(ALLOWED_READ_PREFIXES):
        raise ValueError("路径不在只读允许范围内")
    full = (REPO_ROOT / norm).resolve()
    try:
        full.relative_to(REPO_ROOT.resolve())
    except ValueError as exc:
        raise ValueError("非法路径越界") from exc
    if not full.is_file():
        raise FileNotFoundError(f"文件不存在：{norm}")
    return full


def _to_json_safe(val: Any) -> Any:
    if isinstance(val, Decimal):
        return str(val)
    if isinstance(val, float):
        if val != val or val in (float("inf"), float("-inf")):
            return None
        return val
    if isinstance(val, dict):
        return {k: _to_json_safe(v) for k, v in val.items()}
    if isinstance(val, (list, tuple)):
        return [_to_json_safe(v) for v in val]
    return val


class TTLCache:
    def __init__(self, ttl_s: float = QUOTE_TTL_SECONDS):
        self.ttl_s = ttl_s
        self._lock = Lock()
        self._store: dict[str, tuple[float, dict[str, Any]]] = {}

    def get(self, key: str) -> dict[str, Any] | None:
        with self._lock:
            hit = self._store.get(key)
            if not hit:
                return None
            ts, payload = hit
            if time.monotonic() - ts > self.ttl_s:
                del self._store[key]
                return None
            return {**payload, "cached": True}

    def set(self, key: str, payload: dict[str, Any]) -> dict[str, Any]:
        entry = {**payload, "cached": False}
        with self._lock:
            self._store[key] = (time.monotonic(), payload)
        return entry


class WorkbenchRepository:
    """In-memory cached read-only facade over reports, screeners, evals, and live quotes."""

    def __init__(self) -> None:
        self._lock = Lock()
        self._catalog_data: dict[str, Any] | None = None
        self._quote_cache = TTLCache(ttl_s=QUOTE_TTL_SECONDS)
        self._eval_cache: dict[str, Any] | None = None

    def _load_catalog(self) -> dict[str, Any]:
        with self._lock:
            if self._catalog_data is not None:
                return self._catalog_data
            raw = [it for it in build_site.collect() if it["path"].startswith(LIBRARY_PREFIXES)]
            kept = build_site.curate(list(raw))
            kept_paths = {it["path"] for it in kept}
            # Include index.json metadata for drafts toggle (keeping reports_index.py semantics)
            index_path = REPO_ROOT / "reports" / "index.json"
            idx_meta = json.loads(index_path.read_text(encoding="utf-8"))
            draft_items = []
            seen = set(kept_paths)
            for row in idx_meta.get("reports", []):
                if row["path"] in seen or row.get("type") != "底稿":
                    continue
                seen.add(row["path"])
                draft_items.append({
                    "id": build_site.page_id(row["path"]),
                    "title": row["title"],
                    "path": row["path"],
                    "bucket": row["bucket"],
                    "group": row["group"],
                    "series": row.get("series", ""),
                    "type": "底稿",
                    "date": row.get("date", ""),
                    "ticker": row.get("ticker", ""),
                    "is_draft": True,
                })
            # Also collect excluded raw items from build_site that are not already tracked as draft_items
            for it in raw:
                if it["path"] in seen:
                    continue
                if it["bucket"] == "筛选池" or it["path"].startswith("reports/"):
                    seen.add(it["path"])
                    draft_items.append({
                        "id": it["id"],
                        "title": it["title"],
                        "path": it["path"],
                        "bucket": it["bucket"],
                        "group": it["group"],
                        "series": it.get("series", ""),
                        "type": it.get("type", "底稿"),
                        "date": it.get("date", ""),
                        "ticker": "",
                        "is_draft": True,
                    })

            cfg = catalog.load_config()
            tickers = cfg.get("tickers", {})
            published_items = []
            work_by_path: dict[str, list[dict[str, str]]] = {}
            for it in kept:
                published_items.append({
                    "id": it["id"],
                    "title": it["title"],
                    "path": it["path"],
                    "bucket": it["bucket"],
                    "group": it["group"],
                    "series": it.get("series", ""),
                    "type": it.get("type", "研究"),
                    "date": it.get("date", ""),
                    "status": it.get("status", ""),
                    "ticker": tickers.get(it["group"], ""),
                    "is_draft": False,
                })
                if it.get("_work"):
                    work_by_path[it["path"]] = [
                        {"path": w["path"], "title": w["title"], "reason": w.get("_why", "底稿")}
                        for w in it["_work"]
                    ]

            all_by_path = {it["path"]: it for it in published_items + draft_items}
            self._catalog_data = {
                "loaded_at": _iso_now(),
                "index_counts": {
                    "indexed": idx_meta.get("count", 0),
                    "published_index": idx_meta.get("published", 0),
                    "drafts_index": idx_meta.get("drafts", 0),
                },
                "published": published_items,
                "drafts": sorted(draft_items, key=lambda x: (x["date"] or "", x["path"]), reverse=True),
                "by_path": all_by_path,
                "work_by_path": work_by_path,
                "config": cfg,
            }
            return self._catalog_data

    def refresh_catalog(self) -> dict[str, Any]:
        with self._lock:
            self._catalog_data = None
            self._eval_cache = None
        return self.overview()

    # ------------------------------------------------------------------
    # Overview & Library
    # ------------------------------------------------------------------

    def overview(self) -> dict[str, Any]:
        cat = self._load_catalog()
        pub = cat["published"]
        bucket_counts = Counter(it["bucket"] for it in pub)
        type_counts = Counter(it["type"] for it in pub)
        company_counts = Counter(it["group"] for it in pub if it["bucket"] in ("公司", "公众号发表"))
        month_counts: Counter[str] = Counter()
        for it in pub:
            if it["date"] and len(it["date"]) >= 7:
                month_counts[it["date"][:7]] += 1
        buffett_count = len(self._load_csv_rows("assets/buffett-screen-20261230/shortlist.csv"))
        ms_count = len(self._load_csv_rows("data/morningstar_fair_value_20260519.csv"))
        eval_ov = self.evals_overview()
        return {
            "loaded_at": cat["loaded_at"],
            "stats": {
                "published_count": len(pub),
                "draft_count": len(cat["drafts"]),
                "indexed_count": cat["index_counts"]["indexed"],
                "company_count": len(company_counts),
                "buffett_shortlist_count": buffett_count,
                "morningstar_count": ms_count,
                "audit_pass": f"{eval_ov['audit_regression']['passed']}/{eval_ov['audit_regression']['total']}",
                "latest_date": max((it["date"] for it in pub if it["date"]), default=""),
            },
            "buckets": [{"name": k, "count": v} for k, v in bucket_counts.most_common()],
            "types": [{"name": k, "count": v} for k, v in type_counts.most_common()],
            "months": [{"month": m, "count": month_counts[m]} for m in sorted(month_counts)[-12:]],
            "top_companies": [{"name": k, "count": v} for k, v in company_counts.most_common(14)],
            "recent_reports": [it for it in pub if it["bucket"] != "筛选池"][:12],
        }

    def list_reports(
        self,
        *,
        q: str = "",
        bucket: str = "",
        group: str = "",
        rtype: str = "",
        include_drafts: bool = False,
        body_search: bool = False,
        limit: int = 40,
        offset: int = 0,
    ) -> dict[str, Any]:
        cat = self._load_catalog()
        pool = list(cat["published"]) + (list(cat["drafts"]) if include_drafts else [])
        buckets = Counter(it["bucket"] for it in pool)
        types = Counter(it["type"] for it in pool)
        groups = Counter(it["group"] for it in pool if (not bucket or it["bucket"] == bucket))

        if bucket:
            pool = [it for it in pool if it["bucket"] == bucket]
        if group:
            pool = [it for it in pool if it["group"] == group]
        if rtype:
            pool = [it for it in pool if it["type"] == rtype]

        terms = [t.lower() for t in q.strip().split() if t.strip()]
        if terms:
            matched = []
            for it in pool:
                hay = f"{it['title']} {it['group']} {it['type']} {it['date']} {it['path']}".lower()
                if all(t in hay for t in terms):
                    matched.append(it)
                    continue
                if body_search and not it["is_draft"]:
                    try:
                        text = safe_repo_path(it["path"]).read_text(encoding="utf-8", errors="replace").lower()
                        if all(t in hay or t in text for t in terms):
                            matched.append({**it, "body_match": True})
                    except Exception:
                        continue
            pool = matched

        total = len(pool)
        limit = max(1, min(200, limit))
        offset = max(0, offset)
        return {
            "total": total,
            "offset": offset,
            "limit": limit,
            "items": pool[offset : offset + limit],
            "facets": {
                "buckets": [{"name": k, "count": v} for k, v in buckets.most_common()],
                "types": [{"name": k, "count": v} for k, v in types.most_common()],
                "groups": [{"name": k, "count": v} for k, v in groups.most_common(80)],
            },
        }

    def get_report(self, rel_path: str) -> dict[str, Any]:
        cat = self._load_catalog()
        full = safe_repo_path(rel_path)
        norm = rel_path.replace("\\", "/").lstrip("/")
        raw_text = full.read_text(encoding="utf-8", errors="replace")
        meta = cat["by_path"].get(norm)
        if not meta:
            fm, _ = catalog.parse_front_matter(raw_text.splitlines()[:40])
            meta = {
                "id": build_site.page_id(norm),
                "title": fm.get("title") or full.stem,
                "path": norm,
                "bucket": "其他",
                "group": full.parent.name,
                "type": fm.get("type", "底稿"),
                "date": fm.get("date", ""),
                "is_draft": True,
            }
        body = catalog.strip_front_matter(raw_text)
        m_h1 = build_site.H1.search(body)
        if m_h1 and m_h1.start() < 200 and m_h1.group(1).strip() == meta["title"]:
            body = (body[:m_h1.start()] + body[m_h1.end():]).lstrip()
        siblings = [
            it for it in cat["published"]
            if it["group"] == meta["group"] and it["path"] != norm
        ][:12]
        return {
            "meta": meta,
            "content": body,
            "char_count": len(body),
            "workpapers": cat["work_by_path"].get(norm, []),
            "related": siblings,
        }

    # ------------------------------------------------------------------
    # Valuation & audit tools
    # ------------------------------------------------------------------

    def calc_market_cap(self, price: float, shares: float, reported: float, currency: str = "") -> dict[str, Any]:
        res = financial_rigor.compute_market_cap(price, shares, reported)
        return _to_json_safe({**res, "currency": currency})

    def calc_cross_validate(self, field_name: str, values: dict[str, float], tolerance_pct: float = 2.0) -> dict[str, Any]:
        if not values:
            raise ValueError("至少需要一个来源数值")
        res = financial_rigor.compute_cross_validate(values, tolerance_pct=tolerance_pct)
        return _to_json_safe({"field": field_name, "tolerance_pct": tolerance_pct, **res})

    def calc_exact(self, expr: str) -> dict[str, Any]:
        val = financial_rigor.compute_exact_calc(expr)
        return {
            "expr": expr,
            "exact": str(val),
            "formatted": financial_rigor.fmt_number(val) if val.is_finite() else str(val),
        }

    def terminal_presets(self) -> dict[str, Any]:
        return {
            "base_r": terminal_value.BASE_R,
            "min_spread": terminal_value.MIN_SPREAD,
            "rf": terminal_value.RF,
            "currency_bands": terminal_value.CURRENCY_BANDS,
            "presets": {
                name: {
                    "roic": spec["roic"],
                    "g": list(spec["g"]),
                    "p": list(spec["p"]),
                    "irr10": list(spec["irr10"]),
                    "k": spec["k"],
                }
                for name, spec in terminal_value.PRESET.items()
            },
        }

    def calc_terminal(self, roic: float, g: float, r: float, company: str = "", currency: str = "HKD", g_shift: float = 0.0) -> dict[str, Any]:
        pe, retention, numerator, spread = terminal_value.exit_pe(roic, g, r)
        curve = []
        for step in range(5, 16):
            r_pt = step / 100.0
            pe_pt, _, _, sp_pt = terminal_value.exit_pe(roic, g, r_pt)
            curve.append({
                "r_pct": round(r_pt * 100, 1),
                "pe": round(pe_pt, 2) if pe_pt is not None and pe_pt < 200 else None,
                "spread_pct": round(sp_pt * 100, 2),
                "valid": pe_pt is not None,
                "narrow": 0 < sp_pt < terminal_value.MIN_SPREAD,
            })
        preset_eval = None
        if company and company in terminal_value.PRESET:
            spec = terminal_value.PRESET[company]
            rf = terminal_value.CURRENCY_BANDS.get(currency, {}).get("rf", terminal_value.RF["USD"])
            rows = terminal_value.evaluate(spec, r, g_shift=g_shift)
            mean_irr, sd_irr, ratio = terminal_value.summarize(rows, spec["p"], rf)
            preset_curve = []
            for step in range(60, 145, 5):
                rr = step / 1000.0
                r_rows = terminal_value.evaluate(spec, rr, g_shift=g_shift)
                m_i, s_i, rat_i = terminal_value.summarize(r_rows, spec["p"], rf)
                preset_curve.append({
                    "r_pct": round(rr * 100, 2),
                    "expected_irr": round(m_i, 2) if m_i is not None else None,
                    "risk_adj": round(rat_i, 3) if rat_i is not None else None,
                })
            preset_eval = {
                "company": company,
                "currency": currency,
                "rf_pct": round(rf * 100, 2),
                "rows": _to_json_safe(rows),
                "expected_irr": round(mean_irr, 2) if mean_irr is not None else None,
                "std_irr": round(sd_irr, 2) if sd_irr is not None else None,
                "risk_adj_ratio": round(ratio, 3) if ratio is not None else None,
                "curve": preset_curve,
            }
        return _to_json_safe({
            "roic": roic,
            "g": g,
            "r": r,
            "pe": round(pe, 2) if pe is not None else None,
            "retention": retention,
            "payout": numerator,
            "spread": spread,
            "narrow_spread": 0 < spread < terminal_value.MIN_SPREAD,
            "valid": pe is not None,
            "curve": curve,
            "preset_eval": preset_eval,
        })

    def calc_audit_verdict(self, results: list[dict[str, Any]]) -> dict[str, Any]:
        return _to_json_safe(report_audit.compute_verdict(results))

    def extract_audit_points_from_text(self, text: str, label: str = "skill-output", ratio: float = 0.15, seed: int | None = 42) -> dict[str, Any]:
        all_pts = report_audit.extract_data_points(text)
        sampled = report_audit.sample_points(all_pts, ratio=ratio, seed=seed) if all_pts else []
        return {
            "path": label,
            "total_points": len(all_pts),
            "sampled_count": len(sampled),
            "ratio": ratio,
            "items": [
                {
                    **p,
                    "fetched_value": None,
                    "fetched_source": "",
                    "fetched_value2": None,
                    "fetched_source2": "",
                }
                for p in sampled
            ],
        }

    def extract_audit_points(self, rel_path: str, ratio: float = 0.15, seed: int | None = 42) -> dict[str, Any]:
        full = safe_repo_path(rel_path)
        text = full.read_text(encoding="utf-8", errors="replace")
        return self.extract_audit_points_from_text(text, label=rel_path, ratio=ratio, seed=seed)

    # ------------------------------------------------------------------
    # Screeners & on-demand live market quotes
    # ------------------------------------------------------------------

    def _load_csv_rows(self, rel_path: str) -> list[dict[str, str]]:
        full = safe_repo_path(rel_path)
        with full.open(encoding="utf-8-sig", newline="") as fh:
            return list(csv.DictReader(fh))

    def buffett_screen(self, q: str = "", market: str = "", tier: str = "", limit: int = 100, offset: int = 0) -> dict[str, Any]:
        rows = self._load_csv_rows("assets/buffett-screen-20261230/shortlist.csv")
        markets = Counter(r.get("市场", "") for r in rows if r.get("市场"))
        tiers = Counter(r.get("最高通过层级", "") for r in rows if r.get("最高通过层级"))
        if market:
            rows = [r for r in rows if r.get("市场") == market]
        if tier:
            rows = [r for r in rows if r.get("最高通过层级") == tier]
        if q.strip():
            ql = q.strip().lower()
            rows = [r for r in rows if ql in " ".join(r.values()).lower()]
        total = len(rows)
        limit = max(1, min(500, limit))
        offset = max(0, offset)
        return {
            "source": "assets/buffett-screen-20261230/shortlist.csv",
            "total": total,
            "items": rows[offset : offset + limit],
            "facets": {
                "markets": [{"name": k, "count": v} for k, v in markets.most_common()],
                "tiers": [{"name": k, "count": v} for k, v in tiers.most_common()],
            },
        }

    def morningstar_screen(
        self,
        q: str = "",
        sector: str = "",
        moat: str = "",
        min_upside: float | None = None,
        limit: int = 100,
        offset: int = 0,
    ) -> dict[str, Any]:
        raw_rows = self._load_csv_rows("data/morningstar_fair_value_20260519.csv")
        sectors = Counter(r.get("sector", "") for r in raw_rows if r.get("sector"))
        moats = Counter(r.get("moat", "") or "未标" for r in raw_rows)
        parsed = []
        for r in raw_rows:
            def _f(k: str) -> float | None:
                try:
                    return float(r[k]) if r.get(k) not in (None, "") else None
                except ValueError:
                    return None
            parsed.append({
                "rank": int(r["rank"]) if r.get("rank", "").isdigit() else None,
                "ticker": r.get("ticker", ""),
                "name": r.get("name", ""),
                "close_price": _f("close_price"),
                "fair_value": _f("fair_value"),
                "upside_pct": _f("upside_pct"),
                "star_rating": int(r["star_rating"]) if r.get("star_rating", "").isdigit() else None,
                "moat": r.get("moat") or "未标",
                "uncertainty": r.get("uncertainty", ""),
                "sector": r.get("sector", ""),
                "industry": r.get("industry", ""),
            })
        if sector:
            parsed = [r for r in parsed if r["sector"] == sector]
        if moat:
            parsed = [r for r in parsed if r["moat"] == moat]
        if min_upside is not None:
            parsed = [r for r in parsed if r["upside_pct"] is not None and r["upside_pct"] >= min_upside]
        if q.strip():
            ql = q.strip().lower()
            parsed = [r for r in parsed if ql in f"{r['ticker']} {r['name']} {r['industry']}".lower()]
        scatter = [
            {"ticker": r["ticker"], "name": r["name"], "close_price": r["close_price"],
             "fair_value": r["fair_value"], "upside_pct": r["upside_pct"], "moat": r["moat"]}
            for r in parsed[:250]
            if r["close_price"] is not None and r["fair_value"] is not None
        ]
        total = len(parsed)
        limit = max(1, min(500, limit))
        offset = max(0, offset)
        return {
            "source": "data/morningstar_fair_value_20260519.csv",
            "total": total,
            "items": parsed[offset : offset + limit],
            "scatter": scatter,
            "facets": {
                "sectors": [{"name": k, "count": v} for k, v in sectors.most_common()],
                "moats": [{"name": k, "count": v} for k, v in moats.most_common()],
            },
        }

    def watchlist(self) -> dict[str, Any]:
        wl = json.loads(safe_repo_path("data/watchlist.json").read_text(encoding="utf-8"))
        fund = json.loads(safe_repo_path("data/fundamentals.json").read_text(encoding="utf-8"))
        return {"watchlist": wl, "fundamentals": fund}

    def quote_ashare(self, code: str) -> dict[str, Any]:
        clean = code.strip().upper()
        key = f"ashare:{clean}"
        cached = self._quote_cache.get(key)
        if cached:
            return cached
        qq_code = ashare_data._qq_code(clean)
        raw = ashare_data._curl(f"https://qt.gtimg.cn/q={qq_code}")
        data = ashare_data._parse_qq_quote(raw)
        if not data:
            raise FileNotFoundError(f"未找到 A 股标的：{code}")
        high_52w, low_52w = ashare_data._fetch_52w(clean)
        payload = {
            "market": "A股",
            "source": "腾讯行情 (qt.gtimg.cn)",
            "fetched_at": _iso_now(),
            "ttl_seconds": int(QUOTE_TTL_SECONDS),
            "quote": {
                **data,
                "high_52w": high_52w,
                "low_52w": low_52w,
                "market_cap_check": ashare_data._market_cap_check(data),
            },
        }
        return self._quote_cache.set(key, payload)

    def quote_twstock(self, stock_id: str) -> dict[str, Any]:
        clean = stock_id.strip()
        key = f"tw:{clean}"
        cached = self._quote_cache.get(key)
        if cached:
            return cached
        name, board = twstock_data._stock_name(clean)
        prices = twstock_data._get("TaiwanStockPrice", data_id=clean, start_date=twstock_data._days_ago(14))
        if not prices:
            raise FileNotFoundError(f"未找到台股标的：{stock_id}")
        latest = prices[-1]
        prev = prices[-2]["close"] if len(prices) >= 2 else None
        pers = twstock_data._get("TaiwanStockPER", data_id=clean, start_date=twstock_data._days_ago(14))
        per = pers[-1] if pers else {}
        shares = None
        try:
            shares = twstock_data._latest_shares(clean)
        except Exception:
            shares = None
        cap = (latest["close"] * shares) if shares else None
        payload = {
            "market": "台股",
            "source": "FinMind (api.finmindtrade.com)",
            "fetched_at": _iso_now(),
            "ttl_seconds": int(QUOTE_TTL_SECONDS),
            "quote": {
                "code": clean,
                "name": name,
                "board": board,
                "date": latest["date"],
                "price": latest["close"],
                "prev_close": prev,
                "change_pct": round((latest["close"] - prev) / prev * 100, 2) if prev else None,
                "open": latest["open"],
                "high": latest["max"],
                "low": latest["min"],
                "volume": latest["Trading_Volume"],
                "turnover": latest["Trading_money"],
                "pe": per.get("PER"),
                "pb": per.get("PBR"),
                "dividend_yield": per.get("dividend_yield"),
                "shares_issued": shares,
                "market_cap_twd": cap,
            },
        }
        return self._quote_cache.set(key, payload)

    # ------------------------------------------------------------------
    # Evaluations & 10-year forecast replay
    # ------------------------------------------------------------------

    def _parse_leaderboard(self) -> dict[str, list[dict[str, str]]]:
        lb_path = EVALS_DIR / "LEADERBOARD.md"
        if not lb_path.is_file():
            return {"main": [], "ablation": []}
        text = lb_path.read_text(encoding="utf-8", errors="replace")
        sections: dict[str, list[dict[str, str]]] = {"main": [], "ablation": []}
        cur_key: str | None = None
        headers: list[str] = []
        for line in text.splitlines():
            if line.startswith("## 主榜"):
                cur_key = "main"
                headers = []
            elif line.startswith("## 专项消融"):
                cur_key = "ablation"
                headers = []
            elif cur_key and line.startswith("|"):
                cells = [c.strip() for c in line.strip().strip("|").split("|")]
                if not headers:
                    headers = cells
                elif all(re.fullmatch(r":?-+:?", c) for c in cells):
                    continue
                elif len(cells) == len(headers):
                    row = {headers[i]: re.sub(r"\*\*", "", cells[i]) for i in range(len(headers))}
                    sections[cur_key].append(row)
        return sections

    def _run_audit_regression(self) -> dict[str, Any]:
        cases_out = []
        passed = 0
        for split in ("dev", "validation"):
            path = EVALS_DIR / f"audit-{split}.json"
            raw = json.loads(path.read_text(encoding="utf-8"))
            cases = raw["cases"] if isinstance(raw, dict) else raw
            for c in cases:
                rows = c.get("rows", c.get("results", []))
                expected = c.get("expected", c.get("expected_verdict"))
                res = report_audit.compute_verdict(rows)
                ok = res["verdict"] == expected
                passed += int(ok)
                cases_out.append({
                    "id": c["id"],
                    "split": split,
                    "expected": expected,
                    "actual": res["verdict"],
                    "passed": ok,
                })
        return {"passed": passed, "total": len(cases_out), "cases": cases_out}

    def evals_overview(self) -> dict[str, Any]:
        with self._lock:
            if self._eval_cache is not None:
                return self._eval_cache
        offline_dir = EVALS_DIR / "runs" / "offline"
        summary = json.loads((offline_dir / "summary.json").read_text(encoding="utf-8")) if (offline_dir / "summary.json").is_file() else None
        verification = json.loads((offline_dir / "verification.json").read_text(encoding="utf-8")) if (offline_dir / "verification.json").is_file() else None

        panel50 = (
            json.loads((offline_dir / "forecast-panel50.json").read_text(encoding="utf-8"))
            if (offline_dir / "forecast-panel50.json").is_file()
            else forecast.panel_replay("panel50")
        )
        multi = (
            json.loads((offline_dir / "forecast-multi.json").read_text(encoding="utf-8"))
            if (offline_dir / "forecast-multi.json").is_file()
            else forecast.panel_replay("multi")
        )
        pilot = (
            json.loads((offline_dir / "forecast.json").read_text(encoding="utf-8"))
            if (offline_dir / "forecast.json").is_file()
            else forecast.pilot()
        )

        def _compact_panel(p: dict[str, Any]) -> dict[str, Any]:
            groups = []
            for name, g in p.get("groups", {}).items():
                groups.append({
                    "split": name,
                    "firms": g["firms"],
                    "n": g["n"],
                    "baseline_sae": round(g["baseline"]["scaled_abs_error"], 3),
                    "candidate_sae": round(g["candidate"]["scaled_abs_error"], 3),
                    "factor_two_rate": round(g["candidate"]["factor_two_rate"] * 100, 1),
                    "sign_error_rate": round(g["candidate"]["sign_error_rate"] * 100, 1),
                    "coverage": round(g["candidate"]["coverage"] * 100, 1),
                    "flip_n": g["transitions"]["profit_to_loss"]["n"],
                    "flip_pred": g["transitions"]["profit_to_loss"]["candidate"]["predicted_losses"],
                })
            return {"groups": groups, "decision": p.get("decision"), "reasons": p.get("reasons", [])}

        payload = {
            "leaderboard": self._parse_leaderboard(),
            "offline_summary": summary,
            "verification": verification,
            "audit_regression": self._run_audit_regression(),
            "forecast": {
                "pilot_groups": pilot.get("groups", {}),
                "panel50": _compact_panel(panel50),
                "multi": _compact_panel(multi),
            },
        }
        with self._lock:
            self._eval_cache = payload
        return payload
