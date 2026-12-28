# 安装 KetchupKit

[返回首页](../README.md) · [Swarm](../skills/swarm/SKILL.md) · [Zerg](../skills/zerg/SKILL.md)

Swarm 按需派工。Zerg 在开放题上主动比较不同解释和方案。两者共用一份调度规则和本机看板，建议始终在同一目录下成套安装。

[复制给 AI 安装并设置偏好](ai-install.md) · 已安装的用户也可以只更新设置。

## 选择方式

| 使用场景 | 推荐方式 | 安装位置 |
| --- | --- | --- |
| 只在一个项目中使用 | Skills CLI，在目标项目根目录执行 | `.agents/skills/` |
| 在所有项目中使用，习惯用 Skills CLI | Skills CLI 加 `-g` | `~/.agents/skills/` |
| 希望更新前检查本地修改并保留备份，或没有 Node.js | 仓库自带安装器 | `${CODEX_HOME:-$HOME/.codex}/skills/` |
| 维护技能源码，希望直接使用工作树 | [开发者模式](#开发者模式) | 同上，两个目录均为软链接 |

以上方式任选其一。安装器分别维护自己的记录，不要用一个工具更新另一个工具安装的副本。多个位置存在同名技能时，Codex 可能显示重复入口。

## 准备环境

使用支持原生子代理的 Codex、macOS 或 Linux、Python 3.9+ 和 Git。下文固定使用第三方 `skills@1.12.2`，需要 Node.js 22.20.0 或更高版本。仓库自带安装器无需 Node.js。

```sh
python3 --version
git --version
node --version  # 仅 Skills CLI 需要
```

若仓库为私有，当前账号必须有读取权限。可以用 `git ls-remote https://github.com/JikeStardy/ketchupkit.git HEAD` 测试访问。若使用 GitHub CLI，可先用 `gh auth status` 核对账号。不要把令牌写入命令或仓库地址。

## 方式一 · Skills CLI

在目标项目根目录执行。先检查是否已有同名技能，备份现有改动，再确认安装。命令中 `-a codex` 限定目标代理，`--skill swarm zerg` 明确选择两个入口。

```sh
npx skills@1.12.2 add JikeStardy/ketchupkit -p -a codex --skill swarm zerg
```

若要在所有项目中使用，改用下面的命令。

```sh
npx skills@1.12.2 add JikeStardy/ketchupkit -g -a codex --skill swarm zerg
```

**私有仓库无法直接安装时**，先用有权限的 GitHub CLI 克隆，再把本地目录传给 Skills CLI。在目标项目根目录执行，已有副本时把 `kit` 改为它的实际路径并跳过克隆。

```sh
kit="$HOME/ketchupkit"
gh repo clone JikeStardy/ketchupkit "$kit"
npx skills@1.12.2 add "$kit" -p -a codex --skill swarm zerg
```

本地路径方式记录来源目录。保留该目录以便后续更新。项目中的 `skills-lock.json` 可能包含本机相对路径，提交前检查可移植性和隐私。全局安装需将最后一行的 `-p` 改为 `-g`。

## 方式二 · KetchupKit 自带安装器

在存放工具源码的目录克隆。已有仓库时进入仓库根目录，从 `status` 开始。

```sh
git clone https://github.com/JikeStardy/ketchupkit.git
cd ketchupkit
./ketchupkit status
./ketchupkit install --dry-run
./ketchupkit install
./ketchupkit status
```

两个入口均显示 `current` 即安装成功。`identical, unmanaged` 表示现有内容与仓库相同，首次安装只需登记。`conflict` 会阻止整组覆盖。

若只想验证安装流程，可以使用临时目录。`--home` 指向 Codex 根目录，安装后会在其中创建 `skills` 子目录。

```sh
demo_home="$(mktemp -d)"
./ketchupkit install --home "$demo_home"
./ketchupkit status --home "$demo_home"
```

## 开发者模式

在稳定路径下克隆仓库，进入仓库根目录。先结束使用旧目录的任务。仅链接可信的工作树，任何未提交的修改都会直接影响技能文件。

```sh
./ketchupkit status
./ketchupkit link --dry-run
./ketchupkit link
./ketchupkit status
```

- 两行 `linked ->` 应分别指向当前仓库的 `skills/swarm` 和 `skills/zerg`。重复执行 `link` 不会覆盖备份。用新会话验证加载。
- 首次链接将原有同名技能目录整体移到 `$CODEX_HOME/ketchupkit/backups/link-*/`，并用 `link.json` 记录来源和原始摘要。`CODEX_HOME` 默认是 `~/.codex`。外部链接和无法识别的同名目录会阻止切换。不会合并本地修改。
- 个人模型别名与默认偏好放在用户级 `AGENTS.md`，由用户维护。安装器不会写入该文件。避免在项目或 `~/.agents/skills` 再安装同名副本。
- 更新时检查 `git status --short`，工作树干净时可运行 `git pull --ff-only`。链接期间 `install` 和 `update` 会拒绝复制。通过链接编辑也会修改仓库。
- 移动或删除仓库前，在原路径执行 `./ketchupkit unlink --dry-run` 和 `./ketchupkit unlink`。原目录会从备份移回，原先不存在的入口会移除。此操作不回退源码或个人配置。若原路径已移动，先恢复路径。若链接或备份异常，保留现场，核对记录和备份后再恢复。

## 验证安装

对于 Skills CLI 项目级安装，在目标项目执行以下检查。全局安装把第一行改为 `root="$HOME/.agents/skills"`，自带安装器改为 `root="${CODEX_HOME:-$HOME/.codex}/skills"`。

```sh
root="$PWD/.agents/skills"
test -f "$root/swarm/SKILL.md" &&
test -f "$root/zerg/SKILL.md" &&
test -f "$root/swarm/references/coordination.md" &&
python3 -B "$root/swarm/scripts/dashboard.py" --help
```

在目标项目打开新的 Codex 会话，分别试用以下请求。第一条不派工，第二条显式要求两个代理，启用看板时可检查本机页面，关闭时应只收到文字进度。

```text
$swarm 只给计划，说明如何审查当前项目，不执行。
$zerg 2 路只读审查 README，分别检查安装步骤和遗漏的使用前提。
```

若宿主不允许启动本机监听，主会话仍可通过文字报告进展。常规看板会在收尾后保留 30 分钟，也可指定 `--keep 0` 立即回收。

## 更新

**Skills CLI 从 GitHub 安装**，先查看差异，再按实际安装位置执行对应的一组命令。

```sh
# 项目级
npx skills@1.12.2 check swarm zerg -p
npx skills@1.12.2 update swarm zerg -p

# 全局
npx skills@1.12.2 check swarm zerg -g
npx skills@1.12.2 update swarm zerg -g
```

**Skills CLI 从本地目录安装**，先更新源码，然后在原目标项目重新执行 `add`。本地来源不能依赖 `skills update` 自动同步。全局安装需将 `-p` 改为 `-g`。

```sh
kit="$HOME/ketchupkit"
git -C "$kit" pull --ff-only
npx skills@1.12.2 add "$kit" -p -a codex --skill swarm zerg
```

**KetchupKit 自带安装器的副本模式**，在源码仓库根目录执行。软链接模式只更新 Git 工作树。

```sh
git status --short
git pull --ff-only
./ketchupkit update --dry-run
./ketchupkit update
./ketchupkit status
```

更新前结束仍在使用这两个技能的任务。自带安装器会输出旧版备份目录，详见[更新与回退](../README.md#更新)。

## 常见问题

- **单装 Zerg 提示缺少依赖**。用同一来源、同一安装范围重新选择 `--skill swarm zerg`。Zerg 需要 Swarm 提供看板和共用规则，Swarm 也会在持续补位时引用 Zerg。
- **自带安装器报告冲突**。先在源码仓库运行下面的只读对比，保留需要的个性化规则。确认已经备份且不再依赖旧目录后，将旧目录移出技能搜索路径，再执行 `install --dry-run`。不要直接删除或强制覆盖。
- **看板脚本找不到**。检查 `swarm/scripts/dashboard.py` 是否与当前加载的 `swarm/SKILL.md` 同属一份安装。避免混用全局和项目副本。
- **能否运行 `npx ketchupkit`**。目前没有发布官方 npm 包，请使用上面列出的两条安装路径。

```sh
root="${CODEX_HOME:-$HOME/.codex}/skills"
diff -ru -x .DS_Store -x __pycache__ "$root/swarm" skills/swarm
diff -ru -x .DS_Store -x __pycache__ "$root/zerg" skills/zerg
```

参考 [Skills CLI 文档](https://github.com/vercel-labs/skills) 和 [Codex Skills 搜索路径](https://developers.openai.com/codex/skills/)。
