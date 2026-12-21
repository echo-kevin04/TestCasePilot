import json
import subprocess
import sys
import time
import unittest
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


class TestTestCasePilot(unittest.TestCase):
    def test_demo_presets_integrity(self):
        data = json.loads((ROOT / "data" / "demo_presets.json").read_text(encoding="utf-8"))
        presets = data.get("presets", {})
        self.assertGreaterEqual(len(presets), 3)
        required_dims = {
            "等价类划分", "边界值分析", "状态迁移",
            "权限越权校验", "异常流/弱网兜底", "安全输入校验",
        }
        for pid, preset in presets.items():
            self.assertTrue(len(preset.get("prd_text", "")) > 200, pid)
            self.assertGreaterEqual(len(preset.get("prd_risks", [])), 3, pid)
            cases = preset.get("cases", [])
            self.assertGreaterEqual(len(cases), 12, pid)
            dims = {c["dimension"] for c in cases}
            self.assertEqual(dims, required_dims, f"{pid} should cover all 6 methodologies")
            for c in cases:
                for field in ("id", "module", "title", "dimension", "priority", "precondition", "steps", "expected"):
                    self.assertIn(field, c, f"{pid}:{c.get('id')}")

    def test_local_http_server(self):
        proc = subprocess.Popen(
            [sys.executable, str(ROOT / "server.py"), "--port=8798", "--no-browser"],
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
        )
        try:
            time.sleep(1.2)
            base = "http://127.0.0.1:8798"
            for path in ("/", "/api/health", "/api/env", "/assets/styles.css", "/assets/xlsx_writer.js", "/assets/app.js", "/data/demo_presets.json"):
                with urllib.request.urlopen(f"{base}{path}", timeout=5) as resp:
                    self.assertEqual(resp.status, 200, path)
                    self.assertGreater(len(resp.read()), 0, path)

            req = urllib.request.Request(
                f"{base}/api/chat-proxy",
                data=json.dumps({"base_url": "", "api_key": "", "model": ""}).encode("utf-8"),
                method="POST",
                headers={"Content-Type": "application/json"},
            )
            with self.assertRaises(urllib.error.HTTPError) as ctx:
                urllib.request.urlopen(req, timeout=5)
            self.assertEqual(ctx.exception.code, 400)
            ctx.exception.close()
        finally:
            proc.terminate()
            proc.wait(timeout=5)
            if proc.stdout:
                proc.stdout.close()
            if proc.stderr:
                proc.stderr.close()


if __name__ == "__main__":
    unittest.main(verbosity=2)
