import { executionTool, initWorkbench, openModelSettings, plannerSelection, readyPlannerSelection, renderCatalog, renderToolChoice, setToolPreference, toolPreference } from "./workbench.js";
import { initVision } from "./vision.js";
import { initPractice, visibleReview } from "./practice.js";
import { initGoalExamples } from "./goal-examples.js";
import {budgetLabel, defaultDailyMinutes, formatEffort, isCalendarUnit, resolveBudget, stepTiming} from "./time-budget.js";
import { renderPathVisual } from "./path-visual.js";
import { renderDocument } from "./result-document.js";
import { downloadResult, showTablePreview, tableFile } from "./export-result.js";
import { recentUnfinished, resumeTarget, focusResumeTarget } from "./resume.js";
import {cadWorkRequest, buildCadWorkPlan} from "./cad-work.js";

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const historyKey = "jingzhi.paths.v1";
const form = $("#plan-form");
const goal = $("#goal");
const context = $("#context");
const minutes = $("#minutes");
const customMinutes = $("#custom-minutes");
const customUnit = $("#custom-unit");
const dailyAmount = $("#daily-minutes");
const dailyUnit = $("#daily-unit");
const submit = $("#submit-plan");
const status = $("#form-status");
const vision = initVision(form, goal, saveDraft, () => mode === "work" && !context.value.trim() && !toolPreference());
const goalExamples = initGoalExamples(goal, context, () => { revealContext(); updateGoalCount(); showStatus(); saveDraft(); });

let mode = "work";
let pending = false;
let planController;
const practiceUI = initPractice({
  current:() => records.find(item => item.id === currentId),
  getLatest:id => latestRecords(readHistory() ?? records).get(id),
  save:row => saveRecord(row),
  selection:readyPlannerSelection, updateAction:renderNextAction,
  storageNotice:() => showStorageWarning("#result-view")
});
let storageWarning = "";
let records = readHistory() || [];
const unsavedRecords = new Map();
let currentId = null;
let currentView = "new";
let planNotice = null;

function renderPlanNotice() {
  const bar = $("#plan-notice");
  if (planNotice?.id && (currentId === planNotice.id || !records.some(row => row.id === planNotice.id))) planNotice = null;
  bar.hidden = !planNotice || (currentView === "new" && planNotice.state !== "ready");
  if (bar.hidden) return;
  bar.dataset.state = planNotice.state;
  $("#notice-title").textContent = planNotice.state === "ready" ? "你的路径已生成" :
    planNotice.state === "error" ? "这次生成未完成" : "正在生成路径";
  $("#notice-goal").textContent = planNotice.goal;
  $("#notice-open").textContent = planNotice.state === "ready" ? "打开结果" : planNotice.state === "error" ? "查看原因" : "查看进度";
}
$("#notice-open").addEventListener("click", () => {
  if (!planNotice) return;
  if (planNotice.id) return navigate("path/" + planNotice.id);
  navigate("new");
  if (planNotice?.message) showStatus(planNotice.message, planNotice.state === "error" ? "error" : "loading", planNotice.code);
  if (planNotice?.state === "error") planNotice = null;
  status.tabIndex = -1;
  status.focus();
});
$("#notice-dismiss").addEventListener("click", () => {
  planNotice = null;
  renderPlanNotice();
  $(".nav-item[aria-current=page]")?.focus({preventScroll:true});
});
async function copyResultText(contentId, statusId, label) {
  const content = $(contentId);
  const copyStatus = $(statusId);
  const rowId = currentId;
  const output = contentId === "#result-deliverable" ? records.find(row => row.id === rowId) : null;
  const file = output && tableFile(output);
  try {
    const source = file?.text ?? output?.plan.deliverable ?? content.textContent;
    await navigator.clipboard.writeText(source ?? content.textContent);
    if (rowId !== currentId) return false;
    copyStatus.textContent = "已复制" + label;
    return true;
  } catch {
    if (rowId !== currentId) return false;
    if (file) {
      copyStatus.textContent = "剪贴板不可用，可通过上方下载按钮获取完整表格。";
      return false;
    }
    const disclosure = content.closest("details");
    if (disclosure) {
      disclosure.open = true;
      content.focus({preventScroll:true});
      content.scrollIntoView({block:"center"});
    }
    const range = document.createRange();
    range.selectNodeContents(content);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    copyStatus.textContent = "已选中" + label + "，按 Ctrl+C 或使用系统复制菜单。";
    return false;
  }
}
$("#copy-deliverable").addEventListener("click", () => copyResultText("#result-deliverable", "#copy-status", "内容"));
$("#copy-agent").addEventListener("click", event => {
  const row = records.find(item => item.id === currentId);
  if (row?.plan.agent?.execution === "local") copyLocalHandoff(row,event.currentTarget);
  else copyResultText("#agent-prompt", "#agent-copy-status", "执行指令");
});

function validPlan(plan) {
  const hasText = (v) => typeof v === "string" && v.trim().length > 0;
  return plan && [plan.title, plan.summary, plan.deliverable].every(hasText) &&
    Array.isArray(plan.steps) && (plan.steps.length > 0 || plan.route === "answer") &&
    plan.steps.every(step => step && [step.title, step.action, step.done].every(hasText) &&
      Number.isInteger(step.minutes) && step.minutes > 0);
}

function readHistory() {
  try {
    const data = JSON.parse(localStorage.getItem(historyKey) || "[]");
    if (!Array.isArray(data)) return [];
    return data.filter(row => row && typeof row.id === "string" && Number.isFinite(row.createdAt) &&
      ["learn", "work"].includes(row.request?.mode) && typeof row.request.goal === "string" &&
      Array.isArray(row.checked) && validPlan(row.plan));
  } catch {
    storageWarning = "浏览器暂时无法读取本地记录。";
    return null;
  }
}

function latestRecords(stored) {
  const byId = new Map(stored.map(item => [item.id, item]));
  for (const [id, item] of unsavedRecords) byId.set(id, item);
  return byId;
}

function saveRecord(row, isNew = false) {
  const byId = latestRecords(readHistory() ?? records);
  if (!isNew && !byId.has(row.id)) return;
  row.lastActivityAt = Date.now();
  byId.set(row.id, row);
  records = [...byId.values()].sort((a, b) => b.createdAt - a.createdAt);
  try {
    localStorage.setItem(historyKey, JSON.stringify(records));
    unsavedRecords.clear();
    storageWarning = "";
  } catch {
    unsavedRecords.set(row.id, row);
    storageWarning = "浏览器未能保存本次更改。当前页面仍可查看，关闭后可能丢失。";
  }
  updateCount();
}

function el(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content != null) node.textContent = content;
  return node;
}

function updateCount() {
  if ($("#history-count")) $("#history-count").textContent = String(records.length);
  if (currentView === "new") renderResume();
}

function renderResume() {
  const next = recentUnfinished(records);
  const button = $("#resume-path");
  button.hidden = !next;
  if (!next) {
    button.removeAttribute("data-path-id");
    $("#resume-title").textContent = $("#resume-next").textContent = "";
    return;
  }
  button.dataset.pathId = next.row.id;
  $("#resume-title").textContent = next.row.plan.title;
  $("#resume-next").textContent = next.target.label + " · " + next.target.detail;
}

function openRecord(id) {
  const row = latestRecords(readHistory() ?? records).get(id);
  if (!row) { navigate("history"); return; }
  const target = resumeTarget(row);
  if (target) saveRecord(row);
  navigate("path/" + row.id);
  if (target && currentId === row.id) focusResumeTarget(target);
}

$("#resume-path").addEventListener("click", event => {
  openRecord(event.currentTarget.dataset.pathId);
});

function setMode(value) {
  mode = value === "work" ? "work" : "learn";
  for (const button of $$("[data-mode]")) {
    const active = button.dataset.mode === mode;
    button.setAttribute("aria-pressed", String(active));
    button.classList.toggle("active", active);
    button.classList.toggle("is-active", active);
  }
  const learn = mode === "learn";
  fieldFeedback(goal, "");
  $("#planner-intro").textContent = learn ? "从你已经会的地方开始，用一道新题检验学习成果。" : "带上手头的材料，拿到成品或可直接执行的指令。";
  $(".goal-field label").textContent = learn ? "你想学会独立做什么？" : "你要交付什么？";
  goal.placeholder = learn ? "例如，学会看懂销售表，能自己解释销售额下降的原因。" : "例如，把本周项目进展整理成发给主管的三句周报。";
  $("#context-label").textContent = learn ? "补充已有基础或难点" : "补充材料或要求";
  context.placeholder = learn ? "例如，我会用 Excel 求和，但分不清销量和价格各自的影响。" : "例如，贴入本周的完成情况、卡点和下一步安排。";
  $("#submit-label").textContent = learn ? "生成学习路径" : "开始处理";
  goalExamples.show(mode);
}

function showStatus(message = "", type = "", code = "") {
  if (planNotice?.state === "pending" && type === "loading") planNotice.message = message;
  $("#fix-model").hidden = !(type === "error" && ["KEY_MISSING","PROVIDER_AUTH","PROVIDER_ACCESS","PROVIDER_MODEL","INSUFFICIENT_BALANCE"].includes(code));
  status.textContent = message;
  status.dataset.state = type;
  status.classList.toggle("is-error", type === "error");
  status.hidden = !message;
}

function updateGoalCount() {
  vision.refreshShortcut();
  if ($("#goal-count")) $("#goal-count").textContent = String(goal.value.length);
  goal.setCustomValidity("");
  fieldFeedback(goal, "");
}

function fieldFeedback(input, message) {
  const note = $(input === goal ? "#goal-error" : "#budget-error");
  note.hidden = !message;
  note.textContent = message;
  if (message) input.setAttribute("aria-invalid", "true");
  else input.removeAttribute("aria-invalid");
}

form.addEventListener("invalid", event => {
  const input = event.target;
  if (input !== goal && input !== customMinutes && input !== dailyAmount) return;
  event.preventDefault();
  fieldFeedback(input, input === goal
    ? (mode === "learn" ? "先写下你想学会做的事，或选一个学习示例。" : "先写下想拿到的结果，或选一个工作示例。")
    : input.validationMessage || "请检查时间预算。");
  if (input === form.querySelector(":invalid")) input.focus();
}, true);

function progress(row) {
  const total = row.plan.steps.length;
  const done = row.plan.steps.reduce((count, _, i) => count + Number(row.checked[i] === true), 0);
  return {done, total, percent: total ? Math.round(done * 100 / total) : 100};
}

function modeLabel(value) { return value === "work" ? "完成工作" : "学习知识"; }

function renderProgress(row) {
  const {done, total, percent} = progress(row);
  const remaining = row.plan.steps.reduce((sum, step, i) => sum + (row.checked[i] ? 0 : step.minutes), 0);
  $("#progress-label").textContent = done + " / " + total + " 步已完成" + (remaining ? " · 剩余约 " + formatEffort(remaining) : "");
  $("#progress-fill").style.width = percent + "%";
  const track = $("#progress-fill").parentElement;
  track.setAttribute("role", "progressbar");
  track.setAttribute("aria-label", "路径完成进度");
  track.setAttribute("aria-valuenow", String(percent));
  track.setAttribute("aria-valuemin", "0");
  track.setAttribute("aria-valuemax", "100");
}

function styleToggle(card, button, marked, index, name) {
  card.classList.toggle("is-done", marked);
  button.setAttribute("aria-pressed", String(marked));
  button.setAttribute("aria-label", (marked ? "撤销完成" : "标记完成") + "第 " + (index + 1) + " 步，" + name);
  button.textContent = marked ? "✓" : String(index + 1).padStart(2, "0");
}

const routeLabels = {answer: "直接交付", delegate: "交给 Agent", learn: "AI 陪练", guided: "人机协作"};
const resultLabels = {answer: "答案", delegate: "预期交付物", learn: "学习材料", guided: "协作方案"};

function safeSourceUrl(raw) {
  try {
    const url = new URL(raw);
    if (url.protocol === "https:" && !url.username && !url.password) return url;
  } catch {}
  return null;
}

function renderEvidence(row) {
  const evidence = row.research;
  const statuses = {live: "已联网检索", limited: "检索结果有限", unavailable: "未取得在线证据", skipped: "直接交付 · 已跳过网页检索"};
  const status = row.originalPathId ? "按原任务生成本机交接指令" : statuses[evidence?.status] || "这条历史路径没有检索记录";
  const node = $("#research-status");
  node.textContent = [status, evidence?.note].filter(Boolean).join(" · ");
  const state = {live:"verified",limited:"partial",unavailable:"unavailable",skipped:"skipped"}[evidence?.status] || "skipped";
  node.dataset.state = state;
  $("#evidence-panel").dataset.state = state;
  const stamp = Date.parse(evidence?.checkedAt);
  $("#research-time").textContent = Number.isFinite(stamp) ? "检索于 " + new Date(stamp).toLocaleString("zh-CN", {hour12:false}) : "";
  const queries = (Array.isArray(evidence?.queries) ? evidence.queries : []).filter(q => typeof q === "string" && q.trim());
  $("#research-queries").textContent = queries.length ? "检索词　" + queries.join(" / ") : "";
  const list = $("#source-list");
  list.replaceChildren();
  for (const source of (Array.isArray(evidence?.sources) ? evidence.sources : [])) {
    const url = safeSourceUrl(source?.url);
    if (!url) continue;
    const item = el("li", "source-item");
    item.id = "source-" + source.id;
    const link = el("a", "source-link", source.title || url.hostname);
    link.href = url.href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    const adopted = row.plan.evidenceIds?.includes(source.id);
    const meta = [source.id, url.hostname, source.kind === "official" ? "官方资料" : "", adopted ? "方案依据" : "", source.evidence === "page" ? "页面内容" : "搜索摘要", source.publishedAt ? "来源日期 " + String(source.publishedAt).slice(0,10) : ""].filter(Boolean);
    item.append(link, el("small", "source-domain", meta.join(" · ")));
    if (source.snippet) {
      const details = el("details", "source-detail");
      details.append(el("summary", "", "查看摘录"), el("p", "source-snippet", source.snippet));
      item.append(details);
    }
    list.append(item);
  }
}


function renderSummary(text, expanded) {
  const button = $("#expand-summary");
  const firstStop = text.slice(0, 151).search(/[。！？]\s*/);
  const shortened = text.length > 150;
  $("#result-summary").textContent = shortened && !expanded
    ? (firstStop >= 20 ? text.slice(0, firstStop + 1) : text.slice(0, 148) + "…") : text;
  button.hidden = !shortened;
  button.setAttribute("aria-expanded", String(!!expanded));
  button.textContent = expanded ? "收起摘要" : "展开摘要";
}

$("#expand-summary").addEventListener("click", event => {
  const row = records.find(item => item.id === currentId);
  if (row) renderSummary(row.plan.summary, event.currentTarget.getAttribute("aria-expanded") !== "true");
});

function drawPath(row, completedIndex) {
  renderPathVisual($("#path-visual"), row, {
    onToggle: i => toggleStep(row, i), completedIndex
  });
}

function focusSection(element) {
  if (element.tabIndex < 0 && !element.hasAttribute("tabindex")) element.tabIndex = -1;
  element.focus({preventScroll:true});
  element.scrollIntoView({block:"center"});
}

async function handoff(row, tool, button, status, link) {
  if (button.disabled) return;
  button.disabled = true;
  const manual = $("#agent-manual-link");
  const url = safeSourceUrl(tool?.url);
  link.hidden = manual.hidden = true;
  function rememberOpening() {
    if (row.plan.route !== "delegate" || row.id !== currentId) return;
    const latest = latestRecords(readHistory() ?? records).get(row.id);
    if (!latest) return;
    Object.assign(row, latest, {toolOpenedAt:Date.now()});
    saveRecord(row);
    renderNextAction(row);
    showStorageWarning("#result-view");
  }
  function offerDestination(anchor, label) {
    anchor.href = url.href;
    anchor.textContent = label + tool.name + " ↗";
    anchor.onclick = rememberOpening;
    anchor.hidden = false;
  }
  let tab;
  try {
    // Both clipboard access and opening a tab may require the original click.
    const copying = copyResultText("#agent-prompt", "#agent-copy-status", "执行指令");
    if (url) {
      try {
        tab = window.open("about:blank", "_blank");
        if (tab) {
          tab.opener = null;
          tab.document.title = "正在打开 " + tool.name;
          tab.document.body.textContent = "正在复制执行指令…";
        }
      } catch { /* Browsers that restrict popups still get a regular link. */ }
    }
    const copied = await copying;
    if (currentId !== row.id || !button.isConnected) return;
    if (!copied) {
      status.textContent = "执行指令已选中，可手动复制。";
      if (url) offerDestination(manual, "复制后打开 ");
      return;
    }
    if (!url) { status.textContent = "执行指令已复制，可粘贴到执行工具。"; return; }
    if (tab && !tab.closed) {
      try {
        tab.location.replace(url.href);
        tab = null;
        rememberOpening();
        status.textContent = "指令已复制，请在 " + tool.name + " 中粘贴并执行。";
        return;
      } catch { /* Allow navigation explicitly when the browser rejects replace. */ }
    }
    status.textContent = "指令已复制，点链接打开执行工具。";
    offerDestination(link, "打开 ");
  } finally {
    tab?.close();
    button.disabled = false;
  }
}

async function copyLocalHandoff(row, trigger) {
  if (trigger.disabled) return;
  trigger.disabled = true;
  try {
    const copied = await copyResultText("#agent-prompt", "#agent-copy-status", "执行指令");
    if (row.id !== currentId) return;
    if (!copied) {
      $("#result-next-status").textContent = "指令已选中，可用系统复制菜单复制。";
      return;
    }
    const latest = latestRecords(readHistory() ?? records).get(row.id);
    if (!latest) return;
    Object.assign(row,latest,{agentPromptCopiedAt:Date.now()});
    saveRecord(row);
    renderNextAction(row);
    $("#result-next-status").textContent = "指令已复制。请在本机 " + row.plan.agent.name + " 的项目中粘贴并运行。";
    showStorageWarning("#result-view");
  } finally { trigger.disabled = false; }
}

function renderTools(row) {
  const offer = row.plan.route !== "delegate" && row.plan.agent?.prompt;
  renderToolChoice(row.plan.toolChoice, offer ? (...args) => handoff(row, ...args) : null, row.plan.agent?.execution === "local");
}

function needsCadHandoff(row) {
  if (row.plan.agent?.execution === "local" || !cadWorkRequest(row.request)) return false;
  if (/陪练|制图教练/.test(row.plan.agent?.name ?? "")) return true;
  return row.plan.route === "guided" && (
    /陪我练|每次只让(?:我|用户)做一个动作/.test(row.plan.agent?.prompt ?? "") ||
    /手动绘制|人工绘制|用户.{0,25}(?:落图|绘制)|手工绘图/.test(row.plan.summary));
}

function openCadHandoff(original) {
  const saved = latestRecords(readHistory() ?? records);
  const existing = [...saved.values()].find(item=>item.originalPathId === original.id && item.plan.agent?.execution === "local");
  if (existing) return openRecord(existing.id);
  const source = saved.get(original.id);
  if (!source) return navigate("history");
  const plan = buildCadWorkPlan(source.request);
  const row = {id:"cad-agent-" + source.id, originalPathId:source.id, createdAt:Date.now(), request:source.request,
    plan, generatedBy:"本地交接指令", checked:plan.steps.map(()=>false)};
  if (saved.has(row.id)) row.id = crypto.randomUUID();
  saveRecord(row,true);
  navigate("path/" + row.id);
}

function renderNextAction(row) {
  const button = $("#result-next-action");
  const panel = $("#result-next");
  const selfTest = $("#skip-to-practice");
  const checkpoint = $("#work-checkpoint");
  const repeat = $("#result-next-repeat");
  const local = row.plan.agent?.execution === "local";
  const guide = $("#local-agent-guide");
  const migrate = needsCadHandoff(row);
  guide.hidden = !local && !migrate;
  guide.textContent = local ? "在本机 " + row.plan.agent.name + " 中打开项目文件夹，复制下方指令并粘贴运行。"
    + (row.request.attachments?.length ? "把这次使用的原始附件放进同一文件夹。" : "") :
    migrate ? "这条旧路径采用了制图陪练。可以沿用原要求生成智能体出图方案，原记录和进度会保留。" : "";
  checkpoint.hidden = repeat.hidden = true;
  button.hidden = false;
  button.removeAttribute("aria-describedby");
  selfTest.hidden = true;
  panel.hidden = false;
  const prompt = row.plan.agent?.prompt;
  const file = tableFile(row);
  if (migrate) {
    button.textContent = "改用本机智能体出图";
    button.onclick = () => openCadHandoff(row);
  } else if (file) {
    button.textContent = "下载去重后的 " + file.name.slice(-3).toUpperCase();
    button.onclick = () => downloadResult(row);
  } else if (row.plan.practice?.question) {
    const review = visibleReview(row);
    const draft = row.practiceDraft ?? row.practiceAnswer;
    const waiting = practiceUI.busy.get(row.id);
    const next = row.plan.steps.findIndex((_, i) => !row.checked[i]);
    if (!waiting && !review && !draft?.trim() && !row.practiceRound && next !== -1 && row.plan.steps.some(step => step.endDay > 1)) {
      button.textContent = (next ? "继续第 " : "开始第 ") + (next + 1) + " 阶段";
      button.onclick = () => {
        $("#steps-panel").open = true;
        focusSection($("#steps-list").children[next].querySelector(".step-title"));
      };
      selfTest.hidden = false;
      selfTest.onclick = () => focusSection($("#practice-question"));
      return;
    }
    button.textContent = waiting === "next" ? "查看出题进度" : waiting ? "查看批改进度" : review ? "查看练习反馈" : draft || row.practiceRound ? "继续作答" : "开始练习";
    button.onclick = () => focusSection($(waiting || review ? "#practice-feedback" : draft ? "#practice-answer" : "#practice-question"));
  } else if (row.plan.route === "delegate" && prompt) {
    const tool = executionTool(row.plan.toolChoice?.primaryId);
    const url = local ? null : safeSourceUrl(tool?.url);
    const openTool = trigger => local ? copyLocalHandoff(row,trigger) : handoff(row, tool, trigger, $("#result-next-status"), $("#result-next-link"));
    if (Number.isFinite(row.toolOpenedAt) || Number.isFinite(row.agentPromptCopiedAt) || (row.plan.steps.length && row.plan.steps.every((_, i) => row.checked[i]))) {
      const next = row.plan.steps.findIndex((_, i) => !row.checked[i]);
      checkpoint.hidden = repeat.hidden = false;
      repeat.textContent = url ? "再次复制并打开 " + tool.name + " ↗" : "再次复制指令";
      repeat.onclick = () => openTool(repeat);
      button.hidden = next < 0;
      $("#work-stage").textContent = next < 0 ? "全部步骤已验收" : "待验收 " + (next + 1) + " / " + row.plan.steps.length + " · " + row.plan.steps[next].title;
      $("#work-criterion").textContent = next < 0 ? "" : row.plan.steps[next].done;
      button.textContent = "符合，标记这步完成";
      if (next >= 0) button.setAttribute("aria-describedby","work-stage work-criterion");
      button.onclick = next < 0 ? null : () => {
        $("#result-next-status").textContent = "已完成第 " + (next + 1) + " 步。";
        toggleStep(row, next);
        if (button.hidden) repeat.focus({preventScroll:true});
      };
    } else {
      button.textContent = local ? "复制给本机 " + row.plan.agent.name : url ? "复制指令并打开 " + tool.name + " ↗" : "复制执行指令";
      button.onclick = () => openTool(button);
    }
  } else if (row.request.mode === "work" && row.plan.steps.some((_, i) => !row.checked[i])) {
    const next = row.plan.steps.findIndex((_, i) => !row.checked[i]);
    button.textContent = "去做第 " + (next + 1) + " 步";
    button.onclick = () => {
      const stage = $("#path-visual").querySelector('[data-step-index="' + next + '"]');
      if (stage) { stage.click(); focusSection($("#pv-current-action")); }
    };
  } else if (row.request.mode === "work" && row.plan.steps.length) {
    checkpoint.hidden = false;
    $("#work-stage").textContent = "全部步骤已验收";
    $("#work-criterion").textContent = "";
    button.hidden = true;
    button.onclick = null;
  } else {
    panel.hidden = true;
    button.onclick = null;
  }
}

function toggleStep(row, index) {
  const list = $("#steps-list");
  const card = list.children[index];
  if (!card || currentId !== row.id) return;
  const toggle = card.querySelector(".step-toggle");
  const moveListFocus = row.focusStep && document.activeElement === toggle;
  const latest = readHistory()?.find(item => item.id === row.id);
  if (latest && !storageWarning) row.checked = latest.checked.slice();
  row.checked[index] = toggle.getAttribute("aria-pressed") !== "true";
  saveRecord(row);
  for (const [i, item] of [...list.children].entries()) {
    styleToggle(item, item.querySelector(".step-toggle"), row.checked[i] === true, i, row.plan.steps[i].title);
  }
  renderProgress(row);
  renderFocusedStep(row);
  drawPath(row, index);
  renderNextAction(row);
  if (moveListFocus) (list.querySelector(".step-card:not([hidden]) .step-toggle") || $("#focus-step")).focus({preventScroll:true});
  showStorageWarning("#result-view");
}

function renderResult(row) {
  const view = $("#result-view");
  const changed = view.dataset.recordId !== row.id;
  const spansDays = row.plan.steps.some(step => step.endDay > 1);
  view.dataset.recordId = row.id;
  if (changed) {
    $("#agent-details").open = false;
    $("#evidence-panel").open = false;
    $("#steps-panel").open = !!row.focusStep || (row.request.mode === "learn" && spansDays);
    $("#answer-material").open = false;
    $("#result-next-status").textContent = "";
    $("#result-next-link").hidden = $("#agent-manual-link").hidden = true;
  }
  $("#copy-status").textContent = "";
  $("#agent-copy-status").textContent = "";
  $("#result-title").textContent = row.plan.title;
  renderSummary(row.plan.summary, !changed && $("#expand-summary").getAttribute("aria-expanded") === "true");
  renderDocument($("#result-deliverable"), row.plan.deliverable);
  showTablePreview($("#result-deliverable"), tableFile(row));
  const attached = Array.isArray(row.request.attachments) ? row.request.attachments : [];
  const material = [(row.plan.route === "answer" || attached.length) ? row.request.context?.trim() : "",
    ...attached.filter(item => typeof item?.text === "string").map(item =>
      item.name + "（" + (item.kind === "image" ? "图片描述" : item.complete ? "完整文字" : "选用文字") + "）\n" + item.text)].filter(Boolean).join("\n\n");
  const save = $("#export-result");
  const direct = row.plan.route === "answer";
  const file = tableFile(row);
  const redundant = direct && (row.plan.summary.trim() === row.plan.deliverable.trim() ||
    row.plan.summary.trim() === "可直接复制使用。");
  $("#result-summary").hidden = redundant;
  if (redundant) $("#expand-summary").hidden = true;
  const outputActions = $("#deliverable-actions");
  $("#copy-deliverable span").textContent = file ? "复制表格" : direct ? "复制全文" : "复制内容";
  view.dataset.output = file ? "file" : direct ? "text" : "plan";
  const nextPanel = $("#result-next");
  if (file) {
    if (nextPanel.parentElement !== outputActions) outputActions.prepend(nextPanel);
  } else if (nextPanel.parentElement === outputActions) {
    $("#path-visual").before(nextPanel);
  }
  if (direct) {
    if (save.parentElement !== outputActions) outputActions.append(save);
  } else if (save.parentElement === outputActions) $("#adjust-plan").after(save);
  save.hidden = !!file;
  save.textContent = direct ? "下载 TXT" : "导出行动清单 .md";
  save.onclick = () => downloadResult(row);
  $("#answer-original").textContent = material || "";
  $("#answer-material").hidden = !material;
  $("#result-route").textContent = routeLabels[row.plan.route] || "行动路径";
  $("#result-model").textContent = row.generatedBy ? "生成方式 · " + row.generatedBy : "";
  renderTools(row);
  const rationale = $("#result-rationale");
  rationale.replaceChildren();
  for (const part of (row.plan.rationale || "").split(/(\[S\d+\])/g)) {
    const id = part.slice(1, -1);
    if (!part.startsWith("[") || !row.research?.sources?.some(s => s.id === id)) {
      rationale.append(document.createTextNode(part));
      continue;
    }
    const button = el("button", "source-ref", part);
    button.type = "button";
    button.setAttribute("aria-label", "查看来源 " + id);
    button.addEventListener("click", () => {
      const item = document.getElementById("source-" + id);
      if (!item) return;
      $("#evidence-panel").open = true;
      const details = item.querySelector("details");
      if (details) details.open = true;
      item.querySelector("a")?.focus({preventScroll:true});
      item.scrollIntoView({block:"center"});
    });
    rationale.append(button);
  }
  $("#deliverable-heading").textContent = file ? "去重结果" : direct ? "成品正文" : resultLabels[row.plan.route] || "最终交付物";
  $("#result-view").dataset.route = row.plan.route || "legacy";
  $("#agent-panel").hidden = !row.plan.agent?.prompt;
  $("#agent-heading").textContent = row.request.mode === "learn" ? "AI 陪练指令" : "执行指令";
  $("#agent-name").textContent = row.plan.agent?.name || "";
  $("#agent-prompt").textContent = row.plan.agent?.prompt || "";
  const original = $("#cad-original");
  original.hidden = !row.originalPathId || !records.some(item => item.id === row.originalPathId);
  if (!original.hidden) original.href = "#path/" + row.originalPathId;
  const agentPanel = $("#agent-panel");
  if (row.plan.route === "learn") agentPanel.parentElement.append(agentPanel);
  else agentPanel.parentElement.prepend(agentPanel);
  $("#steps-panel").hidden = !row.plan.steps.length;
  $("#steps-heading").textContent = spansDays ? "阶段安排与验收" : row.request.mode === "learn" ? "学习行动清单" : "文字步骤清单";
  renderEvidence(row);
  const sourceCount = $("#source-list").children.length;
  $("#evidence-count").textContent = sourceCount ? sourceCount + " 个来源" : "";
  practiceUI.render(row);
  if ($("#result-mode")) $("#result-mode").textContent = modeLabel(row.request.mode);
  if ($("#result-time")) {
    const time = row.plan.steps.reduce((sum, step) => sum + step.minutes, 0);
    const budget = row.request.timeBudget;
    const schedule = isCalendarUnit(budget?.unit) ? " · " + budgetLabel(budget) : "";
    $("#result-time").textContent = (time ? "预计投入 " + formatEffort(time) : "即时可用") + schedule;
  }
  renderProgress(row);
  const list = $("#steps-list");
  const fragment = document.createDocumentFragment();
  row.plan.steps.forEach((step, i) => {
    const card = el(["OL", "UL"].includes(list.tagName) ? "li" : "article", "step-card");
    const toggle = el("button", "step-toggle");
    toggle.type = "button";
    styleToggle(card, toggle, row.checked[i] === true, i, step.title);
    toggle.addEventListener("click", () => toggleStep(row, i));
    const body = el("div", "step-body");
    const head = el("div", "step-head");
    head.append(el("h3", "step-title", step.title), el("span", "step-time", stepTiming(step)));
    const criterion = el("p", "step-done");
    criterion.append(el("strong", "", "完成标准　"), document.createTextNode(step.done));
    body.append(head, el("p", "step-action", step.action), criterion);
    card.append(toggle, body);
    fragment.append(card);
  });
  list.replaceChildren(fragment);
  renderFocusedStep(row);
  drawPath(row);
  renderNextAction(row);
  showStorageWarning("#result-view");
}

function renderFocusedStep(row) {
  const next = row.plan.steps.findIndex((_, index) => !row.checked[index]);
  const focus = $("#focus-step");
  focus.hidden = row.plan.steps.length < 2;
  focus.setAttribute("aria-pressed", String(!!row.focusStep));
  focus.textContent = row.focusStep ? "查看全部步骤" : "只看下一步";
  for (const [index, card] of [...$("#steps-list").children].entries()) card.hidden = !!row.focusStep && index !== next;
  $("#steps-finished").hidden = !(row.focusStep && next === -1 && row.plan.steps.length);
}

$("#focus-step").addEventListener("click", () => {
  const row = records.find(item => item.id === currentId);
  if (!row) return;
  row.focusStep = !row.focusStep;
  saveRecord(row);
  renderFocusedStep(row);
});

function showStorageWarning(selector) {
  const parent = $(selector);
  let node = parent.querySelector(".storage-warning");
  if (!storageWarning) { node?.remove(); return; }
  if (!node) {
    node = el("p", "storage-warning");
    node.setAttribute("role", "status");
    parent.append(node);
  }
  node.textContent = storageWarning;
}

const historyDialog = $("#history-dialog");
let removalIds = [];

function confirmRemoval(row) {
  removalIds = row ? [row.id] : records.map(item => item.id);
  if (!removalIds.length) return;
  $("#history-dialog-title").textContent = row ? "删除这条路径？" : "清空路径记录？";
  $("#history-dialog-note").textContent = row
    ? "《" + row.plan.title + "》和它的完成进度将从此浏览器移除，删除后无法恢复。"
    : "将删除当前显示的 " + removalIds.length + " 条路径及其完成进度。清空后无法恢复。";
  $("#history-confirm").textContent = row ? "确认删除" : "确认清空";
  historyDialog.showModal();
}

$("#clear-history").addEventListener("click", () => confirmRemoval());
$("#delete-current-path").addEventListener("click", () => {
  const row = records.find(item => item.id === currentId);
  if (row) confirmRemoval(row);
});
$("#history-cancel").addEventListener("click", () => historyDialog.close());
historyDialog.addEventListener("close", () => { removalIds = []; });
$("#history-confirm").addEventListener("click", () => {
  const ids = new Set(removalIds);
  historyDialog.close();
  const stored = readHistory();
  const message = $("#history-status");
  message.textContent = "";
  if (!stored) { showStorageWarning("#" + currentView + "-view"); return; }
  const latest = latestRecords(stored);
  let removed = 0;
  for (const id of ids) if (latest.delete(id)) removed++;
  const remaining = [...latest.values()].sort((a, b) => b.createdAt - a.createdAt);
  try {
    if (remaining.length) localStorage.setItem(historyKey, JSON.stringify(remaining));
    else localStorage.removeItem(historyKey);
  } catch {
    storageWarning = "删除未成功，请检查浏览器的本地存储权限后重试。";
    showStorageWarning("#" + currentView + "-view");
    return;
  }
  records = remaining;
  unsavedRecords.clear();
  storageWarning = "";
  updateCount();
  renderRoute(false);
  message.textContent = removed ? "已删除 " + removed + " 条路径记录。" : "所选记录已移除。";
  ($("#history-list button") || $("#history-view h1")).focus();
});

let historyFilter = "all";
$("#history-search").addEventListener("input", () => renderHistory());
$("#history-filters").addEventListener("click", event => {
  const filter = event.target.closest("button[data-state]");
  if (!filter) return;
  historyFilter = filter.dataset.state;
  renderHistory();
});

function renderHistory() {
  const list = $("#history-list");
  const input = $("#history-search");
  if (!records.length) { input.value = ""; historyFilter = "all"; }
  const query = input.value.trim().normalize("NFKC").toLowerCase();
  const filtered = Boolean(query) || historyFilter !== "all";
  $("#history-controls").hidden = !records.length;
  $("#clear-history").hidden = !records.length || filtered;
  for (const option of $("#history-filters").children) option.setAttribute("aria-pressed",String(option.dataset.state === historyFilter));
  list.replaceChildren();
  if (records.length === 0) {
    const empty = el("div", "history-empty");
    const button = el("button", "history-open", "创建第一条路径");
    button.type = "button";
    button.addEventListener("click", () => navigate("new"));
    empty.append(el("h3", "", "还没有路径记录"), el("p", "", "生成第一条路径后，可以在这里继续上次的进度。"), button);
    list.append(empty);
  } else {
    const fmt = new Intl.DateTimeFormat("zh-CN", {year: "numeric", month: "short", day: "numeric"});
    const terms = query.split(/\s+/).filter(Boolean);
    for (const row of records) {
      const {done, total} = progress(row);
      const target = resumeTarget(row);
      if ((historyFilter === "active" && !target) || (historyFilter === "complete" && target)) continue;
      const attachmentNames = Array.isArray(row.request.attachments) ? row.request.attachments.map(item => item?.name) : [];
      const searchable = [row.plan.title, row.request.goal, row.plan.summary, row.plan.file?.name, ...attachmentNames].join("\n").normalize("NFKC").toLowerCase();
      if (!terms.every(term => searchable.includes(term))) continue;
      const card = el("article", "history-card");
      const info = el("div", "history-info");
      info.append(el("div", "history-meta", (routeLabels[row.plan.route] || modeLabel(row.request.mode)) + " · " + fmt.format(row.createdAt)),
        el("h3", "history-title", row.plan.title), el("p", "history-summary", row.plan.summary),
        el("small", "history-progress", [total ? "已完成 " + done + " / " + total + " 步" : "直接答案", target?.detail].filter(Boolean).join(" · ")));
      const button = el("button", "history-open", target?.label || "查看路径");
      button.type = "button";
      button.addEventListener("click", () => openRecord(row.id));
      const actions = el("div", "history-actions");
      const remove = el("button", "secondary history-remove", "删除");
      remove.type = "button";
      remove.setAttribute("aria-label", "删除路径：" + row.plan.title);
      remove.addEventListener("click", () => confirmRemoval(row));
      actions.append(button, remove);
      card.append(info, actions);
      list.append(card);
    }
    if (!list.children.length) {
      const empty = el("div", "history-empty");
      const reset = el("button", "history-open", "显示全部记录");
      reset.type = "button";
      reset.onclick = () => { input.value = ""; historyFilter = "all"; renderHistory(); input.focus(); };
      empty.append(el("h3","","没有符合条件的记录"), reset);
      list.append(empty);
    }
  }
  showStorageWarning("#history-view");
}

let readingModule;
function openReading() {
  if (readingModule) return;
  const root = $("#reading-view");
  readingModule = import("./reading.js").then(({initReading}) => {
    const focus = root.contains(document.activeElement);
    initReading(root,{selection:readyPlannerSelection,openSettings:openModelSettings});
    if (focus && !root.hidden) {
      const heading = root.querySelector("h1");
      heading.tabIndex = -1;
      heading.focus({preventScroll:true});
    }
  }).catch(() => {
    readingModule = null;
    const retry = el("button","secondary","重新载入");
    retry.onclick = openReading;
    root.replaceChildren(el("h1","","读懂原文"),el("p","","阅读模块加载失败，请重试。"),retry);
  });
}

let decisionModule;
function openDecision() {
  if (decisionModule) return;
  const container = $("#decision-view");
  const sheets = ["./decision.css", "./decision-network.css"].map(href => {
    const sheet = document.createElement("link");
    sheet.rel = "stylesheet";
    sheet.href = href;
    return sheet;
  });
  const styles = Promise.all(sheets.map(sheet => new Promise((resolve, reject) => {
    sheet.onload = resolve;
    sheet.onerror = reject;
    document.head.append(sheet);
  })));
  decisionModule = Promise.all([styles, import("./decision.js")]).then(([, module]) => {
    const restoreFocus = !container.hidden && container.contains(document.activeElement);
    module.initDecision({container, getSelection:readyPlannerSelection, onModelSettings:() => $("#model-settings").click()});
    if (restoreFocus) {
      const heading = container.querySelector("h1");
      heading.tabIndex = -1;
      heading.focus({preventScroll: true});
    }
  }).catch(() => {
    decisionModule = null;
    for (const sheet of sheets) sheet.remove();
    const retry = el("button","secondary","重新打开推演台");
    retry.type = "button";
    retry.onclick = openDecision;
    container.replaceChildren(el("h1","","决策推演"), el("p","","页面加载失败，请检查本机连接。"), retry);
  });
}

function renderRoute(moveFocus = true) {
  const route = location.hash.slice(1);
  currentId = route.startsWith("path/") ? route.slice(5) : null;
  const row = currentId && records.find(item => item.id === currentId);
  currentView = row ? "result" : ["catalog","decision","reading","history"].includes(route) ? route : currentId ? "history" : "new";
  document.body.dataset.view = currentView;
  if (currentView !== "new" && $("#examples-picker").open) $("#examples-picker").close();
  if (currentId && !row) {
    currentId = null;
    history.replaceState(null, "", "#history");
    $("#history-status").textContent = "这条路径记录已移除。";
  } else if (currentView !== "history") {
    $("#history-status").textContent = "";
  }
  $("#page-label").textContent = {new: "路径规划", decision:"决策推演", reading:"读懂原文", catalog:"AI 能力库", history: "路径记录", result: "我的行动路径"}[currentView];
  document.title = $("#page-label").textContent + " · 近路 AI";
  for (const name of ["new", "decision", "reading", "catalog", "history", "result"]) $("#" + name + "-view").hidden = currentView !== name;
  for (const button of $$("[data-nav]")) {
    const active = button.dataset.nav === (currentView === "result" ? "history" : currentView);
    button.classList.toggle("active", active);
    button.classList.toggle("is-active", active);
    if (active) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  }
  if (row) renderResult(row);
  if (currentView === "decision") openDecision();
  if (currentView === "reading") openReading();
  if (currentView === "catalog") renderCatalog();
  if (currentView === "new") renderResume();
  if (currentView === "history") renderHistory();
  renderPlanNotice();
  if (moveFocus) {
    const heading = $("#" + currentView + "-view").querySelector("h1,h2");
    if (heading) { heading.tabIndex = -1; heading.focus({preventScroll: true}); }
    window.scrollTo(0, 0);
  }
}

function navigate(route) {
  if (location.hash !== "#" + route) history.pushState(null, "", "#" + route);
  renderRoute();
}

function fillForm(request) {
  goalExamples.restoreUndo(null);
  vision.reset(request.attachments ?? request.visionDescription ?? []);
  setMode(request.mode);
  goal.value = request.goal;
  context.value = request.context || "";
  revealContext();
  const original = request.timeBudget || presetBudget(String(request.minutes || 60));
  minutes.value = [...minutes.options].find(option => {
    if (option.value === "custom") return false;
    const preset = presetBudget(option.value);
    return preset.unit === original.unit && preset.amount === original.amount;
  })?.value || "custom";
  customMinutes.value = minutes.value === "custom" ? String(original.amount) : "";
  customUnit.value = original.unit;
  dailyUnit.value = "minute";
  dailyAmount.value = String(original.dailyMinutes ?? defaultDailyMinutes);
  showTimeInput();
  setToolPreference(request.preferredToolId);
  updateGoalCount();
  showStatus();
}

function updateContextLabel() {
  $("#context-state").textContent = context.value.trim() ? "已填写" : "选填";
}
function revealContext() {
  $("#context-options").open = !!context.value.trim();
  updateContextLabel();
}
context.addEventListener("input", updateContextLabel);
submit.title = "Ctrl+Enter 或 ⌘+Enter";
form.addEventListener("keydown", event => {
  if ((event.target === goal || event.target === context) && event.key === "Enter" &&
      (event.ctrlKey || event.metaKey) && !event.isComposing && event.keyCode !== 229 && !event.repeat) {
    event.preventDefault();
    if (!submit.disabled) form.requestSubmit(submit);
  }
});

const draftKey = "jinlu.goalDraft.v1";
function saveDraft() {
  vision.refreshShortcut();
  try {
    localStorage.setItem(draftKey, JSON.stringify({mode,goal:goal.value,context:context.value,
      budget:minutes.value,custom:customMinutes.value,customUnit:customUnit.value,dailyAmount:dailyAmount.value,
      dailyUnit:dailyUnit.value,preferredToolId:toolPreference(), attachments:vision.snapshot(),
      exampleUndo:goalExamples.undoSnapshot()}));
  } catch {}
}

function restoreDraft() {
  try {
    const draft = JSON.parse(localStorage.getItem(draftKey));
    if (!draft || typeof draft.goal !== "string" || typeof draft.context !== "string") return;
    fillForm({mode:draft.mode,goal:draft.goal.slice(0,1000),context:draft.context.slice(0,8000),
      attachments:draft.attachments ?? (typeof draft.visionDescription === "string" ? draft.visionDescription : []),
      minutes: Number(draft.budget === "custom" ? draft.custom : draft.budget) || 60,
      preferredToolId:typeof draft.preferredToolId === "string" ? draft.preferredToolId : ""});
    goalExamples.restoreUndo(draft.exampleUndo);
    if ([...minutes.options].some(option => option.value === draft.budget)) minutes.value = draft.budget;
    customMinutes.value = draft.custom ?? "";
    customUnit.value = draft.customUnit || "minute";
    if (!customUnit.value) customUnit.value = "minute";
    dailyUnit.value = draft.dailyUnit === "hour" ? "hour" : "minute";
    dailyAmount.value = draft.dailyAmount ?? String(defaultDailyMinutes);
    showTimeInput();
  } catch {}
}

function adjustPlan() {
  const row = records.find(item => item.id === currentId);
  if (!row) return;
  const completed = row.plan.steps.filter((_, i) => row.checked[i]);
  const next = row.plan.steps.find((_, i) => !row.checked[i]);
  let completedText = completed.length ? completed.map(step => step.title).join("、") : "尚未勾选步骤";
  const review = row.practiceReview || row.practiceHistory?.at(-1)?.review;
  if (review) {
    const feedback = (review.feedback + " " + review.next).replace(/\s+/g, " ").slice(0, 650);
    completedText += "。迁移练习" + (review.verdict === "pass" ? "已通过" : "需要再练") + "。上次反馈：" + feedback;
  }
  const progressNotes = [
    "已完成：" + completedText,
    next ? "接下来：" + next.title : "当前路径已完成",
    "本次要调整的地方："
  ].join("\n");
  const original = (row.request.context || "")
    .replace(/【上次路径进度】\n已完成：[^\n]*\n(?:接下来：[^\n]*|当前路径已完成)\n本次要调整的地方：/g, "")
    .trim();
  const contextValue = [original, "【上次路径进度】\n" + progressNotes].filter(Boolean).join("\n\n");
  context.maxLength = 8000;
  fillForm({...row.request, context: contextValue});
  saveDraft();
  navigate("new");
  const details = context.closest("details");
  if (details) details.open = true;
  context.focus();
  context.setSelectionRange(context.value.length, context.value.length);
}

function requestValues() {
  const raw = formBudget();
  let effort = null;
  try { effort = resolveBudget(raw).minutes; } catch { /* A draft may become incomplete during a pending request. */ }
  return {mode, goal: goal.value.trim(), context:context.value.trim(), attachments:vision.values(), minutes:effort, timeBudget:raw,
    ...plannerSelection(), ...(toolPreference() ? {preferredToolId:toolPreference()} : {})};
}

function presetBudget(value) {
  const match = /^(\d+)([dwm])$/.exec(value);
  if (match) return {amount:Number(match[1]), unit:{d:"day", w:"week", m:"month"}[match[2]]};
  const n = Number(value);
  return [60, 120, 240].includes(n) ? {amount:n / 60, unit:"hour"} : {amount:n, unit:"minute"};
}

function formBudget() {
  const raw = minutes.value === "custom" ? {amount:customMinutes.valueAsNumber, unit:customUnit.value} : presetBudget(minutes.value);
  if (isCalendarUnit(raw.unit)) {
    const daily = dailyAmount.valueAsNumber * (dailyUnit.value === "hour" ? 60 : 1);
    const rounded = Math.round(daily);
    raw.dailyMinutes = Math.abs(daily - rounded) < 1e-6 ? rounded : daily;
  }
  return raw;
}

function showTimeInput() {
  fieldFeedback(customMinutes, "");
  fieldFeedback(dailyAmount, "");
  customMinutes.setCustomValidity("");
  dailyAmount.setCustomValidity("");
  const enabled = minutes.value === "custom";
  $("#custom-time").hidden = !enabled;
  customMinutes.disabled = !enabled;
  customMinutes.required = enabled;
  customUnit.disabled = !enabled;
  const raw = formBudget();
  const calendar = isCalendarUnit(raw.unit);
  $("#daily-budget").hidden = !calendar;
  dailyAmount.disabled = dailyUnit.disabled = !calendar;
  dailyAmount.required = calendar;
  dailyAmount.min = dailyUnit.value === "hour" ? "0" : "1";
  dailyAmount.max = dailyUnit.value === "hour" ? "24" : "1440";
  dailyAmount.step = dailyUnit.value === "hour" ? "any" : "1";
  const hint = $("#budget-hint");
  hint.hidden = true;
  try {
    resolveBudget({...raw, dailyMinutes:defaultDailyMinutes});
  } catch (error) {
    customMinutes.setCustomValidity(error.message);
    return;
  }
  if (!calendar) return;
  try {
    const resolved = resolveBudget(raw);
    hint.textContent = (raw.unit === "month" ? "按每月 30 天估算，" : "") + resolved.days + " 天内共可投入 " + formatEffort(resolved.minutes) + "。";
    hint.hidden = false;
  } catch (error) {
    dailyAmount.setCustomValidity(dailyUnit.value === "hour" ? "每天请输入 24 小时以内的时长，支持 0.5 或 1.5 小时，最小精度为一分钟。" : error.message);
  }
}
minutes.addEventListener("change", () => { showTimeInput(); if (!customMinutes.disabled) customMinutes.focus(); });
customUnit.addEventListener("change", showTimeInput);
customMinutes.addEventListener("input", showTimeInput);
dailyAmount.addEventListener("input", showTimeInput);
dailyUnit.addEventListener("change", () => {
  const n = dailyAmount.valueAsNumber;
  if (Number.isFinite(n)) dailyAmount.value = String(Number((dailyUnit.value === "hour" ? n / 60 : n * 60).toFixed(8)));
  showTimeInput();
});

const phases = {
  triage: "正在判断任务类型，提取适合公开检索的关键词…",
  search: "正在联网检索相关方法和 AI 工具能力…",
  compose: "正在结合检索结果，生成可直接使用的方案…"
};

async function readPlanResponse(response) {
  if (!response.headers.get("content-type")?.includes("application/x-ndjson")) {
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) throw Object.assign(new Error(data?.error || "生成失败，请再试一次。"), {code:data?.code});
    return data;
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  try {
    while (true) {
      const chunk = await reader.read();
      buffer += chunk.value || "";
      const lines = buffer.split("\n");
      buffer = chunk.done ? "" : lines.pop();
      for (const line of lines) {
        if (!line.trim()) continue;
        const event = JSON.parse(line);
        if (event.type === "error") throw Object.assign(new Error(event.error || "生成失败，请再试一次。"), {code:event.code});
        if (event.type === "result") return event.data;
        if (event.type === "progress" && phases[event.phase]) showStatus(phases[event.phase], "loading");
      }
      if (chunk.done) throw new Error("连接提前结束，目标已保留，可以重新生成。");
    }
  } finally {
    reader.releaseLock();
  }
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (pending) return;
  const request = requestValues();
  if (!request.goal) {
    goal.setCustomValidity("请先写下你想达成的目标。");
    goal.reportValidity();
    return;
  }
  pending = true;
  planNotice = {state:"pending", goal:request.goal};
  renderPlanNotice();
  planController = new AbortController();
  $("#cancel-plan").hidden = false;
  submit.disabled = true;
  form.setAttribute("aria-busy", "true");
  showStatus("正在判断解决方式。需要查证时，将检索公开资料并核对工具能力…", "loading");
  try {
    request.attachments = await vision.prepare();
    planController.signal.throwIfAborted();
    if (request.context.length > 8000) throw new Error("手头的材料和要求最多可填 8000 字，请精简后重试。");
    if (!request.provider) Object.assign(request, await readyPlannerSelection());
    const response = await fetch("/api/plan", {method: "POST", headers: {"Content-Type": "application/json", Accept: "application/x-ndjson"},
      body: JSON.stringify(request), signal: AbortSignal.any([planController.signal, AbortSignal.timeout(135000)])});
    const body = await readPlanResponse(response);
    if (!validPlan(body?.plan)) throw new Error("返回的路径不完整，请重新生成。");
    const row = {id: crypto.randomUUID(), createdAt: Date.now(), request, plan: body.plan, research:body.research,
      generatedBy: body.source === "local" ? (body.plan.agent?.execution === "local" ? "本地交接指令" : body.plan.file ? "本机文件处理" : "本机计算") : body.model || request.model || "",
      checked: body.plan.steps.map(() => false)};
    saveRecord(row, true);
    planNotice = {state:"ready", goal:row.plan.title, id:row.id};
    const current = requestValues();
    if (currentView === "new" && JSON.stringify(current.timeBudget) === JSON.stringify(request.timeBudget) &&
        JSON.stringify(current.attachments) === JSON.stringify(request.attachments) &&
        ["mode","goal","context","minutes","provider","model","preferredToolId"].every(key=>current[key] === request[key])) {
      showStatus();
      navigate("path/" + row.id);
    } else {
      showStatus();
      renderPlanNotice();
      if (currentView === "history") renderHistory();
    }
  } catch (error) {
    const message = error.name === "AbortError" ? "已取消，目标和背景已保留。" : error.name === "TimeoutError" ? "生成超时，请稍后再试。" :
      error instanceof TypeError ? "连接失败，请确认本地服务正在运行后重试。" : error.message;
    showStatus(message, error.name === "AbortError" ? "" : "error", error.code);
    planNotice = error.name === "AbortError" || currentView === "new" ? null : {state:"error", goal:request.goal, message, code:error.code};
    renderPlanNotice();
  } finally {
    pending = false;
    $("#cancel-plan").hidden = true;
    submit.disabled = false;
    form.removeAttribute("aria-busy");
  }
});
$("#cancel-plan").addEventListener("click", () => { planController?.abort(); vision.cancel(); });
$("#fix-model").addEventListener("click", () => $("#model-settings").click());

for (const button of $$("[data-mode]")) button.addEventListener("click", () => { setMode(button.dataset.mode); saveDraft(); });
for (const button of $$("[data-nav]")) button.addEventListener("click", event => {
  event.preventDefault();
  if (button.dataset.nav === "new" && button.closest("#result-view")) {
    form.reset();
    fillForm({mode: "work", goal: "", minutes: 60});
    saveDraft();
  }
  navigate(button.dataset.nav);
});
goal.addEventListener("input", updateGoalCount);
$("#adjust-plan").addEventListener("click", adjustPlan);
window.addEventListener("popstate", () => renderRoute());
window.addEventListener("storage", event => {
  if (event.key !== historyKey && event.key !== null) return;
  const stored = readHistory();
  if (stored) records = [...latestRecords(stored).values()].sort((a, b) => b.createdAt - a.createdAt);
  updateCount();
  renderRoute(false);
});
setMode(mode);
restoreDraft();
form.addEventListener("input",saveDraft);
form.addEventListener("change",saveDraft);
$("#clear-preference").addEventListener("click",()=>queueMicrotask(saveDraft));
updateGoalCount();
updateCount();
renderRoute(false);
initWorkbench(task => {
  if (task && !goal.value.trim()) {
    goal.value = task.slice(0, goal.maxLength);
    goal.dispatchEvent(new Event("input", {bubbles:true}));
  }
  navigate("new");
  saveDraft();
  goal.focus();
}, () => {
  const row = records.find(item => item.id === currentId);
  if (row) { renderTools(row); renderNextAction(row); }
});
