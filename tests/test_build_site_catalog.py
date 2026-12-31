"""Stdlib-only regression tests for the shared catalog seam and build_site curation."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

TOOLS_DIR = Path(__file__).resolve().parents[1] / "tools"
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

import _catalog as catalog
import build_site as bs


class TestBuildSiteCatalog(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.repo = Path(self.tmp.name)
        (self.repo / "reports/_index").mkdir(parents=True)
        (self.repo / "reports/茅台").mkdir(parents=True)
        (self.repo / "docs").mkdir(parents=True)
        self.cfg = {
            "aliases": {"Alibaba": "阿里巴巴"},
            "title_aliases": {"贵州茅台": "茅台"},
            "companies": ["茅台", "阿里巴巴"],
            "themes": [],
            "masters": [],
            "screens": [],
            "other": [],
            "drafts": {"dirs": ["evidence"], "dir_suffixes": ["审计"], "file_patterns": ["底稿"]},
        }
        (self.repo / "reports/_index/config.json").write_text(
            json.dumps(self.cfg, ensure_ascii=False), encoding="utf-8"
        )
        self.write("reports/茅台/茅台-research-20261201.md", "# 茅台深度研究\n\n" + "正文" * 500)
        self.write("reports/茅台/茅台-底稿-20261201.md", "# 茅台核验底稿\n\n" + "底稿" * 500)
        self.write("reports/index.json", json.dumps({
            "reports": [{
                "title": "茅台深度研究",
                "path": "reports/茅台/茅台-research-20261201.md",
                "bucket": "公司",
                "group": "茅台",
                "type": "研究",
                "date": "2026-12-01",
            }]
        }, ensure_ascii=False))
        self.write("docs/综述.md", "# 贵州茅台：估值观察\n\n" + "综述" * 500)
        self.git("init", "-q")
        self.git("add", "reports/茅台/茅台-research-20261201.md", "reports/index.json", "docs/综述.md")
        self.git("-c", "user.name=T", "-c", "user.email=t@example.invalid", "commit", "-qm", "init")
        self.write("reports/茅台/仅占位.md", "# 占位\n\n" + "占位" * 500)
        self.git("add", "-N", "reports/茅台/仅占位.md")

    def write(self, rel, text):
        path = self.repo / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")

    def git(self, *args):
        env = dict(os.environ, GIT_AUTHOR_DATE="2026-12-01T12:00:00+08:00",
                   GIT_COMMITTER_DATE="2026-12-01T12:00:00+08:00")
        return subprocess.run(["git", *args], cwd=self.repo, env=env,
                              capture_output=True, text=True, check=True)

    def test_tracked_paths_exclude_intent_to_add(self):
        paths = catalog.git_tracked_paths("reports/", root=str(self.repo))
        self.assertIn("reports/茅台/茅台-research-20261201.md", paths)
        self.assertNotIn("reports/茅台/仅占位.md", paths)

    def test_collect_and_curate_work_without_markdown_or_pypinyin(self):
        orig_root = bs.ROOT
        try:
            bs.ROOT = str(self.repo)
            items = bs.collect()
            kept = bs.curate(items)
        finally:
            bs.ROOT = orig_root
        paths = {i["path"] for i in kept}
        self.assertIn("reports/茅台/茅台-research-20261201.md", paths)
        self.assertIn("docs/综述.md", paths)
        self.assertNotIn("reports/茅台/仅占位.md", paths)

    def test_config_title_aliases_and_front_matter(self):
        meta, idx = catalog.parse_front_matter(["---", "wechat_status: 待发布", "source_report: a.md", "---", "# T"])
        self.assertEqual(meta, {"wechat_status": "待发布", "source_report": "a.md"})
        self.assertEqual(idx, 4)
        self.assertEqual(catalog.resolve_alias("Alibaba", self.cfg), "阿里巴巴")
        self.assertEqual(bs.exclude_reason({"path": "reports/x/x.md", "title": "系列说明", "type": "底稿", "bucket": "专题", "_size": 2000}), "")
        self.assertEqual(bs.exclude_reason({"path": "reports/x/x.md", "title": "核验", "type": "底稿", "bucket": "公司", "_size": 2000}), "审计核验底稿")
