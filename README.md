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
| 协作环 | 哪些代理正在执行，哪些已经交回 |
| 依赖图 | 哪些任务需要等待上游验收 |
| 回合轨迹 | 首批启动跨度、并发峰值和代理复用 |
| 方向与取舍 | 查证方向、贡献、是否采纳及依据 |

一份备选方案可以通过任务验收，同时未获采纳。看板将两种状态分开记录。默认收尾后可回放 30 分钟，`--keep 0` 表示立即回收。自动采集依赖本机 Codex 事件格式，无法接入时由主会话上报。看板链接仅供本机使用，公开标签要先脱敏。详见[看板流程](skills/swarm/references/dashboard.md)。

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
tests/                     安装器集成测试
.github/workflows/         GitHub 自动检查
package.json               版本、测试命令与本地打包清单
```

新增技能放在 `skills/<name>/SKILL.md`，独有资源放在各自目录下。当前安装器仅管理 Swarm 和 Zerg 这一组。引入独立技能时需要明确安装边界、依赖和测试，避免把未完成的目录自动装进用户环境。

## 开发与测试

安装使用无需 Node.js。开发测试推荐 Node.js 22+，在仓库根目录执行 `npm test`。若未设置 `SWARM_TEST_CHROME`，会跳过三项浏览器测试。完整运行还需 Playwright 和 Chrome 或 Chromium 可执行文件，测试使用隔离的临时浏览器配置。

```sh
npm test
npm pack --dry-run
```

当前采用 Git 分发。`package.json` 设置了 `private: true`，尚未发布 npm 包。

## 许可证

[MIT License](LICENSE) · Copyright (c) 2026 JikeStardy
