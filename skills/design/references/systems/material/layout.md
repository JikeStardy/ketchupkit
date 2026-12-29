# Material 3｜窗口与窗格

官方文档 · [M3 典型布局](https://m3.material.io/foundations/layout/canonical-examples/overview) · [Android 典型布局](https://developer.android.com/develop/adaptive-apps/guides/canonical-layouts) · [窗口分级](https://developer.android.com/develop/adaptive-apps/guides/use-window-size-classes) · [折叠姿态](https://developer.android.com/develop/ui/compose/layouts/adaptive/foldables/make-your-app-fold-aware)

Material 官网需脚本时查 Android 典型布局。以下示例适用 Android Compose Material 3 Adaptive。需要决定内容如何随窗口重排时读取。dp 表示密度无关像素，Web 需按自身内容和 CSS 布局另定断点。

## 规范要点（本地提炼）

按当前应用窗口的可用宽度分级。紧凑型小于 600 dp，中型从 600 dp 起，展开型从 840 dp 起，大型从 1200 dp 起，超大型从 1600 dp 起。高度不足 480 dp 时，即便宽度达到中型，也要检查双栏能否用。分屏、拖动窗口、折叠都会改变可用空间。使用 Compose 时先核对依赖版本。需要区分最后两档时，按官方示例调用 `currentWindowAdaptiveInfo(supportLargeAndXLargeWidth = true)`。

按任务选典型布局（canonical layouts）。用户从集合中选一项阅读时用列表与详情，展开宽度可并列，中型和紧凑宽度通常一次显示一栏。用户需要一边操作主体一边查看工具时用辅助窗格，窄窗优先主体。用户需要扫视多项独立内容时用信息流，按可用宽度调整列数。

## 项目推导与验收

以邮件为例。保存选中邮件 ID 和列表滚动位置，按实时窗口状态决定可见窗格。展开时两栏共用同一选中项，收窄时保留正在读的正文。若左右分区的铰链隔开窗口，先检查各侧能否容纳内容，再沿铰链分栏。桌面式半折叠可把预览放上半屏、操作放下半屏，关键按钮避开遮挡区。

若额外空间只够放附件目录，把目录做成可收起的辅助窗格，给正文留足行宽。用户切换附件时应能继续阅读原信。

按设备名固定两栏会让分屏后的正文被挤窄。分别在 599、600、839、840 dp 来回拖动，打开一封邮件再折叠、展开。核对正文、选中行和返回后的滚动位置一致，铰链两边都能完成主要操作。
