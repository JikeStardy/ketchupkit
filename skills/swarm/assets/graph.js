function dag(f, w) {
  const tasks = new Map(f.tasks.map(task => [task.id, task]));
  const children = new Map(f.tasks.map(task => [task.id, []]));
  for (const task of f.tasks) {
    for (const dep of task.deps) children.get(dep)?.push(task.id);
  }
  const independent = [], groups = [], depth = new Map();
  const queue = f.tasks.filter(task => !task.deps.length);
  const pending = new Map(f.tasks.map(task => [task.id, task.deps.length]));
  for (const task of queue) {
    const next = children.get(task.id);
    if (!next.length && !task.deps.length) {
      independent.push(task);
      continue;
    }
    const level = depth.get(task.id) || 0;
    if (!groups[level]) groups[level] = [];
    groups[level].push(task);
    for (const id of next) {
      depth.set(id, Math.max(depth.get(id) || 0, level + 1));
      pending.set(id, pending.get(id) - 1);
      if (!pending.get(id)) queue.push(tasks.get(id));
    }
  }
  const focused = tasks.get(pick) || f.tasks.find(task => task.agent && task.agent === pick);
  const related = new Set(focused ? [...focused.deps, ...children.get(focused.id)] : []);
  const heading = i => i === 0 ? '前置任务' : '第 ' + (i + 1) + ' 层';
  function card(task, stacked) {
    const selected = task === focused;
    const deps = task.deps;
    const context = stacked && deps.length
      ? '<small>依赖 ' + deps.map(id => esc(id)).join('、') + '</small>' : '';
    const label = [task.id, task.name, labels[task.status], task.agent,
      deps.length ? '依赖 ' + deps.join('、') : ''].filter(Boolean).join(' · ');
    return `<button type="button" class="${stacked ? 'entry' : 'node'}${related.has(task.id) ? ' adjacent' : ''}"
      data-id="${esc(task.id)}" aria-pressed="${selected}" title="${esc(label)}" aria-label="${esc(label)}"
      style="${tone(task.status)}">
      <span class="nm"><bdi>${esc(task.name)}</bdi><span class="mono">${esc(task.id)}</span></span>
      <span class="btm">${status(task.status)}<span class="mono">${esc(task.agent || '')}</span></span>
      ${context}</button>`;
  }
  function section(title, list) {
    return `<div class="section-title">${title} · ${list.length}</div><div class="group">${list.map(task => card(task, true)).join('')}</div>`;
  }
  const rest = independent.length ? section('独立任务', independent) : '';
  const cols = groups.length;
  const margin = Math.min(48, Math.round(w * .04));
  const compact = w < 660;
  const bh = compact ? 76 : 84;
  const bw = Math.min(194, Math.floor((w - 2 * margin - 44 * (cols - 1)) / Math.max(cols, 1)));
  const stack = html => `<div class="graph-layers"><div class="stack">${html}${rest}</div></div>`;
  if (queue.length !== tasks.size) return stack(section('依赖待核查', f.tasks.filter(t => !independent.includes(t))));
  if (!cols || w < 478 || bw < 132 || groups.some(group => group.length > 8)) {
    return stack(groups.map((group, i) => section(heading(i), group)).join(''));
  }

  const positions = new Map(), boxes = [], headers = [], wires = [];
  const pitch = bh + 15;
  // Reserve separate vertical lanes in each gutter, shared by departing
  // and arriving bypasses. Leave room for the arrowhead at the right.
  const lanes = Array(cols).fill(0);
  let bypasses = 0;
  for (const task of queue) {
    const end = depth.get(task.id);
    for (const dep of task.deps) {
      const start = depth.get(dep) || 0;
      if (end > start + 1) {
        lanes[start]++;
        lanes[end - 1]++;
        bypasses++;
      }
    }
  }
  if (lanes.some(count => count > 4) || bypasses > 16) {
    return stack(groups.map((group, i) => section(heading(i), group)).join(''));
  }
  const stride = (w - 2 * margin - bw) / (cols - 1);
  const used = Array(cols).fill(0);
  const lane = level => margin + Math.round(level * stride) + bw + 8 + 7 * used[level]++;
  const gridHeight = Math.max(...groups.map(group => group.length)) * pitch + 54;
  let track = gridHeight - 9;
  const height = gridHeight + Math.max(0, bypasses - 1) * 7;
  groups.forEach((group, i) => {
    const x = Math.round(margin + i * stride);
    headers.push(`<div class="stage-name" style="left:${x + bw / 2}px">${heading(i)} <b>${group.length}</b></div>`);
    group.forEach((task, j) => {
      const y = Math.round(44 + (gridHeight - 44 - pitch * group.length) / 2 + j * pitch);
      positions.set(task.id, {x, mid: y + bh / 2, level: i});
      boxes.push(`<div class="graph-slot" style="width:${bw}px;height:${bh}px;left:${x}px;top:${y}px">${card(task, false)}</div>`);
    });
  });
  const byHeight = (a, b) => positions.get(a).mid - positions.get(b).mid;
  for (const list of children.values()) list.sort(byHeight);
  const port = (j, count) => ((j + 1) / (count + 1) - .5) * (bh - 14);
  for (const dest of queue) {
    const b = positions.get(dest.id);
    dest.deps.slice().sort(byHeight).forEach((id, j) => {
      const a = positions.get(id), out = children.get(id);
      const x1 = a.x + bw + 1, x2 = b.x - 8;
      const y1 = a.mid + port(out.indexOf(dest.id), out.length);
      const y2 = b.mid + port(j, dest.deps.length);
      const bend = Math.round((x2 - x1) * .48);
      // Bypass intermediate columns below their lowest card.
      const path = b.level === a.level + 1
        ? `M${x1} ${y1} C${x1+bend} ${y1},${x2-bend} ${y2},${x2} ${y2}`
        : `M${x1} ${y1} H${lane(a.level)} V${track} H${lane(b.level - 1)} V${y2} H${x2}`;
      if (b.level > a.level + 1) track += 7;
      const selected = focused === dest || focused === tasks.get(id);
      const cls = (tasks.get(id).status === 'ok' ? ' accepted' : ' blocked') + (selected ? ' chosen' : '');
      const edge = `<path class="sz-link${cls}" data-edge="${esc(id)}:${esc(dest.id)}" d="${path}"/><path class="link-tip${cls}" d="M${x2-1} ${y2-4}l7.5 4-7.5 4Z"/>`;
      if (selected) wires.push(edge);
      else wires.unshift(edge);
    });
  }
  return `<div class="graph-layers"><div class="diagram ${compact ? 'small-diagram' : ''}" style="height:${height}px">
    ${headers.join('')}<svg class="wire" aria-hidden="true" width="100%" height="${height}">${wires.join('')}</svg>
    ${boxes.join('')}</div>${rest ? '<div class="stack">' + rest + '</div>' : ''}</div>`;
}
