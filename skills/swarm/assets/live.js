const root = document.getElementById('sz');
const el = id => document.getElementById('sz-'+id);
const action = name => root.querySelector('[data-act="'+name+'"]');
const offline = embedded !== null;
const st = {view:'map', agent:'', focus:'', pin:false, filter:''};
let snap = embedded, following = !offline, frame = null, closed = false;
let ms = 0, cursor = null, timer = null, tick = null, heartbeat = null, retry = 0;
const replay = () => !offline && snap?.phase === 'replay';
const frozen = () => offline || replay();
// An event cursor is a prefix length, not a timestamp or a public sequence ID.
// Even with identical timestamps, the last event and the seal are separate.
const atSeal = () => frozen() && cursor === null && ms >= snap.now;
const map = el('map');
let additions = 0, prior = {}, lastOrigin = '';

function fill(node, markup) {
  if (node._html === markup) return false;
  const focused = node.contains(document.activeElement) ? document.activeElement : null;
  node._html = markup;
  node.innerHTML = markup;
  if (focused) {
    const key = ['node','owner','target','act','step'].find(k=>focused.dataset[k]);
    if (key) {
      const selector = '[data-'+key+'="'+CSS.escape(focused.dataset[key])+'"]';
      const attempt = focused.dataset.try;
      const exact = attempt ? node.querySelector(selector+'[data-try="'+attempt+'"]') : null;
      (exact || node.querySelector(selector))?.focus({preventScroll:true});
    }
  }
  return true;
}
const put = (id, value) => fill(el(id),value);

function theme(value) {
  root.dataset.theme = value;
  const b = action('theme');
  fill(b,icon({auto:'auto',dark:'moon',light:'sun'}[value],18));
  b.title = '切换主题 · '+{auto:'跟随系统',dark:'深色',light:'浅色'}[value];
  b.setAttribute('aria-label',b.title);
}

function header(terminal) {
  put('mode',icon(st.mode,21)+modeNames[st.mode]);
  put('title',esc(snap.title || '子代理看板'));
  const manual = snap.source === 'manual';
  const label = offline ? '离线回放' : replay() ? '只读回放' : !following ? '回看中' :
    retry ? '重连中' : manual ? '主代理上报' : snap.degraded ? '部分延迟' : '实时';
  put('source',(following ? '<i></i>' : icon('rev',14))+label);
  el('source').classList.toggle('streaming',label === '实时');
  const alert = retry ? '暂时失去连接，正在重试' :
    snap.limited ? '活动记录已达上限，仅更新关键状态' :
    !snap.degraded ? '' :
    frozen() ? '回放仅含已记录事件，部分进展未能自动采集' :
    manual ? '无法自动读取本轮事件，进度随主代理上报更新' : '部分事件源暂时不可用，进展可能延迟';
  put('alert',alert);
  el('alert').hidden = !alert;
  const note = (name,value) => value ? `<span><b>${name}</b> ${esc(value)}</span>` : '';
  const outcome = terminal ? note('主代理结论',snap.conclusion)+note('重评条件',snap.revisit) : '';
  put('outcome',outcome);
  el('outcome').hidden = !outcome;
  for (const b of el('views').children) b.setAttribute('aria-pressed',b.dataset.view===st.view);
}

function filters(f) {
  const groups = {purpose:{execute:'执行',batch:'批量',explore:'探索',verify:'复核'},decision:VOTE};
  const names = {purpose:'用途',decision:'取舍'};
  let html = '';
  for (const [key,labels] of Object.entries(groups)) {
    const values = new Set(f.tasks.map(t=>t[key]));
    const options = Object.keys(labels).filter(v=>values.has(v)).map(v=>
      `<option value="${key}:${v}">${labels[v]}</option>`);
    if (options.length && values.size>1) html += `<optgroup label="${names[key]}">${options.join('')}</optgroup>`;
  }
  put('filter','<option value="">全部任务</option>'+html);
  el('filter').value = st.filter;
  st.filter = el('filter').value;
  el('options').hidden = !html || st.view === 'time';
}

function updateMore() {
  if (closed) return;
  if (map.scrollHeight-map.clientHeight-map.scrollTop <= 1) additions = 0;
  el('more').hidden = !additions;
  if (additions) put('more','新增 '+additions+' 项 ↓');
}

function reveal() {
  if (closed || !frame || !st.focus) return;
  const card = map.querySelector('[aria-pressed="true"][data-node],[aria-pressed="true"][data-target]');
  if (!card) return;
  const box = card.getBoundingClientRect(), port = map.getBoundingClientRect();
  if (box.top < port.top || box.bottom > port.bottom) {
    map.scrollTop += box.top-port.top-(map.clientHeight-box.height)/2;
  }
}

function display(f, force) {
  const time = st.view === 'time';
  const same = prior.view === st.view && prior.filter === st.filter;
  const continuous = same && following && prior.following;
  const top = map.scrollTop;
  const bottom = continuous && map.scrollHeight > map.clientHeight && map.scrollHeight-map.clientHeight-top <= 1;
  if (!continuous) additions = 0;
  if (continuous && !time && !st.filter && prior.total && f.total>prior.total) additions += f.total-prior.total;
  const key = [st.view,st.filter,st.focus,st.agent,st.pin,f.index].join('/');
  // The map is unchanged between events. Only the time bars have moving endpoints.
  if (time || key !== prior.key) {
    const changed = put('canvas',time ? timeline(f,st) : graph(f,st));
    if (changed && !time) wire(f,st);
    if (bottom) map.scrollTop = map.scrollHeight;
    else if (!same) map.scrollTop = 0;
    else if (changed) map.scrollTop = top;
  }
  if (force || !same || (!following && prior.focus !== st.focus)) reveal();
  if (prior.focus !== st.focus || prior.attempt !== st.attempt || st.agent !== prior.agent || !same) el('details').scrollTop = 0;
  put('details',inspector(f,st));
  updateMore();
  prior = {key,following,attempt:st.attempt,total:f.total,view:st.view,focus:st.focus,filter:st.filter,agent:st.agent};
}

function transport(f, terminal) {
  const end = Math.max(1,snap.now);
  const range = el('seek');
  range.max = end;
  range.value = ms;
  range.setAttribute('aria-valuetext',clock(ms)+'，事件 '+f.seq);
  root.style.setProperty('--pos',100*ms/end+'%');
  put('time',`<b>${clock(ms)}</b> / ${clock(snap.now)}`);
  const label = terminal ? (terminal==='end' ? '回放结束' : '本轮封存') : f.last ?
    [f.last.agent,f.last.task,hours(f.last),f.last.name].filter(Boolean).join(' · ') : '开始';
  put('event',`<span class="kr-action" title="${esc(label)}">${esc(label)}</span>`);
  const field = el('index');
  if (document.activeElement !== field) field.value = f.seq;
  field.max = snap.events.at(-1)?.seq || 0;
  // Navigation may point forward without exposing the names of later stages.
  const first = new Map([['start','首次派工'],['return','首次交回'],['accept','首次验收'],['fail','首次退回']]);
  const jumps = [];
  for (const e of snap.events) {
    const stage = e.type==='stage';
    if (!stage && (e.seq>f.seq || !first.has(e.type))) continue;
    const name = stage ? (e.seq<=f.seq ? e.name : '阶段') : first.get(e.type);
    jumps.push(`<option value="${e.seq}"${stage?' data-stage':''}>#${e.seq} ${esc(name)}</option>`);
    first.delete(e.type);
  }
  put('jumps','<option value="">关键时刻</option>'+jumps.join(''));
  el('jumps').parentElement.hidden = !jumps.length;
  const marks = f.es.filter(e=>e.type==='stage' || e.type==='accept' || e.type==='fail');
  put('notches',marks.filter((_,i)=>i % Math.ceil(marks.length/120)===0).map(e=>
    `<i style="left:${100*e.ms/end}%"></i>`).join(''));
  action('prev').disabled = !f.index && !atSeal();
  action('next').disabled = atSeal() || !frozen() && f.index===snap.events.length;
  action('end').hidden = !frozen();
  action('live').hidden = frozen() || following;
  const button = action('play');
  button.disabled = !snap.events.length;
  button.setAttribute('aria-label',timer === null ? '按事件播放' : '暂停');
  fill(button,icon(timer===null?'play':'pause',16));
}

function paint(force=false) {
  if (closed || !snap) return;
  const terminal = atSeal() ? snap.reason || 'end' : '';
  const events = cursor === null ? snap.events : snap.events.slice(0,cursor);
  const f = frame = buildFlow(events,ms);
  st.mode = snap.mode === 'zerg' ? 'zerg' : 'swarm';
  st.end = snap.now;
  st.manual = snap.source === 'manual';
  filters(f);
  const worker = st.agent && f.nodes.find(n=>n.id===st.agent);
  if (worker) {
    st.focus = worker.task;
    st.attempt = f.lookup.get(worker.task).runs.indexOf(worker.runs.at(-1));
  }
  else {
    st.agent = '';
    if (st.attempt != null && !f.lookup.get(st.focus)?.runs[st.attempt]) st.attempt = undefined;
  }
  if (!f.lookup.has(st.focus)) st.pin = false;
  const eligible = t=>st.view === 'time' || matches(t,st.filter);
  if (!st.pin || !eligible(f.lookup.get(st.focus))) {
    st.pin = false;
    st.agent = '';
    st.attempt = undefined;
    const first = priority(f);
    st.focus = first && eligible(first) ? first.id : f.tasks.find(eligible)?.id || '';
  }
  Object.assign(root.dataset,{mode:st.mode, phase:offline?'offline':replay()?'replay':'live',
    ms,seq:f.seq,terminal,view:st.view,pick:st.pin?st.focus:'',focus:st.focus});
  header(terminal);
  overview(f,st,terminal);
  display(f,force);
  transport(f,terminal);
}

function stop() {
  clearTimeout(timer);
  timer = null;
}

function step(index) {
  following = false;
  if (index > snap.events.length) {
    following = !frozen();
    ms = snap.now;
    cursor = null;
  } else {
    cursor = Math.max(0,index);
    ms = snap.events[cursor-1]?.ms || 0;
  }
}

function go(seq) {
  stop();
  const index = snap.events.findLastIndex(e=>e.seq<=seq);
  step(index+1);
  paint(true);
  el('index').value = frame.seq;
}

function play() {
  if (closed) return;
  if (atSeal() || !frozen() && cursor===snap.events.length) {
    stop();
    if (!frozen()) following = true;
  } else {
    timer = setTimeout(()=>{
      step(frame.index+1);
      play();
    },600/Number(el('speed').value));
  }
  paint();
}

function choose(id, agent='', attempt) {
  if (!frame.lookup.has(id)) return;
  if (st.view==='map' && !matches(frame.lookup.get(id),st.filter)) st.filter = '';
  Object.assign(st,{focus:id,agent,attempt,pin:true});
  paint(true);
  if (root.clientWidth <= 720) el('details').scrollIntoView({block:'nearest'});
}

function release() {
  st.agent = '';
  st.pin = false;
  paint();
  if (lastOrigin) map.querySelector('[data-node="'+CSS.escape(lastOrigin)+'"]')?.focus({preventScroll:true});
}

root.addEventListener('click',event=>{
  const b = event.target.closest('button');
  if (!b || closed) return;
  const d = b.dataset;
  if (d.act==='theme') return theme({auto:'dark',dark:'light',light:'auto'}[root.dataset.theme]);
  if (!frame) return;
  if (d.view) {
    st.view = d.view;
    if (st.pin && !matches(frame.lookup.get(st.focus),st.filter)) st.filter = '';
    paint(true);
    return;
  }
  if (d.node || d.target) {
    if (map.contains(b)) lastOrigin = d.node || d.target;
    const id = d.node || d.target;
    const owner = b.closest('.kr-lane')?.querySelector('[data-owner]')?.dataset.owner;
    const attempt = d.try !== undefined ? Number(d.try) :
      owner ? frame.lookup.get(id)?.runs.findLastIndex(r=>r.agent===owner) : undefined;
    return choose(id,'',attempt);
  }
  if (d.owner) {
    const worker = frame.nodes.find(n=>n.id===d.owner);
    if (worker) choose(worker.task,st.agent===d.owner ? '' : d.owner);
    return;
  }
  if (d.step) return go(Number(d.step));
  if (b===el('more')) { map.scrollTop = map.scrollHeight; updateMore(); return; }
  if (d.act==='pin') return st.pin ? release() : choose(st.focus);
  if (d.act==='peak') return go(frame.peakSeq);
  if (d.act==='play' && timer===null) {
    if (atSeal() || frame.index===snap.events.length) step(0);
    following = false;
    return play();
  }
  stop();
  if (d.act==='prev') step(atSeal() ? frame.index : frame.index-1);
  if (d.act==='next') step(frame.index+1);
  if (d.act==='end' || d.act==='live') step(snap.events.length+1);
  paint();
});
root.addEventListener('keydown',e=>{
  if (e.key==='Escape' && st.pin) release();
});
el('index').addEventListener('blur',e=>{
  if (frame) e.target.value = frame.seq;
});
el('index').addEventListener('keydown',e=>{
  if (frame && e.key==='Enter') { e.preventDefault(); go(Number(e.target.value)); }
});
el('jumps').addEventListener('change',e=>{
  if (e.target.value) go(Number(e.target.value));
  e.target.value = '';
});
el('filter').addEventListener('change',e=>{
  st.filter = e.target.value;
  st.agent = '';
  paint(true);
});
el('seek').addEventListener('input',e=>{
  if (!snap) return;
  stop();
  following = !frozen() && +e.target.value >= snap.now;
  ms = Math.min(snap.now,+e.target.value);
  cursor = ms>=snap.now ? null : snap.events.findIndex(ev=>ev.ms>ms);
  if (cursor===-1) cursor = snap.events.length;
  paint(true);
});
map.addEventListener('scroll',updateMore,{passive:true});
const resize = new ResizeObserver(()=>{
  if (closed || !frame) return;
  if (st.view==='map') wire(frame,st);
  reveal();
});
resize.observe(map);

function detach(expired=false) {
  stop();
  clearTimeout(tick);
  clearTimeout(heartbeat);
  closed = true;
  snap = null;
  frame = null;
  lastOrigin = '';
  st.focus = st.agent = '';
  prior = {};
  root.removeAttribute('data-focus');
  map.replaceChildren();
  resize.disconnect();
  root.removeAttribute('data-pick');
  root.dataset.phase = expired ? 'expired' : 'closed';
  root.innerHTML = `<div class="kr-empty">${icon('rev',33)}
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
  const tail = clock((secs % 3600)*1000);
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

function startReplay() {
  if (following) { ms = snap.now; cursor = null; }
  following = false;
  el('retention').hidden = false;
  const date = new Date(snap.expiresAt);
  const time = date.toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',
    minute:'2-digit',second:'2-digit',hour12:false});
  put('until',icon('rev',14)+'原链接可回看至 <time>'+esc(time)+'</time>');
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
    if (!Array.isArray(next.events) || !Number.isFinite(next.now) || next.seq !== next.events.length) throw Error();
    if (next.phase==='replay' && !Number.isFinite(next.expiresAt)) throw Error();
    retry = 0;
  } catch {
    next = null;
    if (++retry >= 4) { detach(); return; }
  } finally {
    clearTimeout(timeout);
  }
  if (next) {
    snap = next;
    if (replay()) startReplay();
    else if (following) {ms=snap.now;cursor=null;}
  }
  paint();
  if (!closed && !replay()) setTimeout(poll,document.hidden ? 1800 : retry ? 850 : 600);
}


theme('auto');
for (const e of root.querySelectorAll('[data-ico]')) e.innerHTML = icon(e.dataset.ico,15);
if (offline) {
  st.view = ['turns','time'].includes(snap.initialView) ? 'time' : 'map';
  st.focus = snap.initialPick || '';
  st.pin = !!st.focus;
  if (/^A\d+$/.test(st.focus)) st.agent = st.focus;
  ms = snap.initialMs ?? snap.now;
  if (Number.isInteger(snap.initialSeq) && snap.initialSeq>=0 && snap.initialSeq<=(snap.events.at(-1)?.seq || 0)) {
    go(snap.initialSeq);
  } else paint(true);
} else {
  put('canvas',empty('正在连接本机看板','等待读取第一条事件'));
  poll();
}
