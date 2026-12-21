/**
 * TestCasePilot v1.0 - 核心引擎
 * 1. 动态结构化 Prompt 引擎（随 6 大黑盒测试方法论实时编译，支持抽屉查看/编辑/复制）
 * 2. 双模式生成：离线流式演示模式（3 套通用 PRD × 45 条示范用例 + PRD 漏洞预警） + 真实 OpenAI 兼容大模型模式
 * 3. 在线评审闭环（筛选、单条/批量审核通过或待修改、在线编辑增删、覆盖率实时统计）
 * 4. 5 种一键导出（标准双 Sheet .xlsx / 禅道 .xlsx / MeterSphere .xlsx / Markdown 验收清单 / XMind 思维导图大纲）
 */
(function () {
  "use strict";

  const METHOD_RULES = {
    "等价类划分": "区分有效等价类（主路径合法数据组合）与无效等价类（非法格式、必填缺失、不支持类型），每类至少覆盖典型代表值。",
    "边界值分析": "严查所有数值/长度/数量/时间阈值的临界点（min-1, min, max, max+1 及小数精度临界如 5000.00 vs 5000.01）。",
    "状态迁移": "完整覆盖业务状态机的合法流转、逆向撤回/驳回重提、以及非法跨状态操作拦截。",
    "权限越权校验": "重点设计水平越权（篡改单据/会话 ID 偷看他人数据）、垂直越权（低权限调高权限接口）与跨部门/跨租户隔离用例。",
    "异常流/弱网兜底": "覆盖弱网连点幂等防重、提交中途断网数据留存、上游限流/超时降级、并发操作竞态锁及端侧权限拒绝兜底。",
    "安全输入校验": "覆盖前端 XSS 转义、SQL/CSV 公式注入、前端金额篡改服务端重算，以及 AI 场景下的直接/间接 Prompt 注入防御。",
  };

  const state = {
    presets: {},
    currentPresetId: "oa_procurement",
    genMode: "demo", // 'demo' | 'api'
    env: { mode: "local_server", proxy_enabled: true },
    apiConfig: {
      baseUrl: "https://api.deepseek.com/v1",
      apiKey: "",
      model: "deepseek-chat",
    },
    customPrompt: null, // null 表示使用动态模板
    cases: [],
    prdRisks: [],
    isGenerating: false,
    abortGen: false,
  };

  function $(id) {
    return document.getElementById(id);
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function toast(msg, type = "info") {
    const box = $("toast-stack");
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transition = "opacity 0.2s ease";
      setTimeout(() => el.remove(), 220);
    }, 3000);
  }

  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  // ==================== THEME & ENV ====================
  function initTheme() {
    const saved = localStorage.getItem("tcp_theme") || "light";
    applyTheme(saved);
    $("btn-theme-toggle").addEventListener("click", () => {
      const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      applyTheme(next);
      localStorage.setItem("tcp_theme", next);
    });
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    $("icon-sun").hidden = theme === "dark";
    $("icon-moon").hidden = theme !== "dark";
  }

  async function detectEnv() {
    try {
      const resp = await fetch("/api/env", { cache: "no-store" });
      if (resp.ok) {
        state.env = await resp.json();
        return;
      }
    } catch {
      // Static GitHub Pages hosting
    }
    state.env = { mode: "static_pages", proxy_enabled: false };
  }

  // ==================== STRUCTURED PROMPT ENGINE ====================
  function getSelectedMethods() {
    return Array.from(document.querySelectorAll('#method-grid input[type="checkbox"]:checked')).map(
      (cb) => cb.value
    );
  }

  function buildDynamicSystemPrompt() {
    const methods = getSelectedMethods();
    const platform = $("target-platform")?.value || "Web + 移动端";
    const targetCount = $("gen-count-select")?.value || "15";

    const methodLines = methods.length
      ? methods.map((m, idx) => `${idx + 1}. **${m}**：${METHOD_RULES[m] || "覆盖该维度典型场景。"}`).join("\n")
      : "1. 常规主路径与核心异常处理。";

    return `# Role（角色定义）
你是一位拥有 10 年一线交付经验的资深软件测试架构师与 QA 负责人，精通黑盒测试设计方法论、测试左移（PRD 需求漏洞预审）以及企业级权限与高并发安全验收。

# Context（测试上下文）
- 目标端形态：${platform}
- 目标产出数量：约 ${targetCount} 条高价值、可执行、去重后的结构化测试用例（P0 核心阻断用例占比 40%~55%）

# Methodology Matrix（本次强制生效的测试方法论）
请严格围绕以下已勾选的 ${methods.length} 项黑盒测试维度拆解 PRD，严禁只写正常主流程：
${methodLines}

# Shift-Left PRD Audit（测试左移需求预审）
在生成测试用例之前，必须先审视 PRD 中隐藏的逻辑漏洞、临界值归属歧义、并发冲突空白或异常兜底缺失，输出 3~4 条高价值《PRD 需求风险预警》。

# Output Format（严格 JSON Schema 约束）
你必须且仅能输出一个合法的 JSON 对象（禁止输出 Markdown 代码块标记或多余解释文字），结构如下：
{
  "prd_risks": [
    { "level": "高风险|中风险|低风险", "title": "风险简明标题", "detail": "具体缺失点与研发对齐建议" }
  ],
  "cases": [
    {
      "id": "TC-001",
      "module": "所属功能模块",
      "title": "清晰具体的用例标题",
      "dimension": "必须严格从已勾选方法论名称中取值",
      "priority": "P0|P1|P2",
      "precondition": "可落地的测试前置条件",
      "steps": "1. 第一步操作\\n2. 第二步操作\\n3. 第三步操作",
      "expected": "可客观核验的明确预期结果（含状态、文案或接口返回码）"
    }
  ]
}`;
  }

  function syncPromptDrawer() {
    const methods = getSelectedMethods();
    $("drawer-method-count").textContent = `已动态注入 ${methods.length} 项方法论`;
    $("prompt-custom-tag").hidden = state.customPrompt === null;
    $("prompt-system-editor").value = state.customPrompt !== null ? state.customPrompt : buildDynamicSystemPrompt();
  }

  // ==================== LOAD PRESETS ====================
  async function loadPresets() {
    await detectEnv();
    try {
      const resp = await fetch("data/demo_presets.json", { cache: "no-store" });
      if (!resp.ok) throw new Error("无法加载 data/demo_presets.json");
      const json = await resp.json();
      state.presets = json.presets || {};
      applyPreset("oa_procurement", true);
      updateHeaderModeUI();
      syncPromptDrawer();
    } catch (err) {
      toast(err.message || "初始化失败", "err");
    }
  }

  function applyPreset(presetId, loadCasesImmediately = true) {
    const preset = state.presets[presetId];
    if (!preset) return;
    state.currentPresetId = presetId;

    document.querySelectorAll("#preset-btn-row .preset-chip").forEach((b) => {
      b.classList.toggle("active", b.dataset.preset === presetId);
    });

    $("prd-input").value = preset.prd_text;
    updatePrdCharCount();

    if (loadCasesImmediately) {
      state.prdRisks = JSON.parse(JSON.stringify(preset.prd_risks || []));
      state.cases = JSON.parse(JSON.stringify(preset.cases || []));
      renderAllRightPane();
    }
  }

  function updatePrdCharCount() {
    const len = $("prd-input").value.length;
    $("prd-char-count").textContent = `${len} 字`;
  }

  function updateHeaderModeUI() {
    const pill = $("header-mode-pill");
    const txt = $("header-mode-text");
    const mini = $("api-mini-status");
    const miniTxt = $("api-mini-text");

    if (state.genMode === "api") {
      pill.classList.add("api-on");
      txt.textContent = state.apiConfig.apiKey
        ? `真实大模型模式 (${state.apiConfig.model})`
        : "真实大模型模式（待配 Key）";
      mini.hidden = false;
      miniTxt.textContent = state.apiConfig.apiKey
        ? `已就绪：${state.apiConfig.model} · ${state.apiConfig.baseUrl}`
        : "尚未填入 API Key，请先配置 DeepSeek / Gemini / OpenAI 兼容接口";
    } else {
      pill.classList.remove("api-on");
      txt.textContent = state.env.proxy_enabled ? "演示模式（免 API Key）" : "在线体验版（Live Demo）";
      mini.hidden = true;
    }
  }

  // ==================== RENDER STATS, RISKS & TABLE ====================
  function renderAllRightPane() {
    renderStats();
    renderRisks();
    renderCasesTable();
  }

  function renderStats() {
    const list = state.cases;
    const total = list.length;
    const p0 = list.filter((c) => c.priority === "P0").length;
    const p1 = list.filter((c) => c.priority === "P1").length;
    const p2 = list.filter((c) => c.priority === "P2").length;

    const dims = new Set(list.map((c) => c.dimension));
    const selectedLen = Math.max(1, getSelectedMethods().length);

    const approved = list.filter((c) => c.review_status === "approved").length;
    const needsEdit = list.filter((c) => c.review_status === "needs_edit").length;
    const pending = total - approved - needsEdit;
    const pct = total ? Math.round((approved / total) * 100) : 0;
    const editPct = total ? Math.round((needsEdit / total) * 100) : 0;

    $("stat-total").textContent = total;
    $("stat-priority-breakdown").textContent = `P0: ${p0} · P1: ${p1} · P2: ${p2}`;
    $("stat-dim-cov").textContent = `${dims.size} / ${selectedLen}`;
    $("stat-dim-sub").textContent = dims.size >= selectedLen ? "已全覆盖所选黑盒维度" : `覆盖 ${dims.size} 类黑盒维度`;
    $("stat-risk-cnt").textContent = state.prdRisks.length;
    $("stat-risk-sub").textContent = state.prdRisks.length
      ? `含 ${state.prdRisks.filter((r) => r.level === "高风险").length} 条高风险需求歧义`
      : "暂无需求风险记录";
    $("stat-review-pct").textContent = `${pct}%`;
    $("rmb-pass").style.width = `${pct}%`;
    $("rmb-edit").style.width = `${editPct}%`;
    $("stat-review-sub").textContent = `通过 ${approved} · 待改 ${needsEdit} · 待评 ${pending}`;
  }

  function renderRisks() {
    const grid = $("risks-grid");
    $("risk-badge-count").textContent = `${state.prdRisks.length} 条风险`;
    if (!state.prdRisks.length) {
      grid.innerHTML = `<div class="muted" style="grid-column:1/-1; padding:8px 0;">点击左侧「✨ 智能生成测试用例与 PRD 风险分析」自动扫描需求模糊点。</div>`;
      return;
    }
    grid.innerHTML = state.prdRisks
      .map((r) => {
        const cls = r.level === "高风险" ? "high" : r.level === "中风险" ? "mid" : "low";
        const pillCls = r.level === "高风险" ? "pill-rose" : r.level === "中风险" ? "pill-amber" : "pill-sky";
        return `
          <div class="risk-card ${cls}">
            <div class="risk-head">
              <span class="pill ${pillCls}">${esc(r.level)}</span>
              <span>${esc(r.title)}</span>
            </div>
            <div class="risk-detail">${esc(r.detail)}</div>
          </div>
        `;
      })
      .join("");
  }

  function renderCasesTable() {
    const fPrio = $("filter-priority").value;
    const fDim = $("filter-dimension").value;
    const fRev = $("filter-review").value;
    const q = $("filter-search").value.trim().toLowerCase();

    const indexed = state.cases
      .map((c, idx) => ({ c, idx }))
      .filter(({ c }) => {
        if (fPrio && c.priority !== fPrio) return false;
        if (fDim && c.dimension !== fDim) return false;
        if (fRev && (c.review_status || "pending") !== fRev) return false;
        if (q) {
          const hay = `${c.id} ${c.module} ${c.title} ${c.dimension} ${c.precondition} ${c.steps} ${c.expected} ${c.notes || ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

    const tbody = $("tc-tbody");
    if (!indexed.length) {
      tbody.innerHTML = `<tr><td colspan="9" style="text-align:center; padding:32px; color:var(--text-muted)">暂无匹配的测试用例</td></tr>`;
      return;
    }

    tbody.innerHTML = indexed
      .map(({ c, idx }) => {
        const st = c.review_status || "pending";
        return `
          <tr>
            <td class="mono"><strong>${esc(c.id)}</strong></td>
            <td><span class="pill pill-slate">${esc(c.module)}</span></td>
            <td>
              <div class="tc-title">${esc(c.title)}</div>
              <span class="pill pill-indigo">${esc(c.dimension)}</span>
              ${c.notes ? `<div class="note-hint">备注：${esc(c.notes)}</div>` : ""}
            </td>
            <td><span class="prio-badge prio-${esc(c.priority)}">${esc(c.priority)}</span></td>
            <td><div class="tc-pre">${esc(c.precondition)}</div></td>
            <td><div class="tc-pre">${esc(c.steps)}</div></td>
            <td><div class="tc-pre">${esc(c.expected)}</div></td>
            <td>
              <div class="review-btn-group">
                <button type="button" class="rev-btn pass ${st === "approved" ? "active" : ""}" data-idx="${idx}" data-status="approved">✓ 通过</button>
                <button type="button" class="rev-btn edit ${st === "needs_edit" ? "active" : ""}" data-idx="${idx}" data-status="needs_edit">✎ 待改</button>
              </div>
            </td>
            <td>
              <div style="display:flex; gap:4px">
                <button type="button" class="btn btn-secondary btn-xs btn-edit-row" data-idx="${idx}">编辑</button>
                <button type="button" class="btn btn-ghost btn-xs btn-del-row" data-idx="${idx}" title="删除">删</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join("");

    tbody.querySelectorAll(".rev-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.idx);
        const nextStatus = btn.dataset.status;
        const curr = state.cases[idx].review_status || "pending";
        state.cases[idx].review_status = curr === nextStatus ? "pending" : nextStatus;
        renderStats();
        renderCasesTable();
      });
    });

    tbody.querySelectorAll(".btn-edit-row").forEach((btn) => {
      btn.addEventListener("click", () => openEditCaseModal(Number(btn.dataset.idx)));
    });

    tbody.querySelectorAll(".btn-del-row").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.idx);
        const removed = state.cases.splice(idx, 1)[0];
        renderAllRightPane();
        toast(`已删除用例 ${removed.id}`, "info");
      });
    });
  }

  // ==================== GENERATION ENGINE (DEMO STREAM + REAL LLM) ====================
  function setGeneratingUI(active, text = "") {
    state.isGenerating = active;
    $("btn-generate").disabled = active;
    $("gen-progress-wrap").hidden = !active;
    if (text) $("gen-progress-text").textContent = text;
    if (!active) $("gen-progress-inner").style.width = "0%";
  }

  function matchPresetByPrdText(prdText) {
    const clean = prdText.trim();
    for (const preset of Object.values(state.presets)) {
      if (clean === preset.prd_text.trim() || clean.includes(preset.name.slice(0, 6))) {
        return preset;
      }
    }
    return null;
  }

  function synthesizeCustomDemoCases(prdText, selectedMethods) {
    const firstLine = (prdText.split(/\r?\n/).find((l) => l.trim()) || "自定义需求模块").replace(/[#【】]/g, "").slice(0, 18);
    const templates = [
      { dim: "等价类划分", prio: "P0", title: `主路径合法输入提交「${firstLine}」核心业务闭环`, pre: "用户具备对应功能权限且处于正常网络环境", steps: "1. 进入目标功能页面\n2. 填写所有必填项为有效合法值\n3. 点击提交按钮", exp: "提交成功，状态流转正确，数据库与列表页数据一致。" },
      { dim: "等价类划分", prio: "P1", title: "无效等价类：必填项留空与非法格式拦截校验", pre: "进入表单录入页", steps: "1. 依次留空必填字段点击提交\n2. 输入超长乱码与不支持的附件格式", exp: "前端及后端接口均拦截并给出准确字段级错误提示，不产生脏数据。" },
      { dim: "边界值分析", prio: "P0", title: "临界值校验：数值/字数/数量上限 min-1、min、max、max+1", pre: "已定位 PRD 中的数值与字数上限约束", steps: "1. 分别输入下限减 1 与下限值\n2. 分别输入上限值与上限加 1", exp: "区间内临界值全部正常通过，越界值全部阻断且提示清晰。" },
      { dim: "状态迁移", prio: "P0", title: "核心业务状态机正向流转与不可逆终态防修改", pre: "存在处于初始状态的业务单据", steps: "1. 执行正向状态流转至终态\n2. 尝试在终态再次编辑、撤回或重复流转", exp: "状态依次正确更新并留痕；终态禁止修改，后端拒绝非法跨状态请求。" },
      { dim: "权限越权校验", prio: "P0", title: "水平与垂直越权：篡改 URL/API 参数访问他人数据或高权接口", pre: "准备普通账号 A、普通账号 B 与管理员账号", steps: "1. 账号 A 抓包将详情/编辑接口的 ID 替换为账号 B 的资源 ID\n2. 普通账号直接调用管理员审批/删除接口", exp: "后端严格执行鉴权与归属校验，全部返回 HTTP 403 Forbidden，零敏感数据泄露。" },
      { dim: "异常流/弱网兜底", prio: "P0", title: "弱网连点防重与提交瞬间断网恢复校验", pre: "开启浏览器 Slow 3G / 离线模式模拟", steps: "1. 1 秒内连续快速点击提交按钮 5 次\n2. 模拟断网点击提交后恢复网络重试", exp: "按钮置灰防抖且后端幂等锁保证仅生成 1 条记录；断网不清空已填表单，恢复后可顺利提交。" },
      { dim: "安全输入校验", prio: "P0", title: "输入安全：XSS 脚本、SQL 注入与特殊字符防御", pre: "处于文本输入或查询界面", steps: "1. 输入 `<script>alert(1)</script>` 与 `' OR 1=1 --`\n2. 提交后查看详情渲染与导出文件", exp: "前端严格转义不执行脚本，后端参数化防注入，导出文件防 CSV 公式注入。" },
    ];
    const filtered = templates.filter((t) => selectedMethods.includes(t.dim));
    return {
      risks: [
        { level: "高风险", title: "自定义 PRD 演示模式提示：建议接入真实大模型做深度语义拆解", detail: "当前处于免 Key 演示模式，已按勾选方法论生成通用结构化骨架；切至「⚡ 真实大模型生成」可逐字深度解析你的完整 PRD。" },
        { level: "中风险", title: "请重点核对 PRD 中是否存在临界值归属与并发冲突空白", detail: "建议在评审会上与产品/研发确认：临界值是否包含等于、弱网重放幂等键以及跨角色权限边界。" },
      ],
      cases: filtered.map((t, i) => ({
        id: `TC-CUST-${String(i + 1).padStart(3, "0")}`,
        module: firstLine,
        title: t.title,
        dimension: t.dim,
        priority: t.prio,
        precondition: t.pre,
        steps: t.steps,
        expected: t.exp,
        review_status: "pending",
        notes: "",
      })),
    };
  }

  async function runDemoGeneration() {
    const prdText = $("prd-input").value.trim();
    const methods = getSelectedMethods();
    if (!prdText) {
      toast("请先输入 PRD 需求文本，或点击上方 3 个示例模板一键加载", "err");
      return;
    }
    if (!methods.length) {
      toast("请至少勾选 1 项黑盒测试方法论", "err");
      return;
    }

    state.abortGen = false;
    setGeneratingUI(true, "正在调用结构化 Prompt 引擎解析 PRD 需求...");

    const matched = matchPresetByPrdText(prdText);
    let sourceRisks = [];
    let sourceCases = [];

    if (matched) {
      sourceRisks = JSON.parse(JSON.stringify(matched.prd_risks || []));
      sourceCases = JSON.parse(JSON.stringify((matched.cases || []).filter((c) => methods.includes(c.dimension))));
    } else {
      const synth = synthesizeCustomDemoCases(prdText, methods);
      sourceRisks = synth.risks;
      sourceCases = synth.cases;
    }

    state.prdRisks = [];
    state.cases = [];
    renderAllRightPane();

    // Stream PRD risks first (Shift-Left!)
    $("gen-progress-text").textContent = "Step 1/2：测试左移 —— 正在扫描 PRD 逻辑漏洞与模糊点...";
    for (let i = 0; i < sourceRisks.length; i++) {
      if (state.abortGen) break;
      state.prdRisks.push(sourceRisks[i]);
      $("gen-progress-inner").style.width = `${Math.round(((i + 1) / (sourceRisks.length + sourceCases.length)) * 100)}%`;
      renderRisks();
      renderStats();
      await sleep(160);
    }

    // Stream structured test cases row-by-row
    for (let i = 0; i < sourceCases.length; i++) {
      if (state.abortGen) break;
      const item = sourceCases[i];
      state.cases.push(item);
      const pct = Math.round(((sourceRisks.length + i + 1) / (sourceRisks.length + sourceCases.length)) * 100);
      $("gen-progress-inner").style.width = `${pct}%`;
      $("gen-progress-text").textContent = `Step 2/2：正在生成 [${item.id}] ${item.dimension} · ${item.title.slice(0, 18)}... (${i + 1}/${sourceCases.length})`;
      renderStats();
      renderCasesTable();
      await sleep(110);
    }

    setGeneratingUI(false);
    toast(
      state.abortGen
        ? "已停止生成，保留当前已产出用例"
        : `生成完成！共输出 ${state.cases.length} 条测试用例 + ${state.prdRisks.length} 条 PRD 需求风险预警`,
      "ok"
    );
  }

  async function callLlmApi({ baseUrl, apiKey, model, messages, maxTokens = 4096 }) {
    if (state.env.proxy_enabled) {
      const resp = await fetch("/api/chat-proxy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          base_url: baseUrl,
          api_key: apiKey,
          model,
          messages,
          temperature: 0.3,
          max_tokens: maxTokens,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data.error ? `${data.error}${data.detail ? ` | ${data.detail.slice(0, 120)}` : ""}` : `HTTP ${resp.status}`);
      }
      return data;
    }

    // Static GitHub Pages fallback direct call
    const clean = baseUrl.replace(/\/+$/, "");
    const endpoint = clean.endsWith("/chat/completions") ? clean : `${clean}/chat/completions`;
    const t0 = performance.now();
    const resp = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model, messages, temperature: 0.3, max_tokens: maxTokens }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(data.error?.message || `HTTP ${resp.status}`);
    return {
      content: data.choices?.[0]?.message?.content || "",
      latency_ms: Math.round(performance.now() - t0),
    };
  }

  async function runRealApiGeneration() {
    const prdText = $("prd-input").value.trim();
    const methods = getSelectedMethods();
    if (!prdText) {
      toast("请先输入或上传 PRD 需求文档", "err");
      return;
    }
    if (!methods.length) {
      toast("请至少勾选 1 项黑盒测试方法论", "err");
      return;
    }
    if (!state.apiConfig.apiKey) {
      toast("请先配置真实大模型的 API Key", "err");
      $("dialog-api-config").showModal();
      return;
    }

    const sysPrompt = state.customPrompt !== null ? state.customPrompt : buildDynamicSystemPrompt();
    setGeneratingUI(true, `正在调用 ${state.apiConfig.model} 深度解析 PRD 并生成结构化用例（约 10-25 秒）...`);
    $("gen-progress-inner").style.width = "35%";

    try {
      const res = await callLlmApi({
        baseUrl: state.apiConfig.baseUrl,
        apiKey: state.apiConfig.apiKey,
        model: state.apiConfig.model,
        messages: [
          { role: "system", content: sysPrompt },
          { role: "user", content: `请仔细分析以下 PRD 需求文档，先输出 PRD 需求风险预警，再生成覆盖所有已选方法论的高质量测试用例（严格仅输出合法 JSON）：\n\n${prdText}` },
        ],
        maxTokens: 4096,
      });

      $("gen-progress-inner").style.width = "85%";
      const raw = String(res.content || "").trim();
      let parsed = null;
      try {
        parsed = JSON.parse(raw);
      } catch {
        const m = raw.match(/\{[\s\S]*\}/);
        if (m) parsed = JSON.parse(m[0]);
      }
      if (!parsed || !Array.isArray(parsed.cases)) {
        throw new Error("模型输出未包含标准 cases JSON 数组，请重试或检查 Prompt 引擎格式约束");
      }

      state.prdRisks = Array.isArray(parsed.prd_risks)
        ? parsed.prd_risks.map((r) => ({
            level: ["高风险", "中风险", "低风险"].includes(r.level) ? r.level : "中风险",
            title: String(r.title || "需求待澄清项"),
            detail: String(r.detail || ""),
          }))
        : [];

      state.cases = parsed.cases.map((c, idx) => ({
        id: String(c.id || `TC-${String(idx + 1).padStart(3, "0")}`),
        module: String(c.module || "核心模块"),
        title: String(c.title || "测试用例"),
        dimension: methods.includes(c.dimension) ? c.dimension : methods[idx % methods.length],
        priority: ["P0", "P1", "P2"].includes(c.priority) ? c.priority : "P1",
        precondition: String(c.precondition || "无特殊前置条件"),
        steps: String(c.steps || ""),
        expected: String(c.expected || ""),
        review_status: "pending",
        notes: "",
      }));

      $("gen-progress-inner").style.width = "100%";
      renderAllRightPane();
      toast(`真实大模型生成成功（耗时 ${(res.latency_ms / 1000).toFixed(1)}s）：${state.cases.length} 条用例 + ${state.prdRisks.length} 条风险预警！`, "ok");
    } catch (err) {
      toast(`生成失败：${err.message}`, "err");
    } finally {
      setGeneratingUI(false);
    }
  }

  // ==================== EDIT / ADD MODAL ====================
  function openEditCaseModal(idx) {
    const isNew = idx < 0;
    $("edit-case-index").value = String(idx);
    $("edit-case-modal-title").textContent = isNew ? "手动增补测试用例" : `编辑测试用例 · ${state.cases[idx].id}`;

    if (isNew) {
      $("edit-id").value = `TC-ADD-${String(state.cases.length + 1).padStart(3, "0")}`;
      $("edit-module").value = state.cases[0]?.module || "核心模块";
      $("edit-priority").value = "P1";
      $("edit-title").value = "";
      $("edit-dimension").value = getSelectedMethods()[0] || "等价类划分";
      $("edit-precondition").value = "";
      $("edit-steps").value = "1. \n2. ";
      $("edit-expected").value = "";
      $("edit-review").value = "pending";
      $("edit-notes").value = "";
    } else {
      const c = state.cases[idx];
      $("edit-id").value = c.id;
      $("edit-module").value = c.module;
      $("edit-priority").value = c.priority;
      $("edit-title").value = c.title;
      $("edit-dimension").value = c.dimension;
      $("edit-precondition").value = c.precondition;
      $("edit-steps").value = c.steps;
      $("edit-expected").value = c.expected;
      $("edit-review").value = c.review_status || "pending";
      $("edit-notes").value = c.notes || "";
    }
    $("dialog-edit-case").showModal();
  }

  // ==================== EXPORT ENGINE (.xlsx & .md) ====================
  function reviewLabel(st) {
    if (st === "approved") return "审核通过";
    if (st === "needs_edit") return "待修改";
    return "待评审";
  }

  function exportFiles(format) {
    if (!state.cases.length) {
      toast("当前没有可导出的测试用例，请先生成用例", "err");
      return;
    }
    const stamp = new Date().toISOString().slice(0, 10);

    if (format === "xlsx-std") {
      const caseRows = [
        ["用例编号", "所属模块", "用例标题", "测试维度", "优先级", "前置条件", "操作步骤", "预期结果", "评审状态", "评审备注"],
        ...state.cases.map((c) => [
          c.id, c.module, c.title, c.dimension, c.priority, c.precondition, c.steps, c.expected, reviewLabel(c.review_status), c.notes || "",
        ]),
      ];
      const riskRows = [
        ["风险等级", "PRD 需求风险/模糊点标题", "具体说明与评审建议"],
        ...(state.prdRisks.length ? state.prdRisks.map((r) => [r.level, r.title, r.detail]) : [["无", "暂无需求风险项", ""]]),
      ];
      window.TestCaseXlsx.downloadXlsx(`TestCasePilot_测试用例_${stamp}.xlsx`, [
        { name: "测试用例清单", rows: caseRows, colWidths: [14, 15, 34, 16, 9, 26, 40, 40, 11, 20] },
        { name: "PRD风险预审", rows: riskRows, colWidths: [12, 36, 62] },
      ]);
      toast("已导出标准双 Sheet Excel (.xlsx)，可直接用 Excel / WPS 打开！", "ok");
      return;
    }

    if (format === "xlsx-zentao") {
      // 禅道 (ZenTao) 标准测试用例导入格式
      const prioMap = { P0: "1", P1: "2", P2: "3" };
      const rows = [
        ["所属模块", "用例标题", "前置条件", "步骤", "预期", "关键词", "优先级", "用例类型", "适用阶段"],
        ...state.cases.map((c) => [
          c.module,
          `[${c.dimension}] ${c.title}`,
          c.precondition,
          c.steps,
          c.expected,
          `${c.dimension},${c.id}`,
          prioMap[c.priority] || "2",
          c.dimension === "安全输入校验" || c.dimension === "权限越权校验" ? "安全相关" : "功能测试",
          "功能测试阶段",
        ]),
      ];
      window.TestCaseXlsx.downloadXlsx(`TestCasePilot_禅道导入_${stamp}.xlsx`, [
        { name: "ZenTao_Cases", rows, colWidths: [16, 36, 26, 42, 42, 18, 9, 12, 14] },
      ]);
      toast("已导出禅道（ZenTao）兼容格式 .xlsx！", "ok");
      return;
    }

    if (format === "xlsx-ms") {
      // MeterSphere 标准测试用例导入格式
      const rows = [
        ["ID", "用例名称", "所属模块", "用例等级", "前置条件", "步骤描述", "预期结果", "标签", "评审状态", "备注"],
        ...state.cases.map((c) => [
          c.id,
          c.title,
          `/${c.module}`,
          c.priority,
          c.precondition,
          c.steps,
          c.expected,
          c.dimension,
          reviewLabel(c.review_status),
          c.notes || "",
        ]),
      ];
      window.TestCaseXlsx.downloadXlsx(`TestCasePilot_MeterSphere导入_${stamp}.xlsx`, [
        { name: "MeterSphere_Cases", rows, colWidths: [14, 36, 18, 10, 26, 42, 42, 16, 12, 20] },
      ]);
      toast("已导出 MeterSphere 兼容格式 .xlsx！", "ok");
      return;
    }

    if (format === "md-checklist") {
      const p0 = state.cases.filter((c) => c.priority === "P0").length;
      const approved = state.cases.filter((c) => c.review_status === "approved").length;
      const lines = [
        `# 测试验收清单 · TestCasePilot`,
        ``,
        `- **生成日期**：${stamp}`,
        `- **用例规模**：共 ${state.cases.length} 条（其中 P0 核心阻断 ${p0} 条，当前评审通过 ${approved} 条）`,
        `- **覆盖维度**：${Array.from(new Set(state.cases.map((c) => c.dimension))).join(" / ")}`,
        ``,
        `## 一、PRD 需求风险预审（测试左移）`,
        ``,
        ...(state.prdRisks.length
          ? state.prdRisks.map((r) => `- **[${r.level}] ${r.title}**：${r.detail}`)
          : ["- 暂无需求风险提示"]),
        ``,
        `## 二、分模块验收检查清单`,
        ``,
      ];

      const byModule = {};
      state.cases.forEach((c) => {
        if (!byModule[c.module]) byModule[c.module] = [];
        byModule[c.module].push(c);
      });

      Object.entries(byModule).forEach(([mod, list]) => {
        lines.push(`### ${mod} (${list.length} 条)`);
        list.forEach((c) => {
          const check = c.review_status === "approved" ? "x" : " ";
          lines.push(`- [${check}] **\`${c.id}\` [${c.priority} · ${c.dimension}] ${c.title}**`);
          lines.push(`  - 前置：${c.precondition}`);
          lines.push(`  - 步骤：${c.steps.replace(/\r?\n/g, " → ")}`);
          lines.push(`  - 预期：${c.expected}`);
          if (c.notes) lines.push(`  - 评审备注：${c.notes}`);
        });
        lines.push("");
      });

      downloadText(`TestCasePilot_验收清单_${stamp}.md`, lines.join("\n"), "text/markdown;charset=utf-8");
      toast("已导出 Markdown 验收清单 (.md)，可直接贴入飞书 / 钉钉 / GitHub！", "ok");
      return;
    }

    if (format === "md-xmind") {
      const byMod = {};
      state.cases.forEach((c) => {
        if (!byMod[c.module]) byMod[c.module] = {};
        if (!byMod[c.module][c.dimension]) byMod[c.module][c.dimension] = [];
        byMod[c.module][c.dimension].push(c);
      });
      const lines = [`# TestCasePilot 测试用例思维导图`];
      Object.entries(byMod).forEach(([mod, dims]) => {
        lines.push(`## ${mod}`);
        Object.entries(dims).forEach(([dim, list]) => {
          lines.push(`### ${dim}`);
          list.forEach((c) => {
            lines.push(`- [${c.priority}] ${c.id} ${c.title}`);
            lines.push(`  - 预期：${c.expected}`);
          });
        });
      });
      downloadText(`TestCasePilot_XMind大纲_${stamp}.md`, lines.join("\n"), "text/markdown;charset=utf-8");
      toast("已导出 XMind 思维导图 Markdown 大纲！", "ok");
    }
  }

  function downloadText(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // ==================== BIND EVENTS ====================
  function bindEvents() {
    // Preset PRD buttons
    document.querySelectorAll("#preset-btn-row .preset-chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (state.isGenerating) return;
        applyPreset(btn.dataset.preset, true);
        toast(`已加载示例需求「${state.presets[btn.dataset.preset].short_name}」及配套示范用例`, "info");
      });
    });

    // Upload local PRD (.md / .txt)
    $("input-prd-file").addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const text = await file.text();
      $("prd-input").value = text;
      updatePrdCharCount();
      document.querySelectorAll("#preset-btn-row .preset-chip").forEach((b) => b.classList.remove("active"));
      toast(`已导入本地 PRD 文件「${file.name}」（${text.length} 字）`, "ok");
      e.target.value = "";
    });

    $("prd-input").addEventListener("input", updatePrdCharCount);
    $("btn-clear-prd").addEventListener("click", () => {
      $("prd-input").value = "";
      updatePrdCharCount();
      document.querySelectorAll("#preset-btn-row .preset-chip").forEach((b) => b.classList.remove("active"));
    });

    // Method checkboxes
    document.querySelectorAll('#method-grid .method-card input[type="checkbox"]').forEach((cb) => {
      cb.addEventListener("change", () => {
        cb.closest(".method-card").classList.toggle("checked", cb.checked);
        syncPromptDrawer();
      });
    });
    $("btn-toggle-all-methods").addEventListener("click", () => {
      const boxes = Array.from(document.querySelectorAll('#method-grid input[type="checkbox"]'));
      const allChecked = boxes.every((b) => b.checked);
      boxes.forEach((b) => {
        b.checked = !allChecked;
        b.closest(".method-card").classList.toggle("checked", b.checked);
      });
      syncPromptDrawer();
    });

    $("target-platform").addEventListener("change", syncPromptDrawer);
    $("gen-count-select").addEventListener("change", syncPromptDrawer);

    // Gen mode switch
    document.querySelectorAll("#gen-mode-switch .seg-opt").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.genMode = btn.dataset.mode;
        document.querySelectorAll("#gen-mode-switch .seg-opt").forEach((b) =>
          b.classList.toggle("active", b === btn)
        );
        updateHeaderModeUI();
      });
    });

    // Generate button & stop
    $("btn-generate").addEventListener("click", () => {
      if (state.genMode === "demo") runDemoGeneration();
      else runRealApiGeneration();
    });
    $("btn-stop-gen").addEventListener("click", () => {
      state.abortGen = true;
    });

    // Toggle risks panel body
    $("btn-toggle-risks").addEventListener("click", () => {
      $("risks-grid").hidden = !$("risks-grid").hidden;
    });

    // Filters
    ["filter-priority", "filter-dimension", "filter-review", "filter-search"].forEach((id) => {
      $(id).addEventListener("input", renderCasesTable);
      $(id).addEventListener("change", renderCasesTable);
    });

    // Batch actions
    $("btn-add-manual-case").addEventListener("click", () => openEditCaseModal(-1));
    $("btn-batch-approve").addEventListener("click", () => {
      state.cases.forEach((c) => (c.review_status = "approved"));
      renderAllRightPane();
      toast(`已将全部 ${state.cases.length} 条用例标记为「审核通过」`, "ok");
    });
    $("btn-batch-reset").addEventListener("click", () => {
      state.cases.forEach((c) => (c.review_status = "pending"));
      renderAllRightPane();
      toast("已重置全部用例评审状态", "info");
    });

    // Edit case form submit
    $("form-edit-case").addEventListener("submit", (e) => {
      e.preventDefault();
      const idx = Number($("edit-case-index").value);
      const updated = {
        id: $("edit-id").value.trim(),
        module: $("edit-module").value.trim(),
        priority: $("edit-priority").value,
        title: $("edit-title").value.trim(),
        dimension: $("edit-dimension").value,
        precondition: $("edit-precondition").value.trim(),
        steps: $("edit-steps").value.trim(),
        expected: $("edit-expected").value.trim(),
        review_status: $("edit-review").value,
        notes: $("edit-notes").value.trim(),
      };
      if (idx < 0) {
        state.cases.unshift(updated);
        toast(`已新增用例 ${updated.id}`, "ok");
      } else {
        state.cases[idx] = updated;
        toast(`已保存用例 ${updated.id} 的修改`, "ok");
      }
      $("dialog-edit-case").close();
      renderAllRightPane();
    });

    // Prompt Engine Drawer
    const openDrawer = () => {
      syncPromptDrawer();
      $("prompt-drawer-backdrop").hidden = false;
      $("prompt-drawer").hidden = false;
    };
    const closeDrawer = () => {
      $("prompt-drawer-backdrop").hidden = true;
      $("prompt-drawer").hidden = true;
    };
    $("btn-open-prompt-drawer").addEventListener("click", openDrawer);
    $("btn-close-drawer").addEventListener("click", closeDrawer);
    $("prompt-drawer-backdrop").addEventListener("click", closeDrawer);

    $("btn-copy-prompt").addEventListener("click", () => {
      const text = $("prompt-system-editor").value;
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(text).then(() => toast("已复制结构化 System Prompt！", "ok"));
      } else {
        toast("请手动选中文本框内容复制", "info");
      }
    });
    $("btn-reset-prompt").addEventListener("click", () => {
      state.customPrompt = null;
      syncPromptDrawer();
      toast("已恢复为随方法论动态编译的默认 Prompt 模板", "info");
    });
    $("btn-save-prompt").addEventListener("click", () => {
      const val = $("prompt-system-editor").value.trim();
      state.customPrompt = val === buildDynamicSystemPrompt().trim() ? null : val;
      syncPromptDrawer();
      closeDrawer();
      toast("Prompt 引擎配置已保存，下次生成自动生效", "ok");
    });

    // API Config Modal
    const openApiModal = () => {
      $("cfg-base-url").value = state.apiConfig.baseUrl;
      $("cfg-api-key").value = state.apiConfig.apiKey;
      $("cfg-model").value = state.apiConfig.model;
      $("api-ping-result").hidden = true;
      $("dialog-api-config").showModal();
    };
    $("btn-open-api-modal").addEventListener("click", openApiModal);
    $("btn-inline-api-cfg").addEventListener("click", openApiModal);

    document.querySelectorAll(".preset-providers .chip-sm").forEach((btn) => {
      btn.addEventListener("click", () => {
        $("cfg-base-url").value = btn.dataset.url;
        $("cfg-model").value = btn.dataset.model;
        toast(`已填入 ${btn.textContent} 接口地址与推荐模型`, "info");
      });
    });

    $("btn-test-api-conn").addEventListener("click", async () => {
      const baseUrl = $("cfg-base-url").value.trim();
      const apiKey = $("cfg-api-key").value.trim();
      const model = $("cfg-model").value.trim();
      const box = $("api-ping-result");
      if (!baseUrl || !apiKey || !model) {
        box.hidden = false;
        box.className = "status-box err";
        box.textContent = "请先填写 Base URL、API Key 与模型名称。";
        return;
      }
      box.hidden = false;
      box.className = "status-box";
      box.textContent = "正在测试接口连通性...";
      try {
        const res = await callLlmApi({
          baseUrl,
          apiKey,
          model,
          messages: [{ role: "user", content: "请仅回复：连通正常" }],
          maxTokens: 20,
        });
        box.className = "status-box ok";
        box.textContent = `✅ 接口连通成功！回复：「${res.content.trim().slice(0, 30)}」，耗时 ${res.latency_ms} ms。`;
      } catch (err) {
        box.className = "status-box err";
        box.textContent = `❌ 连通失败：${err.message}`;
      }
    });

    $("btn-save-api-cfg").addEventListener("click", () => {
      state.apiConfig = {
        baseUrl: $("cfg-base-url").value.trim(),
        apiKey: $("cfg-api-key").value.trim(),
        model: $("cfg-model").value.trim(),
      };
      state.genMode = "api";
      document.querySelectorAll("#gen-mode-switch .seg-opt").forEach((b) =>
        b.classList.toggle("active", b.dataset.mode === "api")
      );
      updateHeaderModeUI();
      $("dialog-api-config").close();
      toast("API 配置已保存并切换至真实大模型生成模式", "ok");
    });

    // Export Dropdown
    const menuBtn = $("btn-export-menu");
    const menuList = $("export-menu-list");
    menuBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const willOpen = menuList.hidden;
      menuList.hidden = !willOpen;
      menuBtn.setAttribute("aria-expanded", String(willOpen));
    });
    document.addEventListener("click", () => {
      menuList.hidden = true;
      menuBtn.setAttribute("aria-expanded", "false");
    });
    menuList.querySelectorAll(".dropdown-item").forEach((item) => {
      item.addEventListener("click", () => {
        menuList.hidden = true;
        exportFiles(item.dataset.export);
      });
    });

    // Modal close helpers
    document.querySelectorAll("dialog.modal").forEach((dlg) => {
      dlg.querySelectorAll("[data-close-dialog]").forEach((btn) =>
        btn.addEventListener("click", () => dlg.close())
      );
      dlg.addEventListener("click", (e) => {
        if (e.target === dlg) dlg.close();
      });
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    initTheme();
    bindEvents();
    loadPresets();
  });
})();
