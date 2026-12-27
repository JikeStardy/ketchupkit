// Real ephemeral loopback replay, no user profile or Codex session.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {execFileSync} = require('node:child_process');
const chrome = process.env.SWARM_TEST_CHROME;

test('live to read-only, original URL on a new page, safe summaries, expiry', {
  skip: !chrome && 'SWARM_TEST_CHROME is unset'
}, async () => {
  const {chromium} = require('playwright');
  const dir = fs.realpathSync(os.tmpdir());
  const home = fs.mkdtempSync(path.join(dir,'swarm-replay-test-'));
  const profile = fs.mkdtempSync(path.join(home,'profile-'));
  const args = ['--use-mock-keychain','--disable-background-networking','--no-first-run'];
  const cli = (argv,input=null)=>JSON.parse(execFileSync('python3',[
    '-B',path.resolve(__dirname,'../scripts/dashboard.py'),...argv
  ],{encoding:'utf8',input:JSON.stringify(input),timeout:12000,
     env:{HOME:home,TMPDIR:home,CODEX_HOME:home,PATH:process.env.PATH}}));
  let context,run;
  try {
    assert.equal(fs.realpathSync(profile),profile);
    assert.equal(path.dirname(profile),home);
    assert.deepEqual(fs.readdirSync(profile),[]);
    assert(args.includes('--use-mock-keychain') && !args.some(arg=>arg.startsWith('--user-data-dir')));
    context = await chromium.launchPersistentContext(profile,{
      executablePath:chrome,args,headless:true,viewport:{width:1180,height:980},serviceWorkers:'block'
    });
    const start = cli(['start','--manual','--mode','zerg','--keep','6s','--plan','-'],[
      {id:'T01',name:'输入核查',agent:'first'},
      {id:'T02',name:'输出核查',agent:'second',deps:['T01']}
    ]);
    run = start.run;
    const errors=[];
    context.on('weberror',e=>errors.push(e.error().message));
    context.setDefaultTimeout(8500);
    const page=context.pages()[0];
    await page.goto(start.url);
    await page.locator('[data-phase=live]').waitFor();
    const first = '原样展示 <img src=x onerror="alert(1)"> & 通过';
    const second = '同一输入复核通过';
    cli(['emit',run],[
      {type:'start',agent:'first'}, {type:'return',task:'T01'},
      {type:'accept',task:'T01',summary:first},
      {type:'start',agent:'second'}, {type:'return',task:'T02'},
      {type:'accept',task:'T02',summary:second}
    ]);
    await page.locator('#sz[data-seq="8"]').waitFor();
    await page.locator('#sz-peak').click();
    assert.equal(await page.locator('#sz').getAttribute('data-seq'),'3');
    const done=cli(['seal',run]);
    assert.equal(done.url,start.url);
    await page.locator('[data-phase=replay]').waitFor();
    assert.equal(await page.locator('#sz').getAttribute('data-seq'),'3');
    assert.equal(await page.locator('#sz-toggle').isVisible(),false);
    await page.locator('[data-act=end]').click();
    assert.equal(await page.locator('.result').count(),2);
    await page.locator('#sz-peak').click();
    assert.equal(await page.locator('#sz-tasks').isVisible(),true);
    assert.equal(await page.locator('.result').count(),0);
    await page.locator('[data-act=end]').click();
    await page.locator('#sz-toggle').click();
    assert.equal(await page.locator('#sz-tasks').isVisible(),true);
    await page.locator('#sz-toggle').click();
    assert((await page.locator('#sz-results').innerText()).includes(first));
    assert.equal(await page.locator('#sz-results img').count(),0);
    await page.locator('.result[data-task=T01]').click();
    assert.equal(await page.locator('.result-note p').textContent(),first);
    await page.close();
    const reopened=await context.newPage();
    await reopened.goto(start.url);
    await reopened.locator('[data-phase=replay]').waitFor();
    assert.equal(await reopened.locator('#sz-source').innerText(),'只读回放');
    assert.equal(await reopened.locator('.result').count(),2);
    const ms=await reopened.locator('#sz').getAttribute('data-ms');
    const remaining=await reopened.locator('#sz-countdown').innerText();
    await reopened.reload();
    await reopened.locator('[data-phase=replay]').waitFor();
    assert.equal(await reopened.locator('#sz').getAttribute('data-ms'),ms);
    for (const view of ['dag','turns','ring']) await reopened.locator('button[data-view='+view+']').click();
    await reopened.setViewportSize({width:390,height:844});
    await reopened.locator('.result[data-task=T02]').click();
    assert.equal(await reopened.locator('.result-note p').innerText(),second);
    assert(await reopened.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await reopened.waitForFunction(t=>document.getElementById('sz-countdown')?.innerText!==t,remaining);
    assert.equal(await reopened.locator('#sz').getAttribute('data-ms'),ms);
    await reopened.locator('[data-phase=expired]').waitFor();
    assert.match(await reopened.locator('#sz').innerText(),/回放已到期/);
    assert.equal(await reopened.locator('.result-note').count(),0);
    assert.deepEqual(errors,[]);
    await new Promise(resolve=>setTimeout(resolve,350));
    await assert.rejects(()=>fetch(start.url,{signal:AbortSignal.timeout(1800)}));
  } finally {
    if (run) cli(['finish',run]);
    if (context) await context.close();
    fs.rmSync(home,{recursive:true,force:true});
  }
});
