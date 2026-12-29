---
name: swarm
description: "按需用 Codex 原生子代理分工，支持指定人数、模型、推理强度和临时看板。用于 $swarm 或要求现在分工执行的任务。未点名入口且明确要求持续满并发时用 zerg。仅问用法、拟提示词、禁止委派或指定 pstack:swarm 时跳过。"
---

# Swarm

先读[共用派工规则](references/coordination.md)。主代理负责到底。**每到新阶段先按最终验收重拆缺口**，独做或全员交回后也一样。

独立交付能缩短关键路径或减少漏验就立即分工，优先复用。串行时记下重评条件。指定人数或委派照办。遵守 `ketchupkit.max_parallel`。仅首次派工前按[看板流程](references/dashboard.md)执行 `start --mode swarm`，`ketchupkit.dashboard = off` 且未明确开启时跳过看板。

- `$swarm 修复导出并验证兼容性` → 复现后按根因分工，接口稳定时再看能否独立复验。
- `$swarm -n 2 -m model-a@high 只读核对 6 份材料` → 两人分担，逐份验收。
- `$swarm --keep 1h 最多 3 路评审` → 按需派，回放一小时。

点名 Swarm 要求开满则首轮用满有效并发，要求持续补位则仅采用 [Zerg 的持续调度](../zerg/SKILL.md#持续调度)，沿用原清单、范围和看板。缺少同级 Zerg 时说明并提示同作用域补装。
