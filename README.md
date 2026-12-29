# 🍅 KetchupKit

[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE) · [安装教程](docs/installation.md)

**My secret sauce for AI agents.**

一组我日常使用的 Codex Skills。让主代理决定哪些工作值得并行、哪些假设值得挑战，并用本机看板跟踪每次派工和取舍。

## 复制给 AI 安装

把这段话复制给有本机终端权限的 Codex。

```text
请按 https://github.com/JikeStardy/ketchupkit/blob/main/docs/ai-install.md 帮我安装或检查 Codex 的 Swarm 和 Zerg。先检查已有安装，根据可用的使用记录推荐并发上限，一次问我安装范围、是否调整上限和是否启用看板。等我选择后再改配置，最后验证两个入口，并告诉我如何更新和撤销。
```

[查看安装助手指引](docs/ai-install.md) · [手动安装](docs/installation.md)。直接运行 `npx skills add JikeStardy/ketchupkit` 时请选择 Swarm 和 Zerg 两项及 Codex。CLI 只安装文件，个性化问答由 AI 执行。

## 选一个入口

| 我想做什么 | 调用 | 主代理如何收尾 |
| --- | --- | --- |
| 目标明确，尽快交付 | [`$swarm`](skills/swarm/SKILL.md) | 批量处理重复操作，按需分工，验收达标就交付 |
| 有多种解释或解法，担心漏掉关键条件 | [`$zerg`](skills/zerg/SKILL.md) | 先独立探索，再核对证据，给出首选、备选和改判条件 |
| 已有大批独立工作，希望持续补位 | [`$zerg`](skills/zerg/SKILL.md) | 按有效工作量尽快派发，谁空闲谁接下一项 |

在 Codex 对话中试试下面的调用。模型、人数和回放时间都可以省略。

```text
$swarm 修复导出失败，并补上回归测试。
$swarm -n 2 只读检查当前改动，分别核对兼容性和测试覆盖。
$zerg 最多 3 路，评估是否值得更换搜索引擎，说明什么条件会让建议改变。
$zerg --keep 1h 查清重复提交的根因，修复后验证。
```

`-n 2` 指定两名子代理。`最多 2 路` 设置并发上限。指定模型用 `-m 模型ID@推理强度`，以当前宿主支持的配置为准。详见[共用派工规则](skills/swarm/references/coordination.md)。

无论开头是否派人，主代理都会在同一目标内继续判断分工。进入新阶段、依赖解除、子代理交回、发现新证据、验收失败、压缩恢复和交付前，对照未验收项重新分工。比如两个排查任务都已交回，主代理先合并共享接口。接口稳定后，旧版兼容和新边界测试可以分头验证。若一条命令就能测完，直接整批跑即可。

分工按可独立验收的成果划分。后续工作优先交给配置匹配的空闲代理，独立复核另选新线程。关掉看板也适用。重评依靠当前主会话执行，任务停止或结束后不会在后台自行唤醒。

## 独立设计 Skill

[`$design`](skills/design/SKILL.md) 用于 UI 设计系统选型、DESIGN.md 维护和界面验收。保留已有组件与 token，按问题选择资料。

- **设计规范**覆盖 [Apple HIG、Material 3、Fluent 2、IBM Carbon、Atlassian 和 Ant Design](skills/design/references/design-systems.md)。能联网时主动查相关的最新官方文档。离线时可读随包的 18 篇布局、主题与交互笔记，以及反馈、动效、图表 3 篇专题。
- **视觉案例**按需查 [Awesome DESIGN.md](https://github.com/VoltAgent/awesome-design-md) 当前仓库，一次读一案一节。离线时可用[随包的 134 个案例](skills/design/references/awesome.md)，包括 84 份完整原文和 50 份原创设计练习。

两类资料均无需指定联网参数。明确要求离线时跳过网络请求，无法核实最新资料时会说明。

```text
$design 为当前项目建立 DESIGN.md，只写规范，不改页面。
$design 核对 Material 3 当前的列表与详情布局，说明从宽窗缩到窄窗时保留什么。
$design 离线参考 Fluent 2，为邮件工作台设计分栏与间距。
$design 只审查现有工作台的响应式和对比度，不修改代码。
$design 保留 Carbon 数据表，借鉴 Linear 展示截图的方式解释告警修复步骤。
$design 看看 Awesome DESIGN.md 最近更新了哪些案例。
$design 离线参考 Linear 的布局，只分析如何让产品截图和说明文字对齐。
```

Design 单独安装。离线环境可将整个 `skills/design/` 复制到目标项目的 `.agents/skills/design/`，保留其中的压缩包。见[独立安装与使用](docs/design.md#单独安装)。

## 安装

[完整安装教程](docs/installation.md)涵盖私有仓库访问、安装位置、更新、验证和同名冲突。请选择一种方式管理同一组技能。

### 通过 Skills CLI 安装到当前项目

在需要使用技能的项目根目录运行。需要 Node.js 22.20+、Python 3.9+ 和仓库读取权限。两项技能需一起安装。

```sh
npx skills@1.12.2 add JikeStardy/ketchupkit -p -a codex --skill swarm zerg
```

### 通过 KetchupKit 安装到个人 Codex 目录

需要 macOS 或 Linux、Python 3.9+ 和支持原生子代理的 Codex。安装器与看板只使用 Python 标准库。已有本地副本时，可以跳过克隆并直接进入仓库根目录。

```sh
git clone https://github.com/JikeStardy/ketchupkit.git
cd ketchupkit
./ketchupkit status
./ketchupkit install --dry-run
./ketchupkit install
```

默认安装至 `$CODEX_HOME/skills`，未设置环境变量时使用 `~/.codex/skills`。安装后在新会话里输入 `$swarm` 或 `$zerg`。两个入口共用一份看板，安装器始终同时检查两者。

如果已经有同名 Skill，先看 `status`。`identical, unmanaged` 表示内容相同，首次安装只登记版本和内容摘要。`conflict` 表示存在不同的本地内容，整组复制操作会停止。请先备份并对比改动，安装器没有强制覆盖开关。

可以指定隔离目录试用安装流程，命令中的 `--home` 指向 Codex 的根目录。

```sh
demo_home="$(mktemp -d)"
./ketchupkit install --home "$demo_home"
./ketchupkit status --home "$demo_home"
```

### 开发者使用软链接

在长期保留的本地仓库运行以下命令。两个入口将直接使用当前工作树，修改和切换分支都会影响下次加载。

```sh
./ketchupkit link --dry-run
./ketchupkit link
./ketchupkit status
```

`link` 会备份原有的同名技能目录。`unlink` 恢复原状。链接期间只需更新 Git 工作树。详见[开发者模式](docs/installation.md#开发者模式)。

## 更新

通过 Skills CLI 安装的用户请按[对应方式更新](docs/installation.md#更新)。以下命令仅适用于自带安装器的副本模式。

安装器从当前工作树读取文件。使用 Git 管理来源版本，更新前先检查改动。已配置远端跟踪分支的克隆可以这样更新。

```sh
git status --short
git pull --ff-only
./ketchupkit update --dry-run
./ketchupkit update
```

- 本地开发时可以跳过 `git pull`，直接从工作树同步。首次使用要先执行 `install`。
- `update` 根据文件内容检查差异，版本号不变的修改也能同步。源文件被删除后，受管理的副本也会同步移除。
- 安装记录在 `$CODEX_HOME/ketchupkit/state.json`。安装器先检查两个目录，再复制和校验。若替换时发生普通文件操作错误，会尝试还原原目录。不会自动下载代码或改动其他 Skill。
- 更新后旧目录保存在命令输出的 `transaction-*/previous-技能名` 中。需要回退时，在仓库中切换到已知可用的 Git 版本，再执行 `update --dry-run` 和 `update`。直接改动已安装文件会触发冲突保护。
- 在没有任务使用这两个 Skill 时更新。备份由使用者按需清理。

## 跟踪一次协作

实际派出子代理且未关闭看板时，主会话默认给出仅限本机访问的临时链接。直接完成的小任务和只给计划的请求会跳过看板。

| 视图 | 可以查看 |
| --- | --- |
| 任务流 | 分批派工、已登记的前置、等待与解除。点任务看交付、补查来源、取舍和证据 |
| 时间轴 | 每名代理的执行、复用、返工与等待验收。点执行条定位具体回合 |

默认打开任务流。只有 `deps` 表示必须先验收的任务。`origin` 单独记录补查来源，同一人接力、分批登记或先后启动都不会自动连线。窄屏或任务过多时用前置编号代替连线。长列表在画布内滚动，阅读上文时可点新增提示返回末尾。

两个视图共用选中项和回放位置。点峰值可跳到首次达到该并发量的事件。输入序号后按回车或逐条前后移动，同一毫秒的交回和验收也能分开看。按 Esc 解除固定。主代理上报阶段后可跳转，暂缓原因和重评条件随下次启动清除。

主会话封存时按需写入脱敏结论和重评条件，旧记录缺项留空。用户无需手动填报。一份备选方案可以通过任务验收，同时未获采纳。看板将两种状态分开记录。默认收尾后可回放 30 分钟，`--keep 0` 表示立即回收。自动采集依赖本机 Codex 事件格式，无法接入时由主会话上报。手动模式只统计已上报的工具调用。看板链接仅供本机使用，公开标签要先脱敏。详见[看板流程](skills/swarm/references/dashboard.md)。

## 仓库结构

```text
ketchupkit                 Python 安装与更新入口
skills/
  swarm/
    SKILL.md               按需协作入口
    agents/                Codex 展示信息
    references/            共用规则和看板操作说明
    scripts/               临时服务、事件采集和回放
    assets/                本地 HTML、CSS、JavaScript
    tests/                 调度事件与看板测试
  zerg/
    SKILL.md               主动探索与持续补位入口
    agents/                Codex 展示信息
  design/
    SKILL.md               设计选型、规范与验收入口
    references/            体系专题、案例指南和验收方法
    assets/                离线案例包、原创练习、索引和许可
    scripts/               案例检索与对比度检查
tests/                     安装器集成测试
.github/workflows/         GitHub 自动检查
package.json               版本、测试命令与本地打包清单
```

新增技能放在 `skills/<name>/SKILL.md`，独有资源放在各自目录下。当前安装器仅管理 Swarm 和 Zerg 这一组。引入独立技能时需要明确安装边界、依赖和测试，避免把未完成的目录自动装进用户环境。

## 开发与测试

安装使用无需 Node.js。开发测试推荐 Node.js 22+，在仓库根目录执行 `npm test`。若未设置 `SWARM_TEST_CHROME`，会跳过需要真实浏览器的测试。完整运行还需 Playwright 和 Chrome 或 Chromium 可执行文件，测试使用隔离的临时浏览器配置。

```sh
npm test
npm pack --dry-run
```

当前采用 Git 分发。`package.json` 设置了 `private: true`，尚未发布 npm 包。

## 贡献与致谢

感谢 [VoltAgent](https://github.com/VoltAgent) 和 [Awesome DESIGN.md 的贡献者](https://github.com/VoltAgent/awesome-design-md/graphs/contributors) 整理公开网站的设计分析。Design 随包保留了 [MIT 版本的 84 份原文](https://github.com/VoltAgent/awesome-design-md/tree/2f5d1079d7401716c2fc6f49a7fa4e0974c28e61/design-md)及其[版权与许可声明](skills/design/assets/VoltAgent-LICENSE.txt)。另 50 份文件注明了 [getdesign.md 的另行许可](https://getdesign.md/license)，本项目为这些条目编写了独立练习，未打包其原文。

感谢 [Google Labs DESIGN.md](https://github.com/google-labs-code/design.md) 提供结构化设计文档格式。布局、主题和交互专题参考了 [Apple HIG](https://developer.apple.com/design/human-interface-guidelines/)、[Material Design 3](https://m3.material.io/)、[Fluent 2](https://fluent2.microsoft.design/)、[IBM Carbon](https://carbondesignsystem.com/)、[Atlassian Design System](https://atlassian.design/) 和 [Ant Design](https://ant.design/) 的公开规范。品牌、字体和图像的权利归各自权利人所有。

## 许可证

[MIT License](LICENSE) · Copyright (c) 2026 JikeStardy
