// Real ephemeral loopback replay, no user profile or Codex session.
const {browserTest} = require('./browser.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {execFileSync} = require('node:child_process');

browserTest('live to read-only, original URL on a new page, safe summaries, expiry', async ({page, context}) => {
  const home = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'swarm-replay-test-'));
  const cli = (argv,input=null)=>JSON.parse(execFileSync('python3',[
    '-B',path.resolve(__dirname,'../scripts/dashboard.py'),...argv
  ],{encoding:'utf8',input:JSON.stringify(input),timeout:12000,
     env:{HOME:home,TMPDIR:home,CODEX_HOME:home,PATH:process.env.PATH}}));
  let run;
  try {
    await page.setViewportSize({width:1180,height:980});
    context.setDefaultTimeout(8500);
    const start = cli(['start','--manual','--mode','zerg','--keep','6s','--plan','-'],[
      {id:'T01',name:'输入核查',agent:'first'},
      {id:'T02',name:'输出核查',agent:'second',deps:['T01']}
    ]);
    run = start.run;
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
    async function reviewStart() {
      await page.fill('#sz-index','3');
      await page.press('#sz-index','Enter');
      await page.locator('#sz[data-seq="3"]').waitFor();
      assert(!(await page.locator('#sz-details').textContent()).includes(first));
    }
    await reviewStart();
    const done = cli(['seal',run]);
    assert.equal(done.url,start.url);
    await page.locator('#sz[data-phase=replay][data-seq="3"]').waitFor();
    await page.click('[data-act=end]');
    await page.locator('#sz[data-seq="8"]').waitFor();
    await reviewStart();
    await page.click('[data-act=end]');

    async function checkSummary(view, task, summary) {
      await view.locator('#sz-map .kr-node[data-node='+task+']').click();
      await view.locator('#sz[data-pick='+task+']').waitFor();
      const details = view.locator('#sz-details');
      assert((await details.innerText()).includes(summary));
      assert.equal(await details.locator('img').count(),0);
    }
    await checkSummary(page,'T01',first);
    await page.close();
    const reopened = await context.newPage();
    await reopened.goto(start.url);
    await reopened.locator('#sz[data-phase=replay][data-seq="8"]').waitFor();
    assert(await reopened.locator('#sz-retention').isVisible());
    assert.equal(await reopened.locator('#sz-map .kr-node').count(),2);
    const ms=await reopened.locator('#sz').getAttribute('data-ms');
    const remaining=await reopened.locator('#sz-countdown').innerText();
    await reopened.reload();
    await reopened.locator('[data-phase=replay]').waitFor();
    assert.equal(await reopened.locator('#sz').getAttribute('data-ms'),ms);
    for (const view of ['time','map']) {
      await reopened.locator('button[data-view='+view+']').click();
      await reopened.locator('#sz[data-view='+view+']').waitFor();
    }
    await reopened.setViewportSize({width:390,height:844});
    await checkSummary(reopened,'T02',second);
    assert(await reopened.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await reopened.waitForFunction(t=>document.getElementById('sz-countdown')?.innerText!==t,remaining);
    assert.equal(await reopened.locator('#sz').getAttribute('data-ms'),ms);
    await reopened.locator('[data-phase=expired]').waitFor();
    assert.match(await reopened.locator('#sz').innerText(),/回放已到期/);
    assert(!(await reopened.locator('#sz').innerText()).includes(second));
    await new Promise(resolve=>setTimeout(resolve,350));
    await assert.rejects(()=>fetch(start.url,{signal:AbortSignal.timeout(1800)}));
  } finally {
    if (run) cli(['finish',run]);
    fs.rmSync(home,{recursive:true,force:true});
  }
});
