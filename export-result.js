import {budgetLabel, stepTiming} from './time-budget.js';

export function tableFile(row) {
  const file = row.plan.file;
  return row.plan.route === 'answer' && typeof file?.text === 'string' && typeof file.name === 'string' &&
    /\.(csv|tsv)$/i.test(file.name) && ['text/csv', 'text/tab-separated-values'].includes(file.mime) ? file : null;
}

export function showTablePreview(container, file) {
  if (!Array.isArray(file?.preview) || !file.preview.length) return;
  const table = document.createElement('table');
  const caption = table.createCaption();
  caption.textContent = file.name + ' · 预览前 ' + file.preview.length + ' 条' +
    (file.columnCount > 6 ? '、前 6 列' : '');
  for (const values of file.preview) {
    if (!Array.isArray(values)) return;
    const tr = table.insertRow();
    for (const value of values) tr.insertCell().textContent = value;
  }
  const scroll = document.createElement('div');
  scroll.className = 'result-table-preview';
  scroll.tabIndex = 0;
  scroll.setAttribute('aria-label', '去重结果预览');
  scroll.append(table);
  container.replaceChildren(scroll);
}

export function exportResult(row) {
  const file = tableFile(row);
  if (file) return {...file, text:'\uFEFF' + file.text};
  const {plan, request} = row;
  const stem = plan.title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '').slice(0, 64).trim() || '近路成果';
  if (plan.route === 'answer') return {name:stem + '.txt', text:plan.deliverable, mime:'text/plain'};
  const lines = ['# ' + plan.title, '', request.goal, '', plan.summary];
  if (request.timeBudget) lines.push('', '预算 · ' + budgetLabel(request.timeBudget));
  if (plan.learningMap?.branches?.length) {
    lines.push('', '## ' + plan.learningMap.topic);
    for (const branch of plan.learningMap.branches) lines.push('', '### ' + branch.label, ...branch.points.map(p => '- ' + p));
  }
  lines.push('', '## ' + (request.mode === 'learn' ? '练习材料' : '交付物'), '', plan.deliverable, '', '## 行动清单');
  plan.steps.forEach((step, i) => lines.push('', '- [' + (row.checked[i] ? 'x' : ' ') + '] ' + step.title +
    '（' + stepTiming(step) + '）', '  ' + step.action, '  验收 · ' + step.done));
  if (plan.practice) {
    const task = row.practiceTask ?? plan.practice;
    const attempts = [...(row.practiceHistory || [])];
    if (row.practiceReview) attempts.push({round:row.practiceRound || 1, question:task.question, answer:row.practiceAnswer, review:row.practiceReview});
    lines.push('', '## 独立练习', '', task.question);
    if (row.practiceDraft?.trim() && row.practiceDraft.trim() !== row.practiceAnswer) lines.push('', '作答草稿', '', row.practiceDraft);
    if (attempts.length) {
      lines.push('', '## 作答记录');
      for (const item of attempts) lines.push('', '### 第 ' + item.round + ' 题 · ' + (item.review.verdict === 'pass' ? '通过' : '再练'),
        '', item.question, '', '作答 · ' + item.answer, '', '反馈 · ' + item.review.feedback, '', item.review.next);
    }
  }
  if (plan.agent) lines.push('', '## ' + plan.agent.name + ' · 执行指令', '', plan.agent.prompt);
  return {name:stem + '.md', text:lines.join('\n'), mime:'text/markdown'};
}

export function downloadResult(row) {
  const {name, text, mime} = exportResult(row);
  const url = URL.createObjectURL(new Blob([text], {type:mime + ';charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_');
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
