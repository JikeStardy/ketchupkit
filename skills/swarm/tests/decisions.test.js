const test = require('node:test');
const assert = require('node:assert/strict');
const {browserTest,render} = require('./browser.cjs');
const {buildFlow,graph,inspector} = require('./ui.cjs');

const events = [
  {type:'plan',task:'T01',name:'核对旧版',purpose:'explore',direction:'<疑点> & "限制"'},
  {type:'start',task:'T01',agent:'A01'},
  {type:'return',task:'T01',agent:'A01',summary:'交回材料'},
  {type:'accept',task:'T01',contribution:'alternative',decision:'rejected',
    summary:'交回 <img onerror=bad()>',reason:'超过恢复时间'}
].map((event,i)=>({...event,seq:i+1,ms:[0,10,20,20][i]}));
const state = {mode:'zerg',focus:'T01',agent:'',pin:true,filter:'',view:'map'};

test('seeking between a return and acceptance at the same millisecond hides the later decision',()=>{
  const draft = buildFlow(events.slice(0,3),20);
  const pane = inspector(draft,state);
  assert.match(pane,/&lt;疑点&gt; &amp; &quot;限制&quot;/);
  assert.match(pane,/交回结果 · 待验收/);
  assert.doesNotMatch(pane+graph(draft,state),/超过恢复时间|未采纳|替代方案|data-step="4"/);
  const full = inspector(buildFlow(events,20),state);
  assert.match(full,/已验收/);
  assert.match(full,/替代方案 · 未采纳/);
  assert.match(full,/超过恢复时间/);
  assert.match(full,/&lt;img onerror=bad\(\)&gt;/);
  assert.doesNotMatch(full,/<img|历史退回原因/);
});

test('missing and malformed decisions cannot become votes or matches',()=>{
  const legacy = {type:'plan',seq:5,ms:20,task:'T02',name:'旧记录'};
  const frame = buildFlow([...events,legacy,{type:'accept',seq:6,ms:20,task:'T02'}],20);
  const nodes = filter => Array.from(graph(frame,{...state,filter}).matchAll(/data-node="([^"]+)"/g),m=>m[1]);
  assert.deepEqual(nodes('').sort(),['T01','T02']);
  assert.deepEqual(nodes('purpose:explore'),['T01']);
  assert.deepEqual(nodes('decision:rejected'),['T01']);
  assert.deepEqual(nodes('purpose:verify'),[]);
  const invalid = {...events.at(-1),decision:'__proto__',contribution:'constructor'};
  const malformed = buildFlow([...events.slice(0,3),invalid],20);
  assert.doesNotMatch(inspector(malformed,state)+graph(malformed,state),/__proto__|constructor|\[object Object\]/);
});

browserTest('flow filters, keyboard selection, narrow widths and timeline isolation',async ({page})=>{
  const all = [];
  for (let n=1;n<=21;n++) {
    const id=String(n).padStart(2,'0');
    for (const event of events) {
      const row={...event,task:'T'+id,seq:all.length+1,ms:all.length*100};
      if (event.agent) row.agent='A'+id;
      if (row.type==='plan') row.purpose=n%2?'explore':'verify';
      if (row.type==='accept') row.decision=['merged','rejected','reserved','adopted'][n%4];
      all.push(row);
    }
  }
  await page.setViewportSize({width:1280,height:900});
  await page.setContent(render({title:'方案评估',mode:'zerg',source:'codex',seq:all.length,
    now:all.at(-1).ms,events:all}));
  const root=page.locator('#sz');
  const filter=page.locator('#sz-filter');
  const nodes=page.locator('#sz-map [data-node]');
  await filter.waitFor();
  assert.equal(await nodes.count(),21);
  await filter.selectOption('purpose:verify');
  assert.equal(await nodes.count(),10);
  await filter.selectOption('decision:rejected');
  assert.equal(await nodes.count(),6);
  const first=page.locator('#sz-map [data-node="T01"]');
  await first.press('Enter');
  assert.equal(await root.getAttribute('data-pick'),'T01');
  assert.match(await page.locator('#sz-details').innerText(),/未采纳/);
  assert.equal(await root.locator('img').count(),0);
  await page.keyboard.press('Escape');
  assert.equal(await root.getAttribute('data-pick'),'');
  for (const width of [1040,801,585,390,320]) {
    await page.setViewportSize({width,height:900});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),
      'page overflow at '+width);
  }
  await page.setViewportSize({width:1280,height:900});
  await page.locator('button[data-view="time"]').click();
  assert(await filter.isHidden());
  assert.equal(await page.locator('#sz-map [data-node]').count(),21);
});
