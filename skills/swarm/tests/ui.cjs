const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const sources = ['icons','frame','flow','graph','overview','rounds','inspector']
  .map(name => fs.readFileSync(path.join(__dirname, '../assets', name+'.js'), 'utf8'))
  .join('\n');

function ui(globals = {}) {
  return vm.runInNewContext(sources+'\n({buildFrame, buildFlow, inspector, graph, traceSet, wire, timeline})', globals);
}

module.exports = {ui, ...ui()};
