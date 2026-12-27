// Use the current frame only. A later review must not appear when seeking back.
const purposeNames = new Map(Object.entries({
  execute:'执行', batch:'批量', explore:'探索', verify:'复核'
}));
const contributionNames = new Map(Object.entries({
  evidence:'证据', alternative:'备选方案', counterexample:'反例', verification:'复核结果',
  delivery:'交付物', duplicate:'重复发现', gap:'证据缺口'
}));
const decisionNames = new Map(Object.entries({
  adopted:'已采纳', merged:'已合并', reserved:'保留', rejected:'未采纳'
}));
const purposeLabel = code => purposeNames.get(code) || '';
const contributionLabel = code => contributionNames.get(code) || '';
const decisionLabel = code => decisionNames.get(code) || '';
const reviewFilters = new Map([['all','全部'], ['explore','探索'], ['verify','复核'], ...decisionNames]);
let reviewFilter = 'all';

function reviewMatches(task, key) {
  return key === 'all' || task.purpose === key || task.decision === key;
}

function reviewBadge(task) {
  const label = decisionLabel(task.decision);
  return label ? `<span class="verdict" data-choice="${task.decision}">${label}</span>` : '';
}

function decisionView(frame, selected, filter) {
  const tasks = frame.tasks;
  const buttons = [...reviewFilters].map(([key,label]) => {
    const count = tasks.filter(t=>reviewMatches(t,key)).length;
    if (!count && filter !== key && key !== 'all') return '';
    return `<button type="button" data-act="review-${key}" aria-pressed="${filter===key}">${label} <b>${count}</b></button>`;
  }).join('');
  const filters = `<div class="review-controls" role="group" aria-label="按方向或取舍筛选">${buttons}</div>`;
  const rows = tasks.filter(t=>reviewMatches(t,filter)).map(t=>{
    const purpose = purposeLabel(t.purpose);
    const contribution = contributionLabel(t.contribution);
    const outcome = reviewBadge(t);
    const missing = t.status === 'ok' ? '未记录取舍' : t.status === 'cancel' ? '已取消' :
      t.status === 'fail' ? '未通过验收' : t.status === 'rev' ? '等待主代理验收' : '等待交回';
    const step = t.status==='ok' || t.status==='fail' ? '未记录摘要' :
      t.status==='rev' ? '已交回，核验后显示' : t.status==='run' ? '正在收集证据' : '暂无结果';
    return `<button type="button" class="review-row" data-id="${esc(t.id)}"
        aria-pressed="${selected===t.id}" style="${tone(t.status)}">
      <span class="review-topic">
        <span class="review-meta"><span class="mono">${esc(t.id)}</span>${purpose ? `<b>${purpose}</b>` : ''}${status(t.status)}</span>
        <strong>${esc(t.name)}</strong>
        ${t.direction ? `<span class="review-direction">${esc(t.direction)}</span>` : ''}
      </span>
      <span class="review-finding">
        <span class="review-meta">${contribution || '结果摘要'}${t.agent ? `<span class="mono">${esc(t.agent)}</span>` : ''}</span>
        ${t.summary ? `<span>${esc(t.summary)}</span>` : `<small>${step}</small>`}
      </span>
      <span class="review-choice">${outcome ? outcome+`<span>${esc(t.reason)}</span>` : `<small>${missing}</small>`}</span>
      ${ico('chev',15)}
    </button>`;
  }).join('');
  const empty = `<div class="blank">${ico('decisions',28)}<h2>${tasks.length ? '此时没有匹配项' : '等待任务登记'}</h2>
    ${tasks.length ? '<button type="button" data-act="show-all" class="all">查看全部方向</button>' : ''}</div>`;
  return `<div class="review-board">
    <div class="review-sticky">${filters}
      <div class="review-columns" aria-hidden="true"><span>任务与方向</span><span>贡献与证据</span><span>取舍与理由</span></div>
    </div>
    ${rows || empty}</div>`;
}
