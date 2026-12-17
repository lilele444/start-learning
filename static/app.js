/**
 * HW-LAB v3 — Mastery-Gated Learning Coach
 * 4 Clean Views:
 *   1. today    — 今日唯一主攻任务 + 第 1 周 5 点通关墙 + 5 天日程（第 2~6 周通关解锁）
 *   2. practice — 极简刷题区（内嵌 1 分钟白话速懂卡抽屉 + 4 段式超易懂评改卡）
 *   3. study    — 白话速记卡（7 张 1 分钟图解卡）+ 每日笔记阅读器 + 短板与评改档案
 *   4. tools    — 工具箱（交互实验室 / 双板卡工程闭环 / 导师数据桥）
 */

const STAGE_GROUPS = [
  { id: "week1_drill", label: "🔥 第 1 周 · 白话巩固与通关测" },
  { id: "week1", label: "第 1 周 · 被动器件原题（5 题）" },
  { id: "remediation", label: "摸底定制回炉题（REM-01~04）" },
  { id: "diagnostic", label: "摸底诊断（DIAG-01~03）" },
  { id: "week2", label: "🔒 第 2 周 · 开关器件（通关第1周后主攻）" },
  { id: "week3", label: "🔒 第 3 周 · 运放比较器" },
  { id: "week4", label: "🔒 第 4 周 · 电源核心" },
  { id: "week5", label: "🔒 第 5 周 · 数字接口" },
  { id: "week6", label: "🔒 第 6 周 · 高速与排错" }
];

const app = {
  state: null,
  view: "today",
  stageFilter: "week1_drill",
  selectedQid: "W1P-01",
  studyTab: "concepts",
  selectedConceptId: "C1-IND",
  selectedNoteName: "",
  noteCache: {},
  noteViewMode: localStorage.getItem("hwlab_note_mode") || "split",
  noteSearch: "",
  noteDirty: false,
  noteSaveTimer: null,
  noteSaving: false,
  noteLastSavedAt: "",
  noteCreateOpen: false,
  quickNoteOpen: false,
  quickNoteTarget: "__daily__",
  toolsTab: "labs",
  weaknessFilter: "open",
  lastAiPrompt: "",
  timerHandle: null,
  timerSec: 0,
  draftSaveTimer: null,
  retryingQids: new Set(),
  revealedHints: new Set(),
  revealedRubrics: new Set(),
  openNoteQids: new Set(),
  openConceptDrawerQids: new Set(),
  qaOpen: false,
  qaStreaming: false,
  qaUnread: false,
  pollHandle: null,
  offline: false
};
window.app = app;

/* ---------- Utilities ---------- */
function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function fmtMultiline(str) {
  return esc(str).replace(/\n/g, "<br>");
}

// Upgraded safe Markdown renderer (GFM tables, fenced code, interactive checkboxes, inline math cleanup)
function renderSimpleMarkdown(md, opts = {}) {
  const interactiveTasks = Boolean(opts.interactiveTasks);
  const lines = String(md || "").replace(/\r\n/g, "\n").split("\n");
  let html = "";
  let inUl = false;
  let inOl = false;
  let inTaskList = false;
  let inCode = false;
  let codeLines = [];

  function closeLists() {
    if (inUl) { html += "</ul>"; inUl = false; }
    if (inOl) { html += "</ol>"; inOl = false; }
    if (inTaskList) { html += "</ul>"; inTaskList = false; }
  }
  function inlineFmt(s) {
    let out = esc(s);
    out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
    out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    out = out.replace(/~~([^~]+)~~/g, "<del>$1</del>");
    out = out.replace(/(^|[^\w*])\*([^*\n]+)\*(?=[^\w*]|$)/g, "$1<em>$2</em>");
    out = out.replace(/\$([^$]+)\$/g, (_, eq) => {
      const clean = eq
        .replace(/\\text\{([^}]+)\}/g, "$1")
        .replace(/\\mathbf\{([^}]+)\}/g, "$1")
        .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, "($1)/($2)")
        .replace(/\\sqrt\{([^}]+)\}/g, "√($1)")
        .replace(/\\cdot/g, "×")
        .replace(/\\times/g, "×")
        .replace(/\\Delta/g, "Δ")
        .replace(/\\theta/g, "θ")
        .replace(/\\pi/g, "π")
        .replace(/\\Omega/g, "Ω")
        .replace(/\\mu/g, "μ")
        .replace(/\\le/g, "≤")
        .replace(/\\ge/g, "≥")
        .replace(/\\approx/g, "≈");
      return `<code>${clean}</code>`;
    });
    return out;
  }
  function splitTableRow(rowStr) {
    let s = rowStr.trim();
    if (s.startsWith("|")) s = s.slice(1);
    if (s.endsWith("|")) s = s.slice(0, -1);
    return s.split("|").map((c) => c.trim());
  }
  function isTableSep(rowStr) {
    const cells = splitTableRow(rowStr);
    return cells.length >= 2 && cells.every((c) => /^:?-{3,}:?$/.test(c));
  }

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.trimEnd();
    const t = line.trim();

    if (t.startsWith("```")) {
      closeLists();
      if (!inCode) {
        inCode = true;
        codeLines = [];
      } else {
        html += `<pre><code>${esc(codeLines.join("\n"))}</code></pre>`;
        inCode = false;
        codeLines = [];
      }
      continue;
    }
    if (inCode) {
      codeLines.push(raw);
      continue;
    }

    if (!t) { closeLists(); continue; }
    if (t === "---" || t === "***") { closeLists(); html += "<hr/>"; continue; }

    // GFM Table block
    if (t.includes("|") && i + 1 < lines.length && isTableSep(lines[i + 1].trim())) {
      closeLists();
      const headers = splitTableRow(t);
      i += 1; // skip separator
      const rows = [];
      while (i + 1 < lines.length) {
        const nextT = lines[i + 1].trim();
        if (!nextT || !nextT.includes("|")) break;
        rows.push(splitTableRow(nextT));
        i += 1;
      }
      html += `
        <div class="plain-table-wrap">
          <table class="plain-table">
            <thead><tr>${headers.map((h) => `<th>${inlineFmt(h)}</th>`).join("")}</tr></thead>
            <tbody>${rows.map((r) => `<tr>${headers.map((_, ci) => `<td>${inlineFmt(r[ci] || "")}</td>`).join("")}</tr>`).join("")}</tbody>
          </table>
        </div>`;
      continue;
    }

    if (t.startsWith("# ")) { closeLists(); html += `<h1>${inlineFmt(t.slice(2))}</h1>`; continue; }
    if (t.startsWith("## ")) { closeLists(); html += `<h2>${inlineFmt(t.slice(3))}</h2>`; continue; }
    if (t.startsWith("### ")) { closeLists(); html += `<h3>${inlineFmt(t.slice(4))}</h3>`; continue; }
    if (t.startsWith("#### ")) { closeLists(); html += `<h4>${inlineFmt(t.slice(5))}</h4>`; continue; }
    if (t.startsWith("> ")) { closeLists(); html += `<blockquote>${inlineFmt(t.slice(2))}</blockquote>`; continue; }

    // Task checkboxes: - [ ] / - [x]
    const taskMatch = t.match(/^[-*]\s+\[([ xX])\]\s*(.*)$/);
    if (taskMatch) {
      if (inUl) { html += "</ul>"; inUl = false; }
      if (inOl) { html += "</ol>"; inOl = false; }
      if (!inTaskList) { html += '<ul class="note-task-list">'; inTaskList = true; }
      const checked = taskMatch[1].toLowerCase() === "x";
      const chkAttr = interactiveTasks
        ? `data-task-line="${i}"`
        : "disabled";
      html += `<li class="note-task-item ${checked ? "checked" : ""}"><input type="checkbox" ${checked ? "checked" : ""} ${chkAttr} /><span>${inlineFmt(taskMatch[2])}</span></li>`;
      continue;
    }

    if (t.startsWith("* ") || t.startsWith("- ")) {
      if (inOl) { html += "</ol>"; inOl = false; }
      if (inTaskList) { html += "</ul>"; inTaskList = false; }
      if (!inUl) { html += "<ul>"; inUl = true; }
      html += `<li>${inlineFmt(t.slice(2))}</li>`;
      continue;
    }
    if (/^\d+\.\s+/.test(t)) {
      if (inUl) { html += "</ul>"; inUl = false; }
      if (inTaskList) { html += "</ul>"; inTaskList = false; }
      if (!inOl) { html += "<ol>"; inOl = true; }
      html += `<li>${inlineFmt(t.replace(/^\d+\.\s+/, ""))}</li>`;
      continue;
    }
    closeLists();
    html += `<p>${inlineFmt(t)}</p>`;
  }
  if (inCode) {
    html += `<pre><code>${esc(codeLines.join("\n"))}</code></pre>`;
  }
  closeLists();
  return html;
}

function toast(msg, type = "info") {
  const box = document.getElementById("toast-container");
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 3800);
}

async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
    } else {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    toast("已复制评改口令，直接发给 Antigravity 即可！", "success");
  } catch {
    toast("复制失败，请手动选中复制", "warn");
  }
}

async function apiGet(url) {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function apiPost(url, body) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const data = await res.json();
  if (!res.ok || data.ok === false) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

/* ---------- Lightbox ---------- */
function openSchematicModal(key) {
  const data = window.getSchematicData?.(key);
  if (!data) return;
  const refSuffix = data.ref ? `  |  参考依据：${data.ref}` : "";
  document.getElementById("sch-modal-title").textContent = `${data.title}${refSuffix}`;
  document.getElementById("sch-modal-body").innerHTML = data.svg;
  document.getElementById("sch-modal").classList.add("open");
}
function bindSchematicZoom(root) {
  root.querySelectorAll("[data-zoom-sch]").forEach((btn) => {
    btn.addEventListener("click", () => openSchematicModal(btn.dataset.zoomSch));
  });
}

/* ---------- State Helpers ---------- */
function getReviewBySubId(subId) {
  return (app.state.reviews || []).find((r) => r.submission_id === subId) || null;
}
function getSubmissionsForQ(qid) {
  return (app.state.submissions || [])
    .filter((s) => s.question_id === qid)
    .sort((a, b) => (a.submitted_at < b.submitted_at ? 1 : -1));
}
function hasNonEmptyAnswer(ansObj) {
  if (!ansObj || typeof ansObj !== "object") return false;
  return Object.values(ansObj).some((v) => String(v || "").trim().length > 0);
}
function getLatestStatus(qid) {
  const subs = getSubmissionsForQ(qid);
  const draft = (app.state.drafts || {})[qid];
  if (subs.length === 0) {
    return draft && hasNonEmptyAnswer(draft.answers)
      ? { code: "draft", label: "草稿", badge: "badge-blue" }
      : { code: "todo", label: "未做", badge: "" };
  }
  const rev = getReviewBySubId(subs[0].id);
  if (!rev) return { code: "pending", label: "待评改", badge: "badge-amber" };
  if (rev.verdict === "mastered") return { code: "mastered", label: `${rev.score}分`, badge: "badge-green" };
  if (rev.verdict === "partial") return { code: "partial", label: `${rev.score}分`, badge: "badge-amber" };
  return { code: "gap", label: `${rev.score}分`, badge: "badge-red" };
}
function getConceptById(cid) {
  return (app.state.concepts || []).find((c) => c.id === cid) || null;
}

function computeStats() {
  const plan = app.state.study_plan || {};
  const w1 = (plan.weeks || []).find((w) => w.id === "week1") || { milestones: [], days: [] };
  const milestones = w1.milestones || [];
  const w1Mastered = milestones.filter((m) => m.status === "mastered").length;
  const w1Improving = milestones.filter((m) => m.status === "improving").length;
  const w1Pct = milestones.length ? Math.round(((w1Mastered + w1Improving * 0.45) / milestones.length) * 100) : 0;

  const reviewedSubs = new Set((app.state.reviews || []).map((r) => r.submission_id));
  const pendingSubs = (app.state.submissions || []).filter(
    (s) => s.status === "pending_review" && !reviewedSubs.has(s.id)
  );
  const openWeaknesses = (app.state.weaknesses || []).filter((w) => w.status !== "mastered");
  const w1DrillsTodo = (app.state.questions || []).filter(
    (q) => q.stage === "week1_drill" && getLatestStatus(q.id).code !== "mastered"
  );

  return { w1, milestones, w1Mastered, w1Total: milestones.length || 5, w1Pct, pendingSubs, openWeaknesses, w1DrillsTodo };
}

function buildPendingPrompt() {
  const { pendingSubs } = computeStats();
  if (!pendingSubs.length) {
    return "请读取我本地 HW-LAB 平台的最新记录，帮我安排下一步巩固。";
  }
  const qids = [...new Set(pendingSubs.map((s) => s.question_id))].join("、");
  return `我刚在本地 HW-LAB 提交了答题（${qids}），请读取并用超白话卡片帮我逐题评改！`;
}

function renderSourcesBlock(sources) {
  if (!sources || !sources.length) return "";
  const summaryTags = sources.map((s) => `${s.org} ${s.doc_id}`).join(" · ");
  return `
    <details class="quiet-drawer">
      <summary>📚 权威工程依据：${esc(summaryTags)}</summary>
      <div style="margin-top:8px;display:flex;flex-direction:column;gap:8px;">
        ${sources.map((s) => `
          <div style="font-size:12.8px;line-height:1.55;">
            <div><span class="badge badge-blue">${esc(s.org)} · ${esc(s.doc_id)}</span> <strong style="margin-left:4px;">${esc(s.title)}</strong></div>
            ${s.note ? `<div style="color:var(--text-muted);margin-top:2px;">${esc(s.note)}</div>` : ""}
          </div>`).join("")}
      </div>
    </details>`;
}

/* ---------- Reusable Plain-Language Card Renderer ---------- */
function renderPlainConceptBody(c, showSchematic = true) {
  if (!c) return "";
  const stepsHtml = (c.steps || []).map((st) => `
    <div class="plain-step">
      <div class="plain-step-head">${esc(st.head)}</div>
      <div class="plain-step-text">${fmtMultiline(st.text)}</div>
    </div>`).join("");

  const tableHtml = c.compare_table ? renderCompareTable(c.compare_table) : "";
  const remHtml = (c.remember || []).length
    ? `
      <div class="plain-remember">
        <div class="plain-remember-lbl">📌 今天只背这 ${c.remember.length} 条</div>
        <ul>${c.remember.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
      </div>`
    : "";

  return `
    <div class="plain-takeaway">${esc(c.one_liner)}</div>
    ${c.analogy ? `
      <div class="plain-analogy">
        <div class="plain-analogy-lbl">💡 生活大白话类比</div>
        <div>${fmtMultiline(c.analogy)}</div>
      </div>` : ""}
    ${showSchematic && c.schematic ? window.renderSchematic(c.schematic) : ""}
    ${stepsHtml ? `<div class="plain-steps">${stepsHtml}</div>` : ""}
    ${tableHtml}
    ${remHtml}
    ${showSchematic ? renderSourcesBlock(c.sources) : ""}
  `;
}

function renderCompareTable(tbl) {
  if (!tbl || !tbl.headers || !tbl.rows) return "";
  return `
    <div class="plain-table-wrap">
      <table class="plain-table">
        <thead><tr>${tbl.headers.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead>
        <tbody>
          ${tbl.rows.map((row) => `<tr>${row.map((cell) => `<td>${esc(cell)}</td>`).join("")}</tr>`).join("")}
        </tbody>
      </table>
    </div>`;
}

/* ---------- Sidebar & Live Sync ---------- */
function setBadge(id, text, cls = "") {
  const el = document.getElementById(id);
  if (!el) return;
  if (!text) { el.className = "nav-badge empty"; el.textContent = ""; }
  else { el.className = `nav-badge ${cls}`.trim(); el.textContent = text; }
}

function updateSidebar() {
  if (!app.state) return;
  const st = computeStats();
  document.getElementById("sb-w1-count").textContent = `${st.w1Mastered}/${st.w1Total}`;
  document.getElementById("sb-bar").style.width = `${st.w1Pct}%`;
  document.getElementById("sb-w1-tip").textContent =
    st.w1Mastered === st.w1Total ? "🎉 第 1 周已通关！" : "5 点全绿解锁第 2 周";
  document.getElementById("sb-pending").textContent = st.pendingSubs.length ? `待改 ${st.pendingSubs.length}` : "";

  const noteCount = (app.state.notes || []).length;
  const fpgaCount = (app.state.fpga_tasks || []).length;
  const pcbDrills = app.state.pcb_drills || [];
  const pcbDone = pcbDrills.filter((d) => app.state.pcb_progress?.attempts?.[d.id]?.status === "mastered").length;
  setBadge("nav-badge-practice", st.w1DrillsTodo.length ? `${st.w1DrillsTodo.length}题` : "", "alert");
  setBadge("nav-badge-fpga", fpgaCount ? `${fpgaCount}题` : "", "");
  setBadge("nav-badge-pcb", pcbDrills.length ? (pcbDone > 0 ? `${pcbDone}/${pcbDrills.length}` : `${pcbDrills.length}关`) : "", "");
  setBadge("nav-badge-notes", noteCount ? String(noteCount) : "", "");
  setBadge("nav-badge-weak", st.openWeaknesses.length ? String(st.openWeaknesses.length) : "", "danger");
  setBadge("nav-badge-pending", st.pendingSubs.length ? `${st.pendingSubs.length}待改` : "", "alert");

  document.querySelectorAll("#nav-list .nav-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.view === app.view);
  });
  document.getElementById("sync-dot").className = `sync-dot ${app.offline ? "offline" : ""}`;
  document.getElementById("sync-text").textContent = app.offline ? "本地服务离线" : `实时同步 · ${app.state.server_time.slice(11)}`;
}

async function fetchState(silent = false) {
  try {
    const prevReviews = app.state ? (app.state.reviews || []).length : 0;
    const prevMentorQa = app.state
      ? (app.state.qa_messages || []).filter((m) => m.source === "antigravity_mentor").length
      : 0;
    const data = await apiGet("/api/state");
    app.offline = false;
    app.state = data;
    if (!app.selectedNoteName && (data.notes || []).length) {
      app.selectedNoteName = data.notes[0].name;
    }
    const nextMentorQa = (data.qa_messages || []).filter((m) => m.source === "antigravity_mentor").length;
    if (!silent) {
      if ((data.reviews || []).length > prevReviews) {
        toast("🎉 导师发布了新的超白话评改，已自动同步！", "success");
      }
      if (nextMentorQa > prevMentorQa) {
        if (!app.qaOpen) app.qaUnread = true;
        toast("💬 Antigravity 导师刚回答了你的提问，点右下角问答框查看！", "success");
      }
    }
    updateSidebar();
    renderCurrentView();
    if (!app.qaStreaming) renderQaDrawerState();
  } catch {
    app.offline = true;
    updateSidebar();
  }
}

function startPolling() {
  if (app.pollHandle) clearInterval(app.pollHandle);
  app.pollHandle = setInterval(async () => {
    try {
      const v = await apiGet("/api/version");
      if (app.offline) { app.offline = false; await fetchState(true); return; }
      if (app.state && v.version !== app.state.version) {
        const tag = document.activeElement?.tagName;
        if (app.noteDirty || app.noteSaving || tag === "TEXTAREA" || tag === "INPUT") {
          app.state.version = v.version;
          if (!app.noteDirty && !app.noteSaving) {
            toast("导师端有更新，交完本题或点左下角「同步」即可查看！", "info");
          }
        } else {
          app.noteCache = {};
          await fetchState(false);
        }
      }
    } catch {
      app.offline = true;
      updateSidebar();
    }
  }, 3000);
}

/* ---------- Router ---------- */
async function flushPendingNoteSave() {
  if (app.noteSaveTimer) {
    clearTimeout(app.noteSaveTimer);
    app.noteSaveTimer = null;
  }
  if (!app.noteDirty || !app.selectedNoteName) return;
  const ta = document.getElementById("note-editor-ta");
  const md = ta ? ta.value : app.noteCache[app.selectedNoteName];
  if (typeof md !== "string") return;
  try {
    app.noteSaving = true;
    const res = await apiPost("/api/note/save", { name: app.selectedNoteName, markdown: md });
    app.noteCache[app.selectedNoteName] = md;
    app.noteDirty = false;
    app.noteLastSavedAt = new Date().toTimeString().slice(0, 8);
    if (app.state) {
      app.state.version = res.version;
      const item = (app.state.notes || []).find((n) => n.name === res.name);
      if (item) {
        item.title = res.title;
        item.updated_at = res.updated_at;
        item.char_count = res.char_count;
      }
    }
  } catch {
    // keep dirty flag if save failed
  } finally {
    app.noteSaving = false;
  }
}

async function switchView(view, opts = {}) {
  await flushPendingNoteSave();
  app.view = view;
  if (opts.stageFilter) app.stageFilter = opts.stageFilter;
  if (opts.qid) app.selectedQid = opts.qid;
  if (opts.studyTab) app.studyTab = opts.studyTab;
  if (opts.conceptId) app.selectedConceptId = opts.conceptId;
  if (opts.noteName) app.selectedNoteName = opts.noteName;
  if (opts.toolsTab) app.toolsTab = opts.toolsTab;
  updateSidebar();
  renderCurrentView();
}

function renderCurrentView() {
  if (!app.state) return;
  const main = document.getElementById("main-area");
  stopQuestionTimer();
  if (app.view === "today") renderToday(main);
  else if (app.view === "practice") renderPractice(main);
  else if (app.view === "fpga") window.renderFpgaTimingView?.(main);
  else if (app.view === "pcb") window.renderPcbDesignView?.(main);
  else if (app.view === "notes") renderNotesWorkspace(main);
  else if (app.view === "study") renderStudy(main);
  else if (app.view === "tools") renderTools(main);
  updateQaContextUI();
}

/* ---------- VIEW 1: TODAY (SINGLE-FOCUS MASTERY COACH) ---------- */
function renderToday(main) {
  const st = computeStats();
  const plan = app.state.study_plan || {};
  const days = st.w1.days || [];
  const activeDay = days.find((d) => d.id === plan.current_day_id) || days.find((d) => d.status === "active") || days[0];
  const latestMsg = (app.state.mentor_messages || [])[0];

  const pendingStrip = st.pendingSubs.length
    ? `
      <div class="hero-card warn" style="padding:14px 20px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
        <div><strong>📤 你有 ${st.pendingSubs.length} 题等待导师批改</strong> · 发口令给 Antigravity 即可拿到白话评改</div>
        <button class="btn btn-primary btn-sm" id="today-copy-prompt">📋 复制批改口令</button>
      </div>`
    : "";

  const heroCard = activeDay
    ? `
      <div class="hero-card">
        <div class="hero-tag">🧭 ${esc(activeDay.label)} · 预计 ${esc(plan.daily_minutes || "30-45 分钟")}</div>
        <h2 class="hero-title">${esc(activeDay.title)}</h2>
        <p class="hero-sub">${esc(activeDay.summary)}</p>
        ${(activeDay.tasks || []).length ? `
          <div class="task-mini-list">
            ${activeDay.tasks.map((t) => `<div>${esc(t)}</div>`).join("")}
          </div>` : ""}
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          ${activeDay.concept_id ? `<button class="btn btn-primary" id="hero-open-concept">① 先看 1 分钟白话速懂卡 →</button>` : ""}
          ${(activeDay.drill_ids || []).length ? `<button class="btn" id="hero-open-drill">② 去做今日巩固题 (${esc(activeDay.drill_ids[0])})</button>` : ""}
          <button class="btn btn-ghost" id="hero-open-note">📝 复看最新白话笔记</button>
        </div>
      </div>`
    : "";

  const milestoneRows = st.milestones.map((m) => {
    const icon = m.status === "mastered" ? "🟢" : m.status === "improving" ? "🟡" : "🔴";
    const statusText = m.status === "mastered" ? "已掌握" : m.status === "improving" ? "懂了大半" : "待攻克";
    const badgeCls = m.status === "mastered" ? "badge-green" : m.status === "improving" ? "badge-amber" : "badge-red";
    const firstDrill = (m.drills || [])[0] || "";
    return `
      <div class="milestone-row">
        <div style="display:flex;align-items:flex-start;gap:10px;min-width:0;flex:1;">
          <span class="milestone-dot">${icon}</span>
          <div style="min-width:0;">
            <div style="font-weight:600;font-size:13.8px;">${esc(m.title)}</div>
            <div style="font-size:12px;color:var(--text-dim);margin-top:2px;">计划：${esc(m.target_day)}</div>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
          <span class="badge ${badgeCls}">${statusText}</span>
          <button class="btn btn-sm btn-ghost" data-read-concept="${esc(m.concept_id)}">看白话卡</button>
          ${firstDrill ? `<button class="btn btn-sm" data-go-drill="${esc(firstDrill)}">练题</button>` : ""}
        </div>
      </div>`;
  }).join("");

  const dayRows = days.map((d) => {
    const isAct = activeDay && d.id === activeDay.id;
    const tag = d.status === "done" ? "✅" : isAct ? "🔥" : "⏳";
    return `
      <div class="day-row ${isAct ? "active" : ""} ${d.status === "done" ? "done" : ""}" data-select-day="${esc(d.id)}">
        <div>
          <div style="font-weight:700;font-size:13.2px;">${tag} ${esc(d.label)}</div>
          <div style="font-size:12.5px;color:var(--text-muted);margin-top:2px;">${esc(d.title)}</div>
        </div>
        ${isAct ? `<span class="badge badge-blue">当前聚焦</span>` : ""}
      </div>`;
  }).join("");

  const lockedWeeks = (plan.weeks || []).filter((w) => w.id !== "week1");

  main.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">今日学习 · 第 1 周稳扎稳打通关制</h1>
        <p class="page-desc">${esc(plan.principle || "先把第 1 周 5 个固定核心点彻底搞明白，全部变绿再进第 2 周。")}</p>
      </div>
    </div>

    ${pendingStrip}
    ${heroCard}

    <div class="grid-2">
      <div class="card">
        <div class="card-title">
          <span>🚦 第 1 周 5 个固定点通关墙</span>
          <span class="badge badge-blue">${st.w1Mastered}/${st.w1Total} 已掌握</span>
        </div>
        ${milestoneRows}
        <details class="quiet-drawer">
          <summary>查看后续第 2 ~ 6 周安排（通关第 1 周后解锁）</summary>
          <div style="margin-top:10px;display:flex;flex-direction:column;gap:8px;font-size:13px;color:var(--text-muted);">
            ${lockedWeeks.map((w) => `
              <div><strong>${w.unlocked ? "🔓" : "🔒"} ${esc(w.short)}</strong> — ${esc(w.pass_rule)}</div>`).join("")}
          </div>
        </details>
      </div>

      <div class="card">
        <div class="card-title">
          <span>📅 第 1 周分天攻克日程（点击可切换焦点）</span>
        </div>
        ${dayRows}
        ${latestMsg ? `
          <details class="quiet-drawer">
            <summary>💬 导师最新留言：${esc(latestMsg.title)}</summary>
            <div style="margin-top:8px;font-size:13px;color:var(--text-muted);">${fmtMultiline(latestMsg.body)}</div>
          </details>` : ""}
      </div>
    </div>
  `;

  main.querySelector("#today-copy-prompt")?.addEventListener("click", () => copyText(buildPendingPrompt()));
  main.querySelector("#hero-open-concept")?.addEventListener("click", () =>
    switchView("study", { studyTab: "concepts", conceptId: activeDay.concept_id })
  );
  main.querySelector("#hero-open-drill")?.addEventListener("click", () => {
    const qid = activeDay.drill_ids[0];
    const q = (app.state.questions || []).find((x) => x.id === qid);
    switchView("practice", { stageFilter: q ? q.stage : "week1_drill", qid });
  });
  main.querySelector("#hero-open-note")?.addEventListener("click", () => {
    const latest = (app.state.notes || [])[0];
    switchView("notes", latest ? { noteName: latest.name } : {});
  });
  main.querySelectorAll("[data-read-concept]").forEach((b) => {
    b.addEventListener("click", () => switchView("study", { studyTab: "concepts", conceptId: b.dataset.readConcept }));
  });
  main.querySelectorAll("[data-go-drill]").forEach((b) => {
    b.addEventListener("click", () => {
      const q = (app.state.questions || []).find((x) => x.id === b.dataset.goDrill);
      switchView("practice", { stageFilter: q ? q.stage : "week1_drill", qid: b.dataset.goDrill });
    });
  });
  main.querySelectorAll("[data-select-day]").forEach((row) => {
    row.addEventListener("click", async () => {
      try {
        await apiPost("/api/plan-update", { current_day_id: row.dataset.selectDay });
        await fetchState(true);
        toast("已切换当前聚焦日", "info");
      } catch (err) {
        toast(`切换失败：${err.message}`, "warn");
      }
    });
  });
}

/* ---------- VIEW 2: PRACTICE ARENA (WITH 1-MIN CONCEPT DRAWER & PLAIN REVIEWS) ---------- */
function stopQuestionTimer() {
  if (app.timerHandle) { clearInterval(app.timerHandle); app.timerHandle = null; }
}

function getFilteredQuestions() {
  const allQs = app.state.questions || [];
  if (app.stageFilter === "all") return allQs;
  if (app.stageFilter === "needs_retry") {
    return allQs.filter((q) => {
      const c = getLatestStatus(q.id).code;
      return c === "gap" || c === "partial";
    });
  }
  return allQs.filter((q) => q.stage === app.stageFilter);
}

function renderPractice(main) {
  const allQs = app.state.questions || [];
  const drafts = app.state.drafts || {};
  const draftCount = Object.entries(drafts).filter(([, d]) => hasNonEmptyAnswer(d.answers)).length;
  const filtered = getFilteredQuestions();

  let activeQ = filtered.find((q) => q.id === app.selectedQid) || filtered[0] || allQs[0];
  if (activeQ) app.selectedQid = activeQ.id;

  const stageOptions = [
    ...STAGE_GROUPS.filter((g) => allQs.some((q) => q.stage === g.id)).map((g) => {
      const cnt = allQs.filter((q) => q.stage === g.id).length;
      return `<option value="${g.id}" ${app.stageFilter === g.id ? "selected" : ""}>${esc(g.label)} (${cnt})</option>`;
    }),
    `<option value="needs_retry" ${app.stageFilter === "needs_retry" ? "selected" : ""}>🔁 错题回炉队列</option>`,
    `<option value="all" ${app.stageFilter === "all" ? "selected" : ""}>全部题目 (${allQs.length})</option>`
  ].join("");

  const listHtml = filtered.length
    ? filtered.map((q) => {
        const st = getLatestStatus(q.id);
        return `
          <button class="q-item ${activeQ && activeQ.id === q.id ? "active" : ""}" data-qid="${q.id}">
            <div class="q-item-top">
              <span class="q-id">${esc(q.id)}</span>
              ${st.code !== "todo" ? `<span class="badge ${st.badge}">${esc(st.label)}</span>` : `<span style="font-size:11px;color:var(--text-dim);">未做</span>`}
            </div>
            <div class="q-item-title">${esc(q.title)}</div>
          </button>`;
      }).join("")
    : `<div class="empty-state" style="padding:20px;">暂无题目</div>`;

  const postBanner = app.lastAiPrompt
    ? `
      <div class="hero-card success" style="padding:12px 18px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
        <span style="font-size:13.5px;"><strong>✅ 已提交到本地</strong> · 点击复制发给导师，立刻拿超白话评改</span>
        <div style="display:flex;gap:6px;">
          <button class="btn btn-success btn-sm" id="btn-copy-last-prompt">📋 复制口令</button>
          <button class="btn btn-sm btn-ghost" id="btn-dismiss-banner">关闭</button>
        </div>
      </div>`
    : "";

  const notesList = app.state.notes || [];
  const quickTargetOpts = [
    `<option value="__daily__" ${app.quickNoteTarget === "__daily__" ? "selected" : ""}>📅 今日学习笔记（自动创建/追加）</option>`,
    ...notesList.map((n) => `<option value="${esc(n.name)}" ${app.quickNoteTarget === n.name ? "selected" : ""}>📝 ${esc(n.name)}</option>`)
  ].join("");

  const quickCaptureHtml = app.quickNoteOpen
    ? `
      <div class="quick-capture-bar" id="quick-capture-bar">
        <div class="row-between">
          <div style="font-size:13px;font-weight:700;color:var(--primary);">
            📝 实时速记一笔 ${activeQ ? `<span class="badge badge-blue" style="margin-left:4px;">关联 ${esc(activeQ.id)}</span>` : ""}
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <select id="qn-target" style="width:auto;padding:4px 8px;font-size:12.2px;">${quickTargetOpts}</select>
            <button class="btn btn-sm btn-ghost" id="qn-open-notes">打开笔记页 →</button>
            <button class="btn btn-sm btn-ghost" id="qn-close">✕</button>
          </div>
        </div>
        <div class="quick-capture-row">
          <textarea id="qn-text" placeholder="写下刚搞懂的知识点、公式或避坑提醒...（Ctrl+Enter 立刻写入笔记）"></textarea>
          <button class="btn btn-primary" id="qn-submit" style="height:44px;">📌 写入笔记</button>
        </div>
      </div>`
    : "";

  main.innerHTML = `
    <div class="arena-toolbar">
      <div style="font-weight:700;font-size:17px;">🎯 刷题练手</div>
      <div class="header-actions">
        <button class="btn btn-sm ${app.quickNoteOpen ? "btn-primary" : ""}" id="btn-toggle-quick-note">📝 速记一笔</button>
        ${draftCount > 0 ? `<button class="btn btn-success btn-sm" id="btn-batch-submit">📦 打包提交草稿 (${draftCount})</button>` : ""}
        <button class="btn btn-sm" id="btn-copy-pending">📋 复制待评改口令</button>
      </div>
    </div>

    ${postBanner}
    ${quickCaptureHtml}

    <div class="arena-grid">
      <div class="q-rail">
        <select id="stage-select" aria-label="选择题目分组">${stageOptions}</select>
        <div class="q-list" id="q-list">${listHtml}</div>
      </div>
      <div class="q-workspace" id="q-workspace">
        ${activeQ ? buildQuestionWorkspace(activeQ) : `<div class="card empty-state">请选择左侧题目</div>`}
      </div>
    </div>
  `;

  main.querySelector("#stage-select")?.addEventListener("change", (e) => {
    app.stageFilter = e.target.value;
    const nextList = getFilteredQuestions();
    if (nextList.length) app.selectedQid = nextList[0].id;
    renderPractice(main);
  });
  main.querySelectorAll("#q-list .q-item").forEach((b) => {
    b.addEventListener("click", () => { app.selectedQid = b.dataset.qid; renderPractice(main); });
  });
  main.querySelector("#btn-copy-last-prompt")?.addEventListener("click", () => copyText(app.lastAiPrompt));
  main.querySelector("#btn-dismiss-banner")?.addEventListener("click", () => { app.lastAiPrompt = ""; renderPractice(main); });
  main.querySelector("#btn-copy-pending")?.addEventListener("click", () => copyText(buildPendingPrompt()));
  main.querySelector("#btn-batch-submit")?.addEventListener("click", () => submitAllDrafts());
  main.querySelector("#btn-toggle-quick-note")?.addEventListener("click", () => {
    app.quickNoteOpen = !app.quickNoteOpen;
    renderPractice(main);
    if (app.quickNoteOpen) document.getElementById("qn-text")?.focus();
  });
  main.querySelector("#qn-close")?.addEventListener("click", () => { app.quickNoteOpen = false; renderPractice(main); });
  main.querySelector("#qn-target")?.addEventListener("change", (e) => { app.quickNoteTarget = e.target.value; });
  main.querySelector("#qn-open-notes")?.addEventListener("click", () => {
    const tgt = app.quickNoteTarget && app.quickNoteTarget !== "__daily__" ? app.quickNoteTarget : "";
    switchView("notes", tgt ? { noteName: tgt } : {});
  });
  async function submitQuickNote() {
    const ta = main.querySelector("#qn-text");
    const txt = (ta?.value || "").trim();
    if (!txt) return toast("先写一句要记的内容吧！", "warn");
    try {
      const res = await apiPost("/api/note/append", {
        name: app.quickNoteTarget || "__daily__",
        source_tag: activeQ ? activeQ.id : "刷题速记",
        heading: activeQ ? activeQ.title.slice(0, 26) : "知识点速记",
        content: txt,
        create_daily_if_missing: true
      });
      app.noteCache[res.name] = res.markdown;
      app.selectedNoteName = res.name;
      app.state.version = res.version;
      ta.value = "";
      toast(`📌 已实时记入「${res.name}」！`, "success");
      await fetchState(true);
    } catch (err) {
      toast(`写入笔记失败：${err.message}`, "warn");
    }
  }
  main.querySelector("#qn-submit")?.addEventListener("click", submitQuickNote);
  main.querySelector("#qn-text")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      submitQuickNote();
    }
  });

  bindSchematicZoom(main);
  if (activeQ) bindQuestionWorkspaceEvents(activeQ, main);
}

function buildQuestionWorkspace(q) {
  const subs = getSubmissionsForQ(q.id);
  const latestSub = subs[0] || null;
  const latestRev = latestSub ? getReviewBySubId(latestSub.id) : null;
  const isRetrying = app.retryingQids.has(q.id);
  const showEditor = !latestSub || isRetrying;
  const draft = (app.state.drafts || {})[q.id] || { answers: {}, confidence: "unsure", stuck_note: "", elapsed_sec: 0 };
  const concept = q.concept_id ? getConceptById(q.concept_id) : null;
  const conceptOpen = app.openConceptDrawerQids.has(q.id);

  const specsHtml = (q.specs || []).length
    ? `
      <div class="specs-card">
        <div class="specs-title">📋 已知条件与参数</div>
        <div class="specs-grid">
          ${q.specs.map((s) => `<div class="spec-row"><span class="spec-k">${esc(s.k)}</span><span class="spec-v">${esc(s.v)}</span></div>`).join("")}
        </div>
      </div>`
    : "";

  const hintOpen = app.revealedHints.has(q.id);
  const rubricOpen = app.revealedRubrics.has(q.id);
  const noteOpen = app.openNoteQids.has(q.id) || Boolean(draft.stuck_note);

  let answerCardHtml = "";
  if (showEditor) {
    const partsHtml = (q.parts || []).map((p) => `
      <div class="part-block">
        <label class="part-label" for="ans-${p.id}">${esc(p.label)} ${esc(p.prompt)}</label>
        <textarea id="ans-${p.id}" data-part-id="${p.id}" placeholder="${esc(p.placeholder || "用大白话写下你的想法或算式，不用怕写错...")}">${esc(draft.answers?.[p.id] || "")}</textarea>
      </div>`).join("");

    answerCardHtml = `
      <div class="card">
        <div class="row-between">
          <strong>✍️ 你的作答 ${isRetrying ? '<span class="badge badge-blue">重做</span>' : ""}</strong>
          <span style="font-family:var(--font-mono);font-size:12px;color:var(--text-dim);">
            <span id="draft-status">${draft.updated_at ? `已存草稿 ${draft.updated_at.slice(11)}` : "自动保存"}</span> · <span id="q-timer">00:00</span>
          </span>
        </div>
        ${partsHtml}
        <div class="row-between mt-16" style="padding-top:12px;border-top:1px solid var(--border);">
          <div class="confidence-group" id="conf-group">
            <button type="button" class="conf-btn ${draft.confidence === "confident" ? "active-confident" : ""}" data-conf="confident">稳拿</button>
            <button type="button" class="conf-btn ${draft.confidence === "unsure" ? "active-unsure" : ""}" data-conf="unsure">有点虚</button>
            <button type="button" class="conf-btn ${draft.confidence === "stuck" ? "active-stuck" : ""}" data-conf="stuck">完全卡壳</button>
          </div>
          <div style="display:flex;gap:6px;">
            <button type="button" class="btn btn-sm btn-ghost" id="btn-toggle-hint">${hintOpen ? "隐藏提示" : "💡 思路提示"}</button>
            <button type="button" class="btn btn-sm btn-ghost" id="btn-toggle-note">${noteOpen ? "收起疑问" : "💬 问导师"}</button>
          </div>
        </div>
        ${noteOpen ? `<div class="mt-12"><input type="text" id="stuck-note" value="${esc(draft.stuck_note || "")}" placeholder="哪里没看懂直接写在这，我评改时专门用大白话拆给你听..." /></div>` : ""}
        ${hintOpen && q.hint ? `<div class="hint-box mt-12"><strong>思路引导：</strong>${esc(q.hint)}</div>` : ""}
        <div class="row-between mt-16">
          <div>${isRetrying ? `<button type="button" class="btn btn-sm btn-ghost" id="btn-cancel-retry">取消重做</button>` : ""}</div>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn" id="btn-save-draft">存草稿</button>
            <button type="button" class="btn btn-primary" id="btn-submit-one">提交给导师评改</button>
          </div>
        </div>
      </div>`;
  } else {
    const ansHtml = (q.parts || []).map((p) => `
      <div style="margin-bottom:10px;">
        <div style="font-size:13px;color:var(--text-muted);font-weight:600;">${esc(p.label)} ${esc(p.prompt)}</div>
        <div style="background:var(--bg-subtle);padding:9px 12px;border-radius:8px;margin-top:4px;">${fmtMultiline(latestSub.answers?.[p.id] || "（未填写）")}</div>
      </div>`).join("");

    answerCardHtml = `
      <div class="card">
        <div class="row-between" style="margin-bottom:10px;">
          <div style="display:flex;align-items:center;gap:8px;">
            <strong>📝 你的提交（${esc(latestSub.id)}）</strong>
            <span class="badge ${latestRev ? "badge-green" : "badge-amber"}">${latestRev ? "已评改" : "等待导师评改"}</span>
          </div>
          <div style="display:flex;gap:6px;">
            <button class="btn btn-sm" id="btn-retry-q">🔁 重做本题</button>
            <button class="btn btn-sm btn-ghost" id="btn-toggle-rubric">${rubricOpen ? "隐藏要点" : "参考要点"}</button>
          </div>
        </div>
        ${ansHtml}
        ${latestSub.stuck_note ? `<div style="font-size:13px;color:var(--warn);"><strong>你的疑问：</strong>${esc(latestSub.stuck_note)}</div>` : ""}
        ${rubricOpen && (q.mentor_rubric || []).length ? `
          <div class="rubric-box mt-12">
            <strong>参考自检要点：</strong>
            <ul class="bullet-list" style="margin-top:4px;">${q.mentor_rubric.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>
          </div>` : ""}
      </div>`;
  }

  return `
    <div class="card">
      <div class="q-breadcrumb">
        <span><strong>${esc(q.id)}</strong> · ${esc(q.category)} · ${esc(q.difficulty)}</span>
        <div style="display:flex;gap:6px;align-items:center;">
          ${concept ? `<button class="btn btn-sm ${conceptOpen ? "btn-primary" : ""}" id="btn-toggle-concept">${conceptOpen ? "📖 收起白话原理卡" : "📖 先看 1 分钟白话卡"}</button>` : ""}
          <button class="btn btn-sm btn-ghost" id="btn-prev-q">← 上一题</button>
          <button class="btn btn-sm btn-ghost" id="btn-next-q">下一题 →</button>
        </div>
      </div>
      <h2 style="margin:10px 0 4px;font-size:18.5px;line-height:1.35;">${esc(q.title)}</h2>
      ${q.schematic ? window.renderSchematic(q.schematic) : ""}
      ${specsHtml}
      <div class="prompt-text">${fmtMultiline(q.prompt)}</div>
      ${renderSourcesBlock(q.sources)}
    </div>

    ${concept && conceptOpen ? `
      <div class="concept-drawer">
        <div class="row-between" style="margin-bottom:10px;">
          <strong>📘 1 分钟白话速懂卡 · ${esc(concept.title)}</strong>
          <button class="btn btn-sm btn-ghost" id="btn-close-concept">✕ 收起</button>
        </div>
        ${renderPlainConceptBody(concept, false)}
      </div>` : ""}

    ${latestRev ? buildReviewCard(latestRev) : ""}
    ${answerCardHtml}
  `;
}

// Upgraded Plain-Language 4-Block Review Card Renderer (with graceful fallback for older reviews)
function buildReviewCard(rev) {
  const vClass = rev.verdict === "gap" ? "verdict-gap" : rev.verdict === "partial" ? "verdict-partial" : "";
  const vText = rev.verdict === "mastered" ? "已掌握" : rev.verdict === "partial" ? "懂了大半" : "待补强";
  const vBadge = rev.verdict === "mastered" ? "badge-green" : rev.verdict === "partial" ? "badge-amber" : "badge-red";
  const scoreColor = rev.score >= 80 ? "var(--success)" : rev.score >= 60 ? "var(--warn)" : "var(--danger)";

  const isStructured = Boolean(rev.one_line_takeaway || (rev.steps && rev.steps.length));
  let bodyHtml = "";

  if (isStructured) {
    bodyHtml = `
      ${rev.one_line_takeaway ? `<div class="plain-takeaway mt-12">${esc(rev.one_line_takeaway)}</div>` : ""}
      ${rev.analogy ? `
        <div class="plain-analogy">
          <div class="plain-analogy-lbl">💡 生活大白话类比</div>
          <div>${fmtMultiline(rev.analogy)}</div>
        </div>` : ""}
      ${(rev.steps || []).length ? `
        <div class="plain-steps">
          ${rev.steps.map((s) => `
            <div class="plain-step">
              <div class="plain-step-head">${esc(s.head)}</div>
              <div class="plain-step-text">${fmtMultiline(s.text)}</div>
            </div>`).join("")}
        </div>` : ""}
      ${rev.compare_table ? renderCompareTable(rev.compare_table) : ""}
      ${(rev.remember || []).length ? `
        <div class="plain-remember">
          <div class="plain-remember-lbl">📌 核心记住这几条就够</div>
          <ul>${rev.remember.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
        </div>` : ""}
    `;
  } else {
    bodyHtml = `
      ${(rev.exposed_issues || []).length ? `
        <div class="review-section">
          <h4>⚠️ 本次暴露的问题</h4>
          <ul class="bullet-list">${rev.exposed_issues.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
        </div>` : ""}
      ${rev.detailed_critique ? `<div class="review-section"><h4>🔍 评改解析</h4><div>${fmtMultiline(rev.detailed_critique)}</div></div>` : ""}
      ${rev.physical_intuition ? `<div class="plain-remember"><div class="plain-remember-lbl">💡 一句话口诀</div><div>${fmtMultiline(rev.physical_intuition)}</div></div>` : ""}
    `;
  }

  return `
    <div class="card review-card ${vClass}">
      <div class="row-between">
        <div>
          <strong style="font-size:15.5px;">🩺 导师超白话评改</strong>
          <span class="badge ${vBadge}" style="margin-left:8px;">${vText}</span>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <button type="button" class="btn btn-sm btn-ghost" id="btn-clip-review-note" title="把这道题的一句话总结与必背要点收藏进今日笔记">📌 收藏要点入笔记</button>
          <span class="score-pill" style="color:${scoreColor};">${rev.score ?? "-"} 分</span>
        </div>
      </div>

      ${bodyHtml}

      ${(rev.interview_followups || []).length || rev.project_tip ? `
        <details class="quiet-drawer">
          <summary>进阶选看：面试追问 & 联动双板卡建议</summary>
          ${(rev.interview_followups || []).length ? `<ul class="bullet-list" style="margin-top:8px;font-size:13.2px;">${rev.interview_followups.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
          ${rev.project_tip ? `<div style="margin-top:8px;font-size:13.2px;"><strong>🛠️ 项目建议：</strong>${fmtMultiline(rev.project_tip)}</div>` : ""}
        </details>` : ""}

      ${rev.follow_up_question_id ? `
        <div class="mt-12">
          <button class="btn btn-primary btn-sm" data-jump-qid="${esc(rev.follow_up_question_id)}">🎯 去做对应巩固题 (${esc(rev.follow_up_question_id)}) →</button>
        </div>` : ""}
    </div>`;
}

function bindQuestionWorkspaceEvents(q, main) {
  const allQs = app.state.questions || [];
  const filtered = getFilteredQuestions();
  const idx = filtered.findIndex((item) => item.id === q.id);

  main.querySelector("#btn-prev-q")?.addEventListener("click", () => { if (idx > 0) { app.selectedQid = filtered[idx - 1].id; renderPractice(main); } });
  main.querySelector("#btn-next-q")?.addEventListener("click", () => { if (idx >= 0 && idx < filtered.length - 1) { app.selectedQid = filtered[idx + 1].id; renderPractice(main); } });
  main.querySelectorAll("[data-jump-qid]").forEach((b) => {
    b.addEventListener("click", () => {
      const target = allQs.find((x) => x.id === b.dataset.jumpQid);
      switchView("practice", { stageFilter: target ? target.stage : "all", qid: b.dataset.jumpQid });
    });
  });

  main.querySelector("#btn-toggle-concept")?.addEventListener("click", () => {
    if (app.openConceptDrawerQids.has(q.id)) app.openConceptDrawerQids.delete(q.id);
    else app.openConceptDrawerQids.add(q.id);
    renderPractice(main);
  });
  main.querySelector("#btn-close-concept")?.addEventListener("click", () => {
    app.openConceptDrawerQids.delete(q.id);
    renderPractice(main);
  });
  main.querySelector("#btn-retry-q")?.addEventListener("click", () => { app.retryingQids.add(q.id); renderPractice(main); });
  main.querySelector("#btn-toggle-rubric")?.addEventListener("click", () => {
    if (app.revealedRubrics.has(q.id)) app.revealedRubrics.delete(q.id);
    else app.revealedRubrics.add(q.id);
    renderPractice(main);
  });
  main.querySelector("#btn-clip-review-note")?.addEventListener("click", async () => {
    const subs = getSubmissionsForQ(q.id);
    const rev = subs[0] ? getReviewBySubId(subs[0].id) : null;
    if (!rev) return;
    const lines = [];
    if (rev.one_line_takeaway) lines.push(`> **一句话结论**：${rev.one_line_takeaway}`);
    else if (rev.physical_intuition) lines.push(`> **核心直觉**：${rev.physical_intuition}`);
    if (rev.analogy) lines.push(`- **生活类比**：${rev.analogy.replace(/\n+/g, " ")}`);
    (rev.remember || []).forEach((r) => lines.push(`- ✅ ${r}`));
    if (!lines.length && rev.detailed_critique) lines.push(rev.detailed_critique.slice(0, 300));
    try {
      const res = await apiPost("/api/note/append", {
        name: app.quickNoteTarget || "__daily__",
        source_tag: `${q.id} (${rev.score ?? "-"}分)`,
        heading: q.title,
        content: lines.join("\n"),
        create_daily_if_missing: true
      });
      app.noteCache[res.name] = res.markdown;
      app.selectedNoteName = res.name;
      app.state.version = res.version;
      toast(`📌 已收藏「${q.id}」核心要点到 ${res.name}！`, "success");
      await fetchState(true);
    } catch (err) {
      toast(`收藏失败：${err.message}`, "warn");
    }
  });

  const timerEl = main.querySelector("#q-timer");
  if (!timerEl) return;

  const draft = (app.state.drafts || {})[q.id] || { confidence: "unsure", elapsed_sec: 0 };
  let confidence = draft.confidence || "unsure";
  app.timerSec = draft.elapsed_sec || 0;
  const fmtTime = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  timerEl.textContent = fmtTime(app.timerSec);
  app.timerHandle = setInterval(() => {
    app.timerSec++;
    const el = document.getElementById("q-timer");
    if (el) el.textContent = fmtTime(app.timerSec);
  }, 1000);

  function collectPayload() {
    const answers = {};
    main.querySelectorAll("textarea[data-part-id]").forEach((ta) => { answers[ta.dataset.partId] = ta.value; });
    const stuckNote = main.querySelector("#stuck-note")?.value ?? (draft.stuck_note || "");
    return { question_id: q.id, answers, confidence, stuck_note: stuckNote, elapsed_sec: app.timerSec };
  }

  async function saveDraftQuiet(showToast = false) {
    const payload = collectPayload();
    try {
      const res = await apiPost("/api/draft", payload);
      app.state.version = res.version;
      app.state.drafts = app.state.drafts || {};
      app.state.drafts[q.id] = { ...payload, updated_at: new Date().toTimeString().slice(0, 8) };
      const stEl = document.getElementById("draft-status");
      if (stEl) stEl.textContent = `已存草稿 ${new Date().toTimeString().slice(0, 8)}`;
      if (showToast) { toast("草稿已保存", "info"); updateSidebar(); }
    } catch (err) {
      if (showToast) toast(`保存失败：${err.message}`, "warn");
    }
  }

  function scheduleDraftSave() {
    if (app.draftSaveTimer) clearTimeout(app.draftSaveTimer);
    app.draftSaveTimer = setTimeout(() => saveDraftQuiet(false), 600);
  }

  main.querySelectorAll("textarea[data-part-id], #stuck-note").forEach((el) => el.addEventListener("input", scheduleDraftSave));
  main.querySelectorAll("#conf-group .conf-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      confidence = btn.dataset.conf;
      main.querySelectorAll("#conf-group .conf-btn").forEach((b) => {
        b.className = `conf-btn ${b.dataset.conf === confidence ? "active-" + confidence : ""}`;
      });
      scheduleDraftSave();
    });
  });
  main.querySelector("#btn-toggle-hint")?.addEventListener("click", () => {
    if (app.revealedHints.has(q.id)) app.revealedHints.delete(q.id);
    else app.revealedHints.add(q.id);
    saveDraftQuiet(false).then(() => renderPractice(main));
  });
  main.querySelector("#btn-toggle-note")?.addEventListener("click", () => {
    if (app.openNoteQids.has(q.id)) app.openNoteQids.delete(q.id);
    else app.openNoteQids.add(q.id);
    saveDraftQuiet(false).then(() => renderPractice(main));
  });
  main.querySelector("#btn-cancel-retry")?.addEventListener("click", () => { app.retryingQids.delete(q.id); renderPractice(main); });
  main.querySelector("#btn-save-draft")?.addEventListener("click", () => saveDraftQuiet(true));
  main.querySelector("#btn-submit-one")?.addEventListener("click", async () => {
    const payload = collectPayload();
    if (!hasNonEmptyAnswer(payload.answers) && payload.confidence !== "stuck") {
      toast("先写下你的想法；实在不会请点「完全卡壳」再提交。", "warn");
      return;
    }
    try {
      const res = await apiPost("/api/submit", payload);
      app.retryingQids.delete(q.id);
      app.lastAiPrompt = res.ai_prompt;
      toast(`已提交 ${q.id}！`, "success");
      await fetchState(true);
    } catch (err) {
      toast(`提交失败：${err.message}`, "warn");
    }
  });
}

async function submitAllDrafts() {
  const drafts = app.state.drafts || {};
  const items = Object.entries(drafts)
    .filter(([, d]) => hasNonEmptyAnswer(d.answers) || d.confidence === "stuck")
    .map(([qid, d]) => ({
      question_id: qid, answers: d.answers || {}, confidence: d.confidence || "unsure",
      stuck_note: d.stuck_note || "", elapsed_sec: d.elapsed_sec || 0
    }));
  if (!items.length) return toast("当前没有可提交的草稿", "warn");
  try {
    const res = await apiPost("/api/submit", { items });
    items.forEach((it) => app.retryingQids.delete(it.question_id));
    app.lastAiPrompt = res.ai_prompt;
    toast(`已打包提交 ${items.length} 题！`, "success");
    await fetchState(true);
  } catch (err) {
    toast(`提交失败：${err.message}`, "warn");
  }
}

/* ---------- VIEW 3A: LIVE EDITABLE NOTES WORKSPACE ---------- */
async function renderNotesWorkspace(main) {
  const allNotes = app.state.notes || [];
  const q = (app.noteSearch || "").trim().toLowerCase();
  const notes = q
    ? allNotes.filter((n) => n.title.toLowerCase().includes(q) || n.name.toLowerCase().includes(q))
    : allNotes;

  let activeName = allNotes.some((n) => n.name === app.selectedNoteName)
    ? app.selectedNoteName
    : (allNotes[0]?.name || "");
  app.selectedNoteName = activeName;
  const activeMeta = allNotes.find((n) => n.name === activeName) || null;

  const listHtml = notes.length
    ? notes.map((n) => `
        <button class="q-item ${n.name === activeName ? "active" : ""}" data-note="${esc(n.name)}">
          <div class="q-item-title" style="font-weight:600;" data-note-title="${esc(n.name)}">📝 ${esc(n.title)}</div>
          <div class="note-item-meta">
            <span data-note-upd="${esc(n.name)}">${esc(n.updated_at)}</span>
            <span data-note-chars="${esc(n.name)}">${n.char_count ?? 0} 字</span>
          </div>
        </button>`).join("")
    : `<div class="empty-state" style="padding:18px 10px;font-size:12.8px;">${q ? "没有匹配的笔记" : "暂无笔记，点上方「今日笔记」开始记录"}</div>`;

  const createPanelHtml = app.noteCreateOpen
    ? `
      <div class="note-create-panel" id="note-create-panel">
        <div class="row-between">
          <strong style="font-size:13px;">✨ 新建笔记</strong>
          <button class="btn btn-sm btn-ghost" id="nc-close" style="padding:2px 6px;">✕</button>
        </div>
        <div>
          <label for="nc-template">起步模板</label>
          <select id="nc-template">
            <option value="daily">📅 今日学习日志（做题 + 知识点 + 待办）</option>
            <option value="concept">💡 单知识点深挖笔记（白话 + 公式 + 红线）</option>
            <option value="debug">🛠️ 板卡实测与排错日志（81路 / Zynq）</option>
            <option value="blank">📄 空白 Markdown 笔记</option>
          </select>
        </div>
        <div>
          <label for="nc-title">笔记标题 / 主题</label>
          <input type="text" id="nc-title" placeholder="例如：Buck 纹波与热回路笔记" />
        </div>
        <div>
          <label for="nc-name">文件名（选填，自动补 .md）</label>
          <input type="text" id="nc-name" placeholder="留空按标题自动命名" />
        </div>
        <button class="btn btn-primary btn-sm" id="nc-submit" style="justify-content:center;">创建并立即编辑</button>
      </div>`
    : "";

  const mode = app.noteViewMode || "split";
  const showFmt = mode !== "preview";

  main.innerHTML = `
    <div class="page-header" style="margin-bottom:14px;">
      <div>
        <h1 class="page-title">📝 我的实时学习笔记</h1>
        <p class="page-desc">直接编辑本地 Markdown 笔记（初始笔记已载入），实时自动保存，刷题和提问内容也能一键收进这里。</p>
      </div>
    </div>

    <div class="notes-layout">
      <div class="notes-rail">
        <div class="notes-rail-actions">
          <button class="btn btn-primary btn-sm" id="btn-note-daily" style="flex:1;justify-content:center;">📅 今日笔记</button>
          <button class="btn btn-sm ${app.noteCreateOpen ? "btn-primary" : ""}" id="btn-note-new">➕ 新建</button>
        </div>
        ${createPanelHtml}
        <input type="text" class="note-search-input" id="note-search-input" value="${esc(app.noteSearch)}" placeholder="🔍 搜索笔记标题或文件名..." />
        <div class="note-list" id="note-list">${listHtml}</div>
      </div>

      <div class="card note-workspace-card">
        ${activeName ? `
          <div class="note-topbar">
            <div class="note-file-meta">
              <span class="note-filename" id="note-cur-filename">${esc(activeName)}</span>
              <span class="note-save-pill saved" id="note-save-pill">✅ 已就绪</span>
            </div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <div class="note-mode-group" role="group" aria-label="视图切换">
                <button type="button" class="note-mode-btn ${mode === "edit" ? "active" : ""}" data-nmode="edit">✏️ 编辑</button>
                <button type="button" class="note-mode-btn ${mode === "split" ? "active" : ""}" data-nmode="split">◫ 分屏</button>
                <button type="button" class="note-mode-btn ${mode === "preview" ? "active" : ""}" data-nmode="preview">📖 预览</button>
              </div>
              <button type="button" class="btn btn-sm" id="btn-note-save" title="立即保存 (Ctrl+S)">💾 保存</button>
              <button type="button" class="btn btn-sm btn-ghost" id="btn-note-rename" title="重命名笔记">✏️ 改名</button>
              <button type="button" class="btn btn-sm btn-ghost" id="btn-note-export" title="下载 .md 文件">⬇️</button>
              <button type="button" class="btn btn-sm btn-ghost" id="btn-note-delete" title="移入回收站">🗑️</button>
            </div>
          </div>

          <div class="note-fmt-bar" id="note-fmt-bar" style="${showFmt ? "" : "display:none;"}">
            <button type="button" class="note-fmt-btn" data-fmt="h2">H2 标题</button>
            <button type="button" class="note-fmt-btn" data-fmt="bold">B 加粗</button>
            <button type="button" class="note-fmt-btn" data-fmt="code">&lt;/&gt; 代码</button>
            <button type="button" class="note-fmt-btn" data-fmt="todo">☑ 待办</button>
            <button type="button" class="note-fmt-btn" data-fmt="table">📊 表格</button>
            <span class="note-fmt-sep"></span>
            <button type="button" class="note-fmt-btn" data-fmt="kp">💡 知识点卡</button>
            <button type="button" class="note-fmt-btn" data-fmt="pitfall">⚠️ 易错坑</button>
            <button type="button" class="note-fmt-btn" data-fmt="time">🕒 时间戳</button>
          </div>

          <div class="note-split mode-${esc(mode)}" id="note-split">
            <div class="note-editor-pane">
              <textarea id="note-editor-ta" class="note-textarea" spellcheck="false" placeholder="开始实时记录今天做的题目、刚搞懂的原理、公式推导或画板灵感..."></textarea>
            </div>
            <div class="note-preview-pane">
              <div class="note-body" id="note-preview-box">正在加载笔记...</div>
            </div>
          </div>

          <div class="note-statusbar">
            <span>本地文件：<code>notes/${esc(activeName)}</code></span>
            <span id="note-metrics">${activeMeta ? `${activeMeta.char_count ?? 0} 字 · 更新 ${activeMeta.updated_at}` : ""} · 自动保存 (Ctrl+S)</span>
          </div>
        ` : `<div class="empty-state">还没有本地笔记，点击左上角「📅 今日笔记」立即创建第一篇！</div>`}
      </div>
    </div>
  `;

  // Sidebar actions
  main.querySelector("#btn-note-daily")?.addEventListener("click", async () => {
    await flushPendingNoteSave();
    try {
      const res = await apiPost("/api/note/create", { template: "daily", open_if_exists: true });
      app.noteCache[res.name] = res.markdown;
      app.selectedNoteName = res.name;
      app.noteCreateOpen = false;
      toast(res.existed ? `已打开今日笔记：${res.name}` : `✨ 已创建今日学习笔记：${res.name}`, "success");
      await fetchState(true);
      document.getElementById("note-editor-ta")?.focus();
    } catch (err) {
      toast(`打开今日笔记失败：${err.message}`, "warn");
    }
  });

  main.querySelector("#btn-note-new")?.addEventListener("click", () => {
    app.noteCreateOpen = !app.noteCreateOpen;
    renderNotesWorkspace(main);
    if (app.noteCreateOpen) document.getElementById("nc-title")?.focus();
  });
  main.querySelector("#nc-close")?.addEventListener("click", () => {
    app.noteCreateOpen = false;
    renderNotesWorkspace(main);
  });
  main.querySelector("#nc-submit")?.addEventListener("click", async () => {
    await flushPendingNoteSave();
    const template = document.getElementById("nc-template")?.value || "daily";
    const title = (document.getElementById("nc-title")?.value || "").trim();
    const name = (document.getElementById("nc-name")?.value || "").trim();
    try {
      const res = await apiPost("/api/note/create", { template, title, name, open_if_exists: false });
      app.noteCache[res.name] = res.markdown;
      app.selectedNoteName = res.name;
      app.noteCreateOpen = false;
      toast(`✨ 已新建笔记：${res.name}`, "success");
      await fetchState(true);
      document.getElementById("note-editor-ta")?.focus();
    } catch (err) {
      toast(`创建失败：${err.message}`, "warn");
    }
  });

  const searchInput = main.querySelector("#note-search-input");
  searchInput?.addEventListener("input", (e) => {
    app.noteSearch = e.target.value;
    const ql = app.noteSearch.trim().toLowerCase();
    const listEl = main.querySelector("#note-list");
    if (!listEl) return;
    const filteredList = (app.state.notes || []).filter(
      (n) => !ql || n.title.toLowerCase().includes(ql) || n.name.toLowerCase().includes(ql)
    );
    listEl.innerHTML = filteredList.length
      ? filteredList.map((n) => `
          <button class="q-item ${n.name === app.selectedNoteName ? "active" : ""}" data-note="${esc(n.name)}">
            <div class="q-item-title" style="font-weight:600;" data-note-title="${esc(n.name)}">📝 ${esc(n.title)}</div>
            <div class="note-item-meta">
              <span data-note-upd="${esc(n.name)}">${esc(n.updated_at)}</span>
              <span data-note-chars="${esc(n.name)}">${n.char_count ?? 0} 字</span>
            </div>
          </button>`).join("")
      : `<div class="empty-state" style="padding:18px 10px;font-size:12.8px;">没有匹配的笔记</div>`;
    bindNoteListClicks();
  });

  function bindNoteListClicks() {
    main.querySelectorAll("#note-list [data-note]").forEach((b) => {
      b.addEventListener("click", async () => {
        if (b.dataset.note === app.selectedNoteName) return;
        await flushPendingNoteSave();
        app.selectedNoteName = b.dataset.note;
        renderNotesWorkspace(main);
      });
    });
  }
  bindNoteListClicks();

  if (!activeName) return;

  const ta = main.querySelector("#note-editor-ta");
  const previewBox = main.querySelector("#note-preview-box");
  const savePill = main.querySelector("#note-save-pill");
  const metricsEl = main.querySelector("#note-metrics");
  const splitEl = main.querySelector("#note-split");
  const fmtBar = main.querySelector("#note-fmt-bar");

  function setSavePill(state, text) {
    if (!savePill) return;
    savePill.className = `note-save-pill ${state}`;
    savePill.textContent = text;
  }

  function syncPreviewAndMetrics(mdText) {
    if (previewBox) {
      previewBox.innerHTML = renderSimpleMarkdown(mdText, { interactiveTasks: true });
      previewBox.querySelectorAll('input[type="checkbox"][data-task-line]').forEach((chk) => {
        chk.addEventListener("change", () => {
          const lineIdx = parseInt(chk.dataset.taskLine, 10);
          const lines = ta.value.replace(/\r\n/g, "\n").split("\n");
          if (lineIdx >= 0 && lineIdx < lines.length) {
            lines[lineIdx] = chk.checked
              ? lines[lineIdx].replace(/^(\s*[-*]\s+)\[ \]/, "$1[x]")
              : lines[lineIdx].replace(/^(\s*[-*]\s+)\[[xX]\]/, "$1[ ]");
            ta.value = lines.join("\n");
            app.noteCache[activeName] = ta.value;
            app.noteDirty = true;
            syncPreviewAndMetrics(ta.value);
            saveActiveNote(false);
          }
        });
      });
    }
    if (metricsEl) {
      const lineCnt = mdText ? mdText.split("\n").length : 0;
      metricsEl.textContent = `${mdText.length} 字 · ${lineCnt} 行 · 输入自动保存 (Ctrl+S)`;
    }
  }

  async function saveActiveNote(showToast = false) {
    if (!ta) return;
    if (app.noteSaveTimer) {
      clearTimeout(app.noteSaveTimer);
      app.noteSaveTimer = null;
    }
    const md = ta.value;
    app.noteCache[activeName] = md;
    app.noteSaving = true;
    setSavePill("dirty", "⏳ 保存中...");
    try {
      const res = await apiPost("/api/note/save", { name: activeName, markdown: md });
      app.noteDirty = false;
      app.noteLastSavedAt = new Date().toTimeString().slice(0, 8);
      if (app.state) {
        app.state.version = res.version;
        const item = (app.state.notes || []).find((n) => n.name === res.name);
        if (item) {
          item.title = res.title;
          item.updated_at = res.updated_at;
          item.char_count = res.char_count;
        }
      }
      // Update sidebar metadata in-place without losing editor focus/cursor
      const titleEl = main.querySelector(`[data-note-title="${CSS.escape(activeName)}"]`);
      if (titleEl) titleEl.textContent = `📝 ${res.title}`;
      const updEl = main.querySelector(`[data-note-upd="${CSS.escape(activeName)}"]`);
      if (updEl) updEl.textContent = res.updated_at;
      const chrEl = main.querySelector(`[data-note-chars="${CSS.escape(activeName)}"]`);
      if (chrEl) chrEl.textContent = `${res.char_count} 字`;
      setSavePill("saved", `✅ 已保存 ${app.noteLastSavedAt}`);
      if (showToast) toast("笔记已保存到本地 .md 文件", "success");
    } catch (err) {
      setSavePill("dirty", "❌ 保存失败");
      toast(`保存失败：${err.message}`, "warn");
    } finally {
      app.noteSaving = false;
    }
  }

  function scheduleNoteAutoSave() {
    app.noteDirty = true;
    setSavePill("dirty", "● 编辑中...");
    if (app.noteSaveTimer) clearTimeout(app.noteSaveTimer);
    app.noteSaveTimer = setTimeout(() => saveActiveNote(false), 800);
  }

  // Load initial markdown content
  try {
    let md = app.noteCache[activeName];
    if (typeof md !== "string") {
      const res = await apiGet(`/api/note?name=${encodeURIComponent(activeName)}`);
      md = res.markdown || "";
      app.noteCache[activeName] = md;
    }
    if (ta) {
      ta.value = md;
      syncPreviewAndMetrics(md);
    }
  } catch (err) {
    if (previewBox) previewBox.innerHTML = `<div class="empty-state">加载笔记失败：${esc(err.message)}</div>`;
  }

  // Live typing + Tab indent + Ctrl+S
  ta?.addEventListener("input", () => {
    app.noteCache[activeName] = ta.value;
    syncPreviewAndMetrics(ta.value);
    scheduleNoteAutoSave();
  });
  ta?.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      saveActiveNote(true);
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      const s = ta.selectionStart;
      const end = ta.selectionEnd;
      ta.value = ta.value.slice(0, s) + "  " + ta.value.slice(end);
      ta.selectionStart = ta.selectionEnd = s + 2;
      ta.dispatchEvent(new Event("input"));
    }
  });

  // View mode switcher
  main.querySelectorAll("[data-nmode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const m = btn.dataset.nmode;
      app.noteViewMode = m;
      localStorage.setItem("hwlab_note_mode", m);
      main.querySelectorAll("[data-nmode]").forEach((b) => b.classList.toggle("active", b.dataset.nmode === m));
      if (splitEl) splitEl.className = `note-split mode-${m}`;
      if (fmtBar) fmtBar.style.display = m === "preview" ? "none" : "";
    });
  });

  // Quick formatting inserts
  function insertSnippet(before, after = "", placeholder = "") {
    if (!ta) return;
    if (app.noteViewMode === "preview") {
      app.noteViewMode = "split";
      if (splitEl) splitEl.className = "note-split mode-split";
      if (fmtBar) fmtBar.style.display = "";
    }
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const sel = ta.value.slice(start, end) || placeholder;
    const insert = before + sel + after;
    ta.value = ta.value.slice(0, start) + insert + ta.value.slice(end);
    ta.focus();
    ta.selectionStart = start + before.length;
    ta.selectionEnd = start + before.length + sel.length;
    ta.dispatchEvent(new Event("input"));
  }
  main.querySelectorAll("[data-fmt]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const kind = btn.dataset.fmt;
      const nowHm = new Date().toTimeString().slice(0, 5);
      if (kind === "h2") insertSnippet("\n## ", "\n", "新小节标题");
      else if (kind === "bold") insertSnippet("**", "**", "重点词");
      else if (kind === "code") insertSnippet("`", "`", "公式/参数");
      else if (kind === "todo") insertSnippet("\n- [ ] ", "", "待完成事项");
      else if (kind === "table") insertSnippet("\n| 项目 | 工程标准 / 结论 | 避坑提醒 |\n| :--- | :--- | :--- |\n| ", " |  |  |\n", "关键词");
      else if (kind === "kp") insertSnippet("\n### 💡 知识点：", "\n- **一句话白话**：\n- **生活类比**：\n- **工程红线**：\n", "知识点名称");
      else if (kind === "pitfall") insertSnippet("\n### ⚠️ 易错坑复盘\n- ❌ 原来以为：", "\n- ✅ 实际原理：\n- 🔧 下次检查：\n", "写下当时的误区");
      else if (kind === "time") insertSnippet(`\n### 🕒 ${nowHm} · `, "\n", "实时记录");
    });
  });

  // Topbar actions
  main.querySelector("#btn-note-save")?.addEventListener("click", () => saveActiveNote(true));

  main.querySelector("#btn-note-rename")?.addEventListener("click", async () => {
    await flushPendingNoteSave();
    const input = window.prompt("输入新的笔记文件名（自动保留 .md 后缀）：", activeName.replace(/\.md$/i, ""));
    if (!input || !input.trim()) return;
    try {
      const res = await apiPost("/api/note/rename", { old_name: activeName, new_name: input.trim() });
      const cached = app.noteCache[activeName];
      delete app.noteCache[activeName];
      if (typeof cached === "string") app.noteCache[res.new_name] = cached;
      app.selectedNoteName = res.new_name;
      toast(`已重命名为 ${res.new_name}`, "success");
      await fetchState(true);
    } catch (err) {
      toast(`重命名失败：${err.message}`, "warn");
    }
  });

  main.querySelector("#btn-note-export")?.addEventListener("click", () => {
    const content = ta ? ta.value : (app.noteCache[activeName] || "");
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = activeName;
    a.click();
    URL.revokeObjectURL(url);
    toast(`已导出 ${activeName}`, "info");
  });

  main.querySelector("#btn-note-delete")?.addEventListener("click", async () => {
    if (!window.confirm(`确定要将「${activeName}」移入回收站吗？（文件会保留在 notes/.trash/ 目录中，可手动找回）`)) return;
    app.noteDirty = false;
    if (app.noteSaveTimer) { clearTimeout(app.noteSaveTimer); app.noteSaveTimer = null; }
    try {
      await apiPost("/api/note/delete", { name: activeName });
      delete app.noteCache[activeName];
      app.selectedNoteName = "";
      toast(`已将「${activeName}」安全移入回收站`, "info");
      await fetchState(true);
    } catch (err) {
      toast(`删除失败：${err.message}`, "warn");
    }
  });
}

/* ---------- VIEW 3B: STUDY HUB (1-MIN CONCEPTS + WEAKNESSES) ---------- */
async function renderStudy(main) {
  if (app.studyTab === "notes") {
    app.studyTab = "concepts";
    await switchView("notes");
    return;
  }
  const concepts = app.state.concepts || [];
  const weaknesses = app.state.weaknesses || [];
  const openWkCount = weaknesses.filter((w) => w.status !== "mastered").length;

  main.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">📘 白话速记卡与短板</h1>
        <p class="page-desc">不用听长网课，1 分钟一张白话卡片把底层物理画面搞明白；个人可编辑笔记请点左侧「📝 我的笔记」。</p>
      </div>
    </div>

    <div class="tab-bar" id="study-tabs">
      <button class="tab-btn ${app.studyTab === "concepts" ? "active" : ""}" data-tab="concepts">💡 1 分钟白话速懂卡 (${concepts.length})</button>
      <button class="tab-btn ${app.studyTab === "weaknesses" ? "active" : ""}" data-tab="weaknesses">🩺 短板与历史评改 (${openWkCount})</button>
    </div>

    <div id="study-stage"></div>
  `;

  main.querySelectorAll("#study-tabs .tab-btn").forEach((b) => {
    b.addEventListener("click", () => { app.studyTab = b.dataset.tab; renderStudy(main); });
  });

  const stage = main.querySelector("#study-stage");
  if (app.studyTab === "concepts") renderConceptsTab(stage);
  else renderWeaknessHistoryTab(stage);
}

function renderConceptsTab(stage) {
  const concepts = app.state.concepts || [];
  const active = concepts.find((c) => c.id === app.selectedConceptId) || concepts[0];
  if (active) app.selectedConceptId = active.id;

  const listHtml = concepts.map((c) => `
    <button class="q-item ${active && active.id === c.id ? "active" : ""}" data-cid="${esc(c.id)}">
      <div class="q-item-top">
        <span class="q-id">${esc(c.id)}</span>
        <span class="badge">${esc(c.category)}</span>
      </div>
      <div class="q-item-title">${esc(c.title)}</div>
    </button>`).join("");

  const detailHtml = active
    ? `
      <div class="card">
        <div class="row-between" style="margin-bottom:10px;">
          <h2 style="margin:0;font-size:18.5px;">💡 ${esc(active.title)}</h2>
          <span class="badge badge-blue">1 分钟速懂</span>
        </div>
        ${renderPlainConceptBody(active, true)}
        ${(active.practice_ids || []).length ? `
          <div class="mt-16" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <span style="font-size:13px;color:var(--text-muted);font-weight:600;">看懂了？马上练手：</span>
            ${active.practice_ids.map((qid) => `<button class="btn btn-primary btn-sm" data-go-q="${esc(qid)}">去做 ${esc(qid)} →</button>`).join("")}
          </div>` : ""}
      </div>`
    : `<div class="card empty-state">暂无知识卡</div>`;

  stage.innerHTML = `
    <div class="arena-grid">
      <div class="q-rail"><div class="q-list" style="margin-top:0;">${listHtml}</div></div>
      <div>${detailHtml}</div>
    </div>
  `;

  stage.querySelectorAll("[data-cid]").forEach((b) => {
    b.addEventListener("click", () => { app.selectedConceptId = b.dataset.cid; renderConceptsTab(stage); });
  });
  stage.querySelectorAll("[data-go-q]").forEach((b) => {
    b.addEventListener("click", () => {
      const q = (app.state.questions || []).find((x) => x.id === b.dataset.goQ);
      switchView("practice", { stageFilter: q ? q.stage : "all", qid: b.dataset.goQ });
    });
  });
  bindSchematicZoom(stage);
}

function renderWeaknessHistoryTab(stage) {
  const weaknesses = app.state.weaknesses || [];
  const filtered = weaknesses.filter((w) => app.weaknessFilter === "all" || w.status === app.weaknessFilter);

  const wkHtml = filtered.length
    ? filtered.map((w) => `
        <div class="card" style="margin-bottom:12px;">
          <div class="row-between">
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
              <strong>${esc(w.topic)}</strong>
              <span class="badge ${w.status === "mastered" ? "badge-green" : w.status === "improving" ? "badge-amber" : "badge-red"}">${w.status === "mastered" ? "已掌握" : w.status === "improving" ? "懂了大半" : "待攻克"}</span>
            </div>
            <div style="display:flex;gap:6px;">
              ${w.status !== "mastered" ? `<button class="btn btn-sm btn-success" data-wk-id="${esc(w.id)}" data-wk-st="mastered">✓ 标为已掌握</button>` : `<button class="btn btn-sm" data-wk-id="${esc(w.id)}" data-wk-st="open">重开</button>`}
            </div>
          </div>
          <div style="margin-top:8px;font-size:13.5px;color:var(--text-muted);">${fmtMultiline(w.summary || "")}</div>
          ${w.targeted_guide ? `<div class="plain-remember" style="margin-top:10px;"><div class="plain-remember-lbl">🎯 补强要点</div><div>${fmtMultiline(w.targeted_guide)}</div></div>` : ""}
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;">
            ${(w.related_questions || []).map((qid) => `<button class="btn btn-sm" data-go-q="${esc(qid)}">看题/评改 ${esc(qid)} →</button>`).join("")}
          </div>
        </div>`).join("")
    : `<div class="card empty-state">该状态下暂无短板记录。</div>`;

  stage.innerHTML = `
    <div class="filter-bar" id="wk-filters">
      <button class="filter-pill ${app.weaknessFilter === "open" ? "active" : ""}" data-wf="open">待攻克 (${weaknesses.filter((w) => w.status === "open").length})</button>
      <button class="filter-pill ${app.weaknessFilter === "improving" ? "active" : ""}" data-wf="improving">懂了大半 (${weaknesses.filter((w) => w.status === "improving").length})</button>
      <button class="filter-pill ${app.weaknessFilter === "mastered" ? "active" : ""}" data-wf="mastered">已掌握 (${weaknesses.filter((w) => w.status === "mastered").length})</button>
      <button class="filter-pill ${app.weaknessFilter === "all" ? "active" : ""}" data-wf="all">全部 (${weaknesses.length})</button>
    </div>
    ${wkHtml}
  `;

  stage.querySelectorAll("#wk-filters .filter-pill").forEach((b) => {
    b.addEventListener("click", () => { app.weaknessFilter = b.dataset.wf; renderWeaknessHistoryTab(stage); });
  });
  stage.querySelectorAll("[data-wk-id]").forEach((b) => {
    b.addEventListener("click", async () => {
      try {
        await apiPost("/api/weakness-status", { weakness_id: b.dataset.wkId, status: b.dataset.wkSt });
        toast("状态已更新", "success");
        await fetchState(true);
      } catch (err) {
        toast(`更新失败：${err.message}`, "warn");
      }
    });
  });
  stage.querySelectorAll("[data-go-q]").forEach((b) => {
    b.addEventListener("click", () => {
      const q = (app.state.questions || []).find((x) => x.id === b.dataset.goQ);
      switchView("practice", { stageFilter: q ? q.stage : "all", qid: b.dataset.goQ });
    });
  });
}

/* ---------- VIEW 4: TOOLS HUB (LABS + PROJECTS + AI BRIDGE) ---------- */
function renderTools(main) {
  const st = computeStats();
  main.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">🛠️ 工具箱</h1>
        <p class="page-desc">波形仿真实验、81路功率板/Zynq核心板进度记录与导师数据同步。</p>
      </div>
    </div>

    <div class="tab-bar" id="tools-tabs">
      <button class="tab-btn ${app.toolsTab === "labs" ? "active" : ""}" data-tab="labs">⚡ 交互波形实验室</button>
      <button class="tab-btn ${app.toolsTab === "projects" ? "active" : ""}" data-tab="projects">📋 双板卡工程闭环</button>
      <button class="tab-btn ${app.toolsTab === "bridge" ? "active" : ""}" data-tab="bridge">🔗 导师同步桥 ${st.pendingSubs.length ? `(${st.pendingSubs.length})` : ""}</button>
    </div>

    <div id="tools-stage"></div>
  `;

  main.querySelectorAll("#tools-tabs .tab-btn").forEach((b) => {
    b.addEventListener("click", () => { app.toolsTab = b.dataset.tab; renderTools(main); });
  });

  const stage = main.querySelector("#tools-stage");
  if (app.toolsTab === "labs") window.renderLabsView(stage);
  else if (app.toolsTab === "projects") renderProjectsPanel(stage);
  else renderBridgePanel(stage);
}

function renderProjectsPanel(stage) {
  const projects = app.state.projects || [];
  stage.innerHTML = projects.map((proj) => {
    const done = (proj.checklist || []).filter((c) => c.done).length;
    const total = (proj.checklist || []).length;
    const pct = total ? Math.round((done / total) * 100) : 0;
    return `
      <div class="card" style="margin-bottom:18px;">
        <div class="row-between" style="margin-bottom:8px;">
          <div>
            <h2 style="margin:0;font-size:16.5px;">🛠️ ${esc(proj.name)}</h2>
            <div style="font-size:12.5px;color:var(--text-muted);">${esc(proj.role_alignment)}</div>
          </div>
          <span class="badge badge-green">${done}/${total} (${pct}%)</span>
        </div>
        <div class="progress-track" style="margin-bottom:14px;"><div class="progress-fill" style="width:${pct}%"></div></div>
        ${(proj.checklist || []).map((item) => `
          <div class="check-item ${item.done ? "done" : ""}">
            <div class="check-head">
              <input type="checkbox" ${item.done ? "checked" : ""} data-proj="${esc(proj.id)}" data-item="${esc(item.id)}" class="proj-chk" />
              <div style="flex:1;">
                <div class="row-between">
                  <div><span class="badge badge-blue" style="margin-right:6px;">${esc(item.phase)}</span><strong>${esc(item.title)}</strong></div>
                  <div style="display:flex;gap:4px;">${(item.related_questions || []).map((qid) => `<button class="btn btn-sm btn-ghost" data-jump-q="${esc(qid)}">${esc(qid)}</button>`).join("")}</div>
                </div>
                <div style="font-size:12.5px;color:var(--text-muted);margin:4px 0 8px;">${esc(item.detail)}</div>
                <div class="grid-2" style="gap:8px;">
                  <input type="text" class="proj-val" data-proj="${esc(proj.id)}" data-item="${esc(item.id)}" value="${esc(item.measured_value || "")}" placeholder="实测/定量指标..." />
                  <input type="text" class="proj-note" data-proj="${esc(proj.id)}" data-item="${esc(item.id)}" value="${esc(item.notes || "")}" placeholder="选型依据或排错记录..." />
                </div>
              </div>
            </div>
          </div>`).join("")}
      </div>`;
  }).join("");

  async function saveProjItem(projId, itemId, fields) {
    try {
      const res = await apiPost("/api/project-checklist", { project_id: projId, item_id: itemId, ...fields });
      app.state.version = res.version;
      const p = app.state.projects.find((x) => x.id === projId);
      const it = p?.checklist.find((x) => x.id === itemId);
      if (it) Object.assign(it, fields);
      toast("已保存到本地", "success");
    } catch (err) {
      toast(`保存失败：${err.message}`, "warn");
    }
  }
  stage.querySelectorAll(".proj-chk").forEach((chk) => {
    chk.addEventListener("change", () => saveProjItem(chk.dataset.proj, chk.dataset.item, { done: chk.checked }).then(() => renderProjectsPanel(stage)));
  });
  stage.querySelectorAll(".proj-val").forEach((inp) => inp.addEventListener("change", () => saveProjItem(inp.dataset.proj, inp.dataset.item, { measured_value: inp.value })));
  stage.querySelectorAll(".proj-note").forEach((inp) => inp.addEventListener("change", () => saveProjItem(inp.dataset.proj, inp.dataset.item, { notes: inp.value })));
  stage.querySelectorAll("[data-jump-q]").forEach((b) => {
    b.addEventListener("click", () => {
      const target = (app.state.questions || []).find((x) => x.id === b.dataset.jumpQ);
      switchView("practice", { stageFilter: target ? target.stage : "all", qid: b.dataset.jumpQ });
    });
  });
}

async function renderBridgePanel(stage) {
  const st = computeStats();
  const promptText = buildPendingPrompt();
  stage.innerHTML = `
    <div class="card">
      <div class="row-between" style="margin-bottom:8px;">
        <strong>一键通知导师评改口令</strong>
        <button class="btn btn-primary btn-sm" id="br-copy">📋 复制口令</button>
      </div>
      <textarea readonly style="min-height:60px;font-family:var(--font-mono);font-size:12.5px;">${esc(promptText)}</textarea>
    </div>
    <div class="card mt-16">
      <div class="card-title">
        <span>📄 待评改实时预览（data/latest_for_ai.md）</span>
        <span class="badge ${st.pendingSubs.length ? "badge-amber" : "badge-green"}">待评改 ${st.pendingSubs.length} 题</span>
      </div>
      <pre class="mono-pre" id="br-md-preview">加载中...</pre>
    </div>
  `;
  stage.querySelector("#br-copy")?.addEventListener("click", () => copyText(promptText));
  try {
    const data = await apiGet("/api/latest-markdown");
    const pre = document.getElementById("br-md-preview");
    if (pre) pre.textContent = data.markdown || "（空）";
  } catch (err) {
    const pre = document.getElementById("br-md-preview");
    if (pre) pre.textContent = `加载失败：${err.message}`;
  }
}

/* ---------- FLOATING REAL-TIME Q&A DRAWER ---------- */
function getCurrentQaContext() {
  if (!app.state) return { view: app.view, label: "全局硬件答疑" };
  if (app.view === "practice") {
    const q = (app.state.questions || []).find((x) => x.id === app.selectedQid);
    if (q) {
      return {
        view: "practice",
        question_id: q.id,
        concept_id: q.concept_id || "",
        label: `${q.id} · ${q.title.slice(0, 18)}`
      };
    }
  }
  if (app.view === "fpga" && typeof window.getFpgaActiveContext === "function") {
    return window.getFpgaActiveContext();
  }
  if (app.view === "pcb" && typeof window.getPcbActiveContext === "function") {
    return window.getPcbActiveContext();
  }
  if (app.view === "notes" && app.selectedNoteName) {
    const n = (app.state.notes || []).find((x) => x.name === app.selectedNoteName);
    return { view: "notes", label: `笔记 · ${(n ? n.title : app.selectedNoteName).slice(0, 18)}` };
  }
  if (app.view === "study" && app.studyTab === "concepts") {
    const c = getConceptById(app.selectedConceptId);
    if (c) return { view: "concepts", concept_id: c.id, label: `白话卡 · ${c.title.slice(0, 18)}` };
  }
  return { view: app.view, label: "通用硬件基础答疑" };
}

function updateQaContextUI() {
  const lbl = document.getElementById("qa-ctx-label");
  const chipsBox = document.getElementById("qa-chips");
  if (!lbl || !chipsBox) return;
  const ctx = getCurrentQaContext();
  lbl.textContent = `关联：${ctx.label}`;

  let chips = ["什么是深度磁饱和？", "磁珠和电感区别？", "0402耐压多少？", "10k 10nF 截止频率"];
  if (ctx.fpga_task_id) {
    chips = ["非阻塞赋值 <= 为什么晚一拍？", "wire 和 reg 画时序怎么区分？", "打两拍和消抖有什么区别？", "为什么判据写 STABLE - 1？"];
  } else if (ctx.view === "pcb") {
    chips = ["哪些器件下方必须禁止铺铜？", "4个Mark点为什么摆成梯形？", "3W原则和Stub是什么？", "CPL坐标文件有哪些字段？"];
  } else if (ctx.question_id) {
    chips = ["这题的核心原理用大白话讲讲", "这题卡住了，给个切入思路", "3A 20mΩ 发热多少？", "什么是开尔文连接？"];
  } else if (ctx.concept_id === "C1-IND") {
    chips = ["什么是深度磁饱和？", "4A 1.2A 峰值电流怎么算？", "Irms 和 Isat 区别"];
  } else if (ctx.concept_id === "C1-FB") {
    chips = ["为什么地之间不能串磁珠？", "磁珠和电感区别？", "什么叫地弹？"];
  } else if (ctx.concept_id === "C1-RES") {
    chips = ["0402耐压多少？", "开尔文连接怎么画？", "200V 1MΩ 功率多少？"];
  }

  chipsBox.innerHTML = chips.map((c) => `<button type="button" class="qa-chip">${esc(c)}</button>`).join("");
  chipsBox.querySelectorAll(".qa-chip").forEach((btn) => {
    btn.addEventListener("click", () => sendQaMessage(btn.textContent));
  });
}

function renderQaDrawerState() {
  if (!app.state) return;
  const cfg = app.state.qa_config || {};
  const badge = document.getElementById("qa-mode-badge");
  const fabDot = document.getElementById("qa-fab-dot");
  if (badge) {
    if (cfg.llm_ready) {
      badge.textContent = `🟢 流式 AI (${cfg.model || cfg.provider})`;
      badge.className = "badge badge-green";
    } else {
      badge.textContent = "⚡ 零配置本地秒回";
      badge.className = "badge badge-blue";
    }
  }
  if (fabDot) fabDot.style.display = app.qaUnread ? "inline-block" : "none";

  const sp = document.getElementById("qa-spoiler-free");
  if (sp && typeof cfg.spoiler_free === "boolean") sp.checked = cfg.spoiler_free;

  populateQaSettingsForm(cfg);
  renderQaMessages();
  updateQaContextUI();
}

function populateQaSettingsForm(cfg) {
  const sel = document.getElementById("qa-cfg-provider");
  if (!sel) return;
  const presets = cfg.presets || {};
  if (sel.options.length === 0) {
    Object.entries(presets).forEach(([key, info]) => {
      const opt = document.createElement("option");
      opt.value = key;
      opt.textContent = info.label || key;
      sel.appendChild(opt);
    });
  }
  sel.value = cfg.provider || "local";
  document.getElementById("qa-cfg-url").value = cfg.base_url || "";
  document.getElementById("qa-cfg-model").value = cfg.model || "";
  document.getElementById("qa-cfg-key-hint").textContent = cfg.has_api_key ? `（已存 ${cfg.api_key_masked}）` : "";
  const pmSel = document.getElementById("qa-cfg-proxy-mode");
  if (pmSel) {
    pmSel.value = cfg.proxy_mode || "system";
    document.getElementById("qa-cfg-proxy-url").value = cfg.proxy_url || "";
    document.getElementById("qa-cfg-proxy-url-wrap").style.display = pmSel.value === "custom" ? "block" : "none";
  }
  toggleQaLlmFields(sel.value);
}

function toggleQaLlmFields(provider) {
  const box = document.getElementById("qa-llm-fields");
  if (box) box.style.display = provider === "local" ? "none" : "block";
}

function renderQaMessages() {
  const box = document.getElementById("qa-messages");
  if (!box || !app.state) return;
  const msgs = app.state.qa_messages || [];
  if (!msgs.length) {
    box.innerHTML = `
      <div class="qa-msg assistant">
        <div class="qa-bubble">
          <p><strong>👋 你好！有看不懂的词或公式随时问我。</strong></p>
          <p>当前为 <strong>⚡ 零配置本地秒回模式</strong>：</p>
          <ul>
            <li>问术语秒懂：如「什么是磁饱和」「VOL 是什么」「为什么不能串磁珠」</li>
            <li>直接帮你算：如「10k 10nF 截止频率」「4A 1.2A 峰值电流」「-20dB 几倍」</li>
            <li>本地没答透？点答复下方 <strong>「📤 转交 Antigravity 导师」</strong> 让我亲自讲；以后有 API Key 点右上角 <strong>⚙️</strong> 一秒切流式 AI！</li>
          </ul>
        </div>
      </div>`;
    return;
  }

  box.innerHTML = msgs.map((m) => {
    const isUser = m.role === "user";
    const isMentor = m.source === "antigravity_mentor";
    const srcTag = isMentor
      ? `<span class="badge badge-green">🩺 Antigravity 导师亲答</span>`
      : m.source === "llm"
      ? `<span>🟢 流式 AI</span>`
      : m.source === "local_calc"
      ? `<span>🧮 本地速算</span>`
      : !isUser
      ? `<span>⚡ 本地秒回</span>`
      : m.needs_mentor
      ? `<span class="badge badge-amber">已转交导师</span>`
      : "";

    const extraBtns = !isUser
      ? `
        <button type="button" class="qa-action-btn" data-qa-save-note="${esc(m.id)}">📌 记入笔记</button>
        ${!isMentor && m.matched_concept_id ? `<button type="button" class="qa-action-btn" data-qa-concept="${esc(m.matched_concept_id)}">📘 看白话卡</button>` : ""}
        ${!isMentor ? `<button type="button" class="qa-action-btn" data-qa-escalate="${esc(m.id)}">📤 转交 Antigravity 导师</button>` : ""}`
      : "";

    return `
      <div class="qa-msg ${isUser ? "user" : "assistant"} ${isMentor ? "mentor-reply" : ""}" data-mid="${esc(m.id || "")}">
        <div class="qa-bubble">${isUser ? fmtMultiline(m.content) : renderSimpleMarkdown(m.content)}</div>
        <div class="qa-meta-row">
          ${srcTag}
          <span>${esc((m.created_at || "").slice(11, 16))}</span>
          ${extraBtns}
        </div>
      </div>`;
  }).join("");

  box.querySelectorAll("[data-qa-save-note]").forEach((b) => {
    b.addEventListener("click", async () => {
      const mid = b.dataset.qaSaveNote;
      const allMsgs = app.state?.qa_messages || [];
      const ansMsg = allMsgs.find((x) => x.id === mid);
      if (!ansMsg) return;
      const askMsg = ansMsg.reply_to ? allMsgs.find((x) => x.id === ansMsg.reply_to) : null;
      await flushPendingNoteSave();
      const targetName = app.view === "notes" && app.selectedNoteName
        ? app.selectedNoteName
        : (app.quickNoteTarget || "__daily__");
      const content = askMsg
        ? `> **提问**：${askMsg.content}\n\n${ansMsg.content}`
        : ansMsg.content;
      try {
        const res = await apiPost("/api/note/append", {
          name: targetName,
          source_tag: askMsg?.context_label || "问答收藏",
          heading: askMsg ? askMsg.content.slice(0, 26) : "答疑摘录",
          content,
          create_daily_if_missing: true
        });
        app.noteCache[res.name] = res.markdown;
        app.state.version = res.version;
        toast(`📌 已存入笔记「${res.name}」！`, "success");
        await fetchState(true);
      } catch (err) {
        toast(`存入笔记失败：${err.message}`, "warn");
      }
    });
  });
  box.querySelectorAll("[data-qa-concept]").forEach((b) => {
    b.addEventListener("click", () => switchView("study", { studyTab: "concepts", conceptId: b.dataset.qaConcept }));
  });
  box.querySelectorAll("[data-qa-escalate]").forEach((b) => {
    b.addEventListener("click", async () => {
      try {
        const res = await apiPost("/api/qa/escalate", { message_id: b.dataset.qaEscalate });
        await copyText(res.ai_prompt);
        toast("已标为待导师解答并复制口令，粘贴发给 Antigravity 即可！", "success");
        await fetchState(true);
      } catch (err) {
        toast(`转交失败：${err.message}`, "warn");
      }
    });
  });

  box.scrollTop = box.scrollHeight;
}

async function sendQaMessage(overrideText = "") {
  if (app.qaStreaming) return;
  const input = document.getElementById("qa-input");
  const text = (overrideText || input.value || "").trim();
  if (!text) return;
  if (!overrideText) input.value = "";

  const useCtx = document.getElementById("qa-use-ctx")?.checked ?? true;
  const spoilerFree = document.getElementById("qa-spoiler-free")?.checked ?? true;
  const ctx = useCtx ? getCurrentQaContext() : { view: "global", label: "全局" };

  // Optimistically render user bubble + streaming placeholder bubble
  const box = document.getElementById("qa-messages");
  if (!app.state.qa_messages || app.state.qa_messages.length === 0) box.innerHTML = "";
  const uDiv = document.createElement("div");
  uDiv.className = "qa-msg user";
  uDiv.innerHTML = `<div class="qa-bubble">${fmtMultiline(text)}</div>`;
  box.appendChild(uDiv);

  const aDiv = document.createElement("div");
  aDiv.className = "qa-msg assistant";
  aDiv.innerHTML = `<div class="qa-bubble" id="qa-stream-bubble"><span class="qa-cursor"></span></div>`;
  box.appendChild(aDiv);
  box.scrollTop = box.scrollHeight;

  app.qaStreaming = true;
  const sendBtn = document.getElementById("qa-send");
  if (sendBtn) sendBtn.disabled = true;

  let accText = "";
  try {
    const res = await fetch("/api/qa/ask-stream", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: text, context: ctx, spoiler_free: spoilerFree })
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const reader = res.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buf = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const parts = buf.split("\n\n");
      buf = parts.pop() || "";
      for (const part of parts) {
        const line = part.trim();
        if (!line.startsWith("data:")) continue;
        try {
          const ev = JSON.parse(line.slice(5).trim());
          if (ev.type === "chunk" && ev.text) {
            accText += ev.text;
            const b = document.getElementById("qa-stream-bubble");
            if (b) b.innerHTML = renderSimpleMarkdown(accText) + '<span class="qa-cursor"></span>';
            box.scrollTop = box.scrollHeight;
          }
        } catch {
          // ignore malformed partial chunk
        }
      }
    }
  } catch (err) {
    const b = document.getElementById("qa-stream-bubble");
    if (b) b.innerHTML = `<p>⚠️ 请求失败：${esc(err.message)}</p>`;
  } finally {
    app.qaStreaming = false;
    if (sendBtn) sendBtn.disabled = false;
    await fetchState(true);
    renderQaMessages();
  }
}

function initQaWidget() {
  const fab = document.getElementById("qa-fab");
  const drawer = document.getElementById("qa-drawer");
  const settingsBox = document.getElementById("qa-settings");
  const providerSel = document.getElementById("qa-cfg-provider");
  const statusEl = document.getElementById("qa-cfg-status");

  function openDrawer() {
    app.qaOpen = true;
    app.qaUnread = false;
    drawer.classList.add("open");
    fab.classList.add("hidden");
    renderQaDrawerState();
    setTimeout(() => document.getElementById("qa-input")?.focus(), 120);
  }
  function closeDrawer() {
    app.qaOpen = false;
    drawer.classList.remove("open");
    fab.classList.remove("hidden");
  }

  fab.addEventListener("click", openDrawer);
  document.getElementById("qa-btn-close").addEventListener("click", closeDrawer);

  document.getElementById("qa-btn-settings").addEventListener("click", () => {
    settingsBox.style.display = settingsBox.style.display === "none" ? "block" : "none";
    statusEl.textContent = "";
  });
  document.getElementById("qa-cfg-cancel").addEventListener("click", () => { settingsBox.style.display = "none"; });

  providerSel.addEventListener("change", () => {
    const p = providerSel.value;
    toggleQaLlmFields(p);
    const preset = app.state?.qa_config?.presets?.[p];
    if (preset && p !== "local") {
      document.getElementById("qa-cfg-url").value = preset.base_url || "";
      document.getElementById("qa-cfg-model").value = preset.model || "";
    }
  });

  const pmSel = document.getElementById("qa-cfg-proxy-mode");
  pmSel?.addEventListener("change", () => {
    document.getElementById("qa-cfg-proxy-url-wrap").style.display = pmSel.value === "custom" ? "block" : "none";
  });

  document.getElementById("qa-cfg-save").addEventListener("click", async () => {
    const payload = {
      provider: providerSel.value,
      base_url: document.getElementById("qa-cfg-url").value.trim(),
      model: document.getElementById("qa-cfg-model").value.trim(),
      api_key: document.getElementById("qa-cfg-key").value.trim(),
      proxy_mode: pmSel ? pmSel.value : "system",
      proxy_url: document.getElementById("qa-cfg-proxy-url")?.value.trim() || "",
      spoiler_free: document.getElementById("qa-spoiler-free").checked
    };
    try {
      const res = await apiPost("/api/qa/config", payload);
      app.state.qa_config = res.config;
      document.getElementById("qa-cfg-key").value = "";
      statusEl.style.color = "var(--success)";
      statusEl.textContent = res.config.llm_ready
        ? `✅ 已切换到流式 AI 模式（${res.config.model}）`
        : "✅ 已保存（当前为⚡零配置本地秒回模式）";
      renderQaDrawerState();
      toast("问答设置已保存", "success");
    } catch (err) {
      statusEl.style.color = "var(--danger)";
      statusEl.textContent = `保存失败：${err.message}`;
    }
  });

  document.getElementById("qa-cfg-test").addEventListener("click", async () => {
    statusEl.style.color = "var(--text-muted)";
    statusEl.textContent = "⏳ 正在测试接口连通性...";
    try {
      const res = await apiPost("/api/qa/test", {
        provider: providerSel.value,
        base_url: document.getElementById("qa-cfg-url").value.trim(),
        model: document.getElementById("qa-cfg-model").value.trim(),
        api_key: document.getElementById("qa-cfg-key").value.trim(),
        proxy_mode: pmSel ? pmSel.value : "system",
        proxy_url: document.getElementById("qa-cfg-proxy-url")?.value.trim() || ""
      });
      if (res.ok) {
        statusEl.style.color = "var(--success)";
        statusEl.textContent = `✅ 连接成功！延迟 ${res.latency_ms}ms，回复：${res.reply}`;
      } else {
        statusEl.style.color = "var(--danger)";
        statusEl.textContent = `❌ ${res.error}`;
      }
    } catch (err) {
      statusEl.style.color = "var(--danger)";
      statusEl.textContent = `❌ ${err.message}`;
    }
  });

  document.getElementById("qa-spoiler-free").addEventListener("change", async (e) => {
    try {
      const res = await apiPost("/api/qa/config", { spoiler_free: e.target.checked });
      if (app.state) app.state.qa_config = res.config;
    } catch { /* ignore */ }
  });

  document.getElementById("qa-btn-clear").addEventListener("click", async () => {
    try {
      await apiPost("/api/qa/clear", {});
      toast("问答记录已清空", "info");
      await fetchState(true);
    } catch (err) {
      toast(`清空失败：${err.message}`, "warn");
    }
  });

  document.getElementById("qa-send").addEventListener("click", () => sendQaMessage());
  document.getElementById("qa-input").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendQaMessage();
    }
  });
}

/* ---------- Bootstrap ---------- */
function initTheme() {
  const saved = localStorage.getItem("hwlab_theme") || "light";
  document.documentElement.dataset.theme = saved;
  const btn = document.getElementById("btn-theme");
  btn.textContent = saved === "dark" ? "☀️ 亮色" : "🌙 暗黑";
  btn.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("hwlab_theme", next);
    btn.textContent = next === "dark" ? "☀️ 亮色" : "🌙 暗黑";
  });
}

document.addEventListener("DOMContentLoaded", () => {
  initTheme();
  initQaWidget();
  document.querySelectorAll("#nav-list .nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.view));
  });
  document.getElementById("btn-sync-now").addEventListener("click", async () => {
    await flushPendingNoteSave();
    app.noteCache = {};
    await fetchState(false);
    toast("已同步最新数据", "info");
  });
  window.addEventListener("beforeunload", (e) => {
    if (app.noteDirty) {
      e.preventDefault();
      e.returnValue = "";
    }
  });
  const modal = document.getElementById("sch-modal");
  document.getElementById("sch-modal-close").addEventListener("click", () => modal.classList.remove("open"));
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.classList.remove("open"); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      modal.classList.remove("open");
      if (app.qaOpen) document.getElementById("qa-btn-close").click();
    }
  });

  fetchState(true).then(() => startPolling());
});
