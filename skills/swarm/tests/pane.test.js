const test = require('node:test');
const assert = require('node:assert/strict');
const {buildFlow, inspector} = require('./ui.cjs');

const render = (events,ms,st)=>inspector(buildFlow(events,ms),st);
const events = [
  {type:'plan', task:'A', name:'<源>'},
  {type:'start', task:'A', agent:'w', model:'<m>'},
  {type:'activity', agent:'w', kind:'tool'},
  {type:'return', task:'A', summary:'交回材料'},
  {type:'fail', task:'A', summary:'缺少 <证明>'},
  {type:'ready', task:'A'},
  {type:'start', task:'A', agent:'x'},
  {type:'accept', task:'A', summary:'补充材料',reason:'有重复',decision:'merged',contribution:'evidence'},
  {type:'plan', task:'B', name:'核实', direction:'检查引用', origin:'A', deps:['A']},
  {type:'start',task:'B',agent:'w'}
].map((event,i)=>({...event,ms:i,seq:i+1}));

test('only recorded events can be visited at the current position',()=>{
  const pane = render(events,3,{focus:'A',mode:'zerg'});
  assert.match(pane,/交回待验收/);
  assert.match(pane,/交回材料/);
  assert.match(pane,/1 次工具调用/);
  assert.deepEqual([...pane.matchAll(/data-step="(\d+)"/g)].map(m=>+m[1]).sort(),[1,2,3,4]);
  assert.doesNotMatch(pane,/引出的补查|已合并|历史退回原因/);
});

test('retries preserve failure jumps, configuration, evidence and review time',()=>{
  const pane = render(events,10,{focus:'A',mode:'zerg',view:'time'});
  assert.match(pane,/历史退回原因[\s\S]*data-step="5"[\s\S]*缺少 &lt;证明&gt;/);
  assert.match(pane,/&lt;m&gt;/);
  assert.match(pane,/等验收<b>1 毫秒/);
  assert.match(pane,/证据 · 已合并[\s\S]*有重复/);
  assert.ok(pane.indexOf('引出的补查') < pane.indexOf('后续任务'));
  assert.doesNotMatch(pane,/<源>|<证明>|<m>/);
});

test('origin is independent of assignment reuse and prerequisites',()=>{
  const pane = render(events,10,{focus:'B',mode:'swarm',agent:'w'});
  assert.ok(pane.includes('前置任务') && pane.indexOf('前置任务') < pane.indexOf('补查来源'));
  assert.match(pane,/同一代理的执行记录[\s\S]*data-target="A"/);
  assert.match(pane,/检查引用/);
  const plain = events.map(({origin,...event})=>event);
  assert.doesNotMatch(render(plain,10,{focus:'B',mode:'zerg'}),/补查来源/);
  assert.doesNotMatch(render(plain,10,{focus:'A',mode:'zerg'}),/引出的补查/);
});
