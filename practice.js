export const currentPractice = row => row.practiceTask ?? row.plan.practice;

export function visibleReview(row) {
  return typeof row.practiceDraft === 'string' && row.practiceDraft.trim() !== row.practiceAnswer ? null : row.practiceReview;
}

function archiveReview(row) {
  if (!row.practiceReview || !row.practiceAnswer) return;
  const {question} = currentPractice(row);
  (row.practiceHistory ??= []).push({round:row.practiceRound || 1, question, answer:row.practiceAnswer, review:row.practiceReview});
}

function showHistory(row, panel) {
  const entries = row.practiceHistory || [];
  panel.hidden = !entries.length;
  panel.querySelector('summary').textContent = '查看之前的作答（' + entries.length + '）';
  const list = panel.querySelector('ol');
  const fragment = document.createDocumentFragment();
  for (const entry of [...entries].reverse()) {
    const li = document.createElement('li');
    const header = document.createElement('strong');
    header.textContent = '第 ' + entry.round + ' 题 · ' + (entry.review.verdict === 'pass' ? '通过' : '再练');
    li.append(header);
    for (const text of [entry.question,'你的答案 · ' + entry.answer,'反馈 · ' + entry.review.feedback, entry.review.next]) {
      const p = document.createElement('p');
      p.textContent = text;
      li.append(p);
    }
    fragment.append(li);
  }
  list.replaceChildren(fragment);
}

export function initPractice({current, getLatest, save, selection, updateAction, storageNotice}) {
  const byId = id => document.getElementById(id);
  const answerBox = byId('practice-answer');
  const submit = byId('practice-submit');
  const next = byId('practice-next');
  const revise = byId('practice-revise');
  const status = byId('practice-status');
  const busy = new Map();
  let pendingSave;
  let renderedId;

  function renderStatus(row) {
    const review = visibleReview(row);
    const pending = busy.get(row.id);
    const grading = pending === 'grade';
    submit.disabled = !!pending || !!review;
    submit.firstChild.textContent = grading ? '正在批改' : review ? '已批改此答案' : '提交给 AI 批改';
    answerBox.readOnly = !!pending;
    const feedback = byId('practice-feedback');
    feedback.dataset.state = review?.verdict || '';
    const prior = row.practiceReview;
    feedback.textContent = grading ? 'AI 正在核对你的作答…' : review ?
      (review.verdict === 'pass' ? '本题通过 · ' : '再试一次 · ') + review.feedback + '\n' + review.next :
      prior ? '上一稿反馈 · ' + prior.feedback + '\n' + prior.next : '';
    byId('practice-actions').hidden = !review;
    revise.hidden = review?.verdict !== 'retry';
    revise.disabled = next.disabled = !!pending;
    next.textContent = pending === 'next' ? '正在出题…' : review?.verdict === 'pass' ? '换个情境再测' : '针对错点再练';
    updateAction(row);
  }

  function render(row) {
    const task = currentPractice(row);
    const panel = byId('practice-panel');
    panel.hidden = !task?.question;
    if (!task?.question) return;
    if (renderedId !== row.id) {
      byId('practice-history').open = false;
      status.textContent = '';
    }
    renderedId = row.id;
    const round = row.practiceRound || 1;
    byId('practice-heading').textContent = (round === 1 ? '独立自测' : row.practiceFocus === 'retry' ? '错点复练' : '迁移自测') + ' · 第 ' + round + ' 题';
    byId('practice-question').textContent = task.question;
    answerBox.value = row.practiceDraft ?? row.practiceAnswer ?? '';
    showHistory(row, byId('practice-history'));
    renderStatus(row);
  }

  function flushDraft() {
    if (!pendingSave) return;
    const {id, task, value, timer} = pendingSave;
    clearTimeout(timer);
    pendingSave = null;
    const latest = getLatest(id);
    if (!latest || currentPractice(latest).question !== task || busy.has(id)) return;
    latest.practiceDraft = value;
    save(latest);
  }
  answerBox.addEventListener('input', () => {
    const row = current();
    if (!row || busy.has(row.id)) return;
    if (pendingSave && pendingSave.id !== row.id) flushDraft();
    clearTimeout(pendingSave?.timer);
    row.practiceDraft = answerBox.value;
    status.textContent = '';
    pendingSave = {id:row.id, task:currentPractice(row).question, value:answerBox.value, timer:setTimeout(flushDraft, 220)};
    renderStatus(row);
  });
  answerBox.addEventListener('change', flushDraft);
  window.addEventListener('pagehide', flushDraft);
  revise.addEventListener('click', () => {
    answerBox.focus();
    answerBox.setSelectionRange(answerBox.value.length,answerBox.value.length);
  });

  async function request(mode) {
    const row = current();
    if (!row || busy.has(row.id)) return;
    flushDraft();
    const task = currentPractice(row);
    const round = row.practiceRound || 1;
    const answer = answerBox.value.trim();
    const review = visibleReview(row);
    if (!answer) { answerBox.focus(); return; }
    if (mode === 'next' ? !review : !!review) return;
    busy.set(row.id, mode);
    status.textContent = '';
    renderStatus(row);

    // A second tab may have graded this answer, changed question, or deleted the
    // record while the request was in flight. Only commit to its original round.
    function matchingRow() {
      const latest = getLatest(row.id);
      if (!latest || (latest.practiceRound || 1) !== round || currentPractice(latest).question !== task.question ||
          (latest.practiceDraft ?? latest.practiceAnswer ?? '').trim() !== answer) return null;
      const reviewed = visibleReview(latest);
      if (mode === 'next' && reviewed?.verdict !== review.verdict) return null;
      if (mode === 'grade' && reviewed) return null;
      return latest;
    }
    let errorMessage = '', advanced = false;
    async function run() {
      const latest = matchingRow();
      if (!latest) return;
      const payload = {goal:row.request.goal, question:task.question, criteria:task.criteria, answer, ...await selection()};
      if (mode === 'next') {
        payload.review = review;
        payload.recentQuestions = [...new Set((latest.practiceHistory || []).map(item => item.question))].slice(-3).map(q => q.slice(0,240));
      }
      const response = await fetch('/api/practice' + (mode === 'next' ? '/next' : ''), {method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(payload),signal:AbortSignal.timeout(125000)});
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || '请求未完成，可以重试。');
      const record = matchingRow();
      if (!record) return;
      if (mode === 'next') {
        if (!data.practice?.question || !data.practice.criteria) throw new Error('新题缺少题面或验收标准，请重试。');
        if ((record.practiceHistory || []).some(entry => entry.question === data.practice.question)) throw new Error('这道题之前已作答，可以重新出题。');
        archiveReview(record);
        record.practiceTask = data.practice;
        record.practiceRound = round + 1;
        record.practiceFocus = review.verdict;
        delete record.practiceReview;
        delete record.practiceAnswer;
        advanced = true;
      } else {
        if (!data.review?.feedback) throw new Error('批改内容不完整，可以重试。');
        archiveReview(record);
        record.practiceAnswer = answer;
        record.practiceReview = data.review;
      }
      delete record.practiceDraft;
      save(record);
    }
    try {
      if (navigator.locks) {
        await navigator.locks.request('jinlu-practice-' + row.id, {ifAvailable:true}, lock => {
          if (!lock) throw new Error('另一标签页正在处理这道题，完成后会同步到这里。');
          return run();
        });
      } else await run();
    } catch (error) {
      errorMessage = error instanceof TypeError ? '连接失败，作答已保留，可以重试。' : error.name === 'TimeoutError' ? '请求超时，作答已保留，可以重试。' : error.message;
    } finally {
      busy.delete(row.id);
      if (current()?.id === row.id) {
        render(current());
        status.textContent = errorMessage;
        storageNotice();
        if (advanced) byId('practice-question').focus();
      }
    }
  }
  byId('practice-form').addEventListener('submit', event => { event.preventDefault(); request('grade'); });
  next.addEventListener('click', () => request('next'));
  return {render, busy};
}
