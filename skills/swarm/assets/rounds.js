function timeline(f, st) {
  if (!f.tasks.length) return empty('等待第一项任务','尚无执行记录');
  const end = Math.max(f.ms, st.end || 0);
  const pct = ms => 100 * Math.max(0, Math.min(1, ms / Math.max(1,end)));
  const time = ms => end < 1000 ? ms+' ms' : end < 60000 ? +(ms/1000).toFixed(3)+' s' : clock(ms);
  const ticks = end < 4 ? [0,end] : [0,.25,.5,.75,1].map(v => Math.round(end*v));
  const ruler = [...new Set(ticks)].map(ms =>
    `<span style="left:${pct(ms)}%">${esc(time(ms))}</span>`).join('');

  // Match by event order because several attempts may share a timestamp.
  const attempts = new Map();
  for (const task of f.tasks) {
    let index = 0, attempt;
    for (const event of task.history) {
      if (event.type === 'start') {
        if (attempt) attempt.end = event.ms;
        attempt = {index};
        attempts.set(task.runs[index++], attempt);
      } else if (attempt && event.type === 'return') {
        attempt.review = event.ms;
      } else if (attempt && ['accept','cancel','fail','ready','block'].includes(event.type)) {
        attempt.end = event.ms;
        attempt = null;
      }
    }
    if (attempt) attempt.end = f.ms;
  }

  const runs = f.lookup.get(st.focus)?.runs;
  const selected = runs?.[st.attempt] ?? runs?.at(-1);
  const who = selected?.agent || st.agent;

  function bar(run) {
    const {index,review,end:until} = attempts.get(run);
    const start = pct(run.from), stop = pct(run.active ? f.ms : run.until);
    const color = run.cancelled ? 'cancel' : run.status === 'rev' ? 'run' : run.status;
    const range = review === undefined ? 0 : pct(until) - pct(review);
    const info = esc(`${run.task} ${run.name} · ${run.agent} · 第 ${index+1} 轮 · ${time(run.from)} – ${run.active ? '执行中' : time(run.until)}` +
      (range > 0 ? ` · 待验收 ${time(review)} – ${time(until)}` : ''));
    const id = esc(run.task);
    const stripe = range > 0 ? `<span class="kr-review" data-review="${id}" style="left:${pct(review)}%;width:${range}%"></span>` : '';
    return `<button type="button" class="kr-span" style="left:min(calc(100% - 4px),${start}%);width:max(4px,${Math.max(0,stop-start)}%);${tone(color)}"
      aria-label="${info}" title="${info}" data-node="${id}" data-try="${index}" aria-pressed="${run===selected}"><span>${id}</span></button>${stripe}`;
  }

  const groups = f.nodes.map(agent => {
    const ids = [...new Set(agent.runs.map(run => run.task))];
    const buttons = ids.map(id => `<button type="button" data-target="${esc(id)}" aria-pressed="${id===st.focus && agent.id===who}">${esc(id)}</button>`).join('');
    return `<div class="kr-lane ${agent.id===who?'kr-worker':''}">
      <button type="button" class="kr-workerlabel" data-owner="${esc(agent.id)}" aria-label="聚焦 ${esc(agent.id)}">${person(agent.id)}</button>
      <div class="kr-track">${agent.runs.map(bar).join('')}</div><div class="kr-ids">${buttons}</div></div>`;
  }).join('');
  const boundaries = f.stages.map(e => `<i class="kr-bound" style="left:${pct(e.ms)}%" data-tooltip="${esc(e.name)} · ${esc(time(e.ms))}"></i>`).join('');
  const open = f.tasks.filter(t => !t.runs.length);
  const shelf = open.length ? `<div class="kr-shelf"><span>尚未开工</span>${open.map(t =>
    `<button type="button" data-target="${esc(t.id)}" aria-pressed="${st.focus===t.id}">${statusDot(kind(t),12)}${esc(t.id)} ${esc(t.name)} · ${esc(status(t))}</button>`).join('')}</div>` : '';
  return `<div class="kr-timechart" data-lanes="${f.nodes.length}"><div class="kr-axis"><div>${ruler}</div></div>
    <div class="kr-lanes">${groups}<div class="kr-cursor">${boundaries}<i class="kr-needle" data-tail="${pct(f.ms)>98}" style="left:min(calc(100% - 1px),${pct(f.ms)}%)"></i></div></div>${shelf}</div>`;
}
