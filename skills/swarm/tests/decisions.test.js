// The decision view uses the same event cursor as the three original views.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const vm = require('node:vm');
const {execFileSync} = require('node:child_process');

const assets = path.resolve(__dirname,'../assets');
const source = name => fs.readFileSync(path.join(assets,name+'.js'),'utf8');
const live = source('live');
const {buildFrame,decisionView} = vm.runInNewContext([
  source('icons'),source('frame'),source('decisions'),
  live.slice(live.indexOf('const esc'),live.indexOf('const put')),
  live.slice(live.indexOf('const labels'),live.indexOf('const dur')),
  '({buildFrame,decisionView})'
].join('\n'));

const plan = {type:'plan',task:'T01',ms:0,name:'核对旧版',purpose:'explore',direction:'<疑点> & "限制"'};
const result = {type:'accept',task:'T01',ms:20,contribution:'alternative',
  decision:'rejected',summary:'交回 <img onerror=bad()>',reason:'超过恢复时间'};
const events = [plan, {type:'start',task:'T01',agent:'A01',ms:10},
  {type:'return',task:'T01',agent:'A01',ms:20}, result];

test('first answer does not reveal the decision, including same-time seeks',()=>{
  const draft = decisionView(buildFrame(events.slice(0,3),20),'','all');
  assert.match(draft,/&lt;疑点&gt; &amp; &quot;限制&quot;/);
  assert.match(draft,/等待主代理验收/);
  assert.doesNotMatch(draft,/超过恢复时间|未采纳|备选方案/);
  const full = decisionView(buildFrame(events,20),'T01','rejected');
  assert.match(full,/已验收/);
  assert.match(full,/备选方案/);
  assert.match(full,/未采纳/);
  assert.match(full,/超过恢复时间/);
  assert.doesNotMatch(full,/<img|未通过验收/);
  assert.match(full,/data-id="T01"\s+aria-pressed="true"/);
});
test('filtering and older records do not infer decisions',()=>{
  const legacy = events.map(e=>({...e,task:'T02',agent:e.agent?'A02':undefined,
    purpose:undefined,direction:undefined,decision:undefined,reason:undefined,contribution:undefined}));
  const f = buildFrame([...events,...legacy],20);
  assert.equal((decisionView(f,'','all').match(/class="review-row"/g)||[]).length,2);
  assert.match(decisionView(f,'','all'),/未记录取舍/);
  assert.doesNotMatch(decisionView(f,'','explore'),/data-id="T02"/);
  assert.match(decisionView(f,'','verify'),/此时没有匹配项/);
  const bad = {...result,decision:'__proto__',contribution:'constructor'};
  const view = decisionView(buildFrame([...events.slice(0,3),bad],20),'','all');
  assert.doesNotMatch(view,/data-choice|__proto__|constructor/);
});

const chrome = process.env.SWARM_TEST_CHROME;
test('decision filters, focus, keyboard, resizing and timeline isolation', {
  skip: !chrome && 'SWARM_TEST_CHROME is unset'
},async ()=>{
  const {chromium} = require('playwright');
  const html = execFileSync('python3',['-B','-c','from render import render; print(render("test"))'],
    {cwd:path.join(assets,'../scripts'),encoding:'utf8'});
  const all = [];
  const append = (from,to)=>{
    for(let n=from;n<=to;n++){
      const id=String(n).padStart(2,'0');
      for (const event of events) {
        const row={...event,task:'T'+id,seq:all.length+1,ms:all.length*100};
        if(event.agent) row.agent='A'+id;
        if(row.type==='plan') row.purpose=n%2?'explore':'verify';
        if(row.type==='accept') row.decision=['merged','rejected','reserved','adopted'][n%4];
        all.push(row);
      }
    }
  };
  append(1,21);
  const parent=fs.realpathSync(os.tmpdir());
  const profile=fs.mkdtempSync(path.join(parent,'swarm-review-'));
  const args=['--use-mock-keychain','--disable-background-networking','--no-first-run'];
  let context;
  try {
    assert.equal(fs.realpathSync(profile),profile);
    assert.equal(path.dirname(profile),parent);
    assert.deepEqual(fs.readdirSync(profile),[]);
    assert(args.includes('--use-mock-keychain') && !args.some(arg=>arg.startsWith('--user-data-dir')));
    context=await chromium.launchPersistentContext(profile,{
      executablePath:chrome,args,headless:true,viewport:{width:1280,height:900},serviceWorkers:'block'
    });
    const url='http://127.0.0.1/decision-test/';
    const errors=[];
    context.on('weberror',e=>errors.push(e.error().message));
    context.setDefaultTimeout(6000);
    await context.route('**/*',route=>{
      const u=route.request().url();
      if(u===url) return route.fulfill({body:html,contentType:'text/html'});
      if(u!==url+'state') return route.abort();
      return route.fulfill({json:{title:'方案评估',mode:'zerg',source:'codex',seq:all.length,
        now:all.at(-1).ms,events:all}});
    });
    const page=context.pages()[0];
    const sync=()=>page.locator('#sz[data-seq="'+all.length+'"]').waitFor();
    await page.goto(url);
    await sync();
    await page.locator('[data-view=decisions][type=button]').click();
    const map=page.locator('#sz-map'),rows=page.locator('.review-row');
    assert.equal(await rows.count(),21);
    await page.locator('[data-act=review-rejected]').click();
    assert.equal(await rows.count(),6);
    await rows.first().click();
    assert.match(await page.locator('#sz-details').innerText(),/未采纳/);
    assert.equal(await page.locator('img').count(),0);
    await page.locator('[data-seq="3"][type=button]').click();
    assert(!((await page.locator('#sz').textContent()).includes('超过恢复时间')));
    await page.locator('[data-act=show-all]').click();
    await page.locator('[data-act=live]').first().click();
    await sync();
    const height = await page.locator('#sz').evaluate(n=>n.offsetHeight);
    await map.evaluate(n=>n.scrollTop=340);
    await rows.nth(4).evaluate(n=>n.focus({preventScroll:true}));
    append(22,60);
    await sync();
    assert.equal(await map.evaluate(n=>n.scrollTop),340);
    assert.equal(await page.evaluate(()=>document.activeElement.dataset.id),'T05');
    assert.equal(await page.locator('#sz').evaluate(n=>n.offsetHeight),height);
    await page.keyboard.press('Enter');
    assert.match(await page.locator('#sz-details').innerText(),/任务 T05/);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#sz-detail').isVisible(),false);
    for(const width of [1040,920,801,710,585,430,390,320]){
      await page.setViewportSize({width,height:900});
      await page.waitForFunction(()=>document.querySelector('#sz-map').clientWidth>0);
      assert(await page.evaluate(()=>{
        const fits=n=>n.scrollWidth<=n.clientWidth+1;
        return ['#sz-map','.top','#sz-views','.review-row','.review-controls'].every(s=>fits(document.querySelector(s)))
          && document.documentElement.scrollWidth<=innerWidth;
      }),'unexpected horizontal overflow at '+width);
    }
    assert.deepEqual(errors,[]);
  } finally {
    if(context) await context.close();
    fs.rmSync(profile,{recursive:true,force:true});
  }
});
test('inspector keeps original model and labels a failed attempt after retry',()=>{
  const history = buildFrame([...events,
    {...plan,task:'T02',ms:21}, {task:'T02',agent:'A01',type:'start',model:'codex-new',effort:'low',ms:22},
    {task:'T02',agent:'A01',type:'fail',summary:'超时',ms:23},
    {task:'T02',type:'ready',ms:24}],25);
  const render = (f,pick)=>vm.runInNewContext([
    source('icons'),source('decisions'),source('inspector'),
    live.slice(live.indexOf('const esc'),live.indexOf('const put')),
    live.slice(live.indexOf('const labels'),live.indexOf('const reduced')),
    'details(frame)'
  ].join('\n'),{frame:f,pick,ms:25});
  assert.doesNotMatch(render(history,'T01'),/codex-new/);
  assert.match(render(history,'T02'),/第 1 次 · 异常 · 超时/);
  const configured = buildFrame([{...plan},{...events[1],model:'gpt-first',effort:'medium'},...events.slice(2),
    {...plan,task:'T02',ms:21},{task:'T02',agent:'A01',type:'start',model:'codex-new',effort:'low',ms:22}],22);
  assert.match(render(configured,'T01'),/gpt-first · medium/);
  assert.match(render(configured,'A01'),/codex-new · low/);
});
