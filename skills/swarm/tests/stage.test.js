const test = require('node:test');
const assert = require('node:assert/strict');
const {buildFrame:frame} = require('./ui.cjs');
const {browserTest, render} = require('./browser.cjs');

test('stage changes neither create work nor carry a pause across a later start', () => {
  const events = [
    {type:'stage',name:'集成',reason:'单独写入',next:'冻结接口'},
    {type:'plan',task:'T01',name:'复核',deps:[]},
    {type:'start',task:'T01',agent:'A01'},
    {type:'return',task:'T01',agent:'A01'},
    {type:'stage',name:'验收'}
  ].map((event,i)=>({...event,seq:i+1,ms:i*10}));
  assert.equal(frame(events,0).total,0);
  assert.equal(frame(events,10).stage.next,'冻结接口');
  const after = frame(events,30);
  assert.equal(after.stage.name,'集成');
  assert.equal(after.stage.reason,undefined);
  assert.equal(after.stage.next,undefined);
  assert.deepEqual([after.total,after.active,after.peak,after.returned],[1,0,1,1]);
  assert.equal(frame(events,40).stage.name,'验收');
  assert.equal(events[0].reason,'单独写入');
});

browserTest('stage hints follow the event prefix on a narrow replay', async ({page}) => {
  await page.setViewportSize({width:375,height:812});
  const stage = {type:'stage', name:'接口集成', reason:'共享文件由主代理合并', next:'接口冻结后复查兼容性'};
  const run = {task:'T01',agent:'A01'};
  let events = [
    {type:'plan',task:'T01',name:'兼容性检查',deps:[]},
    stage,
    {type:'stage',name:'集成检查'},
    stage,
    {type:'start',...run},
    {...stage,name:'并行检查'},
    {type:'return',...run},
    {type:'accept',...run,summary:'通过'},
    stage
  ].map((row,i) => ({...row,seq:i+1,ms:i ? 100 : 0}));
  async function openReplay() {
    await page.goto('about:blank');
    await page.setContent(render({
      title:'样例',mode:'swarm',phase:'replay',source:'manual',reason:'complete',
      events,seq:events.length,now:2600
    }));
    await page.locator('#sz[data-phase=offline]').waitFor();
    await page.click('[data-act=end]');
  }
  await openReplay();
  const jumps = page.locator('#sz-jumps');
  const hint = page.locator('#sz-stage');
  async function seek(seq) {
    await page.fill('#sz-index',String(seq));
    await page.press('#sz-index','Enter');
    await page.locator('#sz[data-seq="'+seq+'"]').waitFor();
    assert.equal(await page.locator('#sz').getAttribute('data-ms'), String(events[seq-1].ms));
    return hint.innerText();
  }
  function retired(value) {
    assert.ok(!value.includes(stage.reason) && !value.includes(stage.next), value);
  }
  retired(await hint.innerText());
  const paused = await seek(2);
  for (const field of [stage.name,stage.reason,stage.next]) assert.ok(paused.includes(field),paused);
  assert.ok(await hint.isVisible());
  assert.ok(await hint.evaluate(node => node.getBoundingClientRect().right <= innerWidth &&
    node.scrollWidth <= node.clientWidth + 1));
  assert(!(await jumps.textContent()).includes('集成检查'));
  await jumps.selectOption('3');
  await page.locator('#sz[data-seq="3"]').waitFor();
  const changed = await hint.innerText();
  assert.ok(changed.includes('集成检查'));
  await jumps.selectOption('2');
  await page.locator('#sz[data-seq="2"]').waitFor();
  assert.equal(await hint.innerText(),paused);
  retired(changed);
  const started = await seek(5);
  assert.ok(started.includes(stage.name));
  retired(started);
  retired(await seek(6));
  await seek(1);
  assert.equal(await hint.isVisible(),false);
  assert.equal(await seek(2),paused);
  events = events.filter(row => row.type !== "stage").map((row,i) => ({...row,seq:i+1}));
  await openReplay();
  await page.locator('#sz[data-seq="4"]').waitFor();
  assert.equal(await hint.isVisible(),false);
  assert.equal(await jumps.locator('option[data-stage]').count(),0);
});
