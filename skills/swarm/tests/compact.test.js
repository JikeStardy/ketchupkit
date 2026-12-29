const test = require('node:test');
const assert = require('node:assert/strict');
const {buildFlow, inspector} = require('./ui.cjs');

test('the retry distinguishes the last attempt from current dispatch and hides stale evidence',()=>{
  const events = [
    {type:'plan',task:'T01',name:'核对',agent:'A09',purpose:'batch'},
    {type:'start',task:'T01',agent:'A01'},
    {type:'fail',task:'T01',summary:'旧错误'},
    {type:'ready',task:'T01'}
  ].map((event,i)=>({...event,seq:i+1,ms:i}));
  const st = {focus:'T01',view:'map',mode:'zerg'};
  const fresh = inspector(buildFlow(events,0),st);
  assert.match(fresh,/计划 · A09/);
  assert.doesNotMatch(fresh,/A01|历史退回原因/);
  const retry = inspector(buildFlow(events,3),st);
  assert.match(retry,/待重派/);
  assert.match(retry,/第 1 次 · A01/);
  assert.equal(retry.split('旧错误').length,2);
  assert.doesNotMatch(retry,/A09|交付摘要/);
});

test('matching evidence and reason appear only once in a merged result',()=>{
  const events = [
    {type:'plan',task:'T02',name:'核对',purpose:'execute'},
    {type:'accept',task:'T02',contribution:'evidence',decision:'merged',
      summary:'对照测试通过',reason:'对照测试通过'}
  ].map((event,i)=>({...event,seq:i+1,ms:i}));
  const html = inspector(buildFlow(events,1),{focus:'T02',mode:'zerg',view:'map'});
  assert.equal(html.split('对照测试通过').length,2);
  assert.match(html,/证据 · 已合并/);
  assert.doesNotMatch(html,/取舍依据|历史退回原因/);
});
