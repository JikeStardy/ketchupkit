const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const test = require('node:test')

const source = fs.readFileSync(path.join(__dirname, '../assets/graph.js'), 'utf8')
const dag = vm.runInNewContext(source + '\ndag', {
  pick: '', esc: value => value, labels: {ok: '已验收'}, tone: () => '', status: () => '已验收'
})

function render(rows, width = 768) {
  const tasks = rows.map((deps, index) => ({
    id: 'T' + (index + 1), name: '核查', deps: deps.map(n => 'T' + n), status: 'ok'
  }))
  return dag({tasks}, width)
}

test('skip edges have separate horizontal and vertical tracks', () => {
  const html = render([[], [1], [1, 2], [1, 2]])
  const paths = [...html.matchAll(/data-edge="T1:T[34]" d="M[\d.]+ [\d.]+ H(\d+) V(\d+) H(\d+) V/g)]
  assert.equal(paths.length, 2)
  for (const index of [1, 2, 3]) {
    assert(Math.abs(Number(paths[0][index]) - Number(paths[1][index])) >= 7)
  }
  assert.equal((html.match(/class="link-tip/g) || []).length, 5)
  assert.equal((html.match(/ C[\d.]+ /g) || []).length, 3)
})

test('overflowing a gutter preserves dependencies as readable text', () => {
  const html = render([[], [1], ...Array.from({length: 5}, () => [1, 2])])
  assert.equal((html.match(/<small>依赖 T1、T2<\/small>/g) || []).length, 5)
  assert(!html.includes('data-edge'))
})
