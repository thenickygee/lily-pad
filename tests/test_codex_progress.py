import importlib.util
import unittest
from pathlib import Path

MODULE_PATH = Path(__file__).parents[1] / "hooks" / "codex_progress.py"
SPEC = importlib.util.spec_from_file_location("codex_progress", MODULE_PATH)
assert SPEC and SPEC.loader
codex_progress = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(codex_progress)


class CodexProgressTests(unittest.TestCase):
    def test_ignores_checkboxes_in_fenced_code(self):
        plan = "- [x] One\n- [ ] Two\n```\n- [ ] Example\n```"
        self.assertEqual(codex_progress.parse_phases(plan), [True, False])

    def test_formats_frogs_and_lotuses(self):
        self.assertEqual(
            codex_progress.progress_text([True, False, True]), "🐸 🪷 🐸 2/3"
        )


if __name__ == "__main__":
    unittest.main()
