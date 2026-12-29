# 动效｜用户需要看清哪一次变化？

官方文档 · [Apple HIG 动效](https://developer.apple.com/design/human-interface-guidelines/motion.md) · [SwiftUI 减少动态效果](https://developer.apple.com/documentation/swiftui/environmentvalues/accessibilityreducemotion.md) · [Carbon 动效与无障碍](https://www.carbondesignsystem.com/building-blocks/foundations/motion/overview)

先看静止的起点和终点。若用户已经能判断操作结果，且无需追踪对象去向，省去额外动画。若位置变化能解释如何返回，再按目标平台选一节。下文的项目 token 与验收步骤是设计假设。

## Apple 平台 · SwiftUI 阅读器

Apple HIG 建议优先用系统控件，高频操作避免额外动效，反馈应简短、可取消，方向符合手势预期。此处没有统一的毫秒值。SwiftUI 中若用户开启“减弱动态效果”，应避开大幅动画，尤其是模拟三维空间的效果。

在阅读器中连续标记已读时，立即更新勾选和未读数。打开目录时，令 `motion.contents` 使用系统转场的默认时长与曲线。若自定义下拉目录，拖动时直接跟手，松手后才用短促减速收尾。中途上推就从当前进度收回。读取 `accessibilityReduceMotion`，开启时直接切换目录，保留当前章节标记和返回正文的入口。

## Carbon · Web 工作台

Carbon 按移动距离与变化规模选时长，单位为毫秒（ms）。小幅展开可用 `duration-moderate-01`（150 ms），更大展开可用 `duration-moderate-02`（240 ms）。可随时唤回的侧栏进出均用标准缓动，收起时减速暗示它仍在附近。信息应有静态表达。

在工作台里，筛选栏内单组展开用前者，整栏滑出用后者，映射到 `motion.filterGroup` 与 `motion.filterPanel`。快速反向操作时从当前位移折返，按剩余距离缩短时间，取消旧回调。匹配 `prefers-reduced-motion: reduce` 时取消滑动，保留展开状态、已选条件数和结果条数。关闭后将焦点送回触发按钮。

## 实测反例

正常与减弱模式各录一次“打开 → 半途关闭 → 立即重开”。减弱模式连续执行即可。逐帧看是否跳回起点，用键盘确认最后打开的内容可达。若旧动画结束后焦点突然移走，或关闭动画后计数停更，将焦点和数据更新从动画结束事件移到状态变更处，再复测。
