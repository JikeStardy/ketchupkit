function buildFrame(events, ms) {
  const agents = new Map();
  const tasks = new Map();
  const states = {return:'rev', accept:'ok', fail:'fail', cancel:'fail', block:'wait', ready:'ready'};
  const counters = {tool:'tools', message:'messages', check:'checks'};
  const dependents = new Map();
  const pending = new Map();
  const buckets = {ready:'dispatch', run:'work', rev:'review'};
  let stage = null;
  let active = 0;
  let peak = 0, peakSeq = 0;

  function accrue(item, at) {
    const bucket = buckets[item.status];
    if (bucket) item.timing[bucket] += at - item.since;
    if (item.status === 'wait') {
      item.timing[item.blocked ? 'blocked' : 'deps'] += at - item.since;
    }
  }

  function transition(item, status, at, blocked = false) {
    if (status === 'ready' && pending.get(item.id)) status = 'wait';
    if (item.status === status && item.blocked === blocked) return;
    accrue(item, at);
    const wasAccepted = item.status === 'ok';
    item.status = status;
    item.blocked = blocked;
    item.since = at;
    if (wasAccepted === (status === 'ok')) return;

    // Only acceptance changes can release or requeue dependent tasks.
    for (const next of dependents.get(item.id) || []) {
      pending.set(next.id, pending.get(next.id) + (wasAccepted ? 1 : -1));
      if (next.status === 'ready' || (next.status === 'wait' && !next.blocked)) {
        transition(next, 'ready', at);
      }
    }
  }

  function copyPlan(source, target) {
    if (source.purpose) target.purpose = source.purpose;
    if (source.direction) target.direction = source.direction;
  }

  function clearReview(target) {
    delete target.contribution;
    delete target.decision;
    delete target.reason;
  }

  function touch(node, event) {
    node.lastMs = event.ms;
    node.lastKind = event.kind || event.type;
  }

  function stop(run, at) {
    if (!run?.active) return;
    run.active = false;
    run.until = at;
    active--;
  }

  for (const event of events) {
    const {type, task, agent, ms:at} = event;
    if (at > ms) continue;
    if (type === 'stage') {
      stage = event;
      continue;
    }
    if (type === 'start' && stage?.reason) stage = {name:stage.name, seq:stage.seq};
    if (type === 'plan') {
      const planned = {
        id:task, name:event.name || task, deps:event.deps || [], agent:agent || '',
        runs:[], failures:[], timing:{deps:0, dispatch:0, work:0, review:0, blocked:0},
        since:at, blocked:false, status:'ready', lastMs:at, lastKind:type
      };
      let missing = 0;
      for (const id of planned.deps) {
        if (!dependents.has(id)) dependents.set(id, []);
        dependents.get(id).push(planned);
        if (tasks.get(id)?.status !== 'ok') missing++;
      }
      pending.set(task, missing);
      if (missing) planned.status = 'wait';
      copyPlan(event, planned);
      tasks.set(task, planned);
      continue;
    }

    const item = tasks.get(task || agents.get(agent)?.task);
    if (!item) continue;
    let run = item.runs.at(-1);
    if (type === 'start') {
      stop(run, at);
      let worker = agents.get(agent);
      if (!worker) {
        worker = {id:agent, deps:[], runs:[], model:'', effort:''};
        agents.set(agent, worker);
      }
      const previous = worker.runs.at(-1);
      if (previous?.active) {
        stop(previous, at);
        previous.status = 'idle';
        transition(tasks.get(previous.task), 'ready', at);
      }
      item.agent = agent;
      item.name = event.name || item.name;
      transition(item, 'run', at);
      delete item.summary;
      clearReview(item);
      item.cancelled = false;
      worker.task = item.id;
      worker.model = event.model || '';
      worker.effort = event.effort || '';
      run = {
        task:item.id, name:item.name, agent, from:at, until:ms, active:true,
        model:worker.model, effort:worker.effort,
        status:'run', tools:0, messages:0, checks:0, cancelled:false
      };
      copyPlan(item, run);
      item.runs.push(run);
      worker.runs.push(run);
      active++;
      if (active > peak) {
        peak = active;
        peakSeq = event.seq;
      }
    } else if (type === 'activity') {
      if (!run?.active || (agent && agent !== run.agent)) continue;
      const counter = counters[event.kind];
      if (counter) run[counter]++;
    } else if (type === 'summary') {
      if (event.summary && ['ok','fail'].includes(item.status)) {
        if (item.status === 'fail' && !item.cancelled && item.failures.length) {
          item.failures.at(-1).summary = event.summary;
        }
        item.summary = event.summary;
        if (run) run.summary = event.summary;
      }
      continue;
    } else {
      if (type === 'block' && run?.active) run.status = 'wait';
      stop(run, at);
      transition(item, states[type], at, type === 'block');
      if (type === 'fail') {
        item.failures.push({
          seq:event.seq, ms:at, agent:agent || run?.agent || item.agent, summary:event.summary || ''
        });
      }
      item.cancelled = type === 'cancel';
      if (event.summary) {
        item.summary = event.summary;
        if (run) run.summary = event.summary;
      } else delete item.summary;
      clearReview(item);
      if (type === 'accept' && event.contribution && event.decision && event.reason) {
        item.contribution = event.contribution;
        item.decision = event.decision;
        item.reason = event.reason;
      }
      // Queue changes affect availability, not the outcome of a finished run.
      if (run && type !== 'ready' && type !== 'block') {
        clearReview(run);
        if (item.decision) {
          run.contribution = item.contribution;
          run.decision = item.decision;
          run.reason = item.reason;
        }
        run.status = item.status;
        run.cancelled = item.cancelled;
      }
    }
    touch(item, event);
    if (run) {
      const worker = agents.get(run.agent);
      // Reviewing an earlier task must not replace the worker's current assignment.
      if (worker.runs.at(-1) === run) {
        worker.status = item.status === 'ready' ? 'idle' : item.status;
        worker.cancelled = item.cancelled;
        touch(worker, event);
      }
    }
  }

  const nodes = [...agents.values()];
  for (const worker of nodes) {
    const latest = worker.runs.at(-1);
    Object.assign(worker, {
      task:latest.task, name:latest.name
    });
  }
  let done = 0;
  let returned = 0;
  for (const item of tasks.values()) {
    accrue(item, ms);
    if (item.status === 'ok') done++;
    if (item.status === 'rev') returned++;
  }
  return {nodes, stage, tasks:[...tasks.values()], kind:'turn', active, done, total:tasks.size, returned, peak, peakSeq};
}
