const modeNames={swarm:'Swarm',zerg:'Zerg'};
const STATE={ok:'已验收',run:'执行中',rev:'待验收',ready:'待派工',wait:'等前置',fail:'已退回',cancel:'已中断',idle:'已结束'};
const VOTE={adopted:'已采纳',merged:'已合并',reserved:'保留备选',rejected:'未采纳'};
const TYPE={evidence:'证据',alternative:'替代方案',counterexample:'反例',verification:'复核',delivery:'交付',gap:'缺口',duplicate:'重复'};
const ACTION={plan:'登记',start:'开始执行',activity:'更新进展',stage:'阶段切换',tool:'调用工具',message:'更新进展',check:'完成检查',return:'交回',accept:'完成验收',fail:'验收退回',cancel:'执行中断',ready:'重新就绪',block:'暂缓',summary:'补充摘要'};
const idnum=x=>Number(String(x).slice(1))||0;
const clock=m=>[Math.floor(m/60000),Math.floor(m/1000)%60].map(n=>String(n).padStart(2,'0')).join(':');
const duration=m=>m<1000?Math.round(m)+' 毫秒':m<60000?(m/1000).toFixed(1).replace(/\.0$/,'')+' 秒':Math.floor(m/60000)+' 分 '+Math.floor(m/1000%60)+' 秒';
const kind=t=>t.cancelled?'cancel':t.status;
const status=t=>t.status==='ready'&&t.runs?.length?'待重派':t.blocked?'受阻':STATE[kind(t)];
const hours=e=>ACTION[e?.type==='activity'?e.kind:e?.type] || '更新进展';
const count=(a,test)=>a.reduce((n,x)=>n+Number(test(x)),0);
const esc=v=>String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const icoShapes={
 swarm:'<path fill="currentColor" stroke="none" d="M12 1 22 6.7 12 12.4 2 6.7zM1.5 9 10.8 14.5V23l-9.3-5.4zm21 0v8.6L13.2 23v-8.5z"/>',
 zerg:'<path fill="currentColor" stroke="none" d="m1 4 10 4 1.1 5.5L5 10zm22 0-4 6-7 3.5L13 8zM4 13l7 3 1 6zm16 0-8 9 1-6zM9.5 2 12 0l2.5 2L12 6Z"/>',
 down:'<path d="m6 9 6 6 6-6"/>',chev:'<path d="m9 6 6 6-6 6"/>',
 flow:'<rect x="2.5" y="9" width="6" height="6" rx="1.5"/><path d="M9 12h3m0-6v12m0-12h4m-4 12h4"/><rect x="16" y="3" width="6" height="6" rx="1.4"/><rect x="16" y="15" width="6" height="6" rx="1.4"/>',
 rows:'<path d="M3 3v18M7 6h7m-3 6h10M7 18h10" stroke-width="2.5"/>',
 moon:'<path d="M20.9 14A9 9 0 0 1 10 3.1a9 9 0 1 0 10.9 10.9Z"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4.2 4.2l1.4 1.4m12.8 12.8 1.4 1.4m0-15.6-1.4 1.4M5.6 18.4l-1.4 1.4"/>',
 auto:'<rect x="3" y="4" height="13" width="18" rx="2"/><path d="M8 21h8m-4-4v4"/>',
 flag:'<path d="M5 22V4c6-5 8 4 15-1v11c-7 5-9-4-15 1"/>',
 ok:'<circle cx="12" cy="12" r="9.2" fill="currentColor" stroke="none"/><path d="m7.8 12.3 2.9 2.9 5.9-6.3" stroke="var(--badge-ink)" stroke-width="2.4"/>',
 ready:'<circle cx="12" cy="12" r="8.6" stroke-dasharray="3 3" stroke-width="2"/>',
 rev:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.8 2.3"/>',
 wait:'<rect x="5" y="10" width="14" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
 run:'<circle cx="12" cy="12" r="8.7" opacity=".28" stroke-width="2.7"/><path stroke-width="2.7" d="M12 3.3a8.7 8.7 0 0 1 8.7 8.7"/><circle cx="12" cy="12" r="3.1" stroke="none" fill="currentColor"/>',
 cancel:'<circle cx="12" cy="12" r="9"/><path d="M6 18 18 6"/>',
 fail:'<circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 3h.01" stroke-width="2.3"/>',
 retry:'<path d="M3 5v6h6M3.5 11a8.7 8.7 0 1 1 1.8 7"/>',
 prev:'<path fill="currentColor" stroke="none" d="M19 5.3v13.4a.8.8 0 0 1-1.3.7L7.4 12.7a.8.8 0 0 1 0-1.4l10.3-6.7a.8.8 0 0 1 1.3.7Z"/><path d="M5 5v14" stroke-width="2.3"/>',
 next:'<path fill="currentColor" stroke="none" d="M5 5.3v13.4a.8.8 0 0 0 1.3.7l10.3-6.7a.8.8 0 0 0 0-1.4L6.3 4.6a.8.8 0 0 0-1.3.7Z"/><path d="M19 5v14" stroke-width="2.3"/>',
 play:'<path d="M6.2 4.6c0-1.3.9-1.9 2.1-1.2l12 7.5c1 .6 1 1.6 0 2.2l-12 7.5c-1.2.8-2.1.1-2.1-1.2z" fill="currentColor" stroke="none"/>',
 pause:'<path stroke-width="4.4" d="M8 5v14m8-14v14"/>',
 agent:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
 branch:'<circle cx="5" cy="5" r="2.7"/><circle cx="19" cy="7" r="2.7"/><circle cx="5" cy="19" r="2.7"/><path d="M5 8v8m14-6c0 4-2 5-7 5s-7 1-7 1"/>',
 undo:'<path d="M9 5 3 11l6 6M4 11h10a6 6 0 0 1 6 6v2"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 16v-5m0-3.3h.01"/>',
 pin:'<path d="m15 3 6 6-4 1-5 6-4-4 6-5 1-4Zm-5 11-7 7m4-10 6 6"/>',
 cross:'<path d="M6 6l12 12M6 18 18 6"/>',
 peak:'<path d="M2 14h5l4-10 4 16 3-8h4"/>',
 tree:'<path d="M3 6h13m-4-4 4 4-4 4M21 18H8m4-4-4 4 4 4"/>',
 help:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 5 2l-2 1.8v.7m0 3h.01"/>'
};
const icon=(k,d=16)=>`<svg aria-hidden="true" width="${d}" height="${d}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icoShapes[k]||''}</svg>`;
const tone=k=>'--tone:var(--'+k+')';
const statusDot=(k,size=16)=>`<span class="kr-glyph ${k}" style="${tone(k)}">${icon(k,size)}</span>`;
const tag=(k,text)=>`<span class="kr-tag" style="${tone(k)}">${esc(text)}</span>`;
const person=a=>a?`<span class="kr-avatar"><i class="kr-ident" style="--i:${(idnum(a)*59+156)%360}"></i>${esc(a)}</span>`:'';
const taskRef=(id,name)=>`<button type="button" class="kr-ref" data-target="${esc(id)}">${esc(id)} ${esc(name)}</button>`;
