import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
PY_CLI = REPO_ROOT / "python" / "veo3_validate.py"
PRESETS_DIR = REPO_ROOT / "presets"
SAMPLE_PRESET = PRESETS_DIR / "saas-product-demo" / "01-analytics-dashboard-reveal.json"


def run_py_cli(args: list[str]) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, str(PY_CLI), *args],
        cwd=str(REPO_ROOT),
        capture_output=True,
        text=True,
        check=False,
    )


def load_sample() -> dict:
    with SAMPLE_PRESET.open("r", encoding="utf-8") as fh:
        return json.load(fh)


class TestPythonValidator(unittest.TestCase):
    def _run_with_temp_json(self, content: dict | str, extra_args: list[str] | None = None) -> subprocess.CompletedProcess[str]:
        extra = extra_args or []
        with tempfile.TemporaryDirectory(prefix="veo3-py-test-") as tmpdir:
            target = Path(tmpdir) / "fixture.json"
            raw = content if isinstance(content, str) else json.dumps(content, indent=2)
            target.write_text(raw, encoding="utf-8")
            return run_py_cli([*extra, str(target)])

    def test_all_25_presets_pass_strict(self) -> None:
        res = run_py_cli(["--strict", "--json", "presets"])
        self.assertEqual(res.returncode, 0, msg=f"stderr={res.stderr}\nstdout={res.stdout}")
        report = json.loads(res.stdout)
        self.assertTrue(report["valid"])
        self.assertTrue(report["strict"])
        self.assertEqual(report["summary"]["total"], 25)
        self.assertEqual(report["summary"]["passed"], 25)
        self.assertEqual(report["summary"]["failed"], 0)

    def test_list_command_returns_25_presets(self) -> None:
        res = run_py_cli(["--list", "--json", "presets"])
        self.assertEqual(res.returncode, 0, msg=res.stderr)
        payload = json.loads(res.stdout)
        self.assertEqual(payload["count"], 25)

    def test_negative_missing_required_field(self) -> None:
        data = load_sample()
        del data["subject"]
        res = self._run_with_temp_json(data, ["--json"])
        self.assertEqual(res.returncode, 1)
        report = json.loads(res.stdout)
        paths = [e["path"] for e in report["results"][0]["errors"]]
        self.assertIn("$.subject", paths)

    def test_negative_invalid_aspect_ratio(self) -> None:
        data = load_sample()
        data["aspect_ratio"] = "1:1"
        res = self._run_with_temp_json(data, ["--json"])
        self.assertEqual(res.returncode, 1)
        report = json.loads(res.stdout)
        paths = [e["path"] for e in report["results"][0]["errors"]]
        self.assertIn("$.aspect_ratio", paths)

    def test_negative_invalid_duration_and_bool_guard(self) -> None:
        data = load_sample()
        data["duration_seconds"] = 12
        res = self._run_with_temp_json(data, ["--json"])
        self.assertEqual(res.returncode, 1)
        report = json.loads(res.stdout)
        paths = [e["path"] for e in report["results"][0]["errors"]]
        self.assertIn("$.duration_seconds", paths)

        data_bool = load_sample()
        data_bool["duration_seconds"] = True
        res_bool = self._run_with_temp_json(data_bool, ["--json"])
        self.assertEqual(res_bool.returncode, 1)
        report_bool = json.loads(res_bool.stdout)
        paths_bool = [e["path"] for e in report_bool["results"][0]["errors"]]
        self.assertIn("$.duration_seconds", paths_bool)

    def test_negative_invalid_json_syntax(self) -> None:
        res = self._run_with_temp_json('{"version": "1.0", bad}', ["--json"])
        self.assertEqual(res.returncode, 1)
        report = json.loads(res.stdout)
        self.assertFalse(report["valid"])
        self.assertIn("Invalid JSON syntax", report["results"][0]["errors"][0]["message"])

    def test_negative_unknown_field_blocked_by_strict(self) -> None:
        data = load_sample()
        data["extra_meta"] = "ok-without-strict"
        data["audio"]["unexpected_track"] = "blocked-in-strict"

        loose = self._run_with_temp_json(data, ["--json"])
        self.assertEqual(loose.returncode, 0, msg=loose.stdout)

        strict = self._run_with_temp_json(data, ["--strict", "--json"])
        self.assertEqual(strict.returncode, 1)
        report = json.loads(strict.stdout)
        paths = [e["path"] for e in report["results"][0]["errors"]]
        self.assertIn("$.extra_meta", paths)
        self.assertIn("$.audio.unexpected_track", paths)

    def test_negative_empty_array_and_short_fields(self) -> None:
        data = load_sample()
        data["negative_constraints"] = []
        data["title"] = "No"
        data["action"] = "walk"
        res = self._run_with_temp_json(data, ["--json"])
        self.assertEqual(res.returncode, 1)
        report = json.loads(res.stdout)
        paths = [e["path"] for e in report["results"][0]["errors"]]
        self.assertIn("$.negative_constraints", paths)
        self.assertIn("$.title", paths)
        self.assertIn("$.action", paths)

    def test_negative_lens_range_and_duplicate_items(self) -> None:
        data = load_sample()
        data["camera"]["lens_mm"] = 250
        data["negative_constraints"] = ["watermarks", "watermarks"]
        res = self._run_with_temp_json(data, ["--json"])
        self.assertEqual(res.returncode, 1)
        report = json.loads(res.stdout)
        paths = [e["path"] for e in report["results"][0]["errors"]]
        self.assertIn("$.camera.lens_mm", paths)
        self.assertIn("$.negative_constraints[1]", paths)

    def test_negative_missing_target_path(self) -> None:
        res = run_py_cli(["path-that-does-not-exist.json"])
        self.assertEqual(res.returncode, 1)


if __name__ == "__main__":
    unittest.main()
