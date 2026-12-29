# Design · 设计系统与界面验收

`$design` 适合建立项目设计规范、改版和审查。它优先沿用项目的 DESIGN.md、组件库和主题。只要建议就只回复，审查默认只读。只有要求实现时才改页面。

```text
$design 为现有项目创建 DESIGN.md，沿用实际主题变量，只写规范。
$design 用 Fluent 2 改版邮件审核台，验证缩窄窗口后能否回到原邮件。
$design 只审查 Carbon 表格的键盘操作、排序与批量重试，不改代码。
$design 参考 Claude 和 Gemini，比较知识助手空白页该强调说明还是输入框。
```

## 它会读哪些资料

[入口](../skills/design/SKILL.md) 按当前尚未解决的问题选读。已指定体系时直达相应主题，选型时才看[六体系对照](../skills/design/references/design-systems.md)。只问规范或案例时跳过项目扫描。

| 任务 | 按需取用 |
| --- | --- |
| 选体系、设计组件 | Apple HIG、Material 3、Fluent 2、IBM Carbon、Atlassian、Ant Design 各有布局、主题与交互三篇，含官方依据、项目示例和失败条件 |
| 处理专项问题 | [加载和错误恢复](../skills/design/references/topics/feedback.md)、[动效](../skills/design/references/topics/motion.md)、[图表](../skills/design/references/topics/charts.md) |
| 选视觉方向 | [案例指南](../skills/design/references/awesome.md) 按工具展示、阅读对话、消费交易、创作媒体分组，详解 13 个案例 |
| 写规范或做审查 | [DESIGN.md 约定](../skills/design/references/design-md.md)、[界面验收](../skills/design/references/verification.md) |

入口限制在 4 KiB 内，体系索引和每篇体系笔记各在 3 KiB 内。已有项目能回答的问题可以跳过参考资料。这些是文件大小限制，实际上下文还取决于项目文件、工具输出和模型的读取决定。

## 查询官方规范

直接说“按 Apple HIG 检查安全区”或“离线参考 Carbon 的表格键盘操作”即可。六套体系各有三篇本地笔记，另有三篇跨体系专题。每篇开头都是相关官方链接，正文保留规范提炼、项目示例与验证方法。

- **能联网时**，Agent 从主题开头选择相关链接，用宿主的网页工具查看当前官方小节，给出实际核对的出处。链接迁移或页面需要脚本时，改找同一官方来源的可读文档。例如 Material 3 的多窗格问题可查 [Android 典型布局](https://developer.android.com/develop/adaptive-apps/guides/canonical-layouts)。只查公开术语，无需提交项目文件。
- **有版本约束时**，区分官网当前建议和项目可用能力。例如核对 Ant Design 自动聚焦时，从[表单交互](../skills/design/references/systems/ant/interaction.md)进入 Form 文档，比对属性的引入版本和项目依赖。只查规范时无需打开品牌案例。
- **明确离线时**，直接读选中笔记的正文，不发请求。没有可用网页工具、网络中断或无法读取相关官方正文时，也可用该笔记，并说明时效限制。若只接受最新结论，无法核实时保留问题。离线笔记与示例不能证明官方当前要求。

## 查询当前案例

需要品牌或视觉参考时，技能默认主动查 [Awesome DESIGN.md](https://github.com/VoltAgent/awesome-design-md) 默认分支。直接说“看看最近新增了什么”或“参考 Linear 当前的布局”即可，无需指定版本、目录名或联网参数。无关任务跳过案例查询。

脚本只依赖 Python 3.9+ 标准库。从仓库根目录执行任意一条即可。

```sh
python3 skills/design/scripts/examples.py
python3 skills/design/scripts/examples.py 'monochrome'
python3 skills/design/scripts/examples.py Linear --section layout
python3 skills/design/scripts/examples.py GitHub --sections
```

省略查询词会列出 `design-md/` 目录近期提交的日期、摘要和链接。搜索时先读取上游 README，必要时核对仓库文件树。搜索词在本机匹配，网络请求只访问 GitHub 的公开目录及选中案例，路径会包含案例目录名。上游描述以英文为主，技能会将中文风格需求转成英文关键词。命令行直接查中文标签时可用离线索引。脚本不会上传项目文件或写入远程原文缓存。

结果最多显示四项。读章节时一次返回最多 850 个字符。可用 `--page 2` 继续。上游无匹配返回 1，章节缺失、页码越界或读取异常返回 2。网络访问失败时，普通查询自动尝试离线资料并提示未核实最新版本。查近期提交时如果无法联网，会报告无法核实，不将本地资料当作近期更新。

## 离线查询

对 Agent 说“离线”即可。下列选项仅用于手动运行案例脚本，无需预热缓存。体系笔记是独立的 Markdown 文件，直接阅读即可。

```sh
python3 skills/design/scripts/examples.py --offline '深色 细边框'
python3 skills/design/scripts/examples.py --offline Linear --section tokens.colors
python3 skills/design/scripts/examples.py --offline GitHub --section check
```

随包索引对应 [134 个案例目录](https://github.com/VoltAgent/awesome-design-md/tree/990a5dcc995de6690a4af28ad65c2cad0b2eb475/design-md)。每个条目都能查布局 `layout`、排版 `type`、配色 `colors` 和组件 `components`。

- **离线原文**含 [MIT 快照](https://github.com/VoltAgent/awesome-design-md/tree/2f5d1079d7401716c2fc6f49a7fa4e0974c28e61/design-md) 中的 84 份完整 DESIGN.md，保留 [VoltAgent 许可](../skills/design/assets/VoltAgent-LICENSE.txt)。脚本仅读取选中的压缩条目，无需解压到磁盘。
- **原创设计练习**覆盖另 50 个条目，对应上游文件注明 [getdesign.md 许可](https://getdesign.md/license)。本地提供 KetchupKit 为假想项目编写的建议和验证步骤，不分发这 50 份原文。请勿把练习中的建议当作实际品牌规则。

### 为什么把 84 份原文放在 ZIP 里

这批原文展开约 2.35 MiB，[ZIP](../skills/design/assets/awesome-design-md.zip) 约 729 KiB，文件内容逐字保留。归档减少了安装占用，也让日常查找项目 `DESIGN.md` 时避开几十份第三方案例。代价是编辑器难以直接全文检索和比较改动。外层安装包还会压缩，使用 ZIP 并不保证下载更小。控制 Agent 上下文靠选案、分节和分页，与存储格式分开。

需要手动阅读完整原文时，可在仓库根目录用归档工具单独打开一份。以下命令把 Linear 原文送到终端阅读器，保留技能目录原样。

```sh
unzip -p skills/design/assets/awesome-design-md.zip design-md/linear.app/DESIGN.md | less
```

## 单独安装

**完全离线时**，将整个 `skills/design/` 目录复制到目标项目的 `.agents/skills/design/`。也可以在目标项目根目录解开独立技能包。下例只在目标目录不存在时解包，避免覆盖同名技能。

```sh
mkdir -p .agents/skills
test ! -e .agents/skills/design && tar -xzf /path/to/ketchupkit-design-offline.tgz -C .agents/skills
python3 .agents/skills/design/scripts/examples.py --offline Linear --sections
```

保留 `assets/` 中的 ZIP 原样，启动新会话后即可使用。手动安装的副本需要手动更新，案例查询无需 Node.js 或包管理器。

**使用 Skills CLI 安装时**，首次下载 CLI 或远程仓库可能需要联网。

从目标项目根目录执行，将本地路径换成你的 KetchupKit 目录。

```sh
npx skills@1.12.2 add /Users/your-name/path/to/ketchupkit -p -a codex --skill design
```

仓库发布包含该技能的版本后，也可从远程安装。

```sh
npx skills@1.12.2 add JikeStardy/ketchupkit -p -a codex --skill design
```

安装后在目标项目启动新会话。通过 Skills CLI 管理更新与移除，先核对目标范围。仓库的 `./ketchupkit install/update/link` 只管理 Swarm 和 Zerg。

## 维护与验证

维护者可用 [GitHub 源码 ZIP](https://codeload.github.com/VoltAgent/awesome-design-md/zip/2f5d1079d7401716c2fc6f49a7fa4e0974c28e61) 在本地重建原文包。构建脚本核对版本、许可及未压缩内容的校验值。升级时需重新核查每份文档的许可和适用范围，更新索引、对应的原创练习、版本与测试。普通用户无需运行构建脚本。

```sh
python3 .github/scripts/pack_design_examples.py /path/to/upstream-source.zip
python3 -B -m unittest discover -s tests -p 'test_design*.py'
python3 skills/design/scripts/contrast.py '#ffffff' '#2456A6'
```

测试覆盖独立复制、各主题的官方入口、资料链接、文件大小、案例检索和对比度。自动测试离线检查链接结构与来源域名。更新笔记时还需打开相关官方正文，核对平台、版本和规则。对比度脚本只处理两种不透明 sRGB 六位色值。可选的 Google lint/diff 校验设计文件，真实布局和操作仍需在目标界面验证。
