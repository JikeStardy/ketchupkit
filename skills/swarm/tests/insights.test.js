const test = require('node:test');
const assert = require('node:assert/strict');
const {buildFlow, inspector} = require('./ui.cjs');

test('a blocked retry keeps the failure separate from current work and accounts for milliseconds', () => {
  const events = [
    {type:'plan', task:'T01', name:'准备'},
    {type:'plan', task:'T02', name:'验证', deps:['T01']},
    {type:'start', task:'T02', agent:'A01'},
    {type:'fail', task:'T02', summary:'缺少 <输出>'},
    {type:'block', task:'T02'},
    {type:'ready', task:'T02'}
  ].map((event,i) => ({...event, seq:i+1, ms:[0,0,2,9,9,10][i]}));
  const frame = buildFlow(events,11);
  const html = inspector(frame,{focus:'T02',view:'time',mode:'swarm'});
  assert.match(html,/前置任务 · 1 项未满足[\s\S]*data-target="T01"/);
  assert.match(html,/模型未知/);
  assert.match(html,/历史退回原因[\s\S]*data-step="4"[\s\S]*缺少 &lt;输出&gt;/);
  assert.match(html,/等前置<b>3 毫秒/);
  assert.match(html,/受阻<b>1 毫秒/);
  assert.match(html,/执行<b>7 毫秒/);
  assert.doesNotMatch(html,/交付摘要|<输出>/);
});

test('a reused agent exposes its full history only on explicit expansion', () => {
  const events = [
    {type:'plan',task:'T01',name:'初查'},
    {type:'start',task:'T01',agent:'A01',model:'first',effort:'medium'},
    {type:'accept',task:'T01'},
    {type:'plan',task:'T02',name:'复核'},
    {type:'start',task:'T02',agent:'A01',model:'second',effort:'low'},
    {type:'fail',task:'T02',summary:'超时'},
    {type:'ready',task:'T02'}
  ].map((event,i) => ({...event,seq:i+1,ms:i}));
  const frame = buildFlow(events,7);
  const state = {focus:'T01',mode:'swarm',view:'map',agent:''};
  const original = inspector(frame,state);
  assert.match(original,/first · medium/);
  assert.doesNotMatch(original,/second · low|超时/);
  const expanded = inspector(frame,{...state,agent:'A01'});
  assert.match(expanded,/data-target="T02"[\s\S]*second · low/);
  const retry = inspector(frame,{...state,focus:'T02'});
  assert.match(retry,/第 1 次/);
  assert.match(retry,/历史退回原因[\s\S]*超时/);
  assert.doesNotMatch(retry,/交付摘要/);
});
