const test = require('node:test');
const assert = require('node:assert/strict');
const {buildFlow, traceSet} = require('./ui.cjs');

const plan = (task, deps=[], origin='') => ({type:'plan',task,deps,origin,ms:1});
const start = (task,agent) => ({type:'start',task,agent,ms:1});

test('prefix limits history, discovery and queues at tied timestamps', () => {
  const events = [plan('A'), plan('B',['A']), start('A','x'),
    {type:'activity',agent:'x',kind:'tool',ms:1},
    {type:'return',agent:'x',ms:1}, plan('C',[],'A'),
    {type:'accept',task:'A',ms:1}, {type:'stage',ms:2}].map((e,i)=>({...e,seq:i+1}));
  const before = buildFlow(events.slice(0,5),1);
  assert.equal(before.reviewing[0].history.length,4);
  assert.equal(before.reviewing[0].discoveries.length,0);
  assert.equal(before.unmet,1);
  const f = buildFlow(events,1);
  assert.deepEqual([f.seq,f.last,f.stages.length,f.batches,f.edges,f.unmet],[7,events[6],0,2,1,0]);
  assert.deepEqual(Array.from(f.ready,t=>t.id),['B','C']);
  assert.deepEqual(Array.from(f.groups,g=>Array.from(g,t=>t.id)),[['A'],['B'],['C']]);
  assert.equal(f.lookup.get('C').batch,1);
  assert.equal(f.lookup.get('A').discoveries[0],'C');
  assert.deepEqual([...traceSet(f,'C',false)],['C']);
});

test('forward dependencies and origin survive a missing source and cycles', () => {
  const f = buildFlow([plan('C',['B'],'A'), plan('B',['A']), plan('A'),plan('D',['E']),plan('E',['D']),plan('F',['?'])],1);
  assert.deepEqual(Array.from(f.tasks.slice(0,3),t=>t.group),[2,1,0]);
  assert.equal(f.lookup.get('A').discoveries[0],'C');
  assert.equal(f.lookup.get('B').outgoing[0],'C');
  assert.equal(f.waiting.length,5);
  assert.equal(traceSet(f,'D').size,2);
  assert.deepEqual([...traceSet(f,'A')],['A','B','C']);
});

test('same agent uses actual attempts including earlier assignments', () => {
  const f = buildFlow([plan('A'),plan('B'),plan('C'),{...plan('D'),agent:'x'},
    start('A','x'),start('B','x'),start('B','y'),start('C','y')],1);
  assert.deepEqual([f.agents,f.reuse,f.lookup.get('C').prev],[2,2,'B']);
  assert.deepEqual([...traceSet(f,'A',true)],['A','B']);
  assert.deepEqual([...traceSet(f,'D',true)],['D']);
});

test('long chains are iterative and dense traces show immediate neighbors', () => {
  const events = Array.from({length:2000},(_,i)=>plan(String(i),i?[String(i-1)]:[]));
  const f = buildFlow(events.reverse(),1);
  assert.equal(f.groups.length,2000);
  assert.deepEqual([...traceSet(f,'5')],['5','4','6']);
});
