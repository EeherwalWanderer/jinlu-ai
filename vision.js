const imageMime = {jpg:"image/jpeg", jpeg:"image/jpeg", png:"image/png", webp:"image/webp"};
const plainFormats = new Set(["txt", "md", "log", "csv", "tsv", "json"]);
const officeFormats = new Set(["pdf", "docx", "xlsx", "pptx"]);
const maxFiles = 5;
const maxText = 6000;
const maxTotal = 20000;

function dataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("读取失败，请重新选择文件。"));
    reader.readAsDataURL(file);
  });
}

export function initVision(form, goal, saveDraft, canSuggestAction) {
  const box = form.querySelector("#vision-box");
  const list = box.querySelector("#vision-attachment");
  const picker = box.querySelector("#vision-file");
  const pick = box.querySelector("#vision-pick");
  const budget = box.querySelector("#attachment-budget");
  const deduplicate = box.querySelector("#attachment-deduplicate");
  const status = box.querySelector("#vision-status");
  const template = box.querySelector("template");
  const items = [];
  let extractionQueue = Promise.resolve();

  function report(message, error = false) {
    status.textContent = message;
    status.dataset.error = String(error);
  }

  function totalText() {
    return items.reduce((sum, item) => sum + item.text.length, 0);
  }

  function refreshShortcut() {
    const file = items[0];
    deduplicate.hidden = !(items.length === 1 && file.ready && file.complete && /\.(csv|tsv)$/i.test(file.name)
      && !goal.value.trim() && canSuggestAction());
  }

  function refreshBudget() {
    const total = totalText();
    budget.hidden = list.hidden = !items.length;
    budget.textContent = items.length + " / 5 个附件 · 用于规划 " + total.toLocaleString("zh-CN") + " / 20,000 字";
    budget.dataset.error = String(total > maxTotal);
    refreshShortcut();
  }

  function update(item) {
    const {root, file, ready, error, review, text, kind, notice, task} = item;
    const image = kind === "image";
    const button = root.querySelector(".attachment-read");
    const edit = root.querySelector(".attachment-open");
    const state = root.querySelector(".attachment-state");
    const note = root.querySelector(".attachment-notice");
    const over = text.length > maxText;
    const empty = ready && !text.trim();
    const pending = image ? "待识别 · 生成时发送给 DeepSeek" : "等待提取";
    state.textContent = task ? (image ? "DeepSeek 正在识别…" : "正在本机提取文字…") :
      error || (over ? "超过 6000 字，请精简内容" : empty ? "请填入材料，或移除此附件" :
      review ? "节选待确认 · " + text.length + " 字" : ready ? "已就绪 · " + text.length + " 字" :
      file ? pending : "请重新添加同名文件以继续");
    state.dataset.error = String(Boolean(error || over || empty));
    note.textContent = notice;
    note.hidden = !notice;
    button.hidden = ready || !file;
    button.disabled = Boolean(task);
    button.textContent = image ? "识别图片" : "提取文字";
    edit.hidden = !ready;
    const expanded = !root.querySelector(".attachment-editor").hidden;
    edit.setAttribute("aria-expanded", String(expanded));
    edit.textContent = expanded ? "收起内容" : "查看与编辑内容";
    root.querySelector(".attachment-confirm").hidden = !review;
    refreshBudget();
  }

  function expand(item, focus = false) {
    item.root.querySelector(".attachment-editor").hidden = false;
    update(item);
    if (focus) item.editor.focus();
  }

  function dispose(item) {
    item.task?.abort();
    if (item.url) URL.revokeObjectURL(item.url);
    item.root.remove();
  }

  function bindFile(item, file) {
    item.file = file;
    item.error = "";
    if (item.kind === "image") {
      item.url = URL.createObjectURL(file);
      const preview = item.root.querySelector(".attachment-preview");
      preview.src = item.url;
      preview.hidden = false;
      item.root.querySelector(".attachment-type").hidden = true;
    }
    update(item);
    if (item.kind === "document") read(item).catch(() => {});
  }

  function add(value) {
    const root = template.content.firstElementChild.cloneNode(true);
    const editor = root.querySelector("textarea");
    const item = { ...value, root, editor, error:"", task:null, operation:null, file:null, url:null };
    const name = item.name;
    root.querySelector(".attachment-name").textContent = name;
    root.querySelector(".attachment-type").textContent = name.includes(".") ? name.split(".").pop().toUpperCase() : "图";
    const remove = root.querySelector(".attachment-remove");
    remove.setAttribute("aria-label", "移除 " + name);
    editor.setAttribute("aria-label", name + " 用于规划的内容");
    editor.value = item.text;
    items.push(item);
    list.append(root);
    update(item);
    if (item.review) expand(item);
    remove.addEventListener("click", () => {
      const index = items.indexOf(item);
      items.splice(index, 1);
      dispose(item);
      refreshBudget();
      report("已移除 " + name);
      saveDraft();
      (items[index]?.root.querySelector(".attachment-remove") || pick).focus();
    });
    root.querySelector(".attachment-read").addEventListener("click", () => read(item).catch(() => {}));
    root.querySelector(".attachment-open").addEventListener("click", () => {
      const panel = root.querySelector(".attachment-editor");
      panel.hidden = !panel.hidden;
      update(item);
      if (!panel.hidden) editor.focus();
    });
    editor.addEventListener("input", () => {
      item.text = editor.value;
      item.complete = false;
      update(item);
    });
    root.querySelector(".attachment-selection").addEventListener("click", () => {
      const selected = editor.value.slice(editor.selectionStart, editor.selectionEnd);
      if (!selected.trim()) {
        report("请先在内容框中选中要用于规划的文字。", true);
        editor.focus();
        return;
      }
      item.text = editor.value = selected;
      item.complete = item.review = false;
      update(item);
      saveDraft();
      report("将使用所选的 " + selected.length + " 字。");
    });
    root.querySelector(".attachment-confirm").addEventListener("click", () => {
      if (!item.text.trim() || item.text.length > maxText) {
        report("请把节选调整为 1 至 6000 字。", true);
        editor.focus();
        return;
      }
      item.review = false;
      update(item);
      saveDraft();
      report("已确认使用 " + name + " 的节选。");
    });
    return item;
  }

  function select(files) {
    const warnings = [];
    for (const file of files) {
      const name = file.name || "剪贴板图片.png";
      const ext = name.split(".").pop().toLowerCase();
      const image = Object.hasOwn(imageMime, ext);
      if (!image && !plainFormats.has(ext) && !officeFormats.has(ext)) {
        warnings.push(name + " 的格式暂不支持。");
        continue;
      }
      if (!file.size || file.size > 8 * 1024 * 1024) {
        warnings.push(name + " 为空或超过 8 MB。");
        continue;
      }
      let item = items.find(row => row.name === name && !row.ready && !row.file);
      if (!item) {
        if (items.some(row => row.file?.name === name && row.file.size === file.size && row.file.lastModified === file.lastModified)) {
          warnings.push(name + " 已添加。");
          continue;
        }
        if (items.length >= maxFiles) {
          warnings.push("最多 5 个附件，未添加 " + name + "。");
          continue;
        }
        item = add({name, kind:image ? "image" : "document", text:"", ready:false, complete:false, review:false, notice:""});
      }
      bindFile(item, file);
    }
    report(warnings.join(" "), Boolean(warnings.length));
    saveDraft();
  }

  function read(item) {
    if (item.operation) return item.operation;
    const image = item.kind === "image";
    const task = new AbortController();
    const previous = extractionQueue;
    item.task = task;
    item.error = "";
    update(item);
    item.operation = (async () => {
      try {
        if (!image) await previous;
        task.signal.throwIfAborted();
        const signal = AbortSignal.any([task.signal, AbortSignal.timeout(120000)]);
        const type = imageMime[item.name.split(".").pop().toLowerCase()];
        const file = image ? item.file.slice(0, item.file.size, type) : item.file;
        const data = await dataUrl(file);
        signal.throwIfAborted();
        const body = image ? {provider:"deepseek", image:data, goal:goal.value.trim()} : {name:item.name, data};
        const res = await fetch(image ? "/api/vision" : "/api/attachments/extract", {method:"POST",
          headers:{"Content-Type":"application/json"}, body:JSON.stringify(body), signal});
        const result = await res.json().catch(() => null);
        signal.throwIfAborted();
        const text = image ? result?.description : result?.text;
        if (!res.ok || typeof text !== "string" || !text.trim()) throw new Error(result?.error || "未提取到文字，请检查文件或重试。");
        item.text = text;
        item.editor.value = text;
        item.ready = true;
        item.review = !image && Boolean(result.truncated);
        item.complete = !image && plainFormats.has(item.name.split(".").pop().toLowerCase()) && result.truncated === false;
        item.notice = image ? "" : (result.notice || "");
        if (item.review) expand(item);
        saveDraft();
      } catch (error) {
        item.error = error.name === "AbortError" ? "已取消，可重新读取。" : error.name === "TimeoutError" ?
          "读取超时，请重试。" : error instanceof TypeError ? "连接失败，请检查本机服务后重试。" : error.message;
        if (error.name === "AbortError") throw error;
        throw new Error(item.name + "：" + item.error);
      } finally {
        item.task = item.operation = null;
        if (items.includes(item)) update(item);
      }
    })();
    if (!image) extractionQueue = item.operation.catch(() => {});
    return item.operation;
  }

  function values() {
    return items.map(({name, kind, text, complete}) => ({name, kind, text, complete}));
  }

  function snapshot() {
    return items.map(({name, kind, text, complete, review, ready, notice}) => ({name, kind, text, complete, review, ready, notice}));
  }

  function reset(saved = []) {
    for (const item of items.splice(0)) dispose(item);
    picker.value = "";
    report("");
    if (typeof saved === "string") saved = saved ? [{name:"参考图识别结果", kind:"image", text:saved}] : [];
    for (const row of Array.isArray(saved) ? saved.slice(0, maxFiles) : []) {
      if (typeof row?.text !== "string" || !["image","document"].includes(row.kind) || typeof row.name !== "string") continue;
      add({name:row.name, kind:row.kind, text:row.text, complete:row.complete === true,
        ready:row.ready !== false, review:row.review === true, notice:typeof row.notice === "string" ? row.notice : ""});
    }
    refreshBudget();
  }

  async function prepare() {
    for (const item of [...items]) {
      if (!item.ready) {
        if (!item.file) {
          pick.focus();
          throw new Error("请重新添加「" + item.name + "」或将它移除。");
        }
        await read(item);
      }
      if (item.review || !item.text.trim() || item.text.length > maxText) {
        expand(item, true);
        throw new Error(item.review ? "「" + item.name + "」仅提取了部分内容，请先确认节选。" :
          "请将「" + item.name + "」用于规划的内容调整为 1 至 6000 字。");
      }
    }
    if (totalText() > maxTotal) throw new Error("附件文字超过 20000 字，请选择关键段落或移除部分附件。");
    if (items.some(item => !item.ready)) throw new Error("附件已变化，请检查后重新生成。");
    return values();
  }

  pick.addEventListener("click", () => picker.click());
  deduplicate.addEventListener("click", () => {
    refreshShortcut();
    if (deduplicate.hidden) return;
    goal.value = "将附件按整行去重，保留原顺序并导出。";
    goal.dispatchEvent(new Event("input", {bubbles:true}));
    form.querySelector("#submit-plan").focus();
  });
  picker.addEventListener("change", () => { select([...picker.files]); picker.value = ""; });
  form.addEventListener("paste", event => {
    const files = event.clipboardData?.files;
    if (files?.length) { event.preventDefault(); select(files); }
  });
  for (const type of ["dragover", "drop"]) form.addEventListener(type, event => {
    if (!event.dataTransfer?.types.includes("Files")) return;
    event.preventDefault();
    box.classList.toggle("dragging", type === "dragover");
    if (type === "drop") select(event.dataTransfer.files);
  });
  form.addEventListener("dragleave", event => {
    if (!form.contains(event.relatedTarget)) box.classList.remove("dragging");
  });
  return {reset, snapshot, values, prepare, refreshShortcut, cancel:() => items.forEach(item => item.task?.abort())};
}
