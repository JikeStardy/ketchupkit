# Swarm 与 Zerg 临时看板

按[偏好](coordination.md)执行。只读审查不写项目。启动失败简报后继续调度。点击任务流或时间轴查看详情和复用。

## 首次派工前

`$D` 为本文相对路径 `../scripts/dashboard.py` 的绝对路径，`$RUN` 为返回编号。全程只启动一次。Zerg 改用 `--mode zerg`。

主代理核实并脱敏，仅发公开单行短句。禁传原话、材料名、路径、链接、命令、提示词、工具输出、文件内容、个人信息或凭据。过滤有限，必要时只写核验状态。

```sh
python3 -B "$D" start --mode swarm --title '导出修复' --plan - <<'JSON'
[
 {"id":"T01","name":"复现失败","agent":"repro","purpose":"explore","direction":"核实空输入异常"},
 {"id":"T02","name":"复验导出","agent":"repro","deps":["T01"],"purpose":"verify","direction":"复验原失败"}
]
JSON
```

按实际接手顺序登记，`agent` 匹配原生 `task_name` 或复用目标末段，`deps` 只列必须先验收的任务。归属未定留待补派，无清单省略 `--plan -`，按启动顺序匿名编号。新派工应填方向 `direction` 1–64 字，`purpose` 选 execute 执行、batch 批量、explore 探索或 verify 复核。

核对 mode、source、run、keepSeconds，立即仅向当前用户发完整 url 的 Markdown 链接和回放时长，无需打开或等待。可加 `--keep 10m`，支持 s/m/h，整数按秒，范围 0–86400 秒。`--keep 0` 提供实时看板，收尾立即回收。

## 随调度更新

`source=codex` 自动记录当前父回合与直接子代理的回合、工具活动、进度计数、交回和中断。全表指定代理时仅跟踪表内人选。勿重复上报。采集有延迟，状态不明时用 `python3 -B "$D" status "$RUN"` 核对交回，缺失时核实原生回执再补记。

`source=manual` 时明示仅随上报刷新（自动降级 degraded=true，主动 --manual 为 false）。按事实依次报 `{"type":"start","agent":"repro","task":"T01"}`、activity（同代理，kind=check）、`return` 或取消时的 `cancel`。

`emit` 接收单对象或数组。仅在阶段实质切换或暂缓并发时同批加入独立的 `stage`，不带 task，不作心跳。name 必填 1–32 字，reason 说明为何暂缓，next 说明何时重评，两者各 1–80 字或同时省略。后续 start 清除旧理由与重评条件，保留阶段名。只发 name 可清除旧理由。连续相同阶段快照合并，最多 2000 条。旧版不支持或阶段记录达上限导致整批被拒时，去掉 stage 重报其余事件，继续调度。

```sh
printf '%s\n' '[{"type":"accept","task":"T01","summary":"空输入稳定触发异常","contribution":"evidence","decision":"adopted","reason":"纳入回归测试"},{"type":"stage","name":"接口集成","reason":"共享文件由主代理合并","next":"接口冻结后复查兼容性"}]' | python3 -B "$D" emit "$RUN"
```

- 新增或改派前发 `plan`，id 改 task。动态补查必要时用 `origin` 指向单个已登记任务编号，触发事实写入 direction，变化写入验收 summary/reason。origin 不影响 deps，严禁按时序推断。等待外部条件时同步发 `block`，条件满足且前置验收通过发 `ready`。
- 独立首答组收齐或确认无法收齐后才公开取舍。通过用 `accept` 一次填齐核实结果 summary（1–160 字）、contribution、decision 和依据 reason（1–120 字）。合格建议也可不采纳。
- contribution 选 evidence 证据、alternative 备选、counterexample 反例、verification 复核、delivery 交付、duplicate 重复或 gap 缺口。decision 选 adopted 已采纳、merged 已合并、reserved 保留或 rejected 未采纳。
- 未通过用 `fail` 只附 summary，可补原生失败缺失的摘要。返工先 fail 再 ready，重新验收。更正已发布结果建关联新任务。

## 最后答复前

无人执行且不再补派，主代理核验后封存。全部通过用 complete，失败、阻塞或验收未通过用 failed，保留真实状态。留回放时首次封存可填已核实的 conclusion（1–160 字）和 revisit（1–120 字），仅这两键，可缺一。均缺或旧版不支持时省略 `--review -`，在答复中说明结论。拒绝后查状态再修正重试。摘要仅见封存 state，不可改写。

```sh
printf '%s\n' '{"conclusion":"修复空输入导出","revisit":"旧格式读取失败时复查兼容性"}' | python3 -B "$D" seal "$RUN" --reason complete --review -
```

核对 `phase=replay`、`active=0`，最终答复附原链接和 `expiresLocal` 本地到期时间。只读回放不续期，无需等待或再清理。零保留核对 `closed=true`，省略链接。取消或要求立即清除用 `python3 -B "$D" finish "$RUN" --reason cancelled`，异常无法封存改用 failed，核对关闭。勿按进程名批量终止。

Python 3.9+ 标准库，本机随机端口与路径，私有套接字，事件仅驻内存。实时默认闲置 30 分钟或累计 12 小时退出（`--idle`、`--ttl` 按秒，最长 86400）。父回合正常结束且全部通过可自动封存，其余未封存轮次随结束、切换或取消关闭。关网页不回收，到期释放端口和套接字，进程终止或重启会提前失效。
