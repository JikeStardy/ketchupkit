# Material 3｜导航、返回与无障碍

官方文档 · [Compose 导航切换](https://developer.android.com/develop/ui/compose/layouts/adaptive/build-adaptive-navigation) · [窗格返回策略](https://developer.android.com/develop/ui/compose/layouts/adaptive/list-detail) · [可达性默认行为](https://developer.android.com/develop/ui/compose/accessibility/api-defaults)

适用 Android Compose Material 3 的 NavigationSuiteScaffold 和 Adaptive 导航组件。切换顶层目的地、处理窗格历史或检查辅助功能时读取。具体参数以项目依赖版本为准。

## 规范要点（本地提炼）

NavigationSuiteScaffold 默认在宽或高为紧凑级、或设备处于桌面式半折叠姿态时显示底部导航栏，其余情况显示侧边导航轨。由当前目的地驱动选中态，窗口改变时同步更新导航外观。

NavigableListDetailPaneScaffold 默认用 PopUntilScaffoldValueChange，返回时回退到窗格布局变化处。同一布局内连续改选详情通常不会逐条回放。若任务需要按查看顺序回溯不同内容，可选 PopUntilContentChange，代价是退出前可能要返回多次。

交互目标至少 48 × 48 dp（Android 密度无关像素）。图标单独执行操作时提供本地化描述，与同一按钮内文字重复的装饰图标可设为空。优先用标准可选组件提供角色、选中和可用状态。

## 项目推导与验收

例如邮箱的收件箱和归档是顶层目的地，邮件 ID 属于目的地内的选择。由当前路由决定导航高亮，保存各列表位置。宽窗连读五封邮件后返回，按默认策略跳过同布局的改选。窄窗从列表进入详情，返回一次应恢复列表。若每次点行都压入顶层路由，用户要反复返回才能退出。

从底栏切到侧轨，核对仍在同一邮箱且仅一项选中。用 TalkBack 逐项听读，确认名称只读一次，能听出选中状态。用键盘进入详情再返回，焦点应回到原行。检查紧邻图标的触控区域互不重叠。
