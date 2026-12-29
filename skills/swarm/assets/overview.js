// The headline uses the same visible event prefix as the task cards.
function priority(f) {
  if (f.failed.length) return f.failed[0];
  if (f.waiting.length) return f.waiting[0];
  const release = f.last?.type === 'accept' &&
    f.ready.find(t=>t.deps.includes(f.last.task) && t.since === f.last.ms);
  return release || f.ready.find(t=>t.runs.length) || f.activeTasks.find(t=>t.runs.length > 1)
    || f.reviewing[0] || f.activeTasks.at(-1) || f.ready[0] || f.lookup.get(f.last?.task) || f.tasks.at(-1);
}

function headline(f, terminal) {
  const t = priority(f);
  const list = a => a.length === 1 ? a[0].name : a.length+' 项任务';
  const choices = Object.entries(VOTE).map(([k,label])=>{
    const n = count(f.tasks,t=>t.decision === k);
    return n ? n+' 项'+label : '';
  }).filter(Boolean).join(' · ');
  if (terminal === 'failed') return ['fail','未通过最终验收',f.done+' 项已验收 · 已封存当时的状态'];
  if (terminal === 'complete' && f.total && f.total === f.done)
    return ['ok','全部任务已通过验收',choices || '已封存本轮结果'];
  if (!t) return ['ready','等待首轮派工','尚未登记任务'];
  if (f.failed.length) return [kind(t),t.name+(t.cancelled?'执行中断':'已被退回'),t.summary || '需要核对后再验收'];
  if (t.blocked) return ['wait',t.name+'暂缓执行','等待主代理解除阻塞'];
  if (t.waiting.length && t.status !== 'wait')
    return [kind(t),t.name+' · '+status(t),'前置 '+t.waiting.join('、')+' 仍未验收'];
  if (t.waiting.length) {
    const id = t.waiting[0], up = f.lookup.get(id);
    const name = t.waiting.length === 1 ? up?.name || id : t.waiting.length+' 项前置';
    const reason = up?.status === 'rev' ? id+' 已交回，仍需主代理验收' :
      t.id+' 需等 '+id+' 验收通过'+(t.timing.deps ? ' · 已等 '+duration(t.timing.deps) : '');
    return ['wait',t.name+'在等'+name,reason];
  }
  if (f.done === f.total) return ['ok','已登记的 '+f.total+' 项任务均已验收',choices || '截至当前事件'];
  if (t.status === 'ready') {
    if (f.last?.type === 'accept' && t.deps.includes(f.last.task))
      return ['ready',t.name+'已解除等待',f.last.task+' 验收通过 · '+f.ready.length+' 项可派工'];
    if (t.runs.length) return ['ready',t.name+'等待重派','上一回合已结束，当前已就绪'];
    return ['ready',list(f.ready)+'等待派工','当前没有执行中的子代理'];
  }
  if (t.status === 'rev') return ['rev',list(f.reviewing)+'待验收',
    f.active ? list(f.activeTasks)+'仍在执行' : '已交回的结果需由主代理核验'];
  if (t.runs.length > 1) return ['run',t.name+'正在重新执行','第 '+t.runs.length+' 次执行 · '+t.agent+' 接手'];
  return ['run',f.active === 1 ? t.name+'执行中' : f.active+' 名代理并行执行',
    f.ready.length ? f.ready.length+' 项待派工' : '当前没有待验收项'];
}

function overview(f, st, terminal) {
  const [k,title,context] = headline(f,terminal);
  put('call',`<span class="kr-emblem" style="${tone(k)}">${icon(k,24)}</span>
    <div><h2>${esc(title)}</h2><p title="${esc(context)}">${esc(context)}</p></div>`);
  const totals = [[f.active,'执行中','run'],[f.returned,'待验收','rev'],[f.waiting.length,'等待','wait'],
    [f.ready.length,'待派工','ready'],[f.failed.length,'异常','fail']];
  const counts = totals.filter(([n])=>n).map(([n,name])=>n+' '+name).join(' · ');
  const chips = f.total <= 24 ? f.tasks.map(t=>`<i style="${tone(kind(t))}"></i>`) :
    [[f.done,'已验收','ok'],...totals].filter(([n])=>n).map(([n,,key])=>`<i style="flex:${n};${tone(key)}"></i>`);
  put('meter',`<div><strong>${f.done}<small> / ${f.total}</small></strong> 已验收</div>
    <div class="kr-metric"><div class="kr-segs" aria-hidden="true">${chips.join('')||'<i></i>'}</div>
    <span>${counts || (f.total ? '已登记任务均通过' : '等待登记')}</span></div>`);
  const legend = f.edges ?
    `<span class="line-key"></span>${f.edges} 条前置<i></i><b class="${f.unmet?'warn':''}">${f.unmet} 条未满足</b>` :
    '未登记前置'+(f.batches > 1 ? ' · 分 '+f.batches+' 批' : '');
  const hint = st.filter ? '全局' : f.edges > 9 && f.total<=24 && f.groups.length<=4 ? '聚焦关联' : '';
  put('edges',st.view === 'map' ? (hint ? `<span class="kr-hint">${hint}</span>` : '')+legend :
    '<span class="key-time"></span>执行时段<i></i><span class="key-time rev"></span>交回待验收');
  put('tally',`${icon('agent',14)}${f.agents} 名代理 ${icon('tree',14)}复用 ${f.reuse} 次`);
  put('peak',`${icon('peak',15)}峰值 ${f.peak} 路`);
  el('peak').disabled = !f.peakSeq;
  const stats = el('stats');
  stats.hidden = st.view !== 'time' || !f.agents;
  if (!stats.hidden) {
    const starts = f.tasks.filter(t=>t.batch===0 && t.runs.length).map(t=>t.runs[0].from);
    const span = starts.length > 1 ? '首批启动跨度 '+duration(Math.max(...starts)-Math.min(...starts)) : '';
    const tools = count(f.es,e=>e.type==='activity' && e.kind==='tool');
    const used = tools ? (st.manual?'已上报调用 ':'工具调用 ')+tools+' 次' : '';
    put('stats',[span,used].filter(Boolean).join(' · '));
    stats.title = stats.textContent;
  } else put('stats','');
  const stage = f.stage;
  const pause = stage?.reason && !terminal && !f.active;
  el('stage').hidden = !stage;
  put('stage',stage ? `<b>${icon('flag',14)}${esc(stage.name)}</b>` +
    (pause ? `<span>${esc(stage.reason)}</span><span>下次评估 · ${esc(stage.next)}</span>` : '') : '');
}
