#!/usr/bin/env python3
"""
TestCasePilot v1.0 - 零依赖本地服务
基于 Python 3 标准库（无需 pip install / Docker / 数据库）：
1. 静态前端托管（默认 127.0.0.1:8766，不与 AgentEval Lite 的 8765 冲突）
2. /api/health & /api/env：环境探测（自动兼容本地运行与 GitHub Pages 静态在线体验）
3. /api/chat-proxy：OpenAI 兼容大模型接口代理（彻底解决浏览器直连 API 的 CORS 跨域问题）
"""

from __future__ import annotations

import http.server
import json
import os
import socketserver
import ssl
import sys
import threading
import time
import urllib.error
import urllib.request
import webbrowser
from pathlib import Path

for _stream in (sys.stdout, sys.stderr):
    if hasattr(_stream, "reconfigure"):
        try:
            _stream.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass

BASE_DIR = Path(__file__).resolve().parent
DEFAULT_PORT = int(os.environ.get("TESTCASEPILOT_PORT", "8766"))
VERSION = "1.0.0"


class ThreadingHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


class TestCasePilotHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(BASE_DIR), **kwargs)

    def end_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        if self.path.startswith("/api/") or self.path.endswith(".json"):
            self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, format_str, *args):
        if args and isinstance(args[0], str) and (
            "/api/" in args[0] or (len(args) > 1 and str(args[1]).startswith(("4", "5")))
        ):
            sys.stdout.write(f"[TestCasePilot] {self.address_string()} - {format_str % args}\n")
            sys.stdout.flush()

    def _send_json(self, status_code: int, payload: dict | list):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json_body(self) -> dict:
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0:
            return {}
        return json.loads(self.rfile.read(length).decode("utf-8"))

    def do_OPTIONS(self):
        self.send_response(204)
        self.end_headers()

    def do_GET(self):
        if self.path == "/api/health":
            self._send_json(200, {"status": "ok", "service": "TestCasePilot", "version": VERSION, "time": int(time.time())})
            return

        if self.path == "/api/env":
            self._send_json(200, {"mode": "local_server", "proxy_enabled": True, "version": VERSION})
            return

        return super().do_GET()

    def do_POST(self):
        if self.path == "/api/chat-proxy":
            self._handle_chat_proxy()
            return
        self._send_json(404, {"error": "Unknown API endpoint"})

    def _handle_chat_proxy(self):
        try:
            body = self._read_json_body()
            base_url = str(body.get("base_url", "")).strip().rstrip("/")
            api_key = str(body.get("api_key", "")).strip()
            model = str(body.get("model", "")).strip()
            messages = body.get("messages", [])
            temperature = body.get("temperature", 0.3)
            max_tokens = body.get("max_tokens", 4096)
            timeout_sec = min(max(int(body.get("timeout_sec", 90)), 10), 240)

            if not base_url or not api_key or not model:
                self._send_json(400, {"error": "请完整填写 Base URL、API Key 与模型名称"})
                return

            endpoint = base_url if base_url.endswith("/chat/completions") else f"{base_url}/chat/completions"
            payload = {
                "model": model,
                "messages": messages,
                "temperature": temperature,
                "max_tokens": max_tokens,
            }

            req = urllib.request.Request(
                endpoint,
                data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
                method="POST",
                headers={
                    "Content-Type": "application/json",
                    "Authorization": f"Bearer {api_key}",
                    "User-Agent": f"TestCasePilot/{VERSION}",
                },
            )
            ctx = ssl.create_default_context()
            t0 = time.perf_counter()
            with urllib.request.urlopen(req, timeout=timeout_sec, context=ctx) as resp:
                resp_bytes = resp.read()
                elapsed_ms = int((time.perf_counter() - t0) * 1000)
                resp_json = json.loads(resp_bytes.decode("utf-8", errors="replace"))

            choices = resp_json.get("choices") or []
            content = ""
            if choices:
                msg = choices[0].get("message") or {}
                content = msg.get("content") or msg.get("reasoning_content") or ""

            self._send_json(
                200,
                {
                    "content": content,
                    "latency_ms": elapsed_ms,
                    "usage": resp_json.get("usage", {}),
                    "model": resp_json.get("model", model),
                },
            )
        except urllib.error.HTTPError as err:
            raw_err = err.read().decode("utf-8", errors="replace")[:800]
            self._send_json(err.code, {"error": f"上游 API 返回 HTTP {err.code}", "detail": raw_err})
        except urllib.error.URLError as err:
            self._send_json(502, {"error": f"无法连接目标 API 地址: {err.reason}"})
        except TimeoutError:
            self._send_json(504, {"error": "大模型生成超时，请检查接口状态或缩短 PRD 长度重试"})
        except Exception as exc:
            self._send_json(500, {"error": f"代理请求异常: {exc}"})


def find_available_port(preferred: int) -> int:
    for port in range(preferred, preferred + 20):
        try:
            with socketserver.TCPServer(("127.0.0.1", port), None):
                return port
        except OSError:
            continue
    return preferred


def main():
    no_browser = "--no-browser" in sys.argv
    port = DEFAULT_PORT
    for arg in sys.argv[1:]:
        if arg.startswith("--port="):
            port = int(arg.split("=", 1)[1])

    port = find_available_port(port)
    url = f"http://127.0.0.1:{port}"
    server = ThreadingHTTPServer(("127.0.0.1", port), TestCasePilotHandler)

    print("=" * 64)
    print(f"  TestCasePilot v{VERSION} | AI PRD-to-TestCase Generator & Reviewer")
    print("=" * 64)
    print(f"  Local URL   : {url}")
    print(f"  Project Dir : {BASE_DIR}")
    print("  Stop Server : Press Ctrl + C in this window")
    print("=" * 64)
    sys.stdout.flush()

    if not no_browser:
        threading.Timer(0.9, lambda: webbrowser.open(url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[TestCasePilot] Server stopped cleanly.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
