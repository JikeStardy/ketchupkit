const root = document.getElementById('sz');
const el = id => root.querySelector('#sz-' + id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => (
  {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const put = (id, value) => {
  const node = el(id);
  if (node && node._html !== value) {
    node.innerHTML = value;
    node._html = value;
  }
};
const labels = {ok:'已验收',run:'执行中',rev:'待验收',wait:'等待',ready:'就绪',fail:'异常',cancel:'已取消',idle:'空闲',none:'未启动'};
const tone = s => '--tone:var(--'+s+')';
const status = (s, more='') => `<span class="status ${more}" style="${tone(s)}">${ico(s,14)}${labels[s]}</span>`;
const dur = time => [Math.floor(time/60000), Math.floor(time/1000)%60].map(n => String(n).padStart(2,'0')).join(':');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const motion = () => !reduced.matches && (following || timer != null);
const views = {ring:'协作环',dag:'依赖图',turns:'回合轨迹',decisions:'方向与取舍'};
const words = {plan:'已登记',start:'开始执行',tool:'调用工具',message:'更新进展',check:'完成检查',return:'交回待验收',accept:'通过验收',fail:'未通过',summary:'补充结果摘要',cancel:'已取消',ready:'就绪',block:'受阻'};
const action = name => root.querySelector('[data-act="'+name+'"]');
const offline = embedded !== null;
let snap = embedded, following = !offline, ms = 0, pick = '', view = '', timer = null;
let seq = null, speed = 1, theme = 'auto', width = 0, lastSeen = 0, retry = 0, closed = false;
let resultsOpen = false, tick = null, heartbeat = null;
const replay = () => !offline && snap?.phase === 'replay';

function head(f) {
  const reviewing = !following && !offline && !replay();
  const isLive = !offline && following && snap.source === 'codex' && !snap.degraded && !retry;
  const source = offline ? '实跑回放' : replay() ? '只读回放' : reviewing ? '回看中' : retry ? '重连中' :
    snap.source === 'manual' ? '主代理上报' : snap.degraded ? '部分延迟' : '实时';
  put('mode', snap.mode === 'zerg' ? 'Zerg' : 'Swarm');
  put('title', esc(snap.title));
  el('source').classList.toggle('streaming', isLive);
  put('source', (offline || reviewing || replay() ? ico('history',14) : '<i class="signal"></i>') + source);
  put('views', Object.keys(views).map(k =>
    `<button type="button" data-view="${k}" aria-pressed="${view===k}">${ico(k,15)}${views[k]}</button>`).join(''));
  put('theme', ico({auto:'auto',dark:'moon',light:'sun'}[theme], 18));
  el('theme').title = '切换主题 · ' + {auto:'跟随系统',dark:'深色',light:'浅色'}[theme];
  el('theme').setAttribute('aria-label',el('theme').title);
  const waits = f.tasks.filter(t => t.status === 'wait').length;
  const cancelled = f.tasks.filter(t=>t.cancelled).length;
  const issues = f.tasks.filter(t => t.status === 'fail');
  const ready = f.tasks.filter(t => t.status === 'ready').length;
  const complete = f.total > 0 && f.done === f.total;
  const reused = f.nodes.reduce((n,a) => n + a.runs.length - 1,0);
  const accent = issues.length ? 'fail' : complete ? 'ok' : f.returned ? 'rev' : f.active ? 'run' : (waits ? 'wait' : 'ready');
  const unsuccessful = replay() && snap.reason === 'failed' && (seq ?? snap.seq) === snap.seq && ms >= snap.now;
  const headline = unsuccessful ? '本轮未通过最终验收' :
    !f.active && cancelled && !issues.length && !f.returned ? cancelled + ' 项已取消' : issues.length ? issues.length + ' 项需要处理' : complete ? '全部任务已通过验收' :
    f.active ? f.active + ' 名代理正在执行' : f.returned ? f.returned + ' 项等待主代理验收' :
    ready ? ready + ' 项已就绪，等待派工' : waits ? '等待前置条件' : '等待首批任务';
  const sub = [f.nodes.length ? '累计参与 ' + f.nodes.length + ' 名代理' : '',
    reused ? '复用 ' + reused + ' 次' : '',ready ? ready + ' 项就绪' : '',waits ? waits + ' 项等待' : '',
    f.peak ? '观测峰值 ' + f.peak + ' 路' : ''].filter(Boolean).join(' · ');
  root.style.setProperty('--accent','var(--'+(unsuccessful?'fail':accent)+')');
  put('call', `<div class="lead"><div class="flag">${ico(unsuccessful?'fail':accent,22)}</div><div><h2>${headline}</h2>
    <small>${sub || '首轮派工后显示代理活动'}</small></div></div>`);
  const metric = (value, name) => `<div class="metric"><b>${value}</b><small>${name}</small></div>`;
  put('stats', `<div class="roll"><svg class="ringmeter" aria-hidden="true" viewBox="0 0 46 46">
    <circle cx="23" cy="23" r="18" fill="none" stroke="var(--line)" stroke-width="4.5"/>
    <circle cx="23" cy="23" r="18" fill="none" stroke="var(--ok)" stroke-width="4.5" pathLength="100"
    stroke-dasharray="${100*f.done/Math.max(1,f.total)} 100" transform="rotate(-90 23 23)"/></svg>
    ${metric(f.done+'<span class="den"> / '+f.total+'</span>','已验收')}
    ${metric(f.returned,'待验收')}${metric(dur(ms),'已用时间')}</div>`);
  const alert = replay() && snap.degraded ? '部分进展未能自动采集，回放仅含已记录事件' :
    retry ? '暂时失去连接，正在重试' : snap.degraded && snap.source==='manual' ? '无法读取本轮事件，进度随主代理上报更新' : snap.degraded ? '部分事件源暂时不可用，进展可能延迟' :
    snap.limited ? '活动记录已达上限，仅更新关键状态' : reviewing ? '正在回看，后台仍在接收新进展' : '';
  el('alert').hidden = !alert;
  put('alert', alert + (reviewing ? '<button type="button" data-act="live">回到实时 '+ico('arrow',14)+'</button>' : ''));
}

const taskList = el('tasks');
let queueMode = '', unseen = 0, tailHeight = 0;
let lastPick = '', originRow = null, savedTop = 0;

function atTail() {
  return taskList.scrollHeight - taskList.clientHeight - taskList.scrollTop <= 1;
}

function queuePosition() {
  if (closed || pick || taskList.hidden || !taskList.clientHeight) return;
  const count = taskList.childElementCount, step = taskList.firstElementChild?.offsetHeight || 0;
  const nav = el('queue-nav');
  // Test the available space without the footer so it can disappear on resize.
  nav.hidden = count * step <= taskList.clientHeight + nav.offsetHeight;
  if (nav.hidden) { unseen = tailHeight = 0; return; }
  if (tailHeight > taskList.clientHeight) taskList.scrollTop = taskList.scrollHeight;
  const top = Math.max(0,taskList.scrollTop);
  const first = 1 + Math.floor(top / step);
  const last = Math.min(count,Math.ceil((top + taskList.clientHeight) / step));
  const bottom = atTail();
  tailHeight = bottom ? taskList.clientHeight : 0;
  if (bottom) unseen = 0;
  put('position', `${first}–${last} / ${count} 项`);
  put('tail', bottom ? '回顶部 ↑' : unseen ? '新增 ' + unseen + ' 项 ↓' : '到末尾 ↓');
}

function renderInfo(f) {
  if (queueMode !== snap.mode) {
    taskList.replaceChildren();
    queueMode = snap.mode;
    unseen = savedTop = tailHeight = 0;
    originRow = null;
    lastPick = '';
  }
  const previous = lastPick;
  const fromDetail = el('detail').contains(document.activeElement);
  lastPick = pick;
  if (pick && !previous) savedTop = taskList.scrollTop;
  el('overview').hidden = !!pick;
  el('detail').hidden = !pick;
  if (pick) {
    if (el('results').childElementCount && !following &&
        (seq != null || ms < snap.now)) put('results','');
    put('details',details(f));
    if (previous !== pick) {
      el('details').scrollTop = 0;
      if (originRow) el('back').focus({preventScroll:true});
    }
    return;
  }
  if (previous) put('details','');
  const totals = f.nodes.flatMap(a => a.runs);
  put('runs',totals.length);
  put('tools',totals.reduce((n,r)=>n+r.tools,0));
  put('high',f.peak);
  const peak = el('peak');
  put('peak-icon', f.peakSeq ? ico('history',12) : '');
  peak.disabled = !f.peakSeq;
  peak.dataset.seq = f.peakSeq || '';
  peak.setAttribute('aria-label', f.peakSeq ? '定位首次达到并发峰值 ' + f.peak + ' 的事件' : '尚无并发记录');
  const results = f.tasks.filter(t=>t.summary);
  const showResults = resultsOpen && results.length > 0;
  el('toggle').hidden = !results.length;
  el('toggle').setAttribute('aria-pressed', String(showResults));
  put('toggle', showResults ? '任务进展' : '结果摘要 · '+results.length);
  put('tasktitle',showResults ? '结果摘要 · '+results.length : '任务进展');
  el('tools-title').hidden = !!results.length;
  el('results').hidden = !showResults;
  taskList.hidden = showResults;
  if (showResults) {
    el('queue-nav').hidden = el('empty').hidden = true;
    put('results', results.map(t=>`<button type="button" class="result" data-id="${esc(t.id)}" data-task="${esc(t.id)}" style="${tone(t.status)}">
      <span>${ico(t.status,15)}<span class="mono">${esc(t.id)}</span><b>${esc(t.name)}</b>${reviewBadge(t)}${ico('chev',13)}</span>
      <span>${esc(t.summary)}</span></button>`).join(''));
    if (previous && fromDetail && originRow?.isConnected) originRow.focus({preventScroll:true});
    originRow = null;
    return;
  }
  // Do not leave later summaries in the hidden list when seeking backwards.
  put('results','');
  const count = taskList.childElementCount;
  const arriving = (following || timer != null) && count > 0 && f.total > count;
  const pinned = arriving && !previous && taskList.scrollHeight > taskList.clientHeight && atTail();
  if (!count || f.total < count || (!following && timer == null)) unseen = 0;
  if (arriving) unseen += f.total - count;
  el('empty').hidden = f.total > 0;
  // Plans append in registration order. Retain the button, focus and scroll anchor across polls.
  while (taskList.childElementCount > f.total) taskList.lastElementChild.remove();
  const byId = new Map(f.nodes.map(a => [a.id,a]));
  f.tasks.forEach((t,i) => {
    const run = t.runs.at(-1);
    const identity = view==='dag' || view==='decisions' || !run ? t.id : run.agent;
    const target = identity === t.id || byId.get(identity)?.task === t.id ? identity : t.id;
    const description = [identity,t.name,t.cancelled?'已取消':labels[t.status],run ? '工具调用 '+run.tools+' 次' : ''].filter(Boolean).join(' · ');
    let row = taskList.children[i];
    if (!row) {
      row = document.createElement('button');
      row.type = 'button';
      row.className = 'dep';
      taskList.append(row);
    } else if (row.dataset.task === t.id && row.dataset.id === target && row.getAttribute('aria-label') === description) return;
    row.dataset.task = t.id;
    row.dataset.id = target;
    row.setAttribute('aria-label',description);
    row.setAttribute('title',description);
    row.innerHTML = `<span class="badge" style="${tone(t.status)}">${ico(t.status,14)}</span><span class="mono">${esc(identity)}</span>
      <span class="inspect-name">${esc(t.name)}</span>${run ? '<small class="count">'+ico('code',13)+run.tools+'</small>' :
        '<small>'+labels[t.status]+'</small>'}`;
  });
  queuePosition();
  if (previous) {
    taskList.scrollTop = tailHeight && count === f.total ? taskList.scrollHeight : savedTop;
    if (fromDetail && originRow?.isConnected) originRow.focus({preventScroll:true});
    originRow = null;
  } else if (pinned) taskList.scrollTop = taskList.scrollHeight;
  if (previous || pinned) queuePosition();
}

taskList.addEventListener('scroll',queuePosition,{passive:true});
const queueResize = new ResizeObserver(queuePosition);
queueResize.observe(taskList);

function timeline(f, visible) {
  const events = snap.events, newest = visible.at(-1);
  const task = f.tasks.find(t => t.id === newest?.task);
  const caption = newest ? [newest.agent, words[newest.kind || newest.type]].filter(Boolean).join(' · ') : '已创建看板';
  put('news', `<span class="eyebrow">${ico('history',14)}${following?'最新事件':'当前事件'}</span>
    ${task ? '<button type="button" data-id="'+task.id+'">'+esc(task.name)+'</button>' : ''}
    <span class="event-label">${esc(caption)}</span>`);
  const important = events.filter(e => e.type !== 'activity' && e.type !== 'plan');
  const jumps = [important[0],events.find(e=>e.type==='return'),events.find(e=>e.type==='accept')];
  put('jump', jumps.map((e,i) => !e ? '' : `<button type="button" data-seq="${e.seq}" aria-pressed="${!following && newest?.seq===e.seq}">${['首次派工','首次交回','首次验收'][i]}</button>`).join('') +
    (offline || replay() ? '<button type="button" data-act="end">最终结果</button>' : '<button type="button" data-act="live" aria-pressed="'+following+'">'+(following?(snap.source==='manual'?'跟随更新':'实时跟随'):'回到实时')+'</button>'));
  const range = el('seek'), end = Math.max(1,snap.now);
  range.max = end;
  range.value = ms;
  range.style.setProperty('--done', Math.min(100,ms/end*100) + '%');
  range.setAttribute('aria-valuetext',dur(ms)+'，第 '+visible.length+' 个事件，共 '+events.length+' 个');
  put('current',dur(ms)); put('end',dur(snap.now));
  put('ticks',important.filter((e,i)=>i % Math.ceil(important.length/160)===0).map(e =>
    `<i class="${e.type==='accept'?'mark':''}" style="left:${100*e.ms/end}%"></i>`).join(''));
  action('prev').disabled = !visible.length;
  action('next').disabled = visible.length === events.length;
  action('play').disabled = !events.length;
  action('play').innerHTML = ico(timer === null ? 'play' : 'pause',16);
  action('play').setAttribute('aria-label',timer === null ? '按事件播放' : '暂停');
  put('speed','逐事件 '+speed+'×');
}

function selectedEvents() {
  return seq == null ? snap.events.filter(e=>e.ms<=ms) : snap.events.slice(0,seq);
}

function paint() {
  if (!snap || closed) return;
  const before = document.activeElement;
  const region = before?.closest('[id^="sz-"]')?.id;
  const key = before && root.contains(before) && ['id','view','act','seq'].find(k => before.dataset[k]);
  const shown = selectedEvents();
  const f = buildFrame(shown, ms);
  for (const node of [...f.nodes,...f.tasks]) {
    if (node.cancelled) node.status = 'cancel';
    for (const run of node.runs) if (run.cancelled) run.status = 'cancel';
  }
  if (!view) view = (offline || replay()) && f.tasks.some(t=>t.decision) ? 'decisions' :
    snap.mode==='swarm' && f.tasks.some(t=>t.deps.length) ? 'dag' : 'ring';
  if (pick && ![...f.nodes,...f.tasks].some(n=>n.id===pick)) pick = '';
  Object.assign(root.dataset,{view,ms,pick,seq:shown.length,source:snap.source,mode:snap.mode,phase:offline?'offline':snap.phase||'live'});
  head(f);
  const map = el('map'), w = map.clientWidth || 640;
  width = w;
  const reviewing = view==='decisions';
  map.classList.toggle('is-table',view==='turns' || reviewing);
  map.setAttribute('aria-label',views[view] || '关系画布');
  const hasMap = view==='dag' ? !!f.tasks.length : !!f.nodes.length;
  const pending = `<div class="blank">${ico('ring',35)}<h2>等待代理启动</h2>
    <small>${f.total?'已登记 '+f.total+' 项任务':'就绪后将自动显示进展'}</small>
    ${f.total?'<button class="all" data-view="dag" type="button">查看任务清单 '+ico('arrow',15)+'</button>':''}</div>`;
  const offset = map.scrollTop;
  put('map', reviewing ? decisionView(f,pick,reviewFilter) : !hasMap ? pending : view==='dag' ? dag(f,w) :
    view==='ring' ? ring(f,w) : drawTurns(f,ms,snap.now,pick,w));
  if (reviewing && map.scrollTop !== offset) map.scrollTop = offset;
  const population = view==='dag' || reviewing ? f.tasks : f.nodes;
  const recorded = f.tasks.filter(t=>decisionLabel(t.decision)).length;
  put('legend', reviewing ? `<span class="review-caption">${f.done} 项验收通过 · ${recorded} 项记录取舍 · 验收与采纳分别统计</span>` :
    ['run','rev','ok','wait','ready','fail','cancel','idle'].map(key=>{
    const total = population.filter(n=>n.status===key).length;
    return total ? `<span class="status" style="${tone(key)}">${ico(key,14)} ${labels[key]} <b>${total}</b></span>` : '';
  }).join(''));
  renderInfo(f);
  timeline(f,shown);
  if (key && !before.isConnected && document.activeElement === document.body) {
    const search = document.getElementById(region) || root;
    const next = [...search.querySelectorAll('[data-'+key+']')].find(node=>node.dataset[key]===before.dataset[key]);
    (next || root.querySelector('nav [aria-pressed=true]'))?.focus({preventScroll:true});
  }
  if (following && lastSeen !== snap.seq) {
    el('announce').textContent = f.active+' 名代理执行中，'+f.returned+' 项待验收，'+f.done+' 项已验收';
    lastSeen = snap.seq;
  }
}

function setTheme(value) {
  theme = value;
  document.documentElement.dataset.theme = root.dataset.theme = theme;
}

function stop() {
  if (timer != null) clearTimeout(timer);
  timer = null;
}
function jump(index) {
  stop();
  following = false;
  seq = Math.min(snap.seq,Math.max(0,index));
  ms = seq ? snap.events[seq-1].ms : 0;
  paint();
}
function advance() {
  if (!snap || closed) return;
  const next = selectedEvents().length + 1;
  if (next > snap.seq) {
    stop(); paint();
    return;
  }
  following = false;
  seq = next;
  ms = snap.events[seq-1].ms;
  timer = setTimeout(advance,(snap.events[seq-1].type === 'activity' ? 300 : 850)/speed);
  paint();
}

root.addEventListener('click', e => {
  const button = e.target.closest('button');
  if (!button || !snap || closed) return;
  const data = button.dataset;
  if (data.id) {
    pick = pick === data.id ? '' : data.id;
    if (button.dataset.task) originRow = button;
  } else if (data.view) {
    view = data.view;
    if (view==='decisions') {
      if (pick) pick = buildFrame(selectedEvents(),ms).nodes.find(n=>n.id===pick)?.task || pick;
      reviewFilter = 'all';
    }
    el('map').scrollTop = 0;
  } else if (data.act==='show-all' || data.act?.startsWith('review-')) {
    const filter = data.act==='show-all' ? 'all' : data.act.slice(7);
    if (reviewFilters.has(filter)) {
      reviewFilter = filter;
      pick = '';
      el('map').scrollTop = 0;
    }
  } else if (data.seq) {
    return jump(+data.seq);
  } else switch(data.act) {
    case 'tail':
      taskList.scrollTop = atTail() ? 0 : taskList.scrollHeight;
      queuePosition();
      return;
    case 'clear': pick = ''; break;
    case 'results': resultsOpen = !resultsOpen; break;
    case 'live': stop(); following = true; seq = null; ms = snap.now; break;
    case 'end':
      stop(); following = false; seq = null; ms = snap.now;
      if (replay() || offline) {pick = ''; resultsOpen = true; reviewFilter = 'all';}
      break;
    case 'prev': return jump(selectedEvents().length-1);
    case 'next': return jump(selectedEvents().length+1);
    case 'play':
      if (timer != null) stop();
      else {
        if (selectedEvents().length >= snap.seq) jump(0);
        advance();
        return;
      }
      break;
    case 'speed': speed = speed === 4 ? 1 : speed*2; break;
    case 'theme': {
      const dark = matchMedia('(prefers-color-scheme:dark)').matches;
      const order = dark ? ['auto','light','dark'] : ['auto','dark','light'];
      setTheme(order[(order.indexOf(theme)+1)%3]);
      break;
    }
  }
  paint();
});
root.addEventListener('keydown',e=>{
  if (e.key==='Escape') {pick='';stop();paint();}
});
el('seek').addEventListener('input',e=>{
  stop(); following = false; seq = null; ms = +e.target.value; paint();
});
const resize = new ResizeObserver(()=>{
  if (!closed && el('map')?.clientWidth !== width) paint();
});
resize.observe(el('map'));
reduced.addEventListener('change',paint);

function detach(expired=false) {
  stop();
  clearTimeout(tick);
  clearTimeout(heartbeat);
  closed = true;
  snap = null;
  originRow = null;
  resize.disconnect();
  queueResize.disconnect();
  taskList.replaceChildren();
  root.removeAttribute('data-pick');
  root.dataset.phase = expired ? 'expired' : 'closed';
  root.innerHTML = `<div class="blank">${ico(expired?'history':'watch',33)}
    <h2>${expired?'回放已到期':'本机看板已断开'}</h2>
    <small>${expired?'临时回放已回收，原链接已失效。':'若仍在任务或回放期间，请刷新重试。'}</small></div>`;
}

// The server owns expiry. The browser's clock only updates this small label,
// never the frozen elapsed time, playback position or scrolling task list.
function retentionClock() {
  if (!replay() || closed) return;
  clearTimeout(tick);
  const left = snap.expiresAt - Date.now();
  if (left <= 0) return detach(true);
  const secs = Math.ceil(left/1000);
  const tail = dur((secs % 3600)*1000);
  el('countdown').textContent = (secs>=3600 ? Math.floor(secs/3600)+':' : '') + tail;
  tick = setTimeout(retentionClock,Math.min(left,1000));
}
document.addEventListener('visibilitychange',retentionClock);
window.addEventListener('pageshow',retentionClock);

async function checkReplay() {
  if (closed || !replay()) return;
  try {
    const response = await fetch('alive',{cache:'no-store',mode:'same-origin',credentials:'omit',
      redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(3000)});
    if (closed) return;
    if (response.status !== 204) return detach(response.status === 410);
    retry = 0;
  } catch {
    if (closed) return;
    if (++retry >= 2) return detach();
  }
  heartbeat = setTimeout(checkReplay, 10000);
}

function startReplay(firstLoad) {
  if (following) { ms = snap.now; seq = null; }
  following = false;
  if (firstLoad) resultsOpen = snap.events.some(e=>e.summary);
  el('retention').hidden = false;
  const date = new Date(snap.expiresAt);
  const time = date.toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',
    minute:'2-digit',second:'2-digit',hour12:false});
  put('until',ico('clock',14)+'原链接可回看至 <time>'+esc(time)+'</time>');
  retentionClock();
  if (!closed) heartbeat = setTimeout(checkReplay, 10000);
}
async function poll() {
  if (closed) return;
  const controller = new AbortController();
  const timeout = setTimeout(()=>controller.abort(),3200);
  let next;
  try {
    const response = await fetch('state',{signal:controller.signal,cache:'no-store',
      mode:'same-origin',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
    if (response.status===410) return detach(true);
    if (!response.ok) throw Error();
    next = await response.json();
    if (next.seq !== next.events.length) throw Error();
    if (next.phase==='replay' && !Number.isFinite(next.expiresAt)) throw Error();
    retry = 0;
  } catch {
    if (++retry >= 4) { detach(); return; }
  } finally {
    clearTimeout(timeout);
  }
  if (next) {
    const firstLoad = !snap;
    snap = next;
    if (replay()) startReplay(firstLoad);
    else if (following) {ms=snap.now;seq=null;}
  }
  paint();
  if (!closed && !replay()) setTimeout(poll,document.hidden ? 1800 : retry ? 850 : 600);
}

setTheme('auto');
action('prev').innerHTML = ico('prev');
action('next').innerHTML = ico('next');
if (offline) {
  ms = embedded.initialMs ?? embedded.now;
  view = embedded.initialView || '';
  pick = embedded.initialPick || '';
  paint();
} else {
  put('map','<div class="blank">正在连接本机看板…</div>');
  poll();
}
