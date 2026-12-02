import {formatEffort} from "./time-budget.js";

// Both entry points must name the same action they will reveal.
export function resumeTarget(row) {
  const {plan, checked} = row;
  const practice = row.practiceTask?.question || plan.practice?.question;
  const draft = row.practiceDraft ?? row.practiceAnswer;
  if (practice && typeof draft === "string" && draft.trim() && (draft !== row.practiceAnswer || !row.practiceReview)) {
    return {kind:"practice", label:"继续作答", detail:"上次的练习答案已保留"};
  }
  if (practice && row.practiceReview && row.practiceReview.verdict !== "pass") {
    return {kind:"practice", label:"修改练习", detail:"根据上次反馈再试一次"};
  }
  if (practice && row.practiceRound > 1 && !row.practiceReview) {
    return {kind:"practice", label:"继续作答", detail:"第 " + row.practiceRound + " 题 · " + practice};
  }
  const index = plan.steps.findIndex((_, i) => !checked[i]);
  if (index !== -1) {
    const step = plan.steps[index];
    if (plan.agent?.execution === "local" && !Number.isFinite(row.agentPromptCopiedAt)) {
      return {kind:"workHandoff", label:"交给本机 " + plan.agent.name, detail:"复制指令到项目中执行"};
    }
    if (plan.route === "delegate" && plan.agent?.prompt && (Number.isFinite(row.toolOpenedAt) || Number.isFinite(row.agentPromptCopiedAt))) {
      return {kind:"workReview", index, label:"继续验收", detail:step.done};
    }
    return {kind:"step", index, label:"继续第 " + (index + 1) + " 步", detail:step.title + " · 约 " + formatEffort(step.minutes)};
  }
  if (practice && row.practiceReview?.verdict !== "pass") {
    return {kind:"practice", label:"开始练习", detail:practice};
  }
  return null;
}

export function recentUnfinished(records) {
  let chosen = null;
  for (const row of records) {
    const at = Number.isFinite(row.lastActivityAt) ? row.lastActivityAt : row.createdAt;
    if (chosen && chosen.at >= at) continue;
    const target = resumeTarget(row);
    if (target) chosen = {row, target, at};
  }
  return chosen;
}

export function focusResumeTarget(target) {
  let element;
  if (target.kind === "practice") {
    element = document.getElementById("practice-answer");
    element.setSelectionRange(element.value.length, element.value.length);
  } else if (target.kind === "workReview" || target.kind === "workHandoff") {
    element = document.getElementById("result-next-action");
  } else {
    const stage = document.querySelector(`#path-visual .pv-stage[data-step-index="${target.index}"]`);
    if (stage) {
      stage.click();
      element = stage;
    } else {
      const list = document.getElementById("steps-panel");
      list.open = true;
      element = document.getElementById("steps-list").children[target.index]?.querySelector(".step-title");
      if (element) element.tabIndex = -1;
    }
  }
  if (element) {
    element.focus({preventScroll:true});
    element.scrollIntoView({block:"center"});
  }
}
