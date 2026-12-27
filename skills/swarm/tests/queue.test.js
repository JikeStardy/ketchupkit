// Optional browser regression. Set SWARM_TEST_CHROME to a Chrome executable
// and make Playwright available to Node. The browser uses only mocked responses.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {execFileSync} = require('node:child_process');

const chrome = process.env.SWARM_TEST_CHROME;
test('live queue keeps its viewport, reading position and keyboard focus', {
  skip: !chrome && 'SWARM_TEST_CHROME is unset'
}, async () => {
  const {chromium} = require('playwright');
  const html = execFileSync('python3', ['-B','-c','from render import render; print(render("local"))'],
    {cwd:path.resolve(__dirname,'../scripts'),encoding:'utf8'});
  const events = [];
  function emit(type,task,extra={}) {
    const seq = events.length + 1;
    events.push({type,task,seq,ms:seq*10,...extra});
  }
  function add(from,to) {
    for (let i=from;i<=to;i++) emit('plan','T'+String(i).padStart(2,'0'),{name:'任务 '+i});
  }
  add(1,16);
  emit('start','T01',{agent:'A01'});
  emit('start','T16',{agent:'A02'});
  const root = fs.realpathSync(os.tmpdir());
  const profile = fs.mkdtempSync(path.join(root,'swarm-test-'));
  const args = ['--use-mock-keychain','--disable-background-networking','--no-first-run'];
  let context;
  try {
    assert.equal(path.dirname(fs.realpathSync(profile)),root);
    assert.deepEqual(fs.readdirSync(profile),[]);
    assert(args.includes('--use-mock-keychain') && !args.some(arg=>arg.startsWith('--user-data-dir')));
    context = await chromium.launchPersistentContext(profile,{
      executablePath:chrome,args,headless:true,viewport:{width:1024,height:960},serviceWorkers:'block'
    });
    const url = 'http://127.0.0.1/queue-test/';
    await context.route('**/*',route=>{
      const target = route.request().url();
      if (target===url) return route.fulfill({body:html,contentType:'text/html'});
      if (target!==url+'state') return route.abort();
      return route.fulfill({json:{mode:'zerg',source:'manual',seq:events.length,now:events.at(-1).ms,events}});
    });
    const page = context.pages()[0];
    const errors = [];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(7500);
    const sync = () => page.locator('#sz[data-seq="'+events.length+'"]').waitFor();
    const list = page.locator('#sz-tasks'), tail = page.locator('#sz-tail');
    const atEnd = () => list.evaluate(n=>Math.abs(n.scrollHeight-n.scrollTop-n.clientHeight)<=1);
    const height = () => page.locator('#sz').evaluate(n=>n.offsetHeight);
    await page.goto(url);
    await sync();
    const initial = await height();
    await list.evaluate(n=>n.scrollTop=85);
    add(17,24);
    await sync();
    assert.equal(await height(),initial);
    assert.equal(await list.evaluate(n=>n.scrollTop),85);
    assert.match(await tail.innerText(),/新增 8 项/);
    await page.locator('[data-task="T06"]').click();
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(()=>document.activeElement.dataset.task),'T06');
    assert.equal(await list.evaluate(n=>n.scrollTop),85);
    await tail.click();
    assert(await atEnd());
    emit('return','T01',{agent:'A01'});
    add(25,2000);
    await sync();
    assert.equal(await height(),initial);
    assert(await atEnd());
    await page.locator('#sz-peak').click();
    assert.equal(await page.locator('#sz').getAttribute('data-seq'),'18');
    assert.equal(await list.locator('button').count(),16);
    await page.locator('[data-task="T16"]').click();
    await page.locator('#sz-seek').focus();
    await page.keyboard.press('ArrowLeft');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'sz-seek');
    assert.deepEqual(errors,[]);
  } finally {
    if (context) await context.close();
    fs.rmSync(profile,{recursive:true,force:true});
  }
});
