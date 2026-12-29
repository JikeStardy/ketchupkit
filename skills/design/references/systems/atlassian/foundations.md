# Atlassian 排版、色彩与主题

官方文档 · [排版映射表](https://atlassian.design/foundations/typography/applying-typography/) · [Typography](https://atlassian.design/foundations/typography) · [Color](https://atlassian.design/foundations/color) · [Tokens](https://atlassian.design/foundations/tokens)

定义协作产品的文字层级、状态配色或主题映射时加载。适用于 Web，字号与行高以 rem 为准，以下 CSS px 换算假设根字号为 16px。

## 规范要点（本地提炼）

应用字体采用 Atlassian Sans 和 Atlassian Mono。正文 token 定义字体、字号和行高，另配 `font.weight.*` 表达字重。颜色按属性、用途和状态选择，明暗主题各有中性色阶。选中表示当前对象，焦点表示键盘操作位置，两者可以同时出现。

## 从设计稿映射到实现（项目示例）

| 界面用途 | 官方 token 与默认值 |
| --- | --- |
| 项目标题 | `font.heading.medium`，字号／行高 20／24px |
| 评论正文 | `font.body`，14／20px，搭配 `color.text` |
| 当前任务行 | `color.background.selected` 与 `color.text.selected` |
| 键盘焦点环 | `color.border.focused` |

若用户需要连续阅读长说明，选 `font.body.large`（16／24px）。若要同时扫读几十条记录，优先缩短次要摘要，保留正文的可读尺寸。标题元素级别按文档结构确定，视觉大小单独映射。中文缺字时沿用项目的系统字体回退，检查中英文混排的行高。

在设计稿和代码中绑定同名语义 token，例如用 `token('color.text')` 取正文色。让主题解析实际颜色。若按浅色截图把文字固定为深灰，暗色浮层上的评论可能无法阅读。若复用焦点色标记选中，按 Tab 后用户会误判当前任务。

## 验收

切换浅色和深色，在普通页面和浮层中分别检查已选行与另一行的焦点。按官方标准，小于 24px 的文字对比度至少 4.5:1，达到 24px 的文字和关键界面图形至少 3:1。调大浏览器默认字号，检查中文标题、英文人名和等宽编号均无裁切。把根字号调到 20px，正文应随之变为 17.5px，行高应为 25px。若两者保持原值，检查是否有局部样式覆盖。
