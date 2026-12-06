import {searchDirectory} from './tool-matching.js';
import {directoryEntries, groupMatches} from './catalog-products.js';
import {catalogLogos} from './catalog-logos.js';

const byId = id => document.getElementById(id);
const preferenceKey = "jinlu.planner.v1";
let providers = [];
let tools = [];
let active = null;
let initialModels;
export let openModelSettings;
let preferred = "";
let selectedCategory = "";
const comparison = new Map(); // Product ID -> capability entry used for comparison and handoff.
const selectedSpecialties = new Map();
const domains = {
  "文本与推理":["text","math","translate"],
  "办公与研究":["office","research","spreadsheet","slides","ocr"],
  "编程":["code"], "学习":["learn"],
  "图像与设计":["image","image-edit","vector"],
  "视频":["video","video-edit","dub"],
  "音乐与声音":["music","voice","sfx","transcribe"],
  "3D":["3d"], "多模态理解":["multimodal"]
};
let directoryTask = "";

function element(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

function action(label, cls, handler) {
  const button = element("button", cls, label);
  button.type = "button";
  button.addEventListener("click", handler);
  return button;
}

function external(label, address) {
  const link = element("a", "official-link", label);
  try {
    const url = new URL(address);
    if (url.protocol !== "https:") return document.createTextNode("");
    link.href = url.href;
  } catch { return document.createTextNode(""); }
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

async function json(url, init) {
  const res = await fetch(url, {signal:AbortSignal.timeout(12000), ...init});
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "本机服务暂时无法处理请求。");
  return data;
}

export function plannerSelection() { return active ? {...active} : {}; }
export async function readyPlannerSelection() {
  if (!active) await initialModels;
  if (!active) throw new Error("尚未读取规划模型。请打开右上角模型设置后重试。");
  return {...active};
}
export function toolPreference() { return preferred; }
export function setToolPreference(id = "") {
  preferred = id || "";
  const band = byId("preferred-tool");
  band.hidden = !preferred;
  const name = tools.find(tool => tool.id === preferred)?.name || preferred;
  band.querySelector("span").textContent = preferred ? "优先考虑　" + name : "";
}

function setActive(selection) {
  active = selection;
  const provider = providers.find(p => p.id === active.provider);
  const model = provider?.models.find(m => m.id === active.model);
  byId("engine-label").textContent = model?.name || active.model;
  byId("model-settings").title = "切换规划模型 · " + provider.name + " / " + active.model;
}

function options(select, items) {
  select.replaceChildren(...items.map(item => new Option(item.name, item.id)));
}

function modelFields(existingModel) {
  const p = providers.find(p => p.id === byId("provider-picker").value);
  if (!p) return;
  byId("provider-key").value = "";
  byId("provider-key").required = !p.configured;
  byId("provider-key").placeholder = p.configured ? "已配置，留空沿用当前密钥" : "输入 " + p.name + " 的 API 密钥";
  const scope = document.documentElement.dataset.edition === "web" ? "当前标签页" : "本机";
  byId("key-state").textContent = scope + (p.configured ? "已配置密钥" : "尚未配置密钥");
  byId("model-docs").href = p.docsUrl;
  options(byId("model-picker"), p.models.concat({id:"__custom",name:"自定义模型 ID…"}));
  const model = existingModel || p.defaultModel;
  const custom = !p.models.some(m => m.id === model);
  byId("model-picker").value = custom ? "__custom" : model;
  byId("custom-model").value = custom ? model : "";
  showCustom();
}

function showCustom() {
  const show = byId("model-picker").value === "__custom";
  byId("custom-model-wrap").hidden = !show;
  byId("custom-model").disabled = !show;
  byId("custom-model").required = show;
}

function validModelId(value) {
  return typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/.test(value)
    && !/^(?:sk-|AIza[A-Za-z0-9_-]{20,})/i.test(value);
}

async function refreshProviders() {
  const data = await json("/api/models");
  providers = data.providers;
  if (!active) {
    let saved;
    try {
      saved = JSON.parse(localStorage.getItem(preferenceKey));
      if (saved && (!validModelId(saved.model) || !providers.some(p=>p.id===saved.provider))) {
        localStorage.removeItem(preferenceKey);
        saved = null;
      }
    } catch {}
    const chosen = providers.find(p => p.id === saved?.provider) || providers.find(p => p.id === data.defaultProvider && p.configured)
      || providers.find(p => p.configured) || providers[0];
    if (chosen) setActive({provider:chosen.id, model:chosen.id === saved?.provider && typeof saved.model === "string" ? saved.model : chosen.defaultModel});
  }
}

function initSettings() {
  const dialog = byId("model-dialog");
  const save = byId("save-model");
  let epoch = 0;
  let saving = false;
  function lock(locked) {
    for (const control of byId("model-form").querySelectorAll("select,input,button")) control.disabled = locked;
    if (!locked) showCustom();
  }
  openModelSettings = async (providerHint) => {
    const opening = ++epoch;
    byId("provider-key").value = "";
    byId("settings-status").textContent = "正在读取模型设置…";
    lock(true);
    dialog.showModal();
    try {
      await refreshProviders();
      if (!dialog.open || opening !== epoch) return;
      options(byId("provider-picker"), providers.map(p => ({id:p.id,name:p.name})));
      const provider = providers.find(p => p.id === providerHint)?.id || active.provider;
      byId("provider-picker").value = provider;
      modelFields(provider === active.provider ? active.model : null);
      byId("settings-status").textContent = "";
      lock(false);
    } catch { if (opening === epoch) byId("settings-status").textContent = "模型列表载入失败，请刷新页面重试。"; }
  };
  byId("model-settings").addEventListener("click", () => openModelSettings());
  dialog.addEventListener("close", () => { epoch++; byId("provider-key").value = ""; });
  dialog.addEventListener("cancel", event => { if (saving) event.preventDefault(); });
  byId("provider-picker").addEventListener("change", () => {
    const id = byId("provider-picker").value;
    modelFields(active?.provider === id ? active.model : null);
    byId("settings-status").textContent = "";
  });
  byId("model-picker").addEventListener("change", showCustom);
  byId("model-form").addEventListener("submit", async event => {
    event.preventDefault();
    if (saving || save.disabled) return;
    const provider = byId("provider-picker").value;
    const model = byId("model-picker").value === "__custom" ? byId("custom-model").value.trim() : byId("model-picker").value;
    if (!validModelId(model)) {
      byId("settings-status").textContent = "请填写有效的模型 ID。";
      return;
    }
    const key = byId("provider-key").value.trim();
    saving = true;
    lock(true);
    dialog.querySelector("[data-close]").disabled = true;
    byId("settings-status").textContent = "正在应用设置…";
    try {
      if (key) {
        const data = await json("/api/models/key", {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({provider,apiKey:key})});
        providers = data.providers;
      }
      setActive({provider,model});
      try { localStorage.setItem(preferenceKey, JSON.stringify(active)); } catch {}
      dialog.close();
    } catch (error) { byId("settings-status").textContent = error.message; }
    finally { saving = false; lock(false); dialog.querySelector("[data-close]").disabled = false; }
  });
}

let selectForTask;
function useTool(tool) {
  if (byId("compare-dialog").open) byId("compare-dialog").close();
  setToolPreference(tool.id);
  selectForTask(directoryTask);
}

function productHeading(tool, level) {
  const head = element("div","product-heading");
  const asset = catalogLogos[tool.productId];
  if (asset) {
    const logo = element("img","product-logo");
    logo.src = "./logos/" + asset.file;
    logo.width = 44;
    logo.height = 44;
    logo.alt = ""; // The adjacent heading already names the product.
    logo.addEventListener("error",() => {logo.hidden = true;},{once:true});
    head.append(logo);
  }
  const identity = element("div","product-identity");
  identity.append(element(level,"",tool.productName));
  const maker = tool.maker;
  if (maker && maker.toLowerCase() !== tool.productName.toLowerCase()) identity.append(element("span","tool-maker",maker));
  head.append(identity);
  return head;
}

function updateCompareControls() {
  const names = [...comparison.values()].map(id => executionTool(id)?.productName).filter(Boolean);
  byId("catalog-count").textContent = byId("catalog-count").dataset.summary + (names.length ? " · 已选 " + names.join("、") : "");
  byId("open-compare").disabled = comparison.size !== 2;
  byId("open-compare").textContent = "对比工具（" + comparison.size + "/2）";
  for (const button of byId("tool-grid").querySelectorAll("[data-compare]")) {
    const picked = comparison.has(button.dataset.compare);
    button.textContent = picked ? "✓ 已选对比" : "加入对比";
    button.setAttribute("aria-pressed",String(picked));
    button.disabled = !picked && comparison.size >= 2;
  }
}

function card(group, firstMatch = false) {
  let tool = group.variants.find(v => v.id === selectedSpecialties.get(group.id)) || group.match;
  const article = element("article","tool-card");
  article.dataset.product = group.id;
  if (firstMatch) article.classList.add("task-match");
  const header = productHeading(tool,"h2");
  if (firstMatch) header.append(element("small","tool-priority","优先尝试"));
  const tags = element("div","specialty-tags");
  const strength = element("p","tool-strength");
  const details = element("details","tool-details");
  const more = element("div","tool-detail-content");
  details.append(element("summary","","使用条件与依据"),more);
  const launch = external("打开工具 ↗",tool.url);
  const compare = action("加入对比","compare-pick",() => {
    if (comparison.has(group.id)) comparison.delete(group.id);
    else if (comparison.size < 2) comparison.set(group.id,tool.id);
    updateCompareControls();
  });
  compare.dataset.compare = group.id;
  const actions = element("div","tool-actions");
  actions.append(launch,action("用它规划","tool-use",()=>useTool(tool)),compare);
  function displayCapability() {
    article.dataset.capability = tool.id;
    strength.textContent = tool.strength;
    launch.href = tool.url;
    for (const button of tags.querySelectorAll("button")) button.setAttribute("aria-pressed",String(button.dataset.capability === tool.id));
    more.replaceChildren();
    if (group.multiple) more.append(element("p","",tool.capabilities.join(" · ")));
    more.append(element("p","tool-limit",tool.limit),external("官方依据 ↗",tool.source),element("small","checked-at","核查于 " + tool.checkedAt));
  }
  if (group.multiple) {
    tags.setAttribute("role","group");
    tags.setAttribute("aria-label",group.name + " 的特长");
    for (const variant of group.variants) {
      const button = action(variant.specialty,"specialty-chip",() => {
        tool = variant;
        selectedSpecialties.set(group.id,tool.id);
        if (comparison.has(group.id)) comparison.set(group.id,tool.id);
        displayCapability();
      });
      button.dataset.capability = variant.id;
      tags.append(button);
    }
  } else {
    for (const label of tool.cardTags) tags.append(element("span","capability-chip",label));
  }
  displayCapability();
  article.append(header,tags,strength,details,actions);
  return article;
}

export function renderCatalog() {
  if (byId("catalog-view").hidden || !tools.length) return;
  const search = byId("catalog-search");
  const formats = domains[selectedCategory];
  const {items, output, task} = searchDirectory(tools, search.value, formats);
  const shown = groupMatches(tools,items,formats);
  directoryTask = task;
  const grid = byId("tool-grid");
  grid.replaceChildren(...shown.map((tool, index) => card(tool, index === 0 && Boolean(task))));
  if (!shown.length) {
    const empty = element("div","empty-catalog");
    empty.append(element("p","",selectedCategory ? "当前领域没有匹配的工具。" : "能力库中未找到匹配项。可尝试产物、用途或工具名。"));
    const reset = action(selectedCategory ? "查看全部领域" : "清除搜索","text-button",() => {
      if (selectedCategory) selectedCategory = "";
      else search.value = "";
      selectedSpecialties.clear();
      renderCatalog();
      search.focus();
    });
    empty.append(reset);
    grid.append(empty);
  }
  byId("catalog-count").dataset.summary = (output ? output + " · " : "") + shown.length + " 款工具";
  updateCompareControls();
  for (const button of byId("category-filter").children) button.setAttribute("aria-pressed",String(selectedCategory === button.dataset.category));
}

function openComparison() {
  const entries = [...comparison.values()].map(executionTool);
  const body = byId("compare-body");
  body.replaceChildren();
  for (const tool of entries) {
    const col = element("section","compare-column");
    col.append(productHeading(tool,"h3"),element("span","capability-chip compare-specialty",tool.specialty));
    for (const [label, value] of [["适合用来",tool.strength],["具体能力",tool.capabilities.join(" · ")],["使用条件",tool.limit]]) {
      col.append(element("h4","",label),element("p","",value));
    }
    col.append(external("查看官方依据 ↗",tool.source),action("优先用它规划","secondary",()=>useTool(tool)));
    body.append(col);
  }
  byId("compare-dialog").showModal();
}

export function executionTool(id) { return tools.find(tool => tool.id === id); }

export function renderToolChoice(choice, onHandoff, local = false) {
  const panel = byId("tool-choice");
  panel.replaceChildren();
  const primary = executionTool(choice?.primaryId);
  panel.hidden = !primary;
  if (!primary) return;
  panel.append(element("small","tool-domain","推荐执行工具"),element("h2","",primary.name),element("p","",choice.reason));
  panel.append(element("small","checked-at",choice.basis === "catalog+live" ? "本次检索与能力库均有依据" : "能力库核查于 " + primary.checkedAt));
  const links = element("div","tool-links");
  if (!local) links.append(external("打开工具 ↗",primary.url));
  links.append(external("官方依据 ↗",primary.source));
  panel.append(links);
  if (onHandoff) {
    const status = element("small","status-line");
    status.setAttribute("role","status");
    const link = external("手动打开 " + primary.name + " ↗",primary.url);
    link.hidden = true;
    const button = action("复制指令并打开工具 ↗","secondary handoff",() => onHandoff(primary,button,status,link));
    panel.append(button,status,link);
  }
  const alt = tools.find(t=>t.id===choice.alternativeId);
  if (alt) {
    const fallback = element("details","tool-alternative");
    fallback.append(element("summary","","何时改用 " + alt.name),element("p","",choice.tradeoff),external("查看备选 ↗",alt.url));
    panel.append(fallback);
  }
}

export async function initWorkbench(onSelect, onCatalogReady) {
  selectForTask = onSelect;
  initSettings();
  for (const close of document.querySelectorAll("[data-close]")) close.addEventListener("click",()=>close.closest("dialog").close());
  byId("clear-preference").addEventListener("click",()=>setToolPreference());
  byId("catalog-search").addEventListener("input",() => { selectedSpecialties.clear(); renderCatalog(); });
  byId("open-compare").addEventListener("click",openComparison);
  async function loadCatalog() {
    const data = await json("/api/catalog");
    tools = directoryEntries(data.tools);
    byId("catalog-date").textContent = "资料核查于 " + data.updatedAt;
    const filter = byId("category-filter");
    filter.replaceChildren();
    for (const category of ["", ...Object.keys(domains)]) {
      const button = action(category || "全部领域", "filter-button", () => { selectedCategory = category; selectedSpecialties.clear(); renderCatalog(); });
      button.dataset.category = category;
      filter.append(button);
    }
    renderCatalog();
    setToolPreference(preferred);
    onCatalogReady();
  }
  initialModels = refreshProviders();
  await Promise.allSettled([
    initialModels.catch(()=>{byId("engine-label").textContent = "选择规划模型";}),
    loadCatalog().catch(()=>{byId("catalog-count").textContent = "能力库载入失败，请刷新页面重试。";})
  ]);
}
