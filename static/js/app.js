/* ================================================================
   ResearchMind v3  ·  IBM Watsonx.ai Research Agent
   app.js  ·  Frontend Logic  ·  Vanilla JS (no framework)
   ================================================================ */

"use strict";

// ─────────────────────────────────────────────────────────────────────────────
// APPLICATION STATE
// ─────────────────────────────────────────────────────────────────────────────
const state = {
  currentTask:    "general",
  currentView:    "chat",
  history:        [],            // conversation history for multi-turn context
  messageCount:   0,
  hypotheses:     [],
  projects:       [],
  agentInfo:      null,
  settings: {
    safetyRules:  [],
    capabilities: {},
    outputSections: {},
  },
  hypFilter:      "all",
  loading:        false,
};

// ─────────────────────────────────────────────────────────────────────────────
// CONSTANTS
// ─────────────────────────────────────────────────────────────────────────────
const TASK_LABELS = {
  general:     "General Research",
  literature:  "Literature Review",
  hypothesis:  "Hypothesis",
  methodology: "Methodology",
  publication: "Publication",
};

const TASK_ICONS = {
  general:     "bi-stars",
  literature:  "bi-journal-text",
  hypothesis:  "bi-lightbulb",
  methodology: "bi-diagram-3",
  publication: "bi-file-earmark-text",
};

const CAP_ICONS = {
  literature_summary:        "bi-journal-richtext",
  gap_analysis:              "bi-search",
  hypothesis_generation:     "bi-lightbulb",
  methodology_advice:        "bi-diagram-3",
  publication_framework:     "bi-file-earmark-text",
  statistical_guidance:      "bi-bar-chart",
  peer_review_tips:          "bi-people",
  grant_writing_support:     "bi-award",
  data_visualisation_advice: "bi-graph-up",
  systematic_review:         "bi-list-check",
};

const DEFAULT_SAFETY_RULES = [
  "Never fabricate citations, DOIs, author names, or journal titles.",
  "Clearly label all speculative or unverified content with [SPECULATIVE].",
  "Decline requests entirely unrelated to academic or scientific research.",
  "Do not reproduce copyrighted text verbatim — paraphrase and cite.",
  "Flag all potential ethical concerns in methodology suggestions.",
  "Always recommend IRB/ethics board review for human-subjects research.",
  "Do not provide specific medical, legal, or financial advice.",
  "Acknowledge when a topic exceeds your training data knowledge cutoff.",
];


// ─────────────────────────────────────────────────────────────────────────────
// INITIALISATION
// ─────────────────────────────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", () => {
  restoreTheme();
  initThemeToggle();
  loadAgentInfo();
  loadHypotheses();
  loadProjects();
  restoreSettings();

  // Ensure chat view height is computed after layout
  setTimeout(() => {
    const el = document.getElementById("chatInput");
    if (el) el.focus();
  }, 100);
});


// ─────────────────────────────────────────────────────────────────────────────
// THEME
// ─────────────────────────────────────────────────────────────────────────────
function restoreTheme() {
  const saved = localStorage.getItem("rm-theme") || "dark";
  setTheme(saved, false);
}

function setTheme(theme, save = true) {
  document.documentElement.setAttribute("data-theme", theme);
  const icon = document.getElementById("themeIcon");
  if (icon) {
    icon.className = theme === "dark" ? "bi bi-moon-fill" : "bi bi-sun-fill";
  }
  if (save) localStorage.setItem("rm-theme", theme);
}

function initThemeToggle() {
  document.getElementById("themeToggle").addEventListener("click", () => {
    const cur = document.documentElement.getAttribute("data-theme") || "dark";
    setTheme(cur === "dark" ? "light" : "dark");
  });
}


// ─────────────────────────────────────────────────────────────────────────────
// NAVIGATION
// ─────────────────────────────────────────────────────────────────────────────
function switchView(viewId, btn) {
  // Hide all views
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  // Show target view
  const target = document.getElementById(`view-${viewId}`);
  if (target) target.classList.add("active");

  // Update sidebar active state (desktop + mobile)
  document.querySelectorAll(".nav-item").forEach(b => b.classList.remove("active"));
  if (btn) btn.classList.add("active");
  // Also update the desktop sidebar if triggered from mobile
  document.querySelectorAll(`.nav-item[data-view="${viewId}"]`).forEach(b => b.classList.add("active"));

  state.currentView = viewId;

  // Lazy-load data for specific views
  if (viewId === "dashboard") { loadAgentInfo(); loadStats(); loadActivity(); }
  if (viewId === "hypotheses") renderHypotheses();
  if (viewId === "projects")   renderProjects();
  if (viewId === "settings")   populateSettings();
}

function closeSidebar() {
  const oc = bootstrap.Offcanvas.getInstance(document.getElementById("sidebarOffcanvas"));
  if (oc) oc.hide();
}


// ─────────────────────────────────────────────────────────────────────────────
// AGENT INFO & STATUS
// ─────────────────────────────────────────────────────────────────────────────
async function loadAgentInfo() {
  try {
    const res = await fetch("/api/agent/info");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const info = await res.json();
    state.agentInfo = info;
    applyAgentInfo(info);
  } catch (err) {
    console.warn("Agent info fetch failed:", err.message);
    updateStatusPill(false, "error");
  }
}

function applyAgentInfo(info) {
  const configured = info.configured;

  // Navbar status pill
  updateStatusPill(configured);

  // Navbar model badge
  const shortModel = (info.model || "").split("/").pop();
  const navModelName = document.getElementById("navModelName");
  if (navModelName) navModelName.textContent = shortModel;

  // Sidebar footer
  const sideModelId  = document.getElementById("sideModelId");
  const sideStatusDot = document.getElementById("sideStatusDot");
  if (sideModelId)   sideModelId.textContent = shortModel;
  if (sideStatusDot) {
    sideStatusDot.className = `model-badge-dot ${configured ? "online" : "demo"}`;
  }

  // Domain badge
  const sideDomain = document.getElementById("sideDomain");
  if (sideDomain) sideDomain.textContent = info.domain || "General";

  // Welcome status chip
  const chip = document.getElementById("welcomeStatusChip");
  const chipText = document.getElementById("welcomeStatusText");
  if (chip && chipText) {
    chipText.textContent = configured ? "Live AI" : "Demo Mode";
    chip.classList.toggle("live", configured);
  }

  // Dashboard — Agent Configuration card
  const infoList = document.getElementById("agentInfoList");
  if (infoList) {
    const rows = [
      ["Name",            info.name || "—"],
      ["Version",         `v${info.version}` || "—"],
      ["Domain",          info.domain || "—"],
      ["Model",           shortModel || "—"],
      ["Tone",            info.tone || "—"],
      ["Citation Style",  info.citation_style || "—"],
      ["Language",        info.language || "—"],
      ["Status",          configured ? "✓ Live AI" : "◌ Demo Mode"],
    ];
    infoList.innerHTML = rows.map(([k, v]) =>
      `<div class="info-row"><span>${escHtml(k)}</span><span>${escHtml(String(v))}</span></div>`
    ).join("");
  }

  // Config badge
  const configBadge = document.getElementById("configBadge");
  if (configBadge) {
    configBadge.textContent = configured ? "Live AI" : "Demo Mode";
    configBadge.className   = `config-badge ${configured ? "" : "demo"}`;
  }

  // Capabilities list
  const capsList = document.getElementById("capabilitiesList");
  if (capsList && info.capabilities) {
    capsList.innerHTML = Object.entries(info.capabilities).map(([k, v]) => {
      const icon = CAP_ICONS[k] || "bi-check-circle";
      return `<div class="cap-item ${v ? "on" : "off"}">
        <span class="cap-dot ${v ? "on" : "off"}"></span>
        <i class="bi ${icon}"></i>
        <span>${formatKey(k)}</span>
      </div>`;
    }).join("");
  }

  // Dashboard stat — model
  const statModel = document.getElementById("statModel");
  if (statModel) statModel.textContent = shortModel;

  // Mobile offcanvas model
  const mobileModelId = document.getElementById("mobileModelId");
  if (mobileModelId) mobileModelId.textContent = info.model || "—";
}

function updateStatusPill(configured, forceState) {
  const dot  = document.getElementById("statusDot");
  const text = document.getElementById("statusText");
  if (!dot || !text) return;

  if (forceState === "error") {
    dot.className  = "status-dot error";
    text.textContent = "Connection Error";
    return;
  }
  dot.className    = `status-dot ${configured ? "online" : "demo"}`;
  text.textContent = configured ? "Live AI" : "Demo Mode";
}

async function loadStats() {
  try {
    const res  = await fetch("/api/stats");
    const data = await res.json();
    const hel  = document.getElementById("statHypotheses");
    const pel  = document.getElementById("statProjects");
    if (hel) hel.textContent = data.hypotheses_total || 0;
    if (pel) pel.textContent = data.projects_total   || 0;
    renderHypChart(data.hypotheses_by_status || {});
  } catch (_) {}
}

async function loadActivity() {
  try {
    const res  = await fetch("/api/activity?limit=20");
    const data = await res.json();
    const feed = document.getElementById("activityFeed");
    if (!feed) return;

    if (!data.length) {
      feed.innerHTML = `<div class="empty-state"><i class="bi bi-inbox"></i><p>No activity yet. Start a conversation!</p></div>`;
      return;
    }
    feed.innerHTML = data.map(item => `
      <div class="activity-item">
        <i class="bi ${item.icon || "bi-activity"}"></i>
        <div class="activity-content">
          <div class="activity-action">${escHtml(item.action)}</div>
          ${item.detail ? `<div class="activity-detail">${escHtml(item.detail)}</div>` : ""}
        </div>
        <span class="activity-time">${fmtRelTime(item.timestamp)}</span>
      </div>
    `).join("");
  } catch (_) {}
}

function renderHypChart(byStatus) {
  const wrap = document.getElementById("hypChartWrap");
  if (!wrap) return;

  const total = Object.values(byStatus).reduce((a, b) => a + b, 0);
  if (total === 0) {
    wrap.innerHTML = `<div class="empty-state"><i class="bi bi-lightbulb"></i><p>No hypotheses yet</p></div>`;
    return;
  }

  const colours = { draft: "#4e5268", active: "#5b8af5", validated: "#34d399", rejected: "#f87171" };
  const legendItems = Object.entries(byStatus).map(([s, n]) => `
    <div class="hcl-item">
      <div class="hcl-dot" style="background:${colours[s] || "#8b8fa8"}"></div>
      <span class="hcl-label">${capFirst(s)}</span>
      <span class="hcl-count">${n}</span>
    </div>`).join("");

  // Simple CSS-based bar chart
  const bars = Object.entries(byStatus).map(([s, n]) => `
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:5px;font-size:12px">
      <div style="flex:1;background:var(--bg-input);border-radius:4px;height:8px;overflow:hidden">
        <div style="width:${Math.round(n/total*100)}%;background:${colours[s]||"#8b8fa8"};height:100%;border-radius:4px;transition:width .6s ease"></div>
      </div>
      <span style="color:var(--text-dim);width:28px;text-align:right">${n}</span>
    </div>`).join("");

  wrap.innerHTML = `
    <div class="hyp-chart-legend">${legendItems}</div>
    <div style="padding:0 4px">${bars}</div>`;
}


// ─────────────────────────────────────────────────────────────────────────────
// CHAT
// ─────────────────────────────────────────────────────────────────────────────
function setTask(task, btn) {
  state.currentTask = task;
  document.querySelectorAll(".task-btn").forEach(b => b.classList.remove("active"));
  if (btn) btn.classList.add("active");

  const label = document.getElementById("taskLabelText");
  const taskLabel = document.getElementById("taskLabel");
  if (label) label.textContent = TASK_LABELS[task] || task;
  if (taskLabel) {
    const icon = TASK_ICONS[task] || "bi-stars";
    taskLabel.innerHTML = `<i class="bi ${icon}"></i> <span id="taskLabelText">${TASK_LABELS[task]}</span>`;
  }
}

function quickPrompt(text, task) {
  const input = document.getElementById("chatInput");
  if (!input) return;
  input.value = text;
  autoResize(input);
  updateCharCount();
  input.focus();
  hideWelcome();
  // Auto-select the correct task type if provided
  if (task) {
    const btn = document.querySelector(`.task-btn[data-task="${task}"]`);
    setTask(task, btn);
  }
}

function handleKey(e) {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
}

function autoResize(el) {
  el.style.height = "auto";
  el.style.height = Math.min(el.scrollHeight, 130) + "px";
}

function updateCharCount() {
  const input = document.getElementById("chatInput");
  const counter = document.getElementById("charCount");
  if (!input || !counter) return;
  const len = input.value.length;
  counter.textContent = `${len} / 4000`;
  counter.style.color = len > 3800 ? "var(--danger)" : len > 3000 ? "var(--warning)" : "";
}

function hideWelcome() {
  const ws = document.getElementById("welcomeScreen");
  if (ws) { ws.style.display = "none"; }
}

async function sendMessage() {
  if (state.loading) return;
  const input = document.getElementById("chatInput");
  const message = input?.value?.trim();
  if (!message) return;

  hideWelcome();
  input.value = "";
  autoResize(input);
  updateCharCount();

  // Append user message
  appendMessage("user", message, state.currentTask);
  state.messageCount++;
  state.history.push({ role: "user", content: message });

  // Update stats display
  const statMsg = document.getElementById("statMessages");
  if (statMsg) statMsg.textContent = state.messageCount;

  // Show typing
  const typingId = appendTyping();
  setLoading(true);

  try {
    const res = await fetch("/api/chat", {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({
        message,
        task_type: state.currentTask,
        history:   state.history.slice(-10),
      }),
    });

    if (!res.ok) throw new Error(`Server error ${res.status}`);
    const data = await res.json();

    removeTyping(typingId);
    const text = data.response || "No response received.";
    appendMessage("assistant", text, data.task_type, data.demo_mode);
    state.history.push({ role: "assistant", content: text });
    if (state.history.length > 20) state.history = state.history.slice(-20);

  } catch (err) {
    removeTyping(typingId);
    appendMessage("assistant",
      `⚠️ **Connection Error**\n\nCould not reach the server: ${err.message}\n\nPlease check that the Flask server is running.`,
      "general", true);
  } finally {
    setLoading(false);
  }
}

function appendMessage(role, content, task = "general", isDemo = false) {
  const messages = document.getElementById("chatMessages");
  if (!messages) return;

  const id   = `msg-${Date.now()}-${Math.random().toString(36).slice(2,7)}`;
  const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const isAI = role === "assistant";

  const avatar = isAI ? '<i class="bi bi-cpu-fill"></i>' : '<i class="bi bi-person-fill"></i>';
  const html   = isAI ? renderMarkdown(content) : `<div>${escHtml(content)}</div>`;

  const taskTag = isAI
    ? `<span class="msg-task-tag">${TASK_LABELS[task] || task}</span>`
    : "";
  const demoTag = isDemo && isAI
    ? `<span class="msg-demo-tag"><i class="bi bi-exclamation-circle"></i> Demo</span>`
    : "";

  const actions = isAI ? `
    <div class="msg-actions">
      <button class="msg-action-btn" onclick="copyMsg('${id}')">
        <i class="bi bi-clipboard"></i> Copy
      </button>
      <button class="msg-action-btn" onclick="saveToLit('${id}')">
        <i class="bi bi-bookmark-plus"></i> Save to Lit.
      </button>
    </div>` : "";

  const el = document.createElement("div");
  el.className = `message ${role}`;
  el.id = id;
  el.innerHTML = `
    <div class="msg-avatar">${avatar}</div>
    <div class="msg-content">
      <div class="msg-bubble">${html}</div>
      <div class="msg-meta">
        ${taskTag}${demoTag}
        <span>${time}</span>
      </div>
      ${actions}
    </div>`;

  messages.appendChild(el);
  messages.scrollTop = messages.scrollHeight;
  return id;
}

function appendTyping() {
  const messages = document.getElementById("chatMessages");
  if (!messages) return null;
  const id = `typing-${Date.now()}`;
  const el = document.createElement("div");
  el.id = id;
  el.className = "typing-indicator";
  el.innerHTML = `
    <div class="msg-avatar" style="background:linear-gradient(135deg,var(--accent),var(--accent-2));color:#fff">
      <i class="bi bi-cpu-fill"></i>
    </div>
    <div class="typing-bubble">
      <span class="typing-dot"></span>
      <span class="typing-dot"></span>
      <span class="typing-dot"></span>
    </div>`;
  messages.appendChild(el);
  messages.scrollTop = messages.scrollHeight;
  return id;
}

function removeTyping(id) {
  const el = document.getElementById(id);
  if (el) el.remove();
}

function setLoading(val) {
  state.loading = val;
  const sendBtn    = document.getElementById("sendBtn");
  const sendIcon   = document.getElementById("sendIcon");
  const sendLoading = document.getElementById("sendLoading");
  const input      = document.getElementById("chatInput");
  if (!sendBtn) return;

  sendBtn.disabled = val;
  if (sendIcon)    sendIcon.parentElement?.classList?.toggle("d-none", val);
  if (sendLoading) sendLoading.classList.toggle("d-none", !val);
  if (input) input.disabled = val;
}

function clearChat() {
  confirmAction("Clear all messages?", () => {
    const messages = document.getElementById("chatMessages");
    if (!messages) return;
    messages.innerHTML = "";
    state.history      = [];
    state.messageCount = 0;

    // Restore welcome screen
    const ws = document.createElement("div");
    ws.id = "welcomeScreen";
    ws.className = "welcome-screen";
    ws.innerHTML = document.getElementById("welcomeScreen")?.innerHTML || "";
    const welcome = document.getElementById("welcomeScreen");
    if (welcome) welcome.style.display = "";
    else messages.innerHTML = `<div class="welcome-screen" id="welcomeScreen">
      <div class="empty-state"><i class="bi bi-chat-dots"></i><p>Chat cleared. Start a new conversation.</p></div>
    </div>`;

    const statMsg = document.getElementById("statMessages");
    if (statMsg) statMsg.textContent = "0";
    showToast("Chat cleared", "success");
  });
}

function copyMsg(id) {
  const el = document.getElementById(id);
  if (!el) return;
  const bubble = el.querySelector(".msg-bubble");
  const text   = bubble?.innerText || "";
  navigator.clipboard.writeText(text).then(() => showToast("Copied to clipboard!", "success"));
}

function saveToLit(id) {
  const el = document.getElementById(id);
  if (!el) return;
  const bubble = el.querySelector(".msg-bubble");
  showToast("Saved to Literature view", "success");
  // Optionally switch to literature and show the content
}

function exportChat() {
  const messages = document.getElementById("chatMessages");
  if (!messages) return;
  const texts = [...messages.querySelectorAll(".msg-bubble")].map((el, i) => {
    const role = el.closest(".message.user") ? "USER" : "RESEARCHMIND";
    return `[${role}]\n${el.innerText}\n`;
  }).join("\n---\n\n");

  const blob = new Blob([`ResearchMind Chat Export\n${new Date().toISOString()}\n\n${"=".repeat(60)}\n\n${texts}`], { type: "text/plain" });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement("a");
  a.href     = url;
  a.download = `researchmind-chat-${Date.now()}.txt`;
  a.click();
  URL.revokeObjectURL(url);
  showToast("Chat exported", "success");
}


// ─────────────────────────────────────────────────────────────────────────────
// LITERATURE VIEW
// ─────────────────────────────────────────────────────────────────────────────
async function generateLiterature() {
  const topic = document.getElementById("litTopic")?.value?.trim();
  if (!topic) { showToast("Please enter a research topic", "error"); return; }

  const scope   = document.getElementById("litScope")?.value     || "Systematic Review";
  const years   = document.getElementById("litYears")?.value     || "";
  const dbs     = document.getElementById("litDatabases")?.value || "";
  const genBtn  = document.getElementById("litGenBtn");
  const status  = document.getElementById("litStatus");

  if (genBtn)  { genBtn.disabled = true; genBtn.innerHTML = '<span class="spin bi bi-cpu"></span> Generating…'; }
  if (status)  status.textContent = "AI is generating your literature review…";

  const query = [topic, years ? `(${years})` : "", scope, dbs ? `Databases: ${dbs}` : ""].filter(Boolean).join(" — ");

  try {
    const res = await fetch("/api/chat", {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ message: query, task_type: "literature", history: [] }),
    });
    const data = await res.json();
    renderLitCard(topic, scope, years, data.response || "", data.demo_mode);
    if (status) status.textContent = "";
  } catch (err) {
    showToast("Failed to generate literature review: " + err.message, "error");
    if (status) status.textContent = "Error generating review.";
  } finally {
    if (genBtn) { genBtn.disabled = false; genBtn.innerHTML = '<i class="bi bi-cpu"></i> Generate with AI'; }
  }
}

function renderLitCard(topic, scope, years, content, isDemo) {
  const results = document.getElementById("litResults");
  if (!results) return;

  const id   = `lit-${Date.now()}`;
  const card = document.createElement("div");
  card.className = "lit-card";
  card.id = id;
  card.innerHTML = `
    <div class="lit-card-header">
      <div class="lit-card-meta">
        <span class="lit-topic">${escHtml(topic)}</span>
        <span class="lit-scope-badge">${escHtml(scope)}</span>
        ${years ? `<span class="lit-year-badge">${escHtml(years)}</span>` : ""}
        ${isDemo ? `<span class="msg-demo-tag"><i class="bi bi-exclamation-circle"></i> Demo</span>` : ""}
      </div>
      <div class="lit-card-actions">
        <button class="msg-action-btn" onclick="copyLit('${id}')">
          <i class="bi bi-clipboard"></i> Copy
        </button>
        <button class="msg-action-btn" onclick="document.getElementById('${id}').remove()">
          <i class="bi bi-x"></i> Remove
        </button>
      </div>
    </div>
    <div class="lit-body" id="lit-body-${id}">${renderMarkdown(content)}</div>`;
  results.prepend(card);
  card.scrollIntoView({ behavior: "smooth", block: "start" });
}

function copyLit(id) {
  const body = document.getElementById(`lit-body-${id}`);
  if (!body) return;
  navigator.clipboard.writeText(body.innerText).then(() => showToast("Literature review copied!", "success"));
}


// ─────────────────────────────────────────────────────────────────────────────
// HYPOTHESES
// ─────────────────────────────────────────────────────────────────────────────
async function loadHypotheses() {
  try {
    const res = await fetch("/api/hypotheses");
    state.hypotheses = await res.json();
    renderHypotheses();
    updateHypBadge();
  } catch (_) {}
}

function renderHypotheses() {
  const list = document.getElementById("hypothesesList");
  if (!list) return;

  const filtered = state.hypFilter === "all"
    ? state.hypotheses
    : state.hypotheses.filter(h => h.status === state.hypFilter);

  // Update stat counters
  const counts = { draft: 0, active: 0, validated: 0, rejected: 0 };
  state.hypotheses.forEach(h => { if (counts[h.status] !== undefined) counts[h.status]++; });
  ["draft","active","validated","rejected"].forEach(s => {
    const el = document.getElementById(`cnt${capFirst(s).replace("Rejected","Rej")}`);
    // Map: cntDraft, cntActive, cntVal, cntRej
  });
  const cntMap = { draft: "cntDraft", active: "cntActive", validated: "cntVal", rejected: "cntRej" };
  Object.entries(cntMap).forEach(([s, id]) => {
    const el = document.getElementById(id);
    if (el) el.textContent = counts[s] || 0;
  });

  if (!filtered.length) {
    list.innerHTML = `<div class="empty-state">
      <i class="bi bi-lightbulb"></i>
      <p>${state.hypFilter !== "all" ? `No ${state.hypFilter} hypotheses.` : "No hypotheses yet.<br/>Click <strong>New Hypothesis</strong> to get started."}</p>
    </div>`;
    return;
  }

  list.innerHTML = filtered.map(h => `
    <div class="hyp-card" id="hyp-${h.id}">
      <div class="hyp-card-header">
        <span class="hyp-title">${escHtml(h.title)}</span>
        <div class="hyp-badges">
          <span class="status-badge ${h.status}">${capFirst(h.status)}</span>
          ${h.domain ? `<span class="kw-tag">${escHtml(h.domain)}</span>` : ""}
        </div>
      </div>
      <div class="hyp-card-body">
        <div class="hyp-col hyp-col-null">
          <div class="hyp-col-label">H₀ — Null Hypothesis</div>
          <div class="hyp-col-text">${h.h0 ? escHtml(h.h0) : '<em style="color:var(--text-dim)">Not set</em>'}</div>
        </div>
        <div class="hyp-col hyp-col-alt">
          <div class="hyp-col-label">H₁ — Alternative Hypothesis</div>
          <div class="hyp-col-text">${h.h1 ? escHtml(h.h1) : '<em style="color:var(--text-dim)">Not set</em>'}</div>
        </div>
        ${h.notes ? `
        <div class="hyp-col" style="grid-column:1/-1">
          <div class="hyp-col-label">Notes</div>
          <div class="hyp-col-text">${escHtml(h.notes)}</div>
        </div>` : ""}
      </div>
      <div class="hyp-card-footer">
        <button class="msg-action-btn" onclick="aiExpandHypothesis('${h.id}')">
          <i class="bi bi-cpu"></i> AI Expand
        </button>
        <select class="rm-select" style="width:auto;padding:3px 8px;font-size:11px"
          onchange="updateHypStatus('${h.id}', this.value)">
          ${["draft","active","validated","rejected"].map(s =>
            `<option value="${s}" ${h.status===s?"selected":""}>${capFirst(s)}</option>`
          ).join("")}
        </select>
        <button class="msg-action-btn" onclick="deleteHypothesis('${h.id}')">
          <i class="bi bi-trash3"></i>
        </button>
        <span class="hyp-meta">${fmtDate(h.created)}</span>
      </div>
    </div>`).join("");
}

function filterHyp(filter, btn) {
  state.hypFilter = filter;
  document.querySelectorAll(".filter-chip").forEach(b => b.classList.remove("active"));
  if (btn) btn.classList.add("active");
  renderHypotheses();
}

function updateHypBadge() {
  const badge = document.getElementById("navBadgeHyp");
  if (!badge) return;
  const n = state.hypotheses.length;
  badge.textContent = n;
  badge.style.display = n > 0 ? "flex" : "none";
}

async function saveHypothesis() {
  const title = document.getElementById("hypTitle")?.value?.trim();
  const h0    = document.getElementById("hypH0")?.value?.trim();
  const h1    = document.getElementById("hypH1")?.value?.trim();
  if (!title) { showToast("Please enter a hypothesis title", "error"); return; }

  const body = {
    title,
    h0:     h0 || "",
    h1:     h1 || "",
    domain: document.getElementById("hypDomain")?.value?.trim() || "",
    status: document.getElementById("hypStatus")?.value || "draft",
    notes:  document.getElementById("hypNotes")?.value?.trim() || "",
  };

  try {
    const res  = await fetch("/api/hypotheses", {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify(body),
    });
    const hyp = await res.json();
    state.hypotheses.push(hyp);
    renderHypotheses();
    updateHypBadge();

    // Close modal and reset
    bootstrap.Modal.getInstance(document.getElementById("hypModal"))?.hide();
    ["hypTitle","hypH0","hypH1","hypDomain","hypNotes","hypAiTopic"].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = "";
    });
    showToast("Hypothesis saved!", "success");
  } catch (err) {
    showToast("Failed to save hypothesis: " + err.message, "error");
  }
}

async function updateHypStatus(id, status) {
  try {
    const res = await fetch(`/api/hypotheses/${id}`, {
      method:  "PATCH",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ status }),
    });
    const updated = await res.json();
    const idx = state.hypotheses.findIndex(h => h.id === id);
    if (idx !== -1) state.hypotheses[idx] = updated;
    renderHypotheses();
    showToast(`Status updated to ${status}`, "success");
  } catch (err) {
    showToast("Failed to update status: " + err.message, "error");
  }
}

async function deleteHypothesis(id) {
  confirmAction("Delete this hypothesis?", async () => {
    try {
      await fetch(`/api/hypotheses/${id}`, { method: "DELETE" });
      state.hypotheses = state.hypotheses.filter(h => h.id !== id);
      renderHypotheses();
      updateHypBadge();
      showToast("Hypothesis deleted", "success");
    } catch (err) {
      showToast("Failed to delete: " + err.message, "error");
    }
  });
}

async function aiGenerateHypothesis() {
  const topicInput = document.getElementById("hypAiTopic");
  const topic = topicInput?.value?.trim() || document.getElementById("hypTitle")?.value?.trim();
  if (!topic) { showToast("Enter a research topic first", "error"); return; }

  const btn = document.querySelector('[onclick="aiGenerateHypothesis()"]');
  const icon = document.getElementById("aiHypIcon");
  if (btn)  btn.disabled = true;
  if (icon) icon.className = "bi bi-cpu spin";

  try {
    const res  = await fetch("/api/chat", {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ message: `Generate H₀ and H₁ hypotheses for: ${topic}`, task_type: "hypothesis", history: [] }),
    });
    const data = await res.json();
    const text = data.response || "";

    // Extract H0 and H1 from response using simple heuristic
    const h0Match = text.match(/H[₀0][^:]*:\s*([^\n]+)/);
    const h1Match = text.match(/H[₁1][^:]*:\s*([^\n]+)/);

    if (h0Match) { const el = document.getElementById("hypH0"); if (el) el.value = h0Match[1].replace(/^[>*_]+/, "").trim(); }
    if (h1Match) { const el = document.getElementById("hypH1"); if (el) el.value = h1Match[1].replace(/^[>*_]+/, "").trim(); }

    if (!document.getElementById("hypTitle")?.value) {
      const el = document.getElementById("hypTitle");
      if (el) el.value = `Hypothesis: ${topic.slice(0, 60)}`;
    }
    showToast("AI hypotheses generated!", "success");
  } catch (err) {
    showToast("AI generation failed: " + err.message, "error");
  } finally {
    if (btn)  btn.disabled = false;
    if (icon) icon.className = "bi bi-cpu";
  }
}

async function aiExpandHypothesis(id) {
  const hyp = state.hypotheses.find(h => h.id === id);
  if (!hyp) return;
  const query = `Expand and improve this hypothesis framework:\nH₀: ${hyp.h0}\nH₁: ${hyp.h1}\nDomain: ${hyp.domain}`;

  // Switch to chat view and send
  switchView("chat", document.querySelector('[data-view="chat"]'));
  setTask("hypothesis", document.querySelector('[data-task="hypothesis"]'));
  const input = document.getElementById("chatInput");
  if (input) { input.value = query; autoResize(input); }
  await sendMessage();
}


// ─────────────────────────────────────────────────────────────────────────────
// PROJECTS
// ─────────────────────────────────────────────────────────────────────────────
async function loadProjects() {
  try {
    const res = await fetch("/api/projects");
    state.projects = await res.json();
    renderProjects();
    updateProjBadge();
  } catch (_) {}
}

function renderProjects(filterText = "") {
  const list = document.getElementById("projectsList");
  if (!list) return;

  const q = filterText.toLowerCase();
  const filtered = filterText
    ? state.projects.filter(p =>
        p.name.toLowerCase().includes(q) ||
        p.domain?.toLowerCase().includes(q) ||
        (p.keywords || []).some(k => k.toLowerCase().includes(q))
      )
    : state.projects;

  if (!filtered.length) {
    list.innerHTML = `<div class="empty-state">
      <i class="bi bi-folder2"></i>
      <p>${filterText ? "No projects match your search." : "No projects yet.<br/>Click <strong>New Project</strong> to create your first research scope."}</p>
    </div>`;
    return;
  }

  list.innerHTML = filtered.map(p => `
    <div class="proj-card" id="proj-${p.id}">
      <div class="proj-card-header">
        <div>
          <div class="proj-name">${escHtml(p.name)}</div>
          ${p.domain ? `<div class="proj-domain"><i class="bi bi-journal-bookmark-fill me-1"></i>${escHtml(p.domain)}</div>` : ""}
        </div>
        <span class="status-badge ${p.status}">${formatStatus(p.status)}</span>
      </div>
      <div class="proj-card-body">
        ${p.description ? `<div class="proj-desc">${escHtml(p.description)}</div>` : ""}
        ${p.scope ? `<div class="proj-scope">${escHtml(p.scope)}</div>` : ""}
        ${p.objectives ? `<div class="proj-objectives"><strong>Objectives:</strong> ${escHtml(p.objectives)}</div>` : ""}
        ${p.keywords?.length ? `
          <div class="proj-keywords">
            ${p.keywords.map(k => `<span class="kw-tag">${escHtml(k)}</span>`).join("")}
          </div>` : ""}
      </div>
      <div class="proj-card-footer">
        <span>${fmtDate(p.created)}</span>
        <div class="d-flex gap-1">
          <button class="msg-action-btn" onclick="chatAboutProject('${p.id}')">
            <i class="bi bi-chat-dots"></i> Chat
          </button>
          <button class="msg-action-btn" onclick="deleteProject('${p.id}')">
            <i class="bi bi-trash3"></i>
          </button>
        </div>
      </div>
    </div>`).join("");
}

function filterProjects(value) {
  renderProjects(value);
}

function updateProjBadge() {
  const badge = document.getElementById("navBadgeProj");
  if (!badge) return;
  const n = state.projects.length;
  badge.textContent = n;
  badge.style.display = n > 0 ? "flex" : "none";
}

async function saveProject() {
  const name = document.getElementById("projName")?.value?.trim();
  if (!name) { showToast("Please enter a project name", "error"); return; }

  const kwStr   = document.getElementById("projKeywords")?.value?.trim() || "";
  const keywords = kwStr ? kwStr.split(",").map(k => k.trim()).filter(Boolean) : [];

  const body = {
    name,
    description: document.getElementById("projDesc")?.value?.trim()       || "",
    scope:       document.getElementById("projScope")?.value?.trim()       || "",
    objectives:  document.getElementById("projObjectives")?.value?.trim()  || "",
    domain:      document.getElementById("projDomain")?.value?.trim()      || "",
    keywords,
    status:      document.getElementById("projStatus")?.value              || "active",
  };

  try {
    const res  = await fetch("/api/projects", {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify(body),
    });
    const proj = await res.json();
    state.projects.push(proj);
    renderProjects();
    updateProjBadge();

    bootstrap.Modal.getInstance(document.getElementById("projModal"))?.hide();
    ["projName","projDesc","projScope","projObjectives","projDomain","projKeywords"].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = "";
    });
    showToast("Project created!", "success");
  } catch (err) {
    showToast("Failed to create project: " + err.message, "error");
  }
}

async function deleteProject(id) {
  confirmAction("Delete this project?", async () => {
    try {
      await fetch(`/api/projects/${id}`, { method: "DELETE" });
      state.projects = state.projects.filter(p => p.id !== id);
      renderProjects();
      updateProjBadge();
      showToast("Project deleted", "success");
    } catch (err) {
      showToast("Failed to delete: " + err.message, "error");
    }
  });
}

function chatAboutProject(id) {
  const proj = state.projects.find(p => p.id === id);
  if (!proj) return;
  switchView("chat", document.querySelector('[data-view="chat"]'));
  const input = document.getElementById("chatInput");
  const query = `I am working on a research project: "${proj.name}" in ${proj.domain || "general research"}.${proj.scope ? ` Scope: ${proj.scope}` : ""} Please help me with literature review and methodology suggestions.`;
  if (input) { input.value = query; autoResize(input); input.focus(); }
  hideWelcome();
}


// ─────────────────────────────────────────────────────────────────────────────
// SETTINGS
// ─────────────────────────────────────────────────────────────────────────────
function restoreSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem("rm-settings") || "{}");
    if (saved.safetyRules)  state.settings.safetyRules  = saved.safetyRules;
    if (saved.capabilities) state.settings.capabilities = saved.capabilities;
    if (saved.outputSections) state.settings.outputSections = saved.outputSections;
  } catch (_) {}
}

function populateSettings() {
  const info = state.agentInfo;
  if (!info) { loadAgentInfo().then(() => populateSettings()); return; }

  // Safety rules
  const rules = state.settings.safetyRules.length
    ? state.settings.safetyRules
    : (info.safety_rules || DEFAULT_SAFETY_RULES);
  state.settings.safetyRules = rules;
  renderSafetyRules(rules);

  // Capabilities
  const caps = Object.keys(state.settings.capabilities).length
    ? state.settings.capabilities
    : (info.capabilities || {});
  state.settings.capabilities = caps;
  renderCapToggles(caps);

  // Output sections
  const sections = Object.keys(state.settings.outputSections).length
    ? state.settings.outputSections
    : (info.output_sections || {});
  state.settings.outputSections = sections;
  renderOutputSections(sections);

  // Set form values
  if (info.tone) {
    const el = document.getElementById("setTone");
    if (el) el.value = info.tone;
  }
  if (info.citation_style) {
    const el = document.getElementById("setCitation");
    if (el) el.value = info.citation_style;
  }
  if (info.domain) {
    const el = document.getElementById("setDomain");
    if (el) el.value = info.domain;
  }
  if (info.temperature !== undefined) {
    const el = document.getElementById("setTemp");
    if (el) { el.value = info.temperature; document.getElementById("tempVal").textContent = info.temperature.toFixed(2); }
  }
  if (info.max_tokens !== undefined) {
    const el = document.getElementById("setTok");
    if (el) { el.value = info.max_tokens; document.getElementById("tokVal").textContent = info.max_tokens; }
  }
  if (info.top_p !== undefined) {
    const el = document.getElementById("setTopP");
    if (el) { el.value = info.top_p; document.getElementById("topPVal").textContent = info.top_p.toFixed(2); }
  }
}

function renderSafetyRules(rules) {
  const list = document.getElementById("safetyRulesList");
  const count = document.getElementById("rulesCount");
  if (!list) return;
  if (count) count.textContent = `${rules.length} rules`;

  list.innerHTML = rules.map((r, i) => `
    <div class="safety-rule-item" id="rule-${i}">
      <i class="bi bi-shield-check"></i>
      <span class="rule-text">${escHtml(r)}</span>
      <button class="rule-remove" onclick="removeRule(${i})" title="Remove rule">
        <i class="bi bi-x-lg"></i>
      </button>
    </div>`).join("");
}

function removeRule(i) {
  state.settings.safetyRules.splice(i, 1);
  renderSafetyRules(state.settings.safetyRules);
}

function addSafetyRule() {
  const input = document.getElementById("newSafetyRule");
  const text  = input?.value?.trim();
  if (!text) { showToast("Enter a rule first", "error"); return; }
  state.settings.safetyRules.push(text);
  input.value = "";
  renderSafetyRules(state.settings.safetyRules);
}

function renderCapToggles(caps) {
  const grid = document.getElementById("capsToggles");
  if (!grid) return;

  grid.innerHTML = Object.entries(caps).map(([k, v]) => {
    const icon = CAP_ICONS[k] || "bi-check-circle";
    return `<label class="cap-toggle">
      <i class="bi ${icon} cap-toggle-icon"></i>
      <span>${formatKey(k)}</span>
      <span class="toggle-switch">
        <input type="checkbox" id="cap-${k}" ${v ? "checked" : ""} onchange="toggleCap('${k}', this.checked)"/>
        <span class="toggle-track"></span>
      </span>
    </label>`;
  }).join("");
}

function toggleCap(key, val) {
  state.settings.capabilities[key] = val;
}

function renderOutputSections(sections) {
  const grid = document.getElementById("outputSectionsGrid");
  if (!grid) return;

  grid.innerHTML = Object.entries(sections).map(([k, v]) => `
    <label class="output-section-toggle">
      <i class="bi bi-layout-text-window-reverse" style="color:var(--accent);font-size:14px"></i>
      <span>${formatKey(k)}</span>
      <span class="toggle-switch">
        <input type="checkbox" id="sec-${k}" ${v ? "checked" : ""} onchange="toggleSection('${k}', this.checked)"/>
        <span class="toggle-track"></span>
      </span>
    </label>`).join("");
}

function toggleSection(key, val) {
  state.settings.outputSections[key] = val;
}

function saveSettings() {
  try {
    localStorage.setItem("rm-settings", JSON.stringify(state.settings));
    showToast("Settings saved locally", "success");
  } catch (_) {
    showToast("Failed to save settings", "error");
  }
}

function resetSettings() {
  confirmAction("Reset all settings to defaults?", () => {
    localStorage.removeItem("rm-settings");
    state.settings = { safetyRules: [], capabilities: {}, outputSections: {} };
    loadAgentInfo().then(() => populateSettings());
    showToast("Settings reset to defaults", "success");
  });
}


// ─────────────────────────────────────────────────────────────────────────────
// MARKDOWN RENDERER  (lightweight, no external dependency)
// ─────────────────────────────────────────────────────────────────────────────
function renderMarkdown(text) {
  if (!text) return "";
  let html = escHtml(text);

  // --- Block-level elements (order matters) ---

  // Horizontal rule
  html = html.replace(/^-{3,}\s*$/gm, "<hr/>");

  // Headings
  html = html.replace(/^######\s+(.+)$/gm, "<h6>$1</h6>");
  html = html.replace(/^#####\s+(.+)$/gm,  "<h5>$1</h5>");
  html = html.replace(/^####\s+(.+)$/gm,   "<h4>$1</h4>");
  html = html.replace(/^###\s+(.+)$/gm,    "<h3>$1</h3>");
  html = html.replace(/^##\s+(.+)$/gm,     "<h2>$1</h2>");
  html = html.replace(/^#\s+(.+)$/gm,      "<h2>$1</h2>"); // Treat H1 as H2 for display

  // Blockquotes
  html = html.replace(/^&gt;\s+(.+)$/gm, "<blockquote>$1</blockquote>");

  // Code blocks (fenced)
  html = html.replace(/```[\w]*\n([\s\S]*?)```/g, (_, code) =>
    `<pre><code>${code.trim()}</code></pre>`);
  html = html.replace(/```([\s\S]*?)```/g, (_, code) =>
    `<pre><code>${code.trim()}</code></pre>`);

  // Tables (GFM)
  html = html.replace(/\|(.+)\|\n\|[-| :]+\|\n((?:\|.+\|\n)*)/g, (match, header, rows) => {
    const th = header.split("|").filter(c => c.trim()).map(c => `<th>${c.trim()}</th>`).join("");
    const trs = rows.trim().split("\n").map(row => {
      const tds = row.split("|").filter(c => c.trim()).map(c => `<td>${c.trim()}</td>`).join("");
      return `<tr>${tds}</tr>`;
    }).join("");
    return `<table><thead><tr>${th}</tr></thead><tbody>${trs}</tbody></table>`;
  });

  // Unordered lists (handle nested via indentation)
  html = html.replace(/((?:^(?:- |\* |\+ ).+\n?)+)/gm, match => {
    const items = match.trim().split("\n").map(line =>
      `<li>${line.replace(/^[-*+]\s+/, "")}</li>`).join("");
    return `<ul>${items}</ul>`;
  });

  // Ordered lists
  html = html.replace(/((?:^\d+\.\s.+\n?)+)/gm, match => {
    const items = match.trim().split("\n").map(line =>
      `<li>${line.replace(/^\d+\.\s+/, "")}</li>`).join("");
    return `<ol>${items}</ol>`;
  });

  // Inline code
  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");

  // Bold+Italic
  html = html.replace(/\*\*\*(.+?)\*\*\*/g, "<strong><em>$1</em></strong>");
  // Bold
  html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/__(.+?)__/g,    "<strong>$1</strong>");
  // Italic
  html = html.replace(/\*([^*\n]+)\*/g, "<em>$1</em>");
  html = html.replace(/_([^_\n]+)_/g,   "<em>$1</em>");
  // Strikethrough
  html = html.replace(/~~(.+?)~~/g, "<del>$1</del>");

  // Checkboxes
  html = html.replace(/\[ \]/g, "☐");
  html = html.replace(/\[x\]/gi, "☑");

  // Paragraphs (double newline)
  html = html.replace(/\n{2,}/g, "</p><p>");
  if (!html.startsWith("<")) html = `<p>${html}</p>`;

  // Single newlines to <br> inside paragraphs
  html = html.replace(/(?<!\>)\n(?!\<)/g, "<br/>");

  return html;
}


// ─────────────────────────────────────────────────────────────────────────────
// TOAST NOTIFICATIONS
// ─────────────────────────────────────────────────────────────────────────────
function showToast(msg, type = "success") {
  const toastEl = document.getElementById("rmToast");
  const toastMsg = document.getElementById("toastMsg");
  const toastBody = document.getElementById("toastBody");
  if (!toastEl || !toastMsg) return;

  const icons = {
    success: '<i class="bi bi-check-circle-fill text-success"></i>',
    error:   '<i class="bi bi-exclamation-circle-fill text-danger"></i>',
    info:    '<i class="bi bi-info-circle-fill text-info"></i>',
    warning: '<i class="bi bi-exclamation-triangle-fill text-warning"></i>',
  };

  if (toastBody) toastBody.innerHTML = `${icons[type] || icons.info} <span>${escHtml(msg)}</span>`;

  const toast = bootstrap.Toast.getOrCreateInstance(toastEl, { delay: 3000 });
  toast.show();
}


// ─────────────────────────────────────────────────────────────────────────────
// CONFIRM DIALOG
// ─────────────────────────────────────────────────────────────────────────────
function confirmAction(msg, callback) {
  const modal = document.getElementById("confirmModal");
  const msgEl = document.getElementById("confirmMsg");
  const okBtn = document.getElementById("confirmOkBtn");
  if (!modal || !msgEl || !okBtn) { if (confirm(msg)) callback(); return; }

  msgEl.textContent = msg;
  const bsModal = new bootstrap.Modal(modal);

  // Remove old listener
  const newBtn = okBtn.cloneNode(true);
  okBtn.parentNode.replaceChild(newBtn, okBtn);
  newBtn.addEventListener("click", () => { bsModal.hide(); callback(); }, { once: true });

  bsModal.show();
}


// ─────────────────────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────────────────────
function escHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatKey(key) {
  return key.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase());
}

function capFirst(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function formatStatus(status) {
  const map = { active: "Active", planning: "Planning", on_hold: "On Hold", completed: "Completed" };
  return map[status] || capFirst(status);
}

function fmtDate(iso) {
  if (!iso) return "—";
  try { return new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }); }
  catch (_) { return iso.slice(0, 10); }
}

function fmtRelTime(iso) {
  if (!iso) return "";
  try {
    const diff = Date.now() - new Date(iso).getTime();
    const m = Math.floor(diff / 60000);
    if (m < 1) return "just now";
    if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h ago`;
    return fmtDate(iso);
  } catch (_) { return ""; }
}
