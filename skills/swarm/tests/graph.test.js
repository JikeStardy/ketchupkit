const assert = require('node:assert/strict')
const test = require('node:test')
const {buildFlow, graph, ui} = require('./ui.cjs')

function render(rows, focus='T03') {
  const events = rows.map((deps, i) => ({
    type:'plan', task:'T'+String(i+1).padStart(2,'0'), ms:0,
    name:'<检查>', deps:deps.map(n=>'T'+String(n).padStart(2,'0'))
  }))
  const f = buildFlow(events, 0)
  const st = {focus, agent:'', pin:true, mode:'swarm', filter:'', view:'map'}
  const html = graph(f,st)
  return {html,f,st}
}

function card(html, id) {
  const match = [...html.matchAll(/<button\b[^>]*>[\s\S]*?<\/button>/g)]
    .find(([markup])=>markup.includes('data-node="'+id+'"'))
  assert.ok(match, 'missing card '+id)
  return match[0]
}

test('graph preserves skip dependencies, pin state, escaped names and mobile labels', () => {
  const {html} = render([[], [1], [1,2], [1,2], []])
  assert.doesNotMatch(html, /<检查>/)
  assert.match(html, /&lt;检查/)
  assert.match(card(html,'T03'), /aria-pressed="true"/)
  assert.doesNotMatch(card(html,'T01'), /kr-dim/)
  assert.match(card(html,'T05'), /kr-dim/)
  for (const id of ['T03','T04']) {
    assert.match(card(html,id), /kr-mobiledeps[^>]*>前置 T01.*T02/)
  }
})

for (const [name, rows] of [
  ['five levels', [[],[1],[2],[3],[4]]],
  ['eleven parallel cards', [[], ...Array.from({length:11}, ()=>[1])]],
  ['twenty-five cards', [...Array.from({length:9}, ()=>[]),
    ...Array.from({length:8}, ()=>[1,2]), ...Array.from({length:8}, ()=>[10,11])]]
]) {
  test(name+' retain readable dependencies without drawing a dense diagram', () => {
    const {html} = render(rows)
    assert.equal((html.match(/data-node="/g)||[]).length, rows.length)
    assert.doesNotMatch(html, /data-edge=|kr-wires/)
    rows.forEach((deps,i)=>{
      if (!deps.length) return
      const markup = card(html,'T'+String(i+1).padStart(2,'0'))
      assert.match(markup,/前置/)
      for (const n of deps) assert.ok(markup.includes('T'+String(n).padStart(2,'0')))
    })
  })
}

// Use fixed card rectangles to check routing without starting a browser.
test('cross-column links bypass the middle column without connecting isolated cards', () => {
  const {f,st} = render([[], [1], [1,2], [1,2], []])
  const cards = f.tasks.map((task,i)=>({
    dataset:{node:task.id},
    getBoundingClientRect:()=>({x:task.group*250, y:70+i*90, width:190, height:70})
  }))
  const svg = {}
  const canvas = {
    getBoundingClientRect:()=>({x:0,y:0,width:690,height:600}),
    querySelector:()=>svg,
    querySelectorAll:()=>cards
  }
  const {wire} = ui({
    el:()=>({querySelector:()=>canvas}),
    getComputedStyle:()=>({display:'block',columnGap:'60px'}),
    fill:(target,value)=>{target.innerHTML=value}
  })
  wire(f,st)
  const edges = [...svg.innerHTML.matchAll(/data-edge="([^"]+)"[^>]*><path d="([^"]+)"/g)]
  assert.deepEqual(edges.map(e=>e[1]).sort(), ['T01-T02','T01-T03','T01-T04','T02-T03','T02-T04'])
  const across = edges.filter(e=>/^T01-T0[34]$/.test(e[1]))
  for (const [, ,route] of across) assert.match(route,/ V[\d.]+ .* H[\d.]+ /)
  assert.equal(new Set(across.map(e=>e[2])).size, 2)
})

test('an observed early start reports actual work and the unmet prerequisite',()=>{
  const f=buildFlow([
    {type:'plan',task:'T01',ms:0},
    {type:'plan',task:'T02',deps:['T01'],ms:0},
    {type:'start',task:'T02',agent:'A01',ms:1}
  ],2)
  const html=graph(f,{focus:'T02',mode:'zerg'})
  assert.match(card(html,'T02'),/执行中 · 前置未验收/)
  assert.equal(f.unmet,1)
})
