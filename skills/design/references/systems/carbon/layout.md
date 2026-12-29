# Carbon Web 布局与密度

官方文档 · [2x Grid](https://www.carbondesignsystem.com/building-blocks/foundations/2x-grid/overview) · [Spacing 与 Stack](https://www.carbondesignsystem.com/building-blocks/foundations/spacing/overview)

当用户需要在同一屏比对多组数据时，先定跨区域的对齐线，再决定组内间距。以下 px 为 CSS 像素，rem 换算以根字号 16px 为例。

## 规范要点（本地提炼）

2x Grid 用 8px 方块作为几何基础。随窗口伸缩的内容可按比例分栏，固定尺寸的盒子可按基础单元的倍数排列。同一断点内外边距固定。紧密关联的区域可以去掉栏沟，需要区分的内容可采用 32px 栏沟，计算时计入相邻盒子的内边距。

Stack 负责横向或纵向等距排列，子组件可把外部间距交给父级。优先从间距尺度选 gap，例如 $spacing-03 为 8px，$spacing-05 为 16px，$spacing-07 为 32px。断点变化时切换所用的令牌，每个令牌自身的值固定。

## 项目推导与验收

以作业监控页为例。宽屏让筛选区与结果表并排，表头与上方趋势图的绘图区左缘对齐。筛选区内一组复选框用纵向 Stack，间隔 8px。不同条件组之间再套一层 16px 的 Stack。窄屏若表格已容不下名称、状态和耗时，就把筛选区移到表格上方，按钮组换行，保留这三列供横向比较。

失败例是所有子项都带 8px 底边距，父级又加 8px 间隔。组内外看起来一样远，最后一项还会撑高容器。用浏览器检查相邻组件边界，确认组内为 8px、组间为 16px，删除中间一项后间隔仍一致。跨断点拖动窗口，检查长标签换行后控件不重叠，表格与图表的起点仍对齐。
