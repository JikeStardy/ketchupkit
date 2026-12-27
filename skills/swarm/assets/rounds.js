const drawTurns = (() => {
  function clock(value) {
    if (value < 1000) return Math.floor(value) + ' ms'
    if (value < 60000) return Math.floor(value / 100) / 10 + ' s'
    return dur(value)
  }

  function axis(span, width, position) {
    const ticks = []
    const target = span / Math.max(2, Math.min(8, Math.floor((width - 204) / 86)))
    const unit = 10 ** Math.floor(Math.log10(target))
    const step = Math.max(1, [1, 2, 2.5, 5, 10].find(n => n * unit >= target) * unit)
    for (let t = 0; t < span * (width >= 630 ? .80 : .68); t += step) {
      ticks.push(`<span class="tt-tick" style="left:${position(t)}">${clock(t)}</span>`)
    }
    return `<span class="tt-axis">${ticks.join('')}<span class="tt-now">${clock(span)}</span></span>`
  }

  return (frame, ms, end, pick, width) => {
    if (!frame.nodes.length) return '<div class="tt-wrap tt-empty">等待代理启动</div>'
    const compact = width < 490
    const position = time => 100 * Math.min(1, Math.max(0, time / Math.max(ms, 1))) + '%'
    const duration = run => Math.max(0, (run.active ? ms : run.until) - run.from)
    const names = new Map(frame.tasks.map(task => [task.id, task.name]))
    const rows = frame.nodes.map(node => {
      const last = node.runs.at(-1)
      return {node, last, elapsed: last ? duration(last) : 0}
    })
    const head = compact
      ? '<span>代理</span><span>首轮启动</span><span>本轮耗时 ↓</span><span>状态</span>'
      : `<span>代理</span>${axis(ms, width, position)}<span>本轮耗时</span>`
    if (compact) rows.sort((a,b) => b.elapsed - a.elapsed || a.node.id.localeCompare(b.node.id))

    const buttons = rows.map(({node, last, elapsed}) => {
      const id = esc(node.id)
      const count = node.runs.length
      const round = count ? '第 ' + count + ' 回合' : ''
      const time = last ? clock(elapsed) : '—'
      const start = last ? clock(node.runs[0].from) : '—'
      const task = esc((last && names.get(last.task)) || node.name || node.task || '—')
      const tools = last ? '工具 ' + last.tools : ''
      const state = esc(labels[node.status])
      const label = [id, state, round, task, tools, '首轮启动 ' + start, '本轮耗时 ' + time].join(' ')
      const reuse = count > 1 ? `<span class="tt-recycle"><i class="dia"></i>${round}</span>` : ''
      let content
      if (compact) {
        content = `<span>${start}</span><span>${time}</span><span class="tt-state">${state}</span>
          <span class="tt-task">${task}</span><span class="tt-tools">${tools}</span>`
      } else {
        const bars = node.runs.map((run,index) => {
          const style = `${tone(run.status)};left:${position(run.from)};width:${position(duration(run))}`
          return `<span class="tt-bar" style="${style}">${index ? '<span class="tt-diamond"></span>' : ''}</span>`
        }).join('')
        content = `<span class="tt-track">${bars}<span class="tt-round">${round} · ${task}</span></span>
          <span class="tt-state">${time}<small>${state} · ${tools}</small></span>`
      }
      return `<button type="button" class="tt-row" data-id="${id}" data-status="${esc(node.status)}"
        style="${tone(node.status)}" aria-pressed="${pick === node.id}" aria-label="${label}" title="${label}">
        <span>${id}${compact ? reuse : ''}</span>${content}</button>`
    })
    return `<div class="tt-wrap${compact ? ' tt-small' : ''}"><div class="tt-head">${head}</div>${buttons.join('')}</div>`
  }
})();
