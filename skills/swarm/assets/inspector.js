function details(f) {
  const agents = new Map(f.nodes.map(a => [a.id, a]));
  const tasks = new Map(f.tasks.map(t => [t.id, t]));
  const agent = agents.get(pick);
  const selected = agent || tasks.get(pick);

  function link(node, title = node.name, state = node.status) {
    return `<button type="button" class="dep" data-id="${esc(node.id)}">
      <span class="mono">${esc(node.id)}</span><span class="inspect-name">${esc(title)}</span>
      ${status(state)}${ico('chev', 13)}</button>`;
  }

  function group(title, nodes, count = nodes.length) {
    if (!nodes.length) return '';
    return `<div class="flow"><div class="sided"><h3>${title}</h3><small>${count}</small></div>
      ${nodes.map(node => link(node)).join('')}</div>`;
  }

  function row(label, value) {
    return `<div class="trow"><small>${label}</small><span class="mono">${value}</span></div>`;
  }

  function assessment(record) {
    if (!record) return '';
    const fields = [
      ['目的', record.purpose && purposeLabel(record.purpose)],
      ['方向', record.direction],
      ['贡献', record.contribution && contributionLabel(record.contribution)],
      ['取舍', record.decision && decisionLabel(record.decision)],
      ['依据', record.reason]
    ];
    const rows = fields.filter(([, value]) => value)
      .map(([label, value]) => `<dt>${label}</dt><dd>${esc(value)}</dd>`).join('');
    return rows ? `<dl class="assessment">${rows}</dl>` : '';
  }

  if (!selected) {
    return `<div class="meta">${ico('eye', 15)}本轮概览</div>
      <h2 class="heading">${f.done} / ${f.total} 已验收</h2>
      <div class="desc">${f.active} 位代理运行中 · ${f.returned} 项待验收</div>` +
      group('任务', f.tasks) + group('代理', f.nodes);
  }

  const n = selected;
  const owner = agent || agents.get(n.agent);
  const configFor = run => [run?.model, run?.effort].filter(Boolean).map(esc).join(' · ');
  const config = configFor(n.runs.at(-1));
  let html = `<div class="sided"><span class="meta">${ico('eye', 15)}正在查看</span>
    ${status(n.status, 'state')}</div><h2 class="heading">${agent ? '代理' : '任务'} ${esc(n.id)}</h2>
    <div class="desc">${esc(n.name)}</div>`;
  if (!agent && owner) html += link(owner, '执行代理');
  if (config) html += `<div class="desc mono">${config}</div>`;
  const current = agent ? n.runs.at(-1) : n;
  html += assessment(current);
  const result = current?.summary;
  if (result) html += `<div class="result-note" style="${tone(n.status)}">
    <b>${n.status==='fail'?'未通过原因':'结果摘要'}</b><p>${esc(result)}</p></div>`;

  if (n.runs.length) {
    let tools = 0, messages = 0, checks = 0, elapsed = 0;
    for (const r of n.runs) {
      tools += r.tools;
      messages += r.messages;
      checks += r.checks;
      elapsed += (r.active ? ms : r.until) - r.from;
    }
    const kind = {tool:'工具调用', message:'消息', check:'检查'}[n.lastKind];
    html += `<div class="note"><div class="meta">${ico('clock', 14)}${kind || '最近更新'} · ${dur(n.lastMs)}</div>
      工具 ${tools} · 消息 ${messages} · 检查 ${checks}</div>`;
    html += `<div class="flow"><div class="sided"><h3>${agent ? '代理回合' : '执行记录'}</h3>
      <small>累计 ${dur(elapsed)}</small></div>`;
    n.runs.forEach((r, i) => {
      const target = agent ? tasks.get(r.task) : agents.get(r.agent);
      const label = agent ? (i ? '复用 ' + i : '首次') : '第 ' + (i + 1) + ' 次';
      html += row(label, dur(r.from) + ' → ' + (r.active ? '当前' : dur(r.until)));
      if (target) html += link(target, r.name, r.status);
      if (i < n.runs.length - 1) {
        if (configFor(r) && configFor(r) !== config) html += row('配置', configFor(r));
        html += assessment(r);
      }
      if (r.summary && (i !== n.runs.length-1 || !result)) {
        html += `<p class="past-result">${label} · ${labels[r.status]} · ${esc(r.summary)}</p>`;
      }
    });
    html += '</div>';
  }
  if (!agent) {
    const before = n.deps.map(id => tasks.get(id)).filter(Boolean);
    const passed = before.filter(t => t.status === 'ok').length;
    html += group('前置任务', before, `${passed} / ${before.length} 已验收`);
    html += group('下游任务', f.tasks.filter(t => t.deps.includes(n.id)));
  }
  return html;
}
