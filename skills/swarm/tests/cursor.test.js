const assert = require('node:assert/strict');
const {browserTest, render} = require('./browser.cjs');

function fixture(reason) {
  const events = [];
  function add(type, task, agent, fields = {}) {
    events.push({type, task, agent, seq:events.length + 1, ms:events.length * 100, ...fields});
  }
  function finish(task, agent) {
    add('return', task, agent);
    add('accept', task, agent, {
      contribution:'delivery', decision:'adopted', reason:'样例检查通过', summary:'结果 ' + task
    });
  }
  for (let i = 1; i <= 8; i++) {
    const task = 'T0' + i;
    const agent = 'A0' + (i === 7 ? 3 : i === 8 ? 6 : i);
    add('plan', task, agent, {name:'任务 ' + task, deps:[], purpose:'execute'});
  }
  for (let i = 1; i <= 6; i++) {
    const task = 'T0' + i;
    const agent = 'A0' + i;
    add('start', task, agent);
    for (let j = 0; j < (i === 1 ? 9 : 6); j++) {
      add('activity', task, agent, {kind:'check'});
    }
    finish(task, agent);
  }
  add('start', 'T07', 'A03'); // #66
  finish('T07', 'A03');
  add('start', 'T08', 'A06'); // #69
  finish('T08', 'A06');
  return {mode:'swarm', title:'样例', phase:'replay', source:'manual', reason,
    now:events.at(-1).ms + 2500, seq:events.length, events, expiresAt:Date.now() + 120000};
}

function replayTest(name, input, check, viewport = {width:1440, height:1000}) {
  browserTest(name, async ({page, context}) => {
    await page.setViewportSize(viewport);
    const html = render(null);
    const state = typeof input === 'string' ? fixture(input) : input;
    const url = 'http://localhost:19876/';
    await context.route(url + '**', route => {
      switch (route.request().url()) {
        case url: return route.fulfill({contentType:'text/html', body:html});
        case url + 'state': return route.fulfill({json:state});
        case url + 'alive': return route.fulfill({status:204});
        default: return route.abort();
      }
    });
    await page.goto(url);
    await page.locator('#sz[data-phase=replay]').waitFor();
    await check(page, state);
  });
}

replayTest('task selection survives reuse, view changes and playback', 'complete', async page => {
  const view = name => page.click('#sz-views button[data-view=' + name + ']');
  const node = id => page.locator('#sz-map .kr-node[data-node=' + id + ']');
  async function selected(id) {
    assert.equal(await page.locator('#sz').getAttribute('data-pick'), id);
    assert.match(await page.locator('#sz-details').innerText(), new RegExp(id));
  }
  for (const [seq, agent, task, previous] of [[66,'A03','T07','T03'], [69,'A06','T08','T06']]) {
    await view('map');
    await page.click('[data-act=end]');
    await page.fill('#sz-index', String(seq));
    await page.press('#sz-index','Enter');
    await page.locator('#sz[data-seq="' + seq + '"]').waitFor();
    await node(task).click();
    await selected(task);
    await view('time');
    await selected(task);
    await page.locator('#sz-map .kr-lane:has([data-owner=' + agent + ']) [data-node=' + previous + ']').first().click();
    await selected(previous);
    await view('map');
    await selected(previous);
    await node('T04').click();
    await selected('T04');
    for (let i = seq; i < 71; i++) await page.click('[data-act=next]');
    await page.locator('#sz[data-seq="71"]').waitFor();
    await selected('T04');
    await view('time');
    await selected('T04');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#sz').getAttribute('data-pick'), '');
  }
});

for (const reason of ['failed', 'complete']) {
  replayTest('sealed ' + reason + ' verdict agrees after reload, playback and end', reason, async (page, state) => {
      const headline = page.locator('#sz-call h2');
      const verdict = reason === 'failed' ? /未通过最终验收/ : /全部任务已通过验收/;
      async function terminal() {
        assert.equal(await page.locator('#sz').getAttribute('data-seq'), String(state.seq));
        assert.equal(await page.locator('#sz').getAttribute('data-ms'), String(state.now));
        assert.match(await headline.innerText(), verdict);
      }
      await page.reload();
      await page.locator('#sz[data-phase=replay]').waitFor();
      await terminal();
      await page.click('[data-act=prev]');
      assert.equal(await page.locator('#sz').getAttribute('data-seq'), '71');
      assert.equal(await page.locator('#sz').getAttribute('data-ms'), String(state.events.at(-1).ms));
      assert.equal(await page.locator('#sz').getAttribute('data-terminal'), '');
      assert.doesNotMatch(await headline.innerText(), /未通过最终验收|全部任务已通过验收/);
      await page.click('[data-act=prev]');
      assert.equal(await page.locator('#sz').getAttribute('data-seq'), '70');
      await page.click('[data-act=play]');
      await page.locator('[data-act=play][aria-label="按事件播放"]').waitFor();
      await terminal();
      await page.click('[data-act=prev]');
      await page.click('[data-act=end]');
      await terminal();
  });
}

const tasks = [
  ['T01','A01','探索路径','explore','evidence','adopted','已采纳'],
  ['T02','A02','合并结果','execute','delivery','merged','已合并'],
  ['T03','A03','核对样本','verify','verification','reserved','保留备选']
];
const failure = '缺少边界样本';
const finalReview = {conclusion:'沿用蓝色方案', revisit:'样本翻倍后重评'};

function reviewFixture() {
  const events = [];
  function add(type, task, agent, fields = {}) {
    events.push({type, task, agent, seq:events.length + 1, ms:events.length * 100, ...fields});
  }
  for (const [task,agent,name,purpose] of tasks) {
    add('plan',task,agent,{name,purpose,deps:[]});
  }
  for (const [task,agent,,,contribution,decision] of tasks) {
    add('start',task,agent);
    add('activity',task,agent,{kind:'check'});
    if (task==='T03') {
      for (let i=0; i<3; i++) add('activity',task,agent,{kind:'message'});
    }
    add('return',task,agent);
    if (task==='T03') {
      add('fail',task,agent,{summary:failure});
      add('ready',task,undefined,{ms:events.at(-1).ms});
      add('start',task,'A04');
      add('return',task,'A04');
    }
    add('accept',task,task==='T03'?'A04':agent,{contribution,decision,reason:'符合样例',summary:'通过 '+task});
  }
  return {...fixture('complete'), ...finalReview, events, seq:events.length, now:events.at(-1).ms+500};
}

// A CSS-visible node may still be below a scrollport or behind a clipped ancestor.
async function inFrame(locator) {
  await locator.waitFor({state:'visible'});
  const clipped = await locator.evaluate(node => {
    const rect = node.getBoundingClientRect();
    const outside = (a,b,min,max) => a < min-1 || b > max+1;
    if (outside(rect.left,rect.right,0,innerWidth) || outside(rect.top,rect.bottom,0,innerHeight)) {
      return 'viewport';
    }
    for (let p=node.parentElement; p; p=p.parentElement) {
      const box = p.getBoundingClientRect();
      const style = getComputedStyle(p);
      const x = box.left+p.clientLeft, y = box.top+p.clientTop;
      if ((style.overflowX!=='visible' && outside(rect.left,rect.right,x,x+p.clientWidth)) ||
          (style.overflowY!=='visible' && outside(rect.top,rect.bottom,y,y+p.clientHeight))) {
        return p.id || p.className || p.tagName;
      }
    }
    return null;
  });
  assert.equal(clipped,null,String(locator)+' clipped by '+clipped);
}

for (const width of [360,390]) {
  replayTest('mobile review at '+width+' shows every status and choice before scrolling', reviewFixture(), async page => {
      for (const [task,,,,,,label] of tasks) {
        const row = page.locator('#sz-map .kr-node[data-node='+task+']');
        await inFrame(row.getByText('已验收',{exact:true}));
        await inFrame(row.getByText(label,{exact:true}));
      }
  }, {width,height:740});

  replayTest('one tap exposes the return reason at '+width, reviewFixture(), async page => {
      await page.click('#sz-map .kr-node[data-node=T03]');
      await inFrame(page.locator('#sz-details').getByText(failure,{exact:true}).first());
  }, {width,height:740});
}

replayTest('same-ms rejection and redispatch have distinct actions and no future verdict', reviewFixture(), async page => {
    const body = page.locator('body');
    for (const note of Object.values(finalReview)) assert((await body.innerText()).includes(note));
    await page.click('#sz-map .kr-node[data-node=T03]');
    await page.click('#sz-details [data-step="18"]');
    for (const [seq, next] of [[18,/已退回/],[19,/待重派/]]) {
      if (seq===19) {
        await page.fill('#sz-index','19');
        await page.press('#sz-index','Enter');
      }
      await page.locator('#sz[data-seq="'+seq+'"][data-ms="1700"]').waitFor();
      assert.match(await page.locator('#sz-details').innerText(),next);
      const text = await body.innerText();
      assert(text.includes(failure));
      assert.doesNotMatch(text,/A04|沿用蓝色方案|样本翻倍后重评|主代理结论|重评条件/);
      assert.match(await page.locator('#sz-details').innerText(),/A03/);
    }
    await page.click('[data-act=end]');
    await page.click('[data-act=prev]');
    assert.doesNotMatch(await body.innerText(),/沿用蓝色方案|样本翻倍后重评|主代理结论|重评条件/);
});

replayTest('older replay omits absent final review fields', 'complete', async page => {
    assert.doesNotMatch(await page.locator('body').innerText(),/主代理结论|重评条件/);
});

function singleAssignment() {
  const all = reviewFixture();
  const events = all.events.filter(e=>e.task==='T01').map((e,i)=>({...e,seq:i+1}));
  events[0].direction='检查输出是否保留原顺序';
  return {...all, mode:'swarm', events, seq:events.length};
}

replayTest('one Swarm assignment shows the deliverable and unknown model', singleAssignment(), async page => {
  const card = page.locator('#sz-map .kr-node[data-node=T01]');
  assert.match(await card.innerText(),/检查输出是否保留原顺序/);
  assert.match(await card.innerText(),/A01/);
  await card.click();
  assert.match(await page.locator('#sz-details').innerText(),/模型未知/);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#sz').getAttribute('data-pick'), '');
});

const sealed = reviewFixture();
replayTest('no outcome appears at the final event even when the seal has the same time',
  {...sealed,reason:'failed',now:sealed.events.at(-1).ms}, async page => {
    await page.click('#sz-map .kr-node[data-node=T01]');
    await page.click('[data-act=prev]');
    assert.equal(await page.locator('#sz').getAttribute('data-terminal'),'');
    assert(await page.locator('#sz-outcome').isHidden());
    await page.click('[data-act=next]');
    assert.equal(await page.locator('#sz').getAttribute('data-terminal'),'failed');
    assert.equal(await page.locator('#sz-map .kr-node').count(),3);
    assert(await page.locator('#sz-outcome').isVisible());
  });

replayTest('a specific retry stays selected across views, including the original worker',
  reviewFixture(), async page => {
    await page.locator('button[data-view=time]').click();
    const attempts = page.locator('#sz-map [data-node="T03"]');
    assert.equal(await attempts.count(),2);
    for (const [i,owner] of [[0,'A03'],[1,'A04']]) {
      await attempts.nth(i).click();
      const selected = page.locator('.kr-span[aria-pressed="true"]');
      assert.equal(await selected.getAttribute('data-try'),String(i));
      assert.equal(await page.locator('#sz-details [data-owner]').getAttribute('data-owner'),owner);
      await page.locator('button[data-view=map]').click();
      await page.locator('button[data-view=time]').click();
      assert.equal(await selected.getAttribute('data-try'),String(i));
    }
    await page.fill('#sz-index','7');
    await page.locator('#sz-title').click();
    assert.equal(await page.locator('#sz-index').inputValue(),String(reviewFixture().seq));
  });

browserTest('sparse events and discovery links cannot reveal a later decision', async ({page})=>{
  const events = [
    {type:'plan',task:'T01',name:'取样',seq:1},
    {type:'start',task:'T01',agent:'A01',seq:4},
    {type:'plan',task:'T02',name:'补查',origin:'T01',seq:6},
    {type:'start',task:'T02',agent:'A02',seq:7},
    {type:'return',task:'T02',agent:'A02',seq:11},
    {type:'accept',task:'T02',agent:'A02',seq:14,summary:'待复核的线索',
      contribution:'evidence',decision:'reserved',reason:'样本量不足'}
  ].map(e=>({...e,ms:10}));
  await page.setContent(render({mode:'zerg',events,seq:14,now:11,initialSeq:13}));
  const board = page.locator('#sz');
  assert.equal(await board.getAttribute('data-seq'),'11');
  assert.equal(await page.locator('#sz-map [data-edge]').count(),0);
  await page.locator('#sz-map [data-node=T02]').click();
  assert.match(await page.locator('#sz-details').innerText(),/补查来源/);
  assert.doesNotMatch(await board.innerText(),/保留备选|样本量不足|前置任务/);
  await page.locator('[data-act=next]').click();
  assert.match(await board.innerText(),/样本量不足/);
  await page.locator('#sz-details [data-target=T01]').click();
  assert.match(await page.locator('#sz-details').innerText(),/引出的补查/);
  assert.equal(await board.getAttribute('data-pick'),'T01');
});
