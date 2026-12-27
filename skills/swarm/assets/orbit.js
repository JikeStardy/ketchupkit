function ring(f,w){
  const N=f.nodes.length;
  if(!N)return '<div class="stack">等待代理启动</div>';
  const attributes=n=>{
    const description=esc([n.id,n.task,n.name,labels[n.status]].filter(Boolean).join(' · '));
    return `data-id="${esc(n.id)}" data-status="${n.status}" aria-pressed="${n.id===pick}" aria-label="${description}" title="${description}"`;
  };
  const grid=()=>`<div class="stack orbit-list"><div class="section-title">${ico('ring')}代理分工 · ${N} 名中 ${f.active} 名执行中</div>
    <div class="group">${f.nodes.map(n=>`<button type="button" class="entry" ${attributes(n)} style="${tone(n.status)}">
      <span class="mono">${esc(n.id)}</span><b>${esc(n.name || n.task || n.id)}</b>${status(n.status)}</button>`).join('')}</div></div>`;
  if(w<356 || N>48)return grid();

  // Try labeled cards first, then circular markers. Reserve a gap for focus rings.
  const h=N>10?Math.max(510,Math.min(535,w*.7)):Math.min(473,Math.max(414,w*.665));
  const cx=w/2,cy=h/2;
  let dense=N>10, bw, bh, rx, ry;
  for(;;){
    bw=dense?(w<586?44:w<715?48:52):(w<430?82:w<570?98:112);
    bh=dense?bw:54;
    rx=Math.min(cx-bw/2-13,Math.max(255,cy*1.54));
    ry=cy-bh/2-16;
    const points=[];
    for(let i=0;i<N;i++){
      const angle=i*2*Math.PI/N-Math.PI/2;
      const x=Math.cos(angle)*rx,y=Math.sin(angle)*ry;
      if(points.some(p=>dense ? Math.hypot(p.x-x,p.y-y)<bw+7 :
          Math.abs(p.x-x)<bw+7 && Math.abs(p.y-y)<bh+7))break;
      points.push({x,y});
    }
    if(points.length===N)break;
    if(dense)return grid();
    dense=true;
  }
  const radius=Math.min(77,Math.max(52,rx*.33),ry*.41),arms=[],orbs=[],color=f.active?'var(--run)':'var(--muted)';
  f.nodes.forEach((n,j)=>{
    const a=j*2*Math.PI/N-Math.PI/2,x=cx+Math.cos(a)*rx,y=cy+Math.sin(a)*ry;
    const active=n.status==='run', hi=n.id===pick;
    const d=`M${cx} ${cy} Q${cx+.52*(x-cx)-Math.sin(a)*21} ${cy+.52*(y-cy)+Math.cos(a)*21} ${x} ${y}`;
    arms.push(`<path d="${d}" fill="none" stroke="var(--${n.status})" opacity="${hi ? .95 : active ? .62 : .38}" stroke-width="${hi?2.6:1.3}" ${active?'':'stroke-dasharray="4 5"'}/>`);
    if(active&&motion())arms.push(`<circle r="2.3" fill="var(--run)"><animateMotion path="${d}" dur="${3+j%4*.23}s" begin="-${j*.83}s" repeatCount="indefinite"/></circle>`);
    orbs.push(`<button type="button" class="orb ${dense?'dense':''}" ${attributes(n)} style="${tone(n.status)};left:${x-bw/2}px;top:${y-bh/2}px;width:${bw}px;height:${bh}px">${dense?`<span class="mono">${esc(n.id)}</span><span class="status">${ico(n.status,14)}</span>`:`<span class="cluster">${ico('agent',15)}<b>${esc(n.name || n.task || n.id)}</b></span><span class="status">${ico(n.status,12)}${labels[n.status]}</span>`}</button>`);
  });
  const inner=radius*2-12;
  const ticks=Array.from({length:60},(_,j)=>`<path d="M${cx} ${cy-radius-6}v-${j%5===0?6:2.5}" transform="rotate(${j*6} ${cx} ${cy})" stroke="var(--muted)" opacity="${j%5===0?.7:.3}"/>`).join('');
  const hub=`<circle cx="${cx}" cy="${cy}" r="${radius}" fill="var(--bg)" stroke="var(--line)" stroke-width="5"/>`;
  return `<div class="orbit-field" style="height:${h}px"><svg class="wire" width="100%" height="100%" aria-hidden="true"><ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" stroke="var(--line)" stroke-width="1.25" stroke-dasharray="2 5" fill="none"/>${arms.join('')}${ticks}${hub}</svg><div class="orbit-core" style="width:${inner}px;height:${inner}px;--tone:${color}"><small>执行中</small><strong>${f.active}</strong><small>共 ${N} 名代理</small></div>${orbs.join('')}</div>`;
}
