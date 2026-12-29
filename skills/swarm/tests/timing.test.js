const test = require('node:test');
const assert = require('node:assert/strict');
const {buildFrame} = require('./ui.cjs');

test('dependency release and explicit block have separate clocks', () => {
  const events = [
    {ms:0,type:'plan',task:'B',deps:['A','C']},
    {ms:1,type:'plan',task:'A'},
    {ms:2,type:'plan',task:'C'},
    {ms:3,type:'accept',task:'C'},
    {ms:4,type:'block',task:'B'},
    {ms:7,type:'accept',task:'A'},
    {ms:10,type:'ready',task:'B'},
    {ms:12,type:'start',task:'B',agent:'w'},
    {ms:14,type:'activity',agent:'w',kind:'tool'},
    {ms:16,type:'return',agent:'w'},
    {ms:19,type:'accept',task:'B'}
  ];
  const task = ms => buildFrame(events, ms).tasks[0];
  assert.equal(task(3).since, 0);
  assert.equal(task(8).since, 4);
  assert.equal(task(15).since, 12);
  assert.deepEqual({...task(22).timing}, {deps:4,blocked:6,dispatch:2,work:4,review:3});
});

test('retries retain each failure and use only current assignment metadata', () => {
  const events = [
    {ms:0,type:'plan',task:'A'},
    {ms:1,type:'start',task:'A',agent:'w',model:'m',effort:'high'},
    {ms:2,type:'fail',task:'A',seq:3},
    {ms:2,type:'summary',task:'A',summary:'first'},
    {ms:2,type:'ready',task:'A'},
    {ms:2,type:'start',task:'A',agent:'w'},
    {ms:2,type:'fail',task:'A',seq:7,summary:'second'},
    {ms:3,type:'summary',task:'A',summary:'updated'},
    {ms:4,type:'start',task:'A',agent:'w'}
  ];
  assert.equal(buildFrame(events,1).tasks[0].failures.length,0);
  const frame = buildFrame(events,2);
  assert.deepEqual(Array.from(frame.tasks[0].failures, f => ({...f})), [
    {ms:2,seq:3,agent:'w',summary:'first'},
    {ms:2,seq:7,agent:'w',summary:'second'}
  ]);
  assert.equal(buildFrame(events,4).tasks[0].failures[1].summary,'updated');
  const worker = frame.nodes[0];
  assert.equal(worker.runs[0].model,'m');
  assert.equal(worker.model,'');
  assert.equal(worker.runs[1].effort,'');
});
