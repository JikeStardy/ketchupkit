const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../assets/frame.js'), 'utf8');
const buildFrame = vm.runInNewContext(source + '\nbuildFrame');
const plan = [
  {ms:0, type:'plan', task:'T01', name:'First'},
  {ms:0, type:'plan', task:'T02', name:'Second', deps:['T01']}
];
const start = {ms:1, type:'start', task:'T01', agent:'A01', model:'demo', effort:'high'};

test('replay stops at the cursor and counts activity per run', () => {
  const events = [...plan, start,
    ...['tool','message','check'].map((kind,i) => ({type:'activity', agent:'A01', kind, ms:i+2})),
    {ms:5, type:'return', agent:'A01'},
    {ms:6, type:'accept', task:'T01'},
    {ms:7, type:'plan', task:'T03'}
  ];
  const frame = buildFrame(events, 4);
  const worker = frame.nodes[0];
  const run = worker.runs[0];
  assert.equal(frame.total, 2);
  assert.equal(frame.active, 1);
  assert.equal(frame.tasks[1].status, 'wait');
  assert.equal(worker.lastKind, 'check');
  assert.equal(frame.tasks[0].lastMs, 4);
  assert.equal(frame.tasks[0].runs[0], run);
  assert.deepEqual([run.tools, run.messages, run.checks, run.until], [1,1,1,4]);
  assert.equal(buildFrame(events, 5).returned, 1);
  const accepted = buildFrame(events, 6);
  assert.equal(accepted.done, 1);
  assert.equal(accepted.tasks[1].status, 'ready');
  assert.equal(accepted.nodes[0].runs[0].until, 5);
  assert.equal(run.active, true);
});

test('late acceptance preserves the latest assignment and peak concurrency', () => {
  const frame = buildFrame([...plan, start,
    {ms:2, type:'start', task:'T02', agent:'A02'},
    {ms:3, type:'return', task:'T01'},
    {ms:4, type:'fail', task:'T02'},
    {ms:5, type:'start', task:'T02', agent:'A01'},
    {ms:6, type:'accept', task:'T01'}
  ], 8);
  assert.deepEqual([frame.active, frame.peak, frame.done], [1,2,1]);
  const worker = frame.nodes[0];
  assert.deepEqual([worker.status, worker.name, worker.lastMs], ['run','Second',5]);
  assert.equal(worker.runs[0].status, 'ok');
  assert.equal(frame.nodes[1].status, 'fail');
  assert.equal(frame.tasks[1].runs[1].agent, 'A01');
});

test('explicit blocks persist until ready and retry retains cancellation history', () => {
  const events = [...plan,
    {ms:1, type:'block', task:'T01'},
    {ms:2, type:'ready', task:'T01'},
    {...start, ms:3},
    {ms:4, type:'cancel', agent:'A01'},
    {...start, ms:5}
  ];
  assert.equal(buildFrame(events, 1).tasks[0].status, 'wait');
  assert.equal(buildFrame(events, 2).tasks[0].status, 'ready');
  assert.equal(buildFrame(events, 4).tasks[0].status, 'fail');
  const task = buildFrame(events, 5).tasks[0];
  assert.equal(task.runs[0].cancelled, true);
  assert.equal(task.cancelled, false);
  assert.equal(task.status, 'run');
});

for (const outcome of ['fail', 'cancel']) {
  test(outcome + ' survives release and reassignment to another agent', () => {
    const events = [...plan, start,
      {ms:2, type:'return', task:'T01', agent:'A01'},
      {ms:3, type:outcome, task:'T01', agent:'A01'},
      {ms:4, type:'ready', task:'T01', agent:'A01'},
      {ms:5, type:'start', task:'T01', agent:'A02'}
    ];
    const released = buildFrame(events, 4);
    assert.equal(released.tasks[0].status, 'ready');
    assert.equal(released.nodes[0].status, 'idle');
    assert.equal(released.nodes[0].cancelled, false);
    const frame = buildFrame(events, 5);
    const first = frame.nodes[0].runs[0];
    assert.equal(first.status, 'fail');
    assert.equal(first.cancelled, outcome === 'cancel');
    assert.equal(first.until, 2);
    assert.equal(frame.nodes[0].status, 'idle');
    assert.equal(frame.nodes[1].status, 'run');
    assert.equal(frame.tasks[0].runs[0], first);
  });
}

test('peak link targets the first occurrence, including ties within one millisecond', () => {
  const events = [
    ...plan, start,
    {ms:2, type:'start', task:'T02', agent:'A02'},
    {ms:2, type:'return', task:'T01'},
    {ms:2, type:'start', task:'T01', agent:'A03'},
    {ms:3, type:'return', task:'T02'}
  ].map((event,i)=>({...event,seq:i+1}));
  assert.equal(buildFrame(events,0).peakSeq,0);
  assert.equal(buildFrame(events,1).peakSeq,3);
  const {nodes,peak,peakSeq,active} = buildFrame(events,3);
  assert.deepEqual([nodes.length,peak,peakSeq,active],[3,2,4,1]);
  assert.equal(buildFrame(events.slice(0,peakSeq),2).active,peak);
});

test('results obey playback cursor, late review, retries and worker reuse', () => {
  const events = [...plan,start,
    {ms:2,type:'fail',task:'T01',agent:'A01'},
    {ms:3,type:'summary',task:'T01',agent:'A01',summary:'超时'},
    {ms:4,type:'ready',task:'T01'},
    {...start,ms:5},
    {ms:6,type:'return',task:'T01'},
    {ms:7,type:'accept',task:'T01',summary:'通过'},
    {...start,ms:8,task:'T02'}
  ];
  assert.equal(buildFrame(events,2).tasks[0].summary,undefined);
  assert.equal(buildFrame(events,3).tasks[0].status,'fail');
  assert.equal(buildFrame(events,3).tasks[0].summary,'超时');
  for (const t of [4,5,6]) assert.equal(buildFrame(events,t).tasks[0].summary,undefined);
  const {nodes,tasks,done,active}=buildFrame(events,8);
  assert.deepEqual([done,active],[1,1]);
  assert.deepEqual([tasks[0].summary,tasks[1].summary],['通过',undefined]);
  assert.deepEqual(Array.from(nodes[0].runs,r=>r.summary),['超时','通过',undefined]);
});

test('same-time prefixes reveal review only at acceptance, even after worker reuse', () => {
  const brief = {purpose:'explore', direction:'比较两种布局'};
  const review = {contribution:'alternative', decision:'rejected', reason:'小屏溢出'};
  const events = [{...plan[0], ...brief}, plan[1], start,
    {ms:2, type:'return', task:'T01'},
    {ms:2, type:'start', task:'T02', agent:'A01'},
    {ms:2, type:'accept', task:'T01', summary:'完成对比', ...review}
  ];
  const before = buildFrame(events.slice(0,-1), 2).tasks[0];
  const frame = buildFrame(events, 2);
  const item = frame.tasks[0];
  assert.equal(frame.done, 1);
  assert.equal(frame.tasks[1].status, 'run');
  for (const target of [item, item.runs[0]]) {
    for (const [key,value] of Object.entries({...brief,...review})) {
      assert.equal(target[key], value);
    }
    assert.equal(target.summary, '完成对比');
    assert.equal(target.status, 'ok');
  }
  for (const target of [before, before.runs[0], frame.tasks[1], frame.nodes[0].runs[1]]) {
    assert.equal('decision' in target, false);
  }
  assert.equal('purpose' in frame.tasks[1].runs[0], false);
  assert.equal(buildFrame(events, 0).tasks[0].direction, brief.direction);
  assert.equal(buildFrame(events, -1).total, 0);
});

test('release retains review on prior run only and retries inherit the plan', () => {
  const events = [{...plan[0], purpose:'verify'}, start,
    {ms:2, type:'accept', task:'T01', summary:'检查完成',
      contribution:'verification', decision:'reserved', reason:'等待复核'},
    {ms:3, type:'ready', task:'T01'},
    {...start, ms:4, agent:'A02'},
    {ms:5, type:'accept', task:'T01', summary:'通过'}
  ];
  for (const cursor of [3,4,5]) {
    const item = buildFrame(events, cursor).tasks[0];
    assert.equal(item.runs[0].decision, 'reserved');
    for (const target of [item,...item.runs.slice(1)]) {
      assert.equal(target.purpose, 'verify');
      for (const key of ['contribution','decision','reason']) assert.equal(key in target, false);
    }
  }
});
