const {browserTest, render} = require('./browser.cjs');
const assert = require('node:assert/strict');

browserTest('live queue keeps its viewport, reading position and keyboard focus', async ({page, context}) => {
  await page.setViewportSize({width:1440,height:960});
  const html = render(null);
  const events = [];
  function emit(type,task,extra={}) {
    const seq = events.length + 1;
    events.push({type,task,seq,ms:seq*10,...extra});
  }
  function add(from,to) {
    for (let i=from;i<=to;i++) emit('plan','T'+String(i).padStart(2,'0'),{name:'任务 '+i});
  }
  // Stay in compact mode throughout so a layout switch cannot mask a scroll regression.
  add(1,32);
  emit('start','T01',{agent:'A01'});
  emit('start','T16',{agent:'A02'});
  const peak = events.length;
  const url = 'http://127.0.0.1/queue-test/';
  await context.route('**/*',route=>{
    const target = route.request().url();
    if (target===url) return route.fulfill({body:html,contentType:'text/html'});
    if (target!==url+'state') return route.abort();
    return route.fulfill({json:{mode:'zerg',source:'manual',seq:events.length,now:events.at(-1).ms,events}});
  });
  page.setDefaultTimeout(7500);
  const sync = () => page.locator('#sz[data-seq="'+events.length+'"]').waitFor();
  const list = page.locator('#sz-map');
  const tail = page.locator('#sz-more');
  const atEnd = () => {
    const map = document.getElementById('sz-map');
    return Math.abs(map.scrollHeight-map.scrollTop-map.clientHeight) <= 1;
  };
  const height = () => page.locator('#sz').evaluate(n=>n.offsetHeight);
  await page.goto(url);
  await sync();
  const initial = await height();
  await list.evaluate(n=>n.scrollTop=85);
  add(33,40);
  await sync();
  assert.equal(await height(),initial);
  assert.equal(await list.evaluate(n=>n.scrollTop),85);
  assert.match(await tail.innerText(),/8/);
  await list.locator('[data-node="T06"]').click();
  assert.equal(await page.locator('#sz').getAttribute('data-pick'),'T06');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#sz').getAttribute('data-pick'),'');
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.node),'T06');
  assert.equal(await list.evaluate(n=>n.scrollTop),85);
  await tail.click();
  await page.waitForFunction(atEnd);
  emit('return','T01',{agent:'A01'});
  add(41,2000);
  await sync();
  assert.equal(await height(),initial);
  assert(await page.evaluate(atEnd));
  await page.click('#sz-peak');
  await page.locator('#sz[data-seq="'+peak+'"]').waitFor();
  assert.equal(await list.locator('[data-node]').count(),32);
  await list.locator('[data-node="T16"]').click();
  await page.locator('#sz-seek').focus();
  await page.keyboard.press('ArrowLeft');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'sz-seek');
});
