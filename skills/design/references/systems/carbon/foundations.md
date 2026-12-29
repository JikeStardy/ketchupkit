# Carbon Web 排版与主题

官方文档 · [Type sets](https://www.carbondesignsystem.com/building-blocks/foundations/typography/type-sets) · [Color](https://www.carbondesignsystem.com/building-blocks/foundations/color/overview)

先看用户是在快速扫读字段，还是连续阅读说明。字号和行高以下按 CSS px 表示，rem 示例假设根字号为 16px。

## 规范要点（本地提炼）

Productive 字体样式适合产品界面。组件或布局标题 $heading-01 可与正文 $body-01 配对。后者采用 IBM Plex Sans 常规字重，字号 14px、行高 20px，即 0.875rem 和 1.25rem。组件内部空间有限时，$body-compact-01 用相同字号和 18px 行高。长篇展示内容可考虑 Expressive 系列。

主题决定颜色令牌的实际值。White、Gray 10 为浅色主题，Gray 90、Gray 100 为深色主题。页面以 $background 为底，浅色主题逐层交替使用白和 Gray 10，深色主题随层级增加逐步变亮。选中状态有专用令牌，例如第一层的 $layer-selected-01。

## 项目推导与验收

在告警详情中，用 $heading-01 标出“触发条件”，下面两句原因用 $body-01。若旁边还有密集的参数列表，把短值切到紧凑样式，允许长说明自然增高。中文环境检查实际回退字体的字面高度，尤其留意数字与汉字混排时上下是否裁切。

把详情面板放在页面第一层，嵌套编辑区跟随下一层。若直接写死白色面板和浅灰辅助文字，切到深色主题后会出现刺眼白块，文字也难读取。实现时按当前层选择表面、主文字和辅助文字令牌。逐一切换四套主题，核对面板边界、选中行和键盘焦点能同时辨认。将文字放大到 200%，确认两行标题不盖住首段，参数值仍完整可读。
