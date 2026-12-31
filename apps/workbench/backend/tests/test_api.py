"""Unit tests for the local AI Berkshire workbench backend (no network required)."""
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

WORKBENCH_ROOT = Path(__file__).resolve().parents[2]
if str(WORKBENCH_ROOT) not in sys.path:
    sys.path.insert(0, str(WORKBENCH_ROOT))

from backend.main import (  # noqa: E402
    AuditVerdictRequest,
    CrossValidateRequest,
    ExactCalcRequest,
    MarketCapRequest,
    TerminalCalcRequest,
    audit_verdict,
    buffett_screen,
    cross_validate,
    evals_overview,
    exact_calc,
    get_report,
    health,
    list_reports,
    market_cap,
    morningstar_screen,
    overview,
    terminal_calc,
    terminal_presets,
)
from backend.repo_data import TTLCache, safe_repo_path  # noqa: E402
from fastapi import HTTPException  # noqa: E402


class TestWorkbenchBackend(unittest.TestCase):
    def test_health_and_read_only(self):
        self.assertEqual(health(), {"status": "ok", "read_only": True})

    def test_path_traversal_blocked(self):
        for bad in ("../README.md", "/etc/passwd", "tools/report_audit.py", "reports/../../AGENTS.md"):
            with self.assertRaises(ValueError):
                safe_repo_path(bad)
        with self.assertRaises(HTTPException) as ctx:
            get_report("../README.md")
        self.assertEqual(ctx.exception.status_code, 400)

    def test_overview_and_library_filters(self):
        ov = overview()
        self.assertGreater(ov["stats"]["published_count"], 1000)
        self.assertTrue(ov["buckets"])
        pub = list_reports(limit=5, offset=0, include_drafts=False)
        with_drafts = list_reports(limit=5, offset=0, include_drafts=True)
        self.assertGreater(with_drafts["total"], pub["total"])
        first_path = pub["items"][0]["path"]
        detail = get_report(first_path)
        self.assertEqual(detail["meta"]["path"], first_path)
        self.assertGreater(detail["char_count"], 0)

    def test_valuation_and_audit_tools(self):
        mc = market_cap(MarketCapRequest(price=10, shares=100, reported=1005, currency="HKD"))
        self.assertEqual(mc["status"], "ok")
        cv = cross_validate(CrossValidateRequest(field="rev", values={"a": 100, "b": 102, "c": 130}, tolerance_pct=2))
        self.assertFalse(cv["all_consistent"])
        calc = exact_calc(ExactCalcRequest(expr="0.1 + 0.2"))
        self.assertEqual(calc["exact"], "0.3")
        presets = terminal_presets()
        self.assertIn("腾讯", presets["presets"])
        term = terminal_calc(TerminalCalcRequest(roic=0.20, g=0.03, r=0.10, company="腾讯", currency="HKD"))
        self.assertIsNotNone(term["pe"])
        self.assertTrue(term["preset_eval"])
        vrd = audit_verdict(AuditVerdictRequest(results=[{
            "id": 1, "label": "Revenue", "reported_value": 100,
            "fetched_value": 100.5, "fetched_source": "fixture",
        }]))
        self.assertEqual(vrd["verdict"], "PASS")

    def test_screeners_and_evals(self):
        bf = buffett_screen(limit=10)
        self.assertGreater(bf["total"], 400)
        ms = morningstar_screen(limit=10)
        self.assertGreater(ms["total"], 800)
        self.assertTrue(ms["scatter"])
        ev = evals_overview()
        self.assertEqual(ev["audit_regression"]["passed"], 26)
        self.assertEqual(ev["audit_regression"]["total"], 26)
        self.assertTrue(ev["leaderboard"]["main"])
        self.assertTrue(ev["forecast"]["panel50"]["groups"])

    def test_ttl_cache_returns_cached_flag(self):
        cache = TTLCache(ttl_s=60)
        self.assertIsNone(cache.get("x"))
        first = cache.set("x", {"price": 1})
        self.assertFalse(first["cached"])
        second = cache.get("x")
        self.assertTrue(second["cached"])
        with patch("backend.repo_data.time.monotonic", return_value=1e12):
            self.assertIsNone(cache.get("x"))


if __name__ == "__main__":
    unittest.main()
