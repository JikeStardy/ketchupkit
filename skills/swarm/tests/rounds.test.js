const test = require('node:test');
const assert = require('node:assert/strict');
const {timeline, buildFlow} = require('./ui.cjs');

function chart(rows, ms, end = ms) {
  const events = rows.map(([ms,type,task='T',agent],i) => ({ms,type,task,agent,seq:i+1}));
  return timeline(buildFlow(events,ms), {ms,end,focus:'T'});
}

test('a worker can start another task while the prior result awaits acceptance', () => {
  const rows = [[0,'plan'],[0,'plan','B'],[1,'start','T','w'],[2,'return','T'],
    [2,'start','B','w'],[5,'accept'],[6,'block','B']];
  assert.match(chart(rows,4,10), /data-review="T" style="left:20%;width:20%"/);
  const html = chart(rows,8,10);
  assert.match(html, /data-review="T" style="left:20%;width:30%"/);
  assert.match(html, /width:max\(4px,40%\);--tone:var\(--wait\)/);
  assert.equal(html.match(/data-owner=/g).length,1);
});

test('same-time retry keeps review and run numbers distinct', () => {
  const html = chart([[0,'plan'],[0,'start','T','w'],[0,'return'],[0,'start','T','w'],[0,'return']],1);
  assert.equal(html.match(/data-review=/g).length,1);
  assert.match(html,/data-try="0"/);
  assert.match(html,/data-try="1"/);
  assert.equal(html.match(/data-target="T"/g).length,1);
  assert.doesNotMatch(html,/NaN|Infinity/);
});

test('unstarted and zero-time records have safe labels and finite positions', () => {
  assert.match(chart([],0),/等待/);
  const html = chart([[0,'plan','"<'],[0,'block','"<']],0);
  assert.match(html,/受阻/);
  assert.match(html,/data-target="&quot;&lt;"/);
  assert.doesNotMatch(html,/NaN|Infinity|data-owner=/);
  const active = chart([[0,'plan','"<'],[0,'start','"<','"<']],0);
  assert.match(active,/data-owner="&quot;&lt;"/);
  assert.match(active,/data-node="&quot;&lt;"/);
  assert.match(active,/width:max\(4px,0%\)/);
});

test('reassignment selects one attempt and its worker, defaulting to the latest run', () => {
  const frame = buildFlow([
    {ms:0,type:'plan',task:'T',name:'"<'},
    {ms:1,type:'start',task:'T',agent:'A01'},
    {ms:2,type:'fail',task:'T'},
    {ms:3,type:'start',task:'T',agent:'A02'}
  ],4);
  for (const [attempt,owner,index] of [[undefined,'A02',1],[0,'A01',0],[1,'A02',1]]) {
    const html = timeline(frame,{focus:'T',attempt,agent:'A01'});
    const selected = html.match(/<button [^>]*data-try="\d+" aria-pressed="true">/g);
    assert.equal(selected.length,1);
    assert.ok(selected[0].includes(`data-try="${index}"`));
    const label = selected[0].match(/aria-label="([^"]+)"/)[1];
    assert.ok(label.includes(`${owner} · 第 ${index+1} 轮`));
    assert.ok(label.includes('&quot;&lt;'));
    assert.ok(selected[0].includes(`title="${label}"`));
    assert.equal(html.match(/kr-lane kr-worker/g).length,1);
    const lane = html.split('kr-lane kr-worker')[1].split('kr-track')[0];
    assert.ok(lane.includes(`data-owner="${owner}"`));
  }
});
