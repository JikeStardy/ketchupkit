# 从项目任务选一个主体系

已有组件库优先。没有约定时，按平台和用户最常做的操作选一行，再选当前问题所在的列。首列是各体系的布局入口，后三列的每篇笔记都把官方链接放在开头。联网时先查相关官方小节，离线时直接读同篇的提炼与示例。

| 官方入口与适用任务 | 布局与空间 | 主题与文字 | 操作与状态 |
| --- | --- | --- | --- |
| [Apple HIG](https://developer.apple.com/design/human-interface-guidelines/layout) · Apple 原生 | [留白、安全区](systems/apple/layout.md) | [动态字号](systems/apple/foundations.md) | [标签栏、下载](systems/apple/interaction.md) |
| [Material 3](https://m3.material.io/foundations/layout/canonical-examples/overview) · Android 多窗口 | [列表详情、辅助窗格](systems/material/layout.md) | [动态色](systems/material/foundations.md) | [导航与返回](systems/material/interaction.md) |
| [Fluent 2](https://fluent2.microsoft.design/layout) · 多区生产力工具 | [4 基准与混合网格](systems/fluent/layout.md) | [别名与明暗主题](systems/fluent/foundations.md) | [工具栏溢出](systems/fluent/interaction.md) |
| [IBM Carbon](https://carbondesignsystem.com/building-blocks/foundations/spacing/overview) · 大量记录对照 | [Stack 与密度](systems/carbon/layout.md) | [紧凑排版与层级](systems/carbon/foundations.md) | [表格、批量重试](systems/carbon/interaction.md) |
| [Atlassian](https://atlassian.design/foundations/spacing/) · 跨页协作 | [8px 基准与侧栏](systems/atlassian/layout.md) | [选中与焦点](systems/atlassian/foundations.md) | [行内编辑冲突](systems/atlassian/interaction.md) |
| [Ant Design](https://ant.design/docs/spec/layout/) · 企业后台 | [24 栏与筛选区](systems/ant/layout.md) | [主题派生](systems/ant/foundations.md) | [异步校验与首错](systems/ant/interaction.md) |

例如同一审批台，若已有 Ant 组件就保留它。尚未选型时，逐列比金额优先考虑 Carbon，边读附件边执行一组命令考虑 Fluent。若只想改善一处行为，可借用对应原则，沿用项目组件与 token。

平台单位不可互换。Web 从内容何时放不下推导重排点。Material 官网需要脚本时查 [Android 官方布局](https://developer.android.com/develop/adaptive-apps/guides/canonical-layouts)。离线摘要按 2026-12-29 核对的资料编写，版本差异以项目依赖为准。

[Awesome DESIGN.md](https://github.com/VoltAgent/awesome-design-md) 提供社区视觉案例。只需解决布局或组件问题时可跳过。
