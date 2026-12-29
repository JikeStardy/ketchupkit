const test = require('node:test');
const assert = require('node:assert/strict');
const {buildFlow, traceSet} = require('./ui.cjs');

function plan(rows) {
  return rows.map((deps, i) => ({type:'plan', task:'T' + (i+1), deps:deps.map(n=>'T'+n), ms:0}))
}

test('reuse follows actual assignments and a task pin survives reassignment', () => {
  const events = [...plan([[], [], [], []]),
    {type:'start', task:'T1', agent:'A', ms:1},
    {type:'return', task:'T1', agent:'A', ms:2},
    {type:'start', task:'T2', agent:'A', ms:3},
    {type:'accept', task:'T1', ms:4},
    {type:'fail', task:'T2', ms:5},
    {type:'ready', task:'T2', ms:6},
    {type:'start', task:'T2', agent:'B', ms:7},
    {type:'return', task:'T2', agent:'B', ms:8},
    {type:'start', task:'T3', agent:'B', ms:9}]
  const early = buildFlow(events, 2)
  assert.equal(early.nodes[0].task, 'T1')
  assert.deepEqual([...traceSet(early, 'T1', 'A')], ['T1'])
  const f = buildFlow(events, 9)
  assert.equal(f.nodes[0].task, 'T2')
  assert.deepEqual([...traceSet(f, 'T2', 'A')].sort(), ['T1','T2'])
  assert.deepEqual([...traceSet(f, 'T2', 'B')].sort(), ['T2','T3'])
  assert.deepEqual([...traceSet(f, 'T1', '')], ['T1'])
  assert.equal(traceSet(f, 'missing', '').size, 0)
})

test('trace follows ancestors and descendants without including siblings or isolated tasks', () => {
  const f = buildFlow(plan([[], [1], [], [2,3], [4], [5], [], [2]]), 0)
  assert.deepEqual([...traceSet(f,'T4','')].sort(), ['T1','T2','T3','T4','T5','T6'])
  assert.deepEqual([...traceSet(f,'T7','')], ['T7'])
})

test('long chains limit focus to direct neighbors on both sides', () => {
  const events = Array.from({length:12000}, (_, i) => ({
    type:'plan', task:String(i), deps:i ? [String(i-1)] : [], ms:0
  }))
  const f = buildFlow(events, 0)
  assert.deepEqual([...traceSet(f,'6000','')].sort(), ['5999','6000','6001'])
})
