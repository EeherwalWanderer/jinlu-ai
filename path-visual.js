import {stepTiming} from "./time-budget.js";

const views = new WeakMap();

function node(tag, className, text) {
  const result = document.createElement(tag);
  if (className) result.className = className;
  if (text !== undefined) result.textContent = text;
  return result;
}

function control(className, text, focusKey) {
  const button = node("button", className, text);
  button.type = "button";
  button.dataset.pvFocus = focusKey;
  return button;
}

function treeFor(plan) {
  const map = plan.learningMap;
  if (map?.topic && Array.isArray(map.branches)) {
    const branches = map.branches.flatMap(branch => {
      if (typeof branch?.label !== "string" || !Array.isArray(branch.points)) return [];
      const points = branch.points.filter(point => typeof point === "string" && point.trim());
      return points.length ? [{label:branch.label, points}] : [];
    });
    if (branches.length) return {topic:map.topic, branches, title:"知识思维导图"};
  }
  // Existing saved plans contain actions, not necessarily named concepts.
  const branches = plan.steps.map(step => ({label:step.title, points:[step.action, step.done].filter(Boolean)}));
  return {topic:plan.title, branches, title:"学习路径导图"};
}

function drawMap(header, tree, state) {
  const diagram = node("div", "pv-map");
  const root = node("div", "pv-root");
  root.append(node("strong", "pv-topic", tree.topic));
  const branchList = node("ul", "pv-branches");
  branchList.setAttribute("aria-label", tree.topic + "的分支");
  diagram.append(root, branchList);

  const switches = [];
  const expand = control("pv-expand", "", "expand");
  function updateExpand() {
    expand.textContent = switches.every(details => details.open) ? "收起全部" : "展开全部";
  }
  for (const [index, branch] of tree.branches.entries()) {
    const item = node("li", "pv-branch");
    const details = node("details");
    details.open = state.open.has(index);
    const label = node("summary", "pv-branch-name", branch.label);
    label.dataset.pvFocus = "branch-" + index;
    const points = node("ul", "pv-points");
    for (const point of branch.points) points.append(node("li", "", point));
    details.append(label, points);
    item.append(details);
    branchList.append(item);
    switches.push(details);
    details.addEventListener("toggle", () => {
      if (!details.isConnected) return;
      if (details.open) state.open.add(index);
      else state.open.delete(index);
      updateExpand();
    });
  }
  if (switches.length > 1) {
    updateExpand();
    expand.addEventListener("click", () => {
      const open = switches.some(details => !details.open);
      for (const details of switches) details.open = open;
      updateExpand();
    });
    header.append(expand);
  }
  return diagram;
}

function drawFlow(header, row, state, onToggle) {
  const steps = row.plan.steps;
  const done = steps.filter((_, index) => row.checked?.[index]).length;
  const progress = node("div", "pv-progress");
  progress.setAttribute("role", "status");
  const rail = document.createElement("progress");
  rail.max = steps.length;
  rail.value = done;
  rail.setAttribute("aria-label", "工作步骤完成进度");
  progress.append(rail, node("span", "", done + " / " + steps.length + " 已完成"));
  header.append(progress);

  const flow = node("div", "pv-flow");
  flow.dataset.layout = steps.length > 4 ? "stack" : "across";
  const list = node("ol", "pv-stages");
  list.setAttribute("aria-label", "工作步骤");
  const detail = node("div", "pv-flow-detail");
  detail.id = "pv-current-action";
  const buttons = [];

  function select(index) {
    state.selected = index;
    detail.style.setProperty("--pv-order", index * 2 + 1);
    for (const [i, button] of buttons.entries()) button.setAttribute("aria-pressed", String(i === index));
    const step = steps[index];
    const action = node("div", "pv-action");
    const heading = node("h3", "pv-detail-heading", "第 " + (index + 1) + " 步 · " + step.title);
    heading.id = "pv-step-heading";
    detail.setAttribute("role", "region");
    detail.setAttribute("aria-labelledby", heading.id);
    action.append(heading, node("p", "pv-detail-action", step.action));
    const criterion = node("div", "pv-criterion");
    criterion.append(node("strong", "", "完成标准"), node("p", "", step.done));
    detail.replaceChildren(action, criterion);
    if (onToggle) {
      const checked = !!row.checked?.[index];
      const toggle = control("pv-check", checked ? "已完成" : "标记完成", "check");
      toggle.setAttribute("aria-label", "步骤 " + (index + 1) + " 完成状态");
      toggle.setAttribute("aria-pressed", String(checked));
      toggle.addEventListener("click", () => onToggle(index));
      detail.append(toggle);
    }
  }

  for (const [index, step] of steps.entries()) {
    const item = node("li", "pv-stage-wrap");
    item.style.setProperty("--pv-order", index * 2);
    const done = !!row.checked?.[index];
    const button = control("pv-stage", "", "stage-" + index);
    button.dataset.stepIndex = index;
    button.dataset.complete = String(done);
    button.setAttribute("aria-controls", detail.id);
    button.setAttribute("aria-label", "第 " + (index + 1) + " 步，" + step.title + "，" +
      stepTiming(step) + "，" + (done ? "已完成" : "待完成"));
    const marker = node("span", "pv-marker", done ? "✓" : String(index + 1));
    marker.setAttribute("aria-hidden", "true");
    const text = node("span", "pv-stage-text");
    text.append(node("strong", "", step.title), node("small", "", stepTiming(step)));
    button.append(marker, text);
    button.addEventListener("click", () => select(index));
    buttons.push(button);
    item.append(button);
    list.append(item);
  }
  if (state.selected === null || state.selected >= steps.length) {
    const firstPending = steps.findIndex((_, index) => !row.checked?.[index]);
    state.selected = firstPending === -1 ? 0 : firstPending;
  }
  select(state.selected);
  flow.append(list, detail);
  return flow;
}

export function renderPathVisual(host, row, {onToggle, completedIndex} = {}) {
  const plan = row.plan;
  const learning = plan.route === "learn" || row.request?.mode === "learn";
  const tree = learning && plan.route !== "answer" ? treeFor(plan) : null;
  host.hidden = plan.route === "answer" || !(tree?.branches.length || plan.steps.length);
  const previous = views.get(host);
  const same = previous && previous.id === row.id;
  const focus = same && host.contains(document.activeElement) ? document.activeElement.dataset.pvFocus : null;
  host.replaceChildren();
  if (host.hidden) { views.delete(host); return; }
  const state = same ? previous : {id:row.id, selected:null, open:new Set([0])};
  if (!learning && Number.isInteger(completedIndex) && state.selected === completedIndex && row.checked[completedIndex]) {
    const pending = plan.steps.findIndex((_, i) => !row.checked[i]);
    if (pending >= 0) state.selected = pending;
  }
  views.set(host, state);
  host.classList.add("pv-panel");
  host.dataset.kind = learning ? "learn" : "work";
  const header = node("header", "pv-header");
  const heading = node("h2", "pv-title", tree ? tree.title : "工作流程图");
  header.append(heading);
  const figure = tree ? drawMap(header, tree, state) : drawFlow(header, row, state, onToggle);
  host.append(header, figure);
  if (focus) host.querySelector('[data-pv-focus="' + focus + '"]')?.focus({preventScroll:true});
}
