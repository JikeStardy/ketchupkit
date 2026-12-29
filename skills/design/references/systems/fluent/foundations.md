# Fluent 2｜语义颜色与排版

官方文档 · [设计令牌](https://fluent2.microsoft.design/design-tokens) · [颜色](https://fluent2.microsoft.design/color) · [排版](https://fluent2.microsoft.design/typography) · [按钮对比度](https://fluent2.microsoft.design/components/web/react/core/button/usage)

当界面要支持明暗主题或多品牌时，先列出表面、文字和状态各自的职责，再为它们选值。

## 规范要点（本地提炼）

全局 token 保存基础值，别名 token 表示用途，也能把字号、字重和行高组合成排版样式。中性色承担大部分界面层级，品牌色突出关键操作，共享色可表达状态。暗色模式会调整共享色的饱和度和亮度。

Web 默认使用 Segoe UI，Body 1 为常规体，字号 14 CSS px、行高 20 CSS px，Strong 以半粗体强调同级信息。iOS 的 Body 1 为 17/22 pt，Android 为 16/24 sp。

## 项目推导与示例

审核列表可用 React 的 colorNeutralBackground1 作底，colorNeutralForeground1 显示文件名，colorNeutralForeground2 显示时间。未读文件名换用 Body 1 Strong，保持行高稳定。若用户靠时间判断处理顺序，时间也升为主要文字。同步失败用状态色配图标和“同步失败”，把品牌色留给“重试”主按钮。切换主题时在应用根部换整套映射，浮层也要继承当前主题。

## 失败与验收

把浅色背景上的深灰文字写死，换到暗色后可能看不清。逐一切换明暗主题，打开浮层并检查悬停、按下和选中状态。按官方按钮要求，每种可交互状态下文字与底色至少 4.5:1，图标至少 3:1。关闭颜色后仍应读出失败原因。
