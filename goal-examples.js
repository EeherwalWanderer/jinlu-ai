const examples = {
  work: [
    {tag:"写作", icon:"i-report", title:"把本周进展写成三句周报", desc:"给主管一份能直接发出的进度更新",
      goal:"用三句话写一份给主管的周报，讲清本周结果、卡点和下一步。",
      context:"本周计划验证 20 个案例，完成 18 个，余下 2 个缺客户样本。下周一联系客户接口人。"},
    {tag:"改图", icon:"i-spark", title:"给室内效果图加软装", desc:"保留原有空间，只交付一张成图",
      goal:"在已有室内效果图里加一些合适的软装，保留原来的视角和家具，只要一张成图。",
      context:"我没有修图基础。希望软装的位置、比例和光影自然。"},
    {tag:"视频", icon:"i-case", title:"把产品图做成 8 秒广告", desc:"从一张产品图得到竖屏成片",
      goal:"把咖啡杯的产品图做成一条 8 秒竖屏广告成片。",
      context:"已有白底产品图。杯身标识需要保持一致，希望镜头缓缓推近，背景加轻微蒸汽。"}
  ],
  learn: [
    {tag:"数据分析", icon:"i-bars", title:"看懂销售额为什么变了", desc:"自己区分销量和价格各自的影响",
      goal:"学会从销售明细里区分销量变化和价格变化对销售额的影响，最后能独立解释一组新数据。",
      context:"我会 Excel 筛选和求和，但没做过销售额拆解。"},
    {tag:"统计", icon:"i-book", title:"选平均数还是中位数？", desc:"用一组工资数据练习做判断",
      goal:"学会判断什么时候用平均数、什么时候用中位数，能解释极端值的影响。",
      context:"我会算平均数。请用一组简短的工资数据让我自己判断。"},
    {tag:"职场沟通", icon:"i-person", title:"练会两分钟项目汇报", desc:"拿一次模拟汇报练习先说结论",
      goal:"我想学会在两分钟内口头汇报项目进展，能自己说清结论、风险和请求。",
      context:"我经常从头讲经过。想用一个模拟任务练习，再得到针对我回答的反馈。"}
  ]
};

export function initGoalExamples(goal, context, changed) {
  const byId = id => document.getElementById(id);
  const list = byId("goal-examples");
  const rail = list.parentElement;
  const picker = byId("examples-picker");
  const compact = matchMedia("(max-width:760px)");
  const banner = byId("example-applied");
  let original;

  function restoreUndo(snapshot) {
    original = snapshot && typeof snapshot.goal === "string" && typeof snapshot.context === "string"
      ? {goal:snapshot.goal.slice(0,1000), context:snapshot.context.slice(0,8000)} : null;
    banner.hidden = !original;
  }

  function show(mode) {
    byId("examples-heading").textContent = mode === "work" ? "工作目标示例" : "学习目标示例";
    list.replaceChildren(...examples[mode].map((sample, index) => {
      const button = byId("example-template").content.firstElementChild.cloneNode(true);
      button.dataset.example = String(index);
      button.querySelector(".example-icon").classList.add(["mint","lilac","apricot"][index]);
      button.querySelector(".example-icon use").setAttribute("href", "#" + sample.icon);
      button.querySelector("small").textContent = sample.tag;
      button.querySelector("[data-example-title]").textContent = sample.title;
      button.querySelector("[data-example-desc]").textContent = sample.desc;
      button.addEventListener("click", () => {
        if (!original) restoreUndo({goal:goal.value, context:context.value});
        goal.value = sample.goal;
        context.value = sample.context;
        if (picker.open) picker.close();
        changed();
        goal.focus();
      });
      return button;
    }));
  }

  byId("show-goal-examples").addEventListener("click", () => {
    if (compact.matches) {
      picker.append(list);
      picker.showModal();
    }
    list.querySelector("button")?.focus();
  });
  byId("close-examples").addEventListener("click", () => picker.close());
  picker.addEventListener("close", () => {
    if (!picker.open) rail.append(list);
  });
  compact.addEventListener("change", () => { if (picker.open) picker.close(); });
  byId("undo-example").addEventListener("click", () => {
    if (!original) return;
    goal.value = original.goal;
    context.value = original.context;
    restoreUndo(null);
    changed();
    goal.focus();
  });
  for (const input of [goal, context]) input.addEventListener("input", () => restoreUndo(null));
  return {show, restoreUndo, undoSnapshot:() => original};
}
