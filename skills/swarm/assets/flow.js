// Each batch starts after the preceding batch's last row. A batch barrier
// constrains the layout only. It never becomes a recorded dependency.
function flowGroups(tasks, lookup, batches) {
  const pending = new Map();
  const queue = [];
  let forward = false;
  for (const task of tasks) {
    if (task.deps.some(id => lookup.get(id)?.batch > task.batch)) forward = true;
    const degree = task.deps.reduce((n,id) => n + Number(lookup.has(id)), 0);
    pending.set(task.id, degree);
    if (!degree) queue.push(task);
  }
  // Resolve actual edges before adding batch offsets, including forward refs.
  const heights = Array(batches).fill(1);
  for (let i = 0; i < queue.length; i++) {
    heights[queue[i].batch] = Math.max(heights[queue[i].batch], queue[i].group + 1);
    const task = queue[i];
    for (const id of task.outgoing) {
      const next = lookup.get(id);
      pending.set(id, pending.get(id) - 1);
      if (forward || next.batch === task.batch) next.group = Math.max(next.group, task.group + 1);
      if (!pending.get(id)) queue.push(next);
    }
  }
  // A dependency on a later batch overrides chronological layout.
  const offsets = [0];
  for (let i = 1; i < batches; i++) offsets.push(forward ? 0 : offsets[i-1] + heights[i-1]);
  const groups = [];
  for (const task of tasks) {
    // Cycles have no topological order. Keep unresolved records visible.
    task.group = offsets[task.batch] + (pending.get(task.id) ? 0 : task.group);
    if (!groups[task.group]) groups[task.group] = [];
    groups[task.group].push(task);
  }
  return groups;
}

function buildFlow(events, ms) {
  const f = buildFrame(events, ms);
  const lookup = new Map(f.tasks.map(task => [task.id, task]));
  const stages = [], links = [], es = [];
  const assignments = new Map();
  let batches = 0, reuse = 0, unmet = 0, abortCount = 0;
  for (const task of f.tasks) {
    Object.assign(task, {history:[], outgoing:[], waiting:[], discoveries:[], group:0});
    reuse += task.runs.length;
  }
  for (const event of events) {
    if (event.ms > ms) continue;
    const prior = es.at(-1);
    es.push(event);
    if (event.type === 'stage') stages.push(event);
    if (event.type === 'cancel') abortCount++;
    const previous = assignments.get(event.agent);
    const task = lookup.get(event.task || previous);
    if (!task) continue;
    if (event.type === 'plan') {
      if (prior?.type !== 'plan') batches++;
      task.batch = batches - 1;
      task.plan = event;
      task.stageName = stages.at(-1)?.name;
      task.origin = event.origin || '';
      lookup.get(task.origin)?.discoveries.push(task.id);
      for (const id of task.deps) {
        const source = lookup.get(id);
        const blocked = source?.status !== 'ok';
        source?.outgoing.push(task.id);
        links.push({from:id,to:task.id,blocked});
        if (blocked) {
          task.waiting.push(id);
          unmet++;
        }
      }
    } else if (event.type === 'start') {
      task.prev = previous !== task.id ? previous : undefined;
      assignments.set(event.agent,task.id);
    }
    task.history.push(event);
  }
  const groups = flowGroups(f.tasks, lookup, batches);
  const last = es.at(-1);
  return {...f, lookup, groups, batches, stages, links, edges:links.length, unmet,
    es, index:es.length, ms, last, seq:last?.seq || 0, abortCount,
    agents:f.nodes.length, reuse:reuse-f.nodes.length, running:f.active, accepted:f.done,
    ready:f.tasks.filter(t=>t.status==='ready'), waiting:f.tasks.filter(t=>t.status==='wait'),
    failed:f.tasks.filter(t=>t.status==='fail'), reviewing:f.tasks.filter(t=>t.status==='rev'),
    activeTasks:f.tasks.filter(t=>t.status==='run')};
}

function traceSet(f, id, sameAgent) {
  const task = f.lookup.get(id);
  const result = new Set();
  if (!task) return result;
  result.add(id);
  if (sameAgent) {
    const agents = new Set(typeof sameAgent === 'string' ? [sameAgent] : task.runs.map(run => run.agent).filter(Boolean));
    for (const worker of f.nodes) {
      if (agents.has(worker.id)) for (const run of worker.runs) result.add(run.task);
    }
    return result;
  }
  for (const direction of ['deps','outgoing']) {
    const todo = [task];
    const seen = new Set([id]);
    while (todo.length) {
      for (const other of todo.pop()[direction]) {
        if (seen.has(other) || !f.lookup.has(other)) continue;
        seen.add(other);
        result.add(other);
        if (f.edges <= 9) todo.push(f.lookup.get(other));
      }
    }
  }
  return result;
}
