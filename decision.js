import {createDecisionNetwork} from './decision-network.js';

const archiveKey = 'jinlu.decisions.v1';
const draftKey = 'jinlu.decision-draft.v1';
const maxRecords = 6;
const toneName = {opportunity:'机会', risk:'风险', mixed:'权衡'};
const depthName = ['一阶','二阶','三阶','四阶'];
const examples = [['周会改异步','把团队的周会改成异步更新'], ['转为自由职业','从全职工作转为自由职业'], ['门店延时营业','为门店增加夜间营业时段']];

const markup = `
  <div class="decision-shell">
    <header class="decision-hero"><div class="decision-intro">
      <h1 tabindex="-1">决策推演</h1>
      <p>从一个决定出发，看它会影响谁，又会引出怎样的下一步。</p>
    </div></header>
    <div class="decision-workspace">
      <form class="decision-form">
        <label for="decision-input">你在考虑做什么决定？</label>
        <textarea id="decision-input" rows="3" maxlength="1000" required placeholder="例如，从下个月起，把团队的周会改成异步更新。"></textarea>
        <div class="decision-examples" role="group" aria-label="试用一个决策示例"></div>
        <details class="decision-context"><summary>补充背景与约束 <small>选填</small></summary>
          <label for="decision-context">哪些人、资源或时间会影响这个决定？</label>
          <textarea id="decision-context" rows="2" maxlength="2000" placeholder="例如，团队有 8 人，跨两个时区，需要及时处理客户问题。"></textarea>
        </details>
        <footer class="decision-form-actions"><button type="submit" class="decision-submit" id="decision-submit">推演连锁反应</button>
          <button type="button" class="decision-secondary" id="decision-resume" hidden>回到当前推演</button></footer>
      </form>
      <div class="decision-error" role="alert" hidden><span></span><button type="button" hidden>检查模型设置</button></div>
      <div class="decision-progress" hidden><span class="decision-pending" role="status"></span><button class="decision-cancel" type="button">取消推演</button></div>
      <article class="decision-report" id="decision-report" hidden>
        <header class="decision-report-head"><div class="decision-report-tools">
          <button id="decision-back" type="button" hidden>← 返回上层</button>
          <button id="decision-edit" type="button">调整决定</button><button id="decision-new" type="button">新推演</button>
        </div><h2 tabindex="-1"></h2><p class="decision-summary"></p><small class="decision-origin"></small></header>
        <section class="decision-premise" hidden><h3>本层推演的前提</h3><ol></ol></section>
        <details class="decision-assumptions"><summary>原决定与推演假设</summary><p class="decision-input-copy"></p><ul></ul></details>
        <div class="decision-upgrade" hidden><p>这份旧推演没有完整的概率与建议。可以保留原记录，用原决定和背景再推演一次。</p>
          <button id="decision-upgrade" class="decision-secondary" type="button">用原决定重新推演</button></div>
        <div class="decision-explorer">
          <div id="decision-network"></div>
          <div class="decision-map"><h3>可能的连锁反应</h3><div class="decision-branch-list" role="group" aria-label="选择一条可能路径"></div>
            <section id="decision-overview" class="decision-overview" aria-labelledby="decision-overview-title" hidden>
              <h3 id="decision-overview-title" tabindex="-1"></h3><p class="decision-overview-summary"></p>
              <h4>决定前可以先核实</h4><p class="decision-overview-check"></p>
            </section>
            <section class="decision-branch-detail" id="decision-branch-detail" aria-labelledby="decision-branch-title">
              <h3 id="decision-branch-title" tabindex="-1"></h3>
              <div class="decision-condition"><h4>触发条件</h4><p></p></div>
              <section class="decision-estimate" id="decision-branch-estimate" aria-label="分支概率与建议"></section>
              <ol class="decision-chain" aria-label="按因果顺序排列的连锁反应"></ol>
              <div class="decision-signal"><h4>可以留意的信号</h4><p></p></div>
              <button type="button" id="decision-continue" class="decision-continue"></button>
            </section>
          </div>
        </div>
        <div class="decision-next-check"><h3>决定前，先核实这一点</h3><p></p></div>
      </article>
      <div class="decision-history" hidden><label for="decision-history">本机最近 6 个决策</label>
        <select id="decision-history" aria-label="打开最近推演"></select>
        <button type="button" class="decision-remove" hidden>移除本条记录</button></div>
      <small class="decision-storage-note" role="status"></small>
    </div>
  </div>`;

function el(tag, cls, text) {
  const element = document.createElement(tag);
  if (cls) element.className = cls;
  if (text != null) element.textContent = text;
  return element;
}

function hasEstimate(item) {
  const estimate = item?.likelihood;
  if (!estimate || typeof estimate.basis !== 'string' || !estimate.basis.trim() ||
      typeof item.advice !== 'string' || !item.advice.trim()) return false;
  const {low,high} = estimate;
  return (low === null && high === null) ||
    (Number.isInteger(low) && Number.isInteger(high) && low >= 0 && low <= high && high <= 100);
}

function probability(item) {
  if (!hasEstimate(item)) return '未评估';
  const {low,high} = item.likelihood;
  if (low === null) return '暂难估计';
  return low === high ? low + '%' : low + '–' + high + '%';
}

function estimateDetails(panel, item, title, scope) {
  const line = el('div','decision-estimate-head');
  line.append(el('h4','',title),el('strong','decision-estimate-value',probability(item)));
  panel.replaceChildren(line,el('p','decision-estimate-scope',scope));
  if (hasEstimate(item)) {
    const detail = el('dl','decision-estimate-notes');
    detail.append(el('dt','','估计依据'),el('dd','decision-estimate-basis',item.likelihood.basis),
      el('dt','','行动建议'),el('dd','decision-advice',item.advice));
    panel.append(detail);
  }
  const locate = el('button','decision-locate','在关系图中定位 ↑');
  locate.type = 'button';
  panel.append(locate);
}

function readJson(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

function validSimulation(sim) {
  const hasText = s => typeof s === 'string' && !!s.trim();
  return sim && [sim.title,sim.summary,sim.nextCheck].every(hasText) &&
    Array.isArray(sim.assumptions) && sim.assumptions.every(hasText) &&
    Array.isArray(sim.branches) && sim.branches.length >= 1 && sim.branches.length <= 6 &&
    sim.branches.every(b => b && Object.hasOwn(toneName,b.tone) && [b.title,b.condition,b.signal].every(hasText) &&
      Array.isArray(b.chain) && b.chain.length >= 2 && b.chain.length <= 4 &&
      b.chain.every(n => n && [n.effect,n.why,n.who].every(hasText)));
}

function readTrail(record, cursor = record.cursor) {
  const nodes = [record.root];
  for (const index of Array.isArray(cursor) ? cursor : []) {
    const parent = nodes.at(-1);
    if (!Number.isInteger(index) || !parent.sim.branches[index]) break;
    const child = parent.children?.[index];
    if (!validSimulation(child?.sim)) break;
    nodes.push(child);
  }
  return nodes;
}

function validRecords(archive) {
  return (Array.isArray(archive?.records) ? archive.records : []).filter(
    r => r && typeof r.id === 'string' && typeof r.decision === 'string' && validSimulation(r.root?.sim)).slice(0,maxRecords);
}

// Two tabs can explore different branches of the same archived decision.
// Combine children only when both nodes describe the same simulation.
function includeSavedChildren(node, saved) {
  if (node.id !== saved.id || (!node.id && node.sim.title !== saved.sim.title)) return;
  node.children ??= {};
  for (const [index,child] of Object.entries(saved.children || {})) {
    if (!Object.hasOwn(node.children,index)) node.children[index] = child;
    else includeSavedChildren(node.children[index],child);
  }
}

export function initDecision({container, getSelection, onModelSettings}) {
  container.innerHTML = markup;
  const $ = selector => container.querySelector(selector);
  const form = $('.decision-form'), goal = $('#decision-input'), context = $('#decision-context');
  const report = $('#decision-report'), progress = $('.decision-progress'), errorBox = $('.decision-error');
  const history = $('#decision-history'), resume = $('#decision-resume'), next = $('#decision-continue');
  const stored = readJson(archiveKey), draft = readJson(draftKey);
  let records = validRecords(stored);
  let record = records.find(r => r.id === stored?.active) || records[0];
  let stage = record && stored?.stage === 'report' ? 'report' : 'form';
  let pending = null;
  let removed = null;
  let memoryOnly = false;
  const graph = createDecisionNetwork($('#decision-network'),{onSelect:selectFromGraph,formatProbability:probability});
  $('#decision-network').addEventListener('decision-show-details',() => {
    const target = !$('#decision-overview').hidden ? $('#decision-overview-title') :
      $('.decision-step-select[aria-pressed=true]') || $('#decision-branch-title');
    focusVisible(target);
    target.scrollIntoView({block:'center'});
  });
  report.addEventListener('click',event => {
    const locate = event.target.closest('.decision-locate');
    if (!locate || !record) return;
    const node = readTrail(record).at(-1);
    if (locate.closest('#decision-branch-estimate') && node.selectedStep != null) {
      node.selectedStep = null; selectStep(node); save();
    }
    const network = $('#decision-network');
    network.scrollIntoView({block:'center'});
    network.querySelector('[aria-pressed=true][data-kind]')?.focus({preventScroll:true});
  });
  goal.value = typeof draft?.decision === 'string' ? draft.decision : '';
  context.value = typeof draft?.context === 'string' ? draft.context : '';
  $('.decision-context').open = !!context.value;

  function write(key, data) {
    try { localStorage.setItem(key,JSON.stringify(data)); return true; }
    catch { $('.decision-storage-note').textContent = '浏览器暂时无法保存。你仍可在本页继续推演，关闭后这次更改可能丢失。'; return false; }
  }
  function save(change = {}) {
    const latest = memoryOnly ? [...records] : validRecords(readJson(archiveKey));
    const existing = latest.findIndex(r => r.id === record?.id);
    if (change.insert && record) {
      records = [record,...latest.filter(r=>r.id !== record.id)].slice(0,maxRecords);
      if (change.keepId && !records.some(r => r.id === change.keepId)) {
        const source = latest.find(r => r.id === change.keepId);
        if (source) records[records.length - 1] = source;
      }
    } else if (change.remove) {
      records = latest.filter(r=>r.id !== change.remove);
      record = records.find(r=>r.id === record?.id) || records[0];
      if (!record) stage = 'form';
    } else if (existing !== -1) {
      includeSavedChildren(record.root,latest[existing].root);
      latest[existing] = record;
      records = latest;
    } else {
      records = latest;
      if (record) { record = records[0]; stage = 'form'; render(); }
    }
    if (!memoryOnly) memoryOnly = !write(archiveKey,{records, active:record?.id, stage});
    renderHistory();
  }
  function saveDraft() { write(draftKey,{decision:goal.value, context:context.value}); }
  function focusVisible(element) { if (!container.closest('[hidden]')) element.focus(); }
  function clearError() { errorBox.hidden = true; }
  function showError(text, code) {
    errorBox.querySelector('span').textContent = text;
    errorBox.querySelector('button').hidden = !onModelSettings ||
      !['KEY_MISSING','PROVIDER_AUTH','PROVIDER_ACCESS','PROVIDER_MODEL','INSUFFICIENT_BALANCE'].includes(code);
    errorBox.hidden = false;
  }
  function renderHistory() {
    const visible = stage === 'report';
    $('.decision-history').hidden = !records.length && !removed;
    const options = [new Option('打开最近的决策…','')];
    for (const r of records) {
      const name = r.decision.length > 46 ? r.decision.slice(0,45) + '…' : r.decision;
      options.push(new Option(name + (hasEstimate(r.root.sim.branches[0]) ? '' : '（旧版）'),r.id));
    }
    history.replaceChildren(...options);
    history.value = visible && record ? record.id : '';
    history.disabled = !!pending;
    $('.decision-remove').hidden = !visible || !record;
    $('.decision-remove').disabled = !!pending;
  }
  function selectFromGraph({cursor,branchIndex,stepIndex,rootSelected = false}) {
    if (!record || stage !== 'report' || !Array.isArray(cursor)) return;
    const trail = readTrail(record,cursor);
    const node = trail.at(-1);
    if (trail.length !== cursor.length + 1 || !Number.isInteger(branchIndex) || !node.sim.branches[branchIndex]) return;
    if (stepIndex != null && (!Number.isInteger(stepIndex) || !node.sim.branches[branchIndex].chain[stepIndex])) return;
    cancel(); clearError();
    const relayer = cursor.length !== record.cursor.length || cursor.some((index,i)=>index !== record.cursor[i]);
    cursor.forEach((index,i) => {
      trail[i].selected = index; trail[i].selectedStep = null; trail[i].rootSelected = false;
    });
    record.cursor = [...cursor];
    node.selected = branchIndex;
    node.rootSelected = rootSelected === true;
    node.selectedStep = node.rootSelected ? null : stepIndex ?? null;
    if (relayer) render();
    else {
      markBranch(node);
      renderDetail(node);
    }
    save();
  }
  function markBranch(node) {
    [...$('.decision-branch-list').children].forEach((button,i) => button.setAttribute('aria-pressed',String(!node.rootSelected && i === node.selected)));
  }
  function renderBranches(node) {
    const list = $('.decision-branch-list');
    list.replaceChildren(...node.sim.branches.map((branch,index) => {
      const button = el('button','decision-branch');
      button.type = 'button'; button.dataset.tone = branch.tone;
      button.setAttribute('aria-pressed',String(!node.rootSelected && index === node.selected));
      button.setAttribute('aria-controls','decision-branch-detail');
      const meta = el('span','decision-branch-meta');
      meta.append(el('span','decision-tone',toneName[branch.tone]),el('span','decision-branch-probability',probability(branch)));
      button.append(meta,el('strong','',branch.title));
      button.onclick = () => {
        if (pending) cancel();
        clearError();
        node.selected = index; node.selectedStep = null; node.rootSelected = false;
        markBranch(node);
        renderDetail(node); save();
        if (matchMedia('(max-width:700px)').matches) focusVisible($('#decision-branch-title'));
      };
      return button;
    }));
    renderDetail(node);
  }
  function selectStep(node) {
    const branch = node.sim.branches[node.selected];
    if (!Number.isInteger(node.selectedStep) || !branch.chain[node.selectedStep]) node.selectedStep = null;
    for (const [i,li] of [...$('.decision-chain').children].entries()) {
      const button = li.querySelector('.decision-step-select');
      const selected = node.selectedStep === i;
      button.setAttribute('aria-pressed',String(selected));
      button.setAttribute('aria-expanded',String(selected));
      li.querySelector('.decision-step-details')?.remove();
      if (selected) {
        const panel = el('section','decision-step-details decision-estimate');
        const scope = i ? '假设「' + branch.chain[i - 1].effect + '」已经发生，且本分支触发条件成立。' :
          (record.cursor.length ? '假设上层所选后果已经发生' : '假设已执行决定') + '，且本分支触发条件成立。';
        estimateDetails(panel,branch.chain[i],'这一步的条件概率',scope);
        li.querySelector('.decision-node-content').append(panel);
      }
    }
    graph.update({record,cursor:record.cursor,branchIndex:node.selected,stepIndex:node.selectedStep,rootSelected:false});
  }
  function renderDetail(node) {
    const overview = node.rootSelected === true;
    $('#decision-overview').hidden = !overview;
    $('#decision-branch-detail').hidden = overview;
    $('.decision-next-check').hidden = overview;
    if (overview) {
      $('#decision-overview-title').textContent = node.sim.title;
      $('.decision-overview-summary').textContent = node.sim.summary;
      $('.decision-overview-check').textContent = node.sim.nextCheck;
      $('.decision-chain').replaceChildren();
      graph.update({record,cursor:record.cursor,branchIndex:node.selected,stepIndex:null,rootSelected:true});
      return;
    }
    const branch = node.sim.branches[node.selected];
    $('.decision-branch-detail').dataset.tone = branch.tone;
    $('#decision-branch-title').textContent = branch.title;
    $('.decision-condition p').textContent = branch.condition;
    estimateDetails($('#decision-branch-estimate'),branch,'分支发生概率',
      record.cursor.length ? '假设上层选中的后果已经发生。' : '假设执行这个决定，综合考虑触发条件。');
    $('.decision-chain').replaceChildren(...branch.chain.map((step,i) => {
      const li = el('li','decision-node');
      const body = el('div','decision-node-content');
      const heading = el('h4'), button = el('button','decision-step-select');
      button.type = 'button'; button.dataset.step = String(i);
      button.setAttribute('aria-label',step.effect + '，条件概率' + probability(step) + '，查看依据与建议');
      button.append(el('span','decision-step-name',step.effect),el('span','decision-step-probability',probability(step)));
      button.onclick = () => {
        cancel(); clearError();
        node.rootSelected = false; node.selectedStep = node.selectedStep === i ? null : i;
        selectStep(node); save();
      };
      heading.append(button);
      body.append(heading,el('p','',step.why),el('small','','影响对象 · ' + step.who));
      li.append(el('span','decision-depth',depthName[i]),body);
      return li;
    }));
    selectStep(node);
    $('.decision-signal p').textContent = branch.signal;
    const cached = validSimulation(node.children?.[node.selected]?.sim);
    next.textContent = cached ? '打开末步的下层推演 →' : '沿最后一步继续推演 →';
    next.disabled = !!pending;
  }
  function render() {
    const visible = stage === 'report' && record;
    $('.decision-shell').dataset.stage = visible ? 'report' : 'form';
    form.hidden = !!visible; report.hidden = !visible;
    resume.hidden = !record;
    renderHistory();
    if (!visible) return;
    const trail = readTrail(record);
    record.cursor = (record.cursor || []).slice(0,trail.length - 1);
    const node = trail.at(-1);
    if (!Number.isInteger(node.selected) || !node.sim.branches[node.selected]) node.selected = 0;
    const child = trail.length > 1;
    $('#decision-back').hidden = !child;
    $('.decision-report-head h2').textContent = node.sim.title;
    $('.decision-summary').textContent = node.sim.summary;
    $('.decision-origin').textContent = [node.model,'概率区间为 AI 情景估计。不同分支可能并存，区间无需合计为 100%。'].filter(Boolean).join(' · ');
    $('.decision-upgrade').hidden = node.sim.branches.every(b=>hasEstimate(b) && b.chain.every(hasEstimate));
    $('.decision-premise').hidden = !child;
    if (child) {
      const items = [el('li','','原决定 · ' + record.decision)];
      record.cursor.forEach((index,i) => {
        const b = trail[i].sim.branches[index];
        items.push(el('li','',b.title + ' · ' + b.condition + ' → ' + b.chain.at(-1).effect));
      });
      $('.decision-premise ol').replaceChildren(...items);
    }
    $('.decision-assumptions').open = false;
    $('.decision-input-copy').textContent = record.decision + (record.context ? '\n背景 · ' + record.context : '');
    $('.decision-assumptions ul').replaceChildren(...node.sim.assumptions.map(a=>el('li','',a)));
    $('.decision-next-check p').textContent = node.sim.nextCheck;
    renderBranches(node);
  }

  function busy(value, continuing, upgrading = false) {
    progress.hidden = !value;
    if (value) {
      const anchor = upgrading ? $('.decision-upgrade') : continuing ? $('.decision-branch-detail') : form;
      anchor.append(progress);
      $('.decision-pending').textContent = continuing ? '正在从这条后果推演下一层…' : '正在推演可能的走向和触发条件…';
    }
    for (const control of [goal,context,$('#decision-submit'),$('#decision-upgrade'),resume,history,next,$('.decision-remove')]) control.disabled = value;
    for (const example of $('.decision-examples').children) example.disabled = value;
  }
  function cancel() {
    if (!pending) return;
    const controller = pending;
    pending = null;
    controller.abort();
    busy(false);
  }
  function transition(targetStage, change) {
    cancel(); clearError();
    stage = targetStage;
    render(); save(change);
  }
  function enterChild(index) {
    record.cursor.push(index);
    transition('report'); focusVisible($('.decision-report-head h2'));
  }
  async function generate(continuing = false, upgrading = false) {
    if (pending) return;
    const source = continuing || upgrading ? record : null;
    const decision = source ? source.decision : goal.value.trim();
    if (!decision) { goal.setCustomValidity('请先描述你考虑采取的决定。'); goal.reportValidity(); return; }
    const payload = {decision, context:source ? (source.context || '') : context.value.trim()};
    let parent, index;
    if (continuing) {
      const trail = readTrail(record);
      parent = trail.at(-1); index = parent.selected;
      if (validSimulation(parent.children?.[index]?.sim)) { enterChild(index); return; }
      payload.continuation = {paths:[...record.cursor,index].map((idx,i) => {
        const b = trail[i].sim.branches[idx];
        return {title:b.title,condition:b.condition,effects:b.chain.map(step=>step.effect)};
      }).slice(-3)};
    }
    clearError();
    const controller = new AbortController();
    pending = controller; busy(true,continuing,upgrading);
    const timeout = AbortSignal.timeout(125000);
    try {
      const selection = await getSelection();
      controller.signal.throwIfAborted();
      const {provider, model} = selection || {};
      const response = await fetch('/api/decision',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...payload,provider,model}),signal:AbortSignal.any([controller.signal,timeout])});
      const data = await response.json().catch(()=>null);
      if (!response.ok) throw Object.assign(new Error(data?.error || '推演未能完成，请重试。'),{code:data?.code});
      if (!validSimulation(data?.simulation)) throw new Error('推演内容不完整，请再试一次。');
      if (pending !== controller) return;
      pending = null; busy(false);
      const node = {id:crypto.randomUUID(),sim:data.simulation,model:data.model,selected:0,children:{}};
      if (continuing) { parent.children ??= {}; parent.children[index] = node; enterChild(index); }
      else {
        removed = null;
        record = {id:crypto.randomUUID(),decision,context:payload.context,root:node,cursor:[]};
        $('.decision-undo')?.remove();
        transition('report',{insert:true,keepId:upgrading ? source.id : undefined}); focusVisible($('.decision-report-head h2'));
      }
    } catch (error) {
      if (pending !== controller) return;
      showError(timeout.aborted ? '这次推演超时，已保留输入和上次结果。' : error instanceof TypeError ?
        '连接失败，请检查本机服务后重试。' : error.message,error.code);
      if (upgrading) $('.decision-upgrade').append(errorBox);
      else if (continuing) $('.decision-branch-detail').append(errorBox);
      else form.append(errorBox);
    } finally {
      if (pending === controller) { pending = null; busy(false); }
    }
  }
  function openForm(prefill) {
    goal.value = prefill ? record.decision : '';
    context.value = prefill ? record.context : '';
    goal.setCustomValidity('');
    $('.decision-context').open = !!context.value;
    saveDraft(); transition('form'); focusVisible(goal);
  }
  form.onsubmit = event => { event.preventDefault(); generate(); };
  form.oninput = () => { goal.setCustomValidity(''); saveDraft(); };
  form.addEventListener('keydown',event => {
    if (event.isComposing || event.keyCode === 229 || event.key !== 'Enter' || !(event.ctrlKey || event.metaKey)) return;
    event.preventDefault();
    if (!pending) form.requestSubmit();
  });
  for (const [label,example] of examples) {
    const btn = el('button','',label);
    btn.setAttribute('aria-label','填入示例：' + example);
    btn.type = 'button';
    btn.onclick = () => { goal.value = example; goal.setCustomValidity(''); saveDraft(); focusVisible(goal); };
    $('.decision-examples').append(btn);
  }
  $('.decision-cancel').onclick = () => {
    const restore = progress.closest('.decision-upgrade') ? $('#decision-upgrade') : stage === 'form' ? $('#decision-submit') : next;
    cancel(); focusVisible(restore);
  };
  errorBox.querySelector('button').onclick = () => onModelSettings?.();
  next.onclick = () => generate(true);
  $('#decision-upgrade').onclick = () => generate(false,true);
  $('#decision-back').onclick = () => { record.cursor.pop(); transition('report'); focusVisible($('.decision-report-head h2')); };
  $('#decision-edit').onclick = () => openForm(true);
  $('#decision-new').onclick = () => openForm(false);
  resume.onclick = () => { transition('report'); focusVisible($('.decision-report-head h2')); };
  history.onchange = () => {
    const found = records.find(r => r.id === history.value);
    if (!found) return;
    record = found; transition('report'); focusVisible($('.decision-report-head h2'));
  };
  $('.decision-remove').onclick = () => {
    if (!record || pending) return;
    removed = record;
    records = records.filter(r=>r.id !== record.id);
    record = records[0]; stage = record ? 'report' : 'form';
    if (goal.value.trim() === removed.decision && context.value.trim() === removed.context) {
      goal.value = context.value = ''; saveDraft();
    }
    clearError(); save({remove:removed.id}); render();
    $('.decision-undo')?.remove();
    const undo = el('button','decision-undo','撤销移除'); undo.type = 'button';
    undo.onclick = () => {
      if (!removed) return;
      record = removed; removed = null; records.unshift(record); undo.remove();
      transition('report',{insert:true}); focusVisible($('.decision-report-head h2'));
    };
    $('.decision-history').append(undo); focusVisible(undo);
  };
  window.addEventListener('storage',event => {
    if (memoryOnly || (event.key !== archiveKey && event.key !== null)) return;
    const latest = validRecords(readJson(archiveKey));
    const active = latest.find(r => r.id === record?.id);
    if (active && record) {
      includeSavedChildren(record.root,active.root);
      records = latest.map(r => r.id === record.id ? record : r);
      if (stage === 'report' && !pending) renderDetail(readTrail(record).at(-1));
    } else {
      records = latest;
      if (record) {
        if (stage === 'report') cancel();
        record = latest[0]; stage = 'form'; clearError(); render();
      } else record = latest[0];
    }
    renderHistory();
  });
  render();
}
