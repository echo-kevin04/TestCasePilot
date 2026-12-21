<div align="center">

# TestCasePilot

**Zero-Dependency AI PRD-to-TestCase Generator & QA Review Workbench**  
*Paste any PRD → Shift-Left PRD Risk Audit → Dynamic 6-Methodology Black-Box Prompt Engine → Review & Export Real `.xlsx` (Standard / ZenTao / MeterSphere) + Markdown Checklists*

[![Live Demo](https://img.shields.io/badge/🚀%20Live%20Demo-Try%20Online%20Now-4F46E5?style=for-the-badge)](https://echo-kevin04.github.io/TestCasePilot/)

[![CI Tests](https://github.com/echo-kevin04/TestCasePilot/actions/workflows/ci.yml/badge.svg)](https://github.com/echo-kevin04/TestCasePilot/actions/workflows/ci.yml)
[![Python 3.9+](https://img.shields.io/badge/Python-3.9%2B-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-Zero%20pip%20install-10B981)](#quick-start)
[![Export Formats](https://img.shields.io/badge/Export-Excel%20%7C%20ZenTao%20%7C%20MeterSphere%20%7C%20XMind-4F46E5)](#key-features)
[![License: MIT](https://img.shields.io/badge/License-MIT-F59E0B.svg)](LICENSE)

[简体中文](README.md) · [English](README_EN.md)

</div>

---

## Why TestCasePilot?

Writing thorough black-box test cases from PRDs manually takes hours and routinely misses boundary values, IDOR/privilege escalation checks, weak-network idempotency, and injection security cases.

**TestCasePilot** turns structured QA methodology into a live, editable Prompt Engine with **zero `pip install`**, **zero Docker**, and **zero external CDN dependencies**—including a pure client-side OOXML `.xlsx` generator that works completely offline!

![TestCasePilot Dashboard](docs/screenshots/dashboard_preview.png)

## Key Features

- **Dynamic Structured Prompt Engine Drawer**: Toggle 6 black-box testing methodologies (`Equivalence Partitioning`, `Boundary Value Analysis`, `State Transition`, `Authorization / Privilege Escalation`, `Weak-Network / Fault Tolerance`, `Security & Injection`) and watch the CO-STAR + JSON Schema system prompt compile live.
- **Shift-Left PRD Risk Audit**: Automatically surfaces ambiguous requirements, missing edge-case rules, and concurrency gaps *before* development begins.
- **Dual Mode**:
  - **Offline Demo Mode (No API Key)**: 3 built-in enterprise PRDs (OA Procurement Approval Flow, AI RAG Agent Q&A, Mobile Device Inspection & Real-Time Video Roll-Call) with 45 structured test cases and streaming playback.
  - **Real OpenAI-Compatible API Mode**: Supports DeepSeek, SiliconFlow, Google Gemini, Qwen, OpenAI, or any OpenAI-compatible API via a built-in local CORS proxy (`/api/chat-proxy`).
- **Interactive QA Review & Zero-Dependency `.xlsx` Export**: Filter by priority/dimension/review status, approve/flag cases inline, edit or add cases, and export **Standard Multi-Sheet `.xlsx`**, **ZenTao `.xlsx`**, **MeterSphere `.xlsx`**, **Markdown Acceptance Checklists**, and **XMind Outlines**.

## Quick Start

```bash
git clone https://github.com/echo-kevin04/TestCasePilot.git
cd TestCasePilot
python server.py
```
On Windows, simply double-click **`start.bat`**.

## Sister Project

- **[AgentEval Lite](https://github.com/echo-kevin04/AgentEval-Lite)**: Zero-dependency automated evaluation workbench for AI Agents & LLMs.

## License

MIT License — see [LICENSE](LICENSE).
