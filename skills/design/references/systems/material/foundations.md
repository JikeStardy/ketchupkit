# Material 3｜主题、文字与间距

官方文档 · [M3 颜色角色](https://m3.material.io/styles/color/roles) · [Android 颜色](https://developer.android.com/design/ui/mobile/guides/styles/color) · [Compose 主题](https://developer.android.com/develop/ui/compose/designsystems/material3) · [网格与单位](https://developer.android.com/design/ui/mobile/guides/layout-and-content/grids-and-units)

适用 Android Jetpack Compose Material 3。定义主题或排查深色模式、动态配色和字体放大问题时读取。

## 规范要点（本地提炼）

通过 MaterialTheme 提供 ColorScheme、Typography 和 Shapes。按用途配对容器与前景。主操作填充用 primary，文字和图标用 onPrimary。低强调度的主色容器用 primaryContainer 搭配 onPrimaryContainer。大面积阅读区优先 surface 与 onSurface，错误提示用 error 系列。切换主题时整组替换。

Android 12（API 31）起可从系统获取动态浅色和深色方案。若产品允许个性化，按系统明暗选择 dynamicLightColorScheme 或 dynamicDarkColorScheme。旧版本或关闭动态色时回退到应用提供的明暗两套方案。

排版先选 display、headline、title、body、label 的语义层次，再选大中小。字号用可随用户设置缩放的 sp，间距用密度无关的 dp。布局通常沿 8 dp 网格对齐，小元素可细分到 4 dp。Web 需用自身的相对字号和间距体系。

## 项目推导与验收

例如订单卡片以 titleMedium 显示店名，bodyMedium 显示地址，labelLarge 显示操作。外边距取 16 dp，标题和地址间留 4 dp，操作区上方留 8 dp。若品牌色须固定，给标志保留独立颜色，仍让按钮采用主题角色。

若订单异常，保留“付款失败”文字和重试动作。动态主题可能把品牌主色改成近似原来警示色的色调，仅靠红绿区分结果会让用户误判。颜色角色表达强调程度，文字说明发生了什么。

把白字写死在动态主色上，浅背景下可能无法辨认。分别测试静态和动态的明暗方案，切换两张色调迥异的壁纸，检查普通正文对比度至少 4.5∶1。字体调到 200% 时，长地址能换行，操作文字完整，卡片随内容增高。
