"""Unit tests for shared Codex sync helpers."""
from pathlib import Path
import sys
import tempfile
import unittest

SCRIPTS_DIR = Path(__file__).resolve().parents[1] / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import _codex_sync_common as common


class TestCodexSyncCommon(unittest.TestCase):
    def test_frontmatter_heading_and_yaml_quote(self):
        fm, body = common.split_frontmatter("---\nname: demo\n---\n\n# Demo Title\nBody\n")
        self.assertEqual(fm, "name: demo")
        self.assertEqual(common.first_heading(body, "fallback"), "Demo Title")
        self.assertEqual(common.yaml_quote('a "b" \\c'), '"a \\"b\\" \\\\c"')
        fm_none, raw = common.split_frontmatter("# Plain\n")
        self.assertIsNone(fm_none)
        self.assertEqual(common.first_heading(raw, "fallback"), "Plain")

    def test_sync_entries_generates_and_checks(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            src = root / "skills"
            dst = root / "out"
            src.mkdir()
            (src / "sample.md").write_text("# Sample\n", encoding="utf-8")
            n = common.sync_entries(
                [],
                label="skills",
                source_dir=src,
                target_dir=dst,
                target_for=lambda p: dst / p.stem / "SKILL.md",
                render_for=lambda p: p.read_text(encoding="utf-8") + "ok\n",
                root=root,
            )
            self.assertEqual(n, 1)
            self.assertEqual(
                common.sync_entries(
                    ["--check"],
                    label="skills",
                    source_dir=src,
                    target_dir=dst,
                    target_for=lambda p: dst / p.stem / "SKILL.md",
                    render_for=lambda p: p.read_text(encoding="utf-8") + "ok\n",
                    root=root,
                ),
                1,
            )
            (dst / "sample" / "SKILL.md").write_text("stale", encoding="utf-8")
            with self.assertRaises(SystemExit):
                common.sync_entries(
                    ["--check"],
                    label="skills",
                    source_dir=src,
                    target_dir=dst,
                    target_for=lambda p: dst / p.stem / "SKILL.md",
                    render_for=lambda p: p.read_text(encoding="utf-8") + "ok\n",
                    root=root,
                )
