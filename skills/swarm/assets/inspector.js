function inspector(f, st) {
  const t = f.lookup.get(st.focus);
  if (!t) return empty('任务详情', '登记后可查看分工和进度');
  const zerg = st.mode === 'zerg';
  const section = (label, html) => html
    ? `<div class="kr-section"><h4>${esc(label)}</h4>${html}</div>` : '';
  const note = (label, text) => text ? section(label, `<div class="kr-summary">${esc(text)}</div>`) : '';
  const ref = id => {
    const target = f.lookup.get(id);
    return target ? taskRef(id, target.name) : esc(id);
  };
  const last = t.runs.at(-1);
  const selected = t.runs[st.attempt] || last;
  const worker = f.nodes.find(a => a.id === (st.agent || selected?.agent || t.agent));
  const owner = worker && last
    ? `<button type="button" class="kr-owner" data-owner="${esc(worker.id)}" aria-pressed="${!!st.agent}"
        aria-label="查看代理 ${esc(worker.id)} 的执行记录">${person(worker.id)}<span>${worker.runs.length} 回合</span>${icon('chev',13)}</button>`
    : `<span class="kr-muted">${t.agent ? '计划 · '+esc(t.agent) : '尚未指派'}</span>`;
  const elapsed = last ? '执行 '+duration(t.timing.work)
    : t.waiting.length ? '已等 '+duration(t.timing.deps) : '未开工';
  let html = `<div class="kr-detailhead"><span>${esc(t.id)}</span>${tag(kind(t),status(t))}
    <button type="button" data-act="pin" class="kr-pin" aria-pressed="${!!st.pin}"
      aria-label="${st.pin?'取消固定，跟随回放':'固定此项'}">${icon('pin',14)}${st.pin?'已固定':'跟随'}</button></div>
    <h3>${esc(t.name)}</h3><div class="kr-quick">${owner}<span>${elapsed}</span></div>`;

  if (selected && t.runs.length > 1 && Number.isInteger(st.attempt)) {
    html += `<div class="kr-trivia">所选第 ${st.attempt+1} 轮 · ${esc(selected.agent)} · ${esc(status(selected))}</div>`;
  }

  function dependencies() {
    const before = t.deps.map(id => {
      const pre = f.lookup.get(id);
      if (!pre) return `<div class="kr-muted">${esc(id)} · 未登记</div>`;
      return `<button type="button" class="kr-dep" data-target="${esc(id)}">${statusDot(kind(pre),15)}
        <span>${esc(id)}</span><b>${esc(pre.name)}</b><span>${esc(status(pre))}</span>${icon('chev',13)}</button>`;
    }).join('');
    const after = t.outgoing.length ? `<div class="kr-links">${t.outgoing.map(ref).join('')}</div>` : '';
    return section('前置任务 · '+(t.waiting.length ? t.waiting.length+' 项未满足' : '均已满足'), before)
      + section('后续任务 · '+t.outgoing.length, after);
  }

  function evidence() {
    const direction = t.direction || t.plan?.direction;
    const origin = t.origin || t.plan?.origin;
    const follow = t.discoveries || [];
    const contribution = Object.hasOwn(TYPE,t.contribution) ? TYPE[t.contribution] : '';
    const vote = Object.hasOwn(VOTE,t.decision) ? VOTE[t.decision] : '';
    const heading = {rev:'交回结果 · 待验收',cancel:'取消原因',fail:'退回原因'}[kind(t)];
    const result = [contribution,vote].filter(Boolean).join(' · ') || heading || '交付摘要';
    let body = '';
    if (origin) body += section('补查来源', ref(origin));
    if (direction && direction !== t.name) body += note(zerg ? '探索方向' : '任务目标', direction);
    if (t.summary && !(kind(t)==='fail' && t.failures.length)) body += note(result,t.summary);
    else if (vote) body += note(contribution || '验收取舍',vote);
    if (t.reason && t.reason !== t.summary) body += note('取舍依据',t.reason);
    if (follow.length) body += section('引出的补查',`<div class="kr-links">${follow.map(ref).join('')}</div>`);
    return body;
  }

  function rounds() {
    const runs = st.agent && worker ? worker.runs : t.runs;
    const showAll = st.agent && worker;
    const rows = runs.map((run,i) => {
      const config = [run.model || '模型未知',run.effort].filter(Boolean).join(' · ');
      const title = showAll ? run.task : run.agent;
      const line = `${esc(title)} · ${clock(run.from)} → ${run.active?'当前':clock(run.until)} · ${esc(config)}`;
      const row = showAll
        ? `<button type="button" class="kr-dep" data-target="${esc(run.task)}">${statusDot(kind(run),14)}
            <span>${esc(run.task)}</span><b>${esc(run.name)}</b><span>${clock(run.from)}</span></button>` : '';
      const past = run.summary && (showAll ? run.task !== t.id : run !== last) && run.status !== 'fail'
        ? `<p>${esc(status(run))} · ${esc(run.summary)}</p>` : '';
      return row+`<div class="kr-trivia">第 ${i+1} 次 · ${line}${past}</div>`;
    }).join('');
    return section(showAll ? '同一代理的执行记录' : '执行回合', rows);
  }

  function phases() {
    const buckets = [['deps','等前置','wait'],['blocked','受阻','wait'],['dispatch','等派工','ready'],
      ['work','执行','run'],['review','等验收','rev']];
    const rows = buckets.filter(([key]) => t.timing[key]>0).map(([key,label,state]) =>
      `<span style="${tone(state)}"><i></i>${label}<b>${duration(t.timing[key])}</b></span>`).join('');
    if (!rows) return '';
    return section('耗时分布',`<div class="kr-timebreak">${rows}</div>
      <div class="kr-trivia">按登记后的状态变化累计，进行中的阶段计至当前回放位置。</div>`);
  }

  function eventRow(e, label, state) {
    const text = `<i style="${tone(state)}"></i><span>${esc(label)}</span><time>${clock(e.ms)}</time>`;
    if (!Number.isInteger(e.seq) || e.seq < 1 || e.seq > f.seq || !Number.isFinite(e.ms) || e.ms > f.ms) return '';
    return `<button type="button" class="kr-hist" data-step="${e.seq}"
      data-tooltip="定位 #${e.seq} · ${e.ms/1000} 秒">${text}</button>`;
  }

  const failures = [...t.failures].reverse().map(e =>
    eventRow(e,e.agent || '执行人未知','fail')+`<div class="kr-summary">${esc(e.summary || '未记录原因')}</div>`).join('');
  html += section('历史退回原因',failures);
  if (st.agent) html += rounds();
  if (st.view === 'time') html += phases();
  html += zerg ? evidence()+dependencies() : dependencies()+evidence();
  if (t.prev && !st.agent) {
    html += `<div class="kr-prev">${icon('tree',14)} ${esc(t.agent)} 上一项 ${ref(t.prev)}</div>`;
  }
  if (!st.agent) html += rounds();
  if (st.view !== 'time') html += phases();
  const counts = [['tools',st.manual?'已上报调用':'工具调用'],['checks','检查'],['messages','进展更新']].map(([key,label]) => {
    const n = t.runs.reduce((sum,run) => sum+run[key],0);
    return n ? n+' 次'+label : '';
  }).filter(Boolean);
  if (counts.length) {
    const update = t.history.findLast(e => e.type === 'activity');
    html += `<div class="kr-trivia">${counts.join(' · ')}</div>`;
    if (update) html += eventRow(update,'最近活动 · '+hours(update),'run');
  }
  const states = {plan:'ready',start:'run',return:'rev',accept:'ok',fail:'fail',cancel:'cancel',ready:'ready',block:'wait'};
  const lines = t.history.map(e => {
    const state = states[e.type];
    if (e.type === 'fail' || !Object.hasOwn(states,e.type)) return '';
    const label = {plan:'主代理登记',return:'交回待验收',accept:'主代理验收',start:e.agent+' 开始执行'}[e.type];
    return eventRow(e,label || hours(e),state);
  }).join('');
  return html + section('任务记录',lines && `<div class="kr-history">${lines}</div>`);
}
