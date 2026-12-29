function taskCard(t, st, linked, compact, single, list, showBatch=false) {
  const k = kind(t), picked = st.focus === t.id;
  const muted = (st.agent || st.pin && linked.size > 1) && !linked.has(t.id);
  const who = person(t.agent);
  const note = !t.waiting.length ? status(t) : t.status === 'wait' && !t.blocked
    ? '等 '+t.waiting.join('、') : status(t)+' · 前置未验收';
  const decision = Object.hasOwn(VOTE,t.decision) ? VOTE[t.decision] : '';
  const vote = decision ? `<span class="kr-vote" data-d="${esc(t.decision)}">${decision}</span>` : '';
  const origin = t.origin ? `<span class="kr-origin">${icon('flag',12)}源自 ${esc(t.origin)}</span>` : '';
  const tries = t.runs.length > 1 ? `<span class="retry">${icon('retry',12)}第 ${t.runs.length} 次</span>` : '';
  const state = `<span class="kr-status">${esc(note)}</span>`;
  const head = `${statusDot(k,compact ? 15 : 17)}<span class="kr-nodeid">${esc(t.id)}</span>`;
  const name = `<b>${esc(t.name)}</b>`;
  const deps = t.deps.length ? `<span class="kr-mobiledeps">前置 ${esc(t.deps.join(' · '))}</span>` : '';
  const batch = showBatch ? `<span class="kr-batch">第 ${t.batch+1} 批</span>` : '';
  const tip = [t.id,t.name,t.agent,note,decision,t.direction].filter(Boolean).join(' · ');
  const preview = st.mode === 'swarm' && t.direction ? t.direction : t.summary || t.direction;
  let body;
  if (single) {
    body = `<span class="kr-pair">${head}${name}${who}${origin}${state}${vote}</span>`;
    if (preview && preview !== t.name) body += `<span class="kr-preview">${esc(preview)}</span>`;
  } else if (compact) {
    body = `${head}${name}${batch}${origin}${list ? who : ''}${state}${vote}`;
  } else {
    body = `<span class="kr-nodehead">${head}${origin}${k==='run'?'<span class="kr-onair"></span>':''}</span>
      ${name}<span class="kr-meta">${who}${tries}${state}${vote}</span>`;
  }
  const classes = ['kr-node', compact && 'kr-small', single && 'kr-choice', muted && 'kr-dim'].filter(Boolean);
  return `<button type="button" class="${classes.join(' ')}" data-node="${esc(t.id)}" data-kind="${k}"
    aria-label="${esc(tip)}" title="${esc(tip)}" aria-pressed="${picked}" style="${tone(k)}">${body}${deps}</button>`;
}

function matches(t, filter) {
  if (!filter) return true;
  const [field, value] = filter.split(':');
  return t[field] === value;
}

function graph(f, st) {
  if (!f.total) return empty('尚未登记任务','登记后显示分工与执行进度');
  const linked = traceSet(f,st.focus,st.agent);
  const groups = f.groups.filter(Boolean);
  const list = st.filter || groups.length > 4 || f.total > 24 || groups.some(g=>g.length > 10);
  if (list) {
    const rows = f.tasks.filter(t=>matches(t,st.filter)).map(t=>taskCard(t,st,linked,true,false,true,f.batches>1));
    return `<div class="kr-list">${rows.join('')}</div>`;
  }
  const single = groups.length === 1 && groups[0].length <= 5;
  const packed = groups.some(g=>g.length > 5);
  const layered = groups.length !== f.batches || groups.some((g,i)=>g.some(t=>t.batch!==i));
  const content = groups.map((g,i)=>{
    const compact = g.length > 3 && !single;
    const done = count(g,t=>t.status==='ok');
    const label = layered ? '第 '+(i+1)+' 层' : !i ? '首批派工' : '第 '+(i+1)+' 批';
    const stage = g[0].stageName;
    const name = stage && g.every(t=>t.stageName===stage) ? stage : label;
    const color = ['fail','wait','run','rev','ready'].find(k=>g.some(t=>t.status===k)) || 'ok';
    const heading = `<div class="kr-head"><span class="kr-num" style="${tone(color)}">${String(i+1).padStart(2,'0')}</span>
      <b title="${esc(name)}">${esc(name)}</b><small>${done}/${g.length}</small></div>`;
    const cards = g.map(t=>taskCard(t,st,linked,compact,single,false)).join('');
    return `<section class="kr-col ${compact?'kr-dense':''}">${heading}<div class="kr-stack">${cards}</div></section>`;
  }).join('');
  return `<div class="kr-flow ${single?'kr-single':''} ${packed?'kr-packed':''}" data-cols="${groups.length}" style="--cols:${groups.length}">
    <svg class="kr-wires" aria-hidden="true"></svg>${content}</div>`;
}

function wire(f,st){
 const canvas=el('map').querySelector('.kr-flow');
 if(!canvas||!f||!f.links.length)return;
 const svg=canvas.querySelector('.kr-wires');
 const bounds=canvas.getBoundingClientRect();
 if(bounds.width===0)return;
 if(getComputedStyle(svg).display==='none'){fill(svg,'');return}
 const cards=new Map();
 for(const b of canvas.querySelectorAll('[data-node]')){
  const r=b.getBoundingClientRect();
  cards.set(b.dataset.node,{x:r.x-bounds.x,y:r.y-bounds.y,w:r.width,h:r.height});
 }
 const path=traceSet(f,st.focus,false);
 const complex=f.links.length>9,fade=st.pin&&path.size>1;
 const rows=[];
 for(const e of f.links){
  const a=cards.get(e.from),b=cards.get(e.to);if(!a||!b)continue;
  const focus=complex?(e.from===st.focus||e.to===st.focus):path.has(e.from)&&path.has(e.to);
  if(complex&&!focus&&!e.blocked)continue;
  const x1=a.x+a.w,y1=a.y+a.h/2,x2=b.x,y2=b.y+b.h/2;
  if(x2-x1<10)continue;
  const shift=Math.max(7,(x2-x1)*0.54);
  const d=`M${x1} ${y1}C${x1+shift} ${y1} ${x2-shift} ${y2} ${x2-5} ${y2}`;
  const across=x2-x1>a.w;
  // Long connections run along a free rail over the column headings.
  const yp=10+(idnum(e.from)%3)*3.2;
  const gap=Math.min(14,Math.max(5,parseFloat(getComputedStyle(canvas).columnGap)*.5));
  const route=across?`M${x1} ${y1} Q${x1+gap} ${y1} ${x1+gap} ${y1-11} V${yp+9} Q${x1+gap} ${yp} ${x1+gap+9} ${yp} H${x2-gap-9} Q${x2-gap} ${yp} ${x2-gap} ${yp+9} V${y2-9} Q${x2-gap} ${y2} ${x2-5} ${y2}`:d;
  const col=e.blocked?'var(--wait)':focus?'var(--ok)':'var(--wire)';
  const muted=!e.blocked&&(st.agent||fade&&!focus);
  rows.push(`<g data-edge="${esc(e.from)}-${esc(e.to)}" color="${col}" opacity="${muted?.29:1}"><path d="${route}" fill="none" stroke="currentColor" stroke-width="${e.blocked?2.1:focus?1.8:1.5}" ${e.blocked?'stroke-dasharray="4 3"':''}/><circle cx="${x1}" cy="${y1}" r="2.65" fill="currentColor"/><path d="M${x2-7} ${y2-3.7}l6.5 3.7-6.5 3.7Z" fill="currentColor"/></g>`);
 }
 fill(svg,rows.join(''));
}
function empty(head,note){return `<div class="kr-empty">${icon('flow',27)}<b>${esc(head)}</b><span>${esc(note)}</span></div>`}
