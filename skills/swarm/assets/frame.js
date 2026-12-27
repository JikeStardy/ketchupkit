function buildFrame(events, ms) {
  const agents = new Map();
  const tasks = new Map();
  const states = {return:'rev', accept:'ok', fail:'fail', cancel:'fail', block:'wait', ready:'ready'};
  const counters = {tool:'tools', message:'messages', check:'checks'};
  let active = 0;
  let peak = 0, peakSeq = 0;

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
    if (type === 'plan') {
      const planned = {
        id:task, name:event.name || task, deps:event.deps || [], agent:agent || '',
        runs:[], status:'ready', lastMs:at, lastKind:type
      };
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
        tasks.get(previous.task).status = 'ready';
      }
      item.agent = agent;
      item.name = event.name || item.name;
      item.status = 'run';
      delete item.summary;
      clearReview(item);
      item.cancelled = false;
      worker.task = item.id;
      worker.model = event.model || worker.model;
      worker.effort = event.effort || worker.effort;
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
        item.summary = event.summary;
        if (run) run.summary = event.summary;
      }
      continue;
    } else {
      if (type === 'block' && run?.active) run.status = 'wait';
      stop(run, at);
      item.status = states[type];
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
    if (item.status === 'ready' && item.deps.some(id => tasks.get(id)?.status !== 'ok')) {
      item.status = 'wait';
    }
    if (item.status === 'ok') done++;
    if (item.status === 'rev') returned++;
  }
  return {nodes, tasks:[...tasks.values()], kind:'turn', active, done, total:tasks.size, returned, peak, peakSeq};
}
