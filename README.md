<div align="center">

# TestCasePilot

**零依赖、开箱即用的大模型 PRD 智能测试用例生成与评审助手**  
*粘贴任意 PRD 文档 → 测试左移扫描需求漏洞 → 6 大黑盒测试方法论结构化 Prompt 引擎一键出题 → 评审后直出标准 Excel / 禅道 / MeterSphere `.xlsx` 与 Markdown 验收清单*

[![Live Demo](https://img.shields.io/badge/🚀%20Live%20Demo-在线免安装体验-4F46E5?style=for-the-badge)](https://echo-kevin04.github.io/TestCasePilot/)

[![CI Tests](https://github.com/echo-kevin04/TestCasePilot/actions/workflows/ci.yml/badge.svg)](https://github.com/echo-kevin04/TestCasePilot/actions/workflows/ci.yml)
[![Python 3.9+](https://img.shields.io/badge/Python-3.9%2B-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-Zero%20pip%20install-10B981)](#四30-秒极速启动)
[![Export Formats](https://img.shields.io/badge/Export-Excel%20%7C%20ZenTao%20%7C%20MeterSphere%20%7C%20XMind-4F46E5)](#二核心能力一览)
[![License: MIT](https://img.shields.io/badge/License-MIT-F59E0B.svg)](LICENSE)

[简体中文](README.md) · [English](README_EN.md)

</div>

---

## 一、为什么开发 TestCasePilot？

在日常软件测试与产品交付验收中，对着几千字 PRD 手工编写测试用例有三大经典痛点：
1. **耗时且重复劳动重**：每来一个新需求都要从头拆模块、写前置条件、步骤和预期结果，耗费半天以上；
2. **极易漏掉高危边界与安全用例**：手工写用例往往只测正常主路径，容易遗漏临界金额（5000.00 vs 5000.01）、水平/垂直越权、弱网连点幂等防重和 XSS/Prompt 注入；
3. **直接把 PRD 丢给通用聊天框效果很散**：缺乏结构化测试方法论约束，输出格式杂乱，不能直接导入禅道（ZenTao）或 MeterSphere！

**TestCasePilot** 将资深测试工程师的 **6 大黑盒测试方法论 + 测试左移需求预审** 沉淀为可视化、可编辑的结构化 Prompt 引擎，**零 `pip install`、零 Docker、零外网 CDN**，本地双击即可运行，直接打通「PRD 录入 → 需求漏洞预审 → 用例生成 → 在线评审修改 → 导出真 `.xlsx`（禅道/MeterSphere 兼容）与验收清单」全闭环。

![TestCasePilot 工作台预览](docs/screenshots/dashboard_preview.png)

---

## 二、核心能力一览

1. **📄 极速录入与 3 套通用企业级 PRD 模板**：
   - 支持直接粘贴任意 PRD、或上传本地 `.md / .txt` 需求文档；
   - 内置 3 套高代表性示例需求（① 企业 OA 采购与多级审批流；② AI 智能体与知识库问答模块；③ 移动端设备巡检与实时视频点名），共 45 条高质量示范用例，免 Key 随时演示。
2. **🧠 可视化「结构化 Prompt 引擎」抽屉（CO-STAR + JSON Schema）**：
   - 勾选/取消 **6 大黑盒测试方法论**（`等价类划分`、`边界值分析`、`状态迁移`、`权限越权校验`、`异常流/弱网兜底`、`安全输入校验`），System Prompt 实时动态编译；
   - 支持打开侧边抽屉完整查看、在线自定义修改与一键复制。
3. **🔍 测试左移：PRD 需求漏洞与模糊点预审**：
   - 生成用例前，先自动扫描 PRD 中的隐藏歧义（如自审回避规则缺失、临界值归属未定义、断网状态归属空白），帮测试团队在研发写代码前提前拦下需求 Bug。
4. **⚡ 双模式生成引擎**：
   - **演示模式（免 API Key）**：流式逐条输出结构化用例与风险预警，断网也可丝滑演示；
   - **真实大模型模式**：支持 DeepSeek / 硅基流动 / Gemini / 通义千问 / OpenAI 等任意 OpenAI 兼容接口（本地 `server.py` 自带 `/api/chat-proxy` 彻底解决浏览器跨域）。
5. **✅ 在线评审闭环 & 零依赖真 `.xlsx` 一键导出**：
   - 支持按优先级（P0/P1/P2）、维度、评审态多维筛选；支持行内一键标「通过 / 待改」、批量通过、在线编辑修改与手动增补；
   - **纯前端零依赖原生 OOXML `.xlsx` 导出引擎**：支持一键导出 **标准双 Sheet Excel (`.xlsx`)**、**禅道 ZenTao 兼容 `.xlsx`**、**MeterSphere 兼容 `.xlsx`**、**Markdown 验收清单 (`.md`)** 及 **XMind 思维导图大纲 (`.md`)**。

---

## 三、系统架构图

```mermaid
flowchart LR
    subgraph Input["左侧输入与方法论引擎"]
        A["PRD 需求输入<br/>粘贴 / 上传 .md·.txt / 3 套内置模板"]
        B["6 大黑盒测试方法论开关<br/>等价类 / 边界值 / 状态迁移 / 越权 / 弱网 / 安全"]
        C["动态结构化 Prompt 引擎抽屉<br/>CO-STAR + 强 JSON Schema 约束"]
    end

    subgraph Engine["双模式生成与本地代理 (server.py)"]
        D["离线流式演示引擎<br/>45 条示范用例 + 12 条 PRD 风险"]
        E["真实大模型代理 /api/chat-proxy<br/>DeepSeek · Gemini · 硅基流动 · OpenAI"]
    end

    subgraph Review["右侧 SaaS 评审与导出闭环"]
        F["覆盖率看板 & 测试左移 PRD 风险卡"]
        G["交互式评审表<br/>筛选 / 审核通过·待改 / 在线编辑增补"]
        H["零依赖纯前端导出引擎 (xlsx_writer.js)<br/>标准 .xlsx / 禅道 / MeterSphere / MD / XMind"]
    end

    A --> C
    B --> C
    C --> D
    C --> E
    D --> F
    E --> F
    F --> G
    G --> H
```

---

## 四、30 秒极速启动

### 方式一：Windows 一键双击（零代码门槛）
下载本项目后，直接双击根目录 **`start.bat`**，自动启动本地服务并在浏览器打开 `http://127.0.0.1:8766`。

### 方式二：跨平台命令行启动
```bash
git clone https://github.com/echo-kevin04/TestCasePilot.git
cd TestCasePilot
python server.py
```

### 运行自动化单元测试
```bash
python -m unittest discover -s tests -v
```

---

## 五、姊妹开源项目

- **[AgentEval Lite](https://github.com/echo-kevin04/AgentEval-Lite)**：零依赖通用 AI 智能体对话质量自动化评测平台（LLM-as-a-Judge + 5 维雷达图 + 5×5 热力图 + GO/NO-GO 发版门禁）。

## License

本项目采用 [MIT License](LICENSE) 开源，欢迎 Star、Fork 与贡献 PR！
