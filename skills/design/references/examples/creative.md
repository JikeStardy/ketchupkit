# 创作与媒体页面的视觉取舍

按用户下一步动作选一个主案例。下文的页面证据来自 VoltAgent 的第三方分析，设计假设需在当前项目验证。示例 token 表示用途，优先映射到项目已有变量。

## 理解产品能做什么 · [Figma 原文](https://raw.githubusercontent.com/VoltAgent/awesome-design-md/990a5dcc995de6690a4af28ad65c2cad0b2eb475/design-md/figma/DESIGN.md)

营销页用黑白文字和导航保持阅读连续性，大片彩色背景划分产品故事。若读者容易把几项能力混在一起，试着只在场景切换时更换 `surface.story`，每段保留同一位置的标题、操作示例和入口。按钮沿用统一的 `action.primary`，逐段检查文字对比度。

色块能帮助扫读，也会暗示分组。连续教学步骤用共享底色和顺序标题，避免让人误以为可以任选。把页面转成灰度，检查读者能否仅凭标题找到指定功能并进入示例。

## 判断成品效果 · [Framer 原文](https://raw.githubusercontent.com/VoltAgent/awesome-design-md/990a5dcc995de6690a4af28ad65c2cad0b2eb475/design-md/framer/DESIGN.md)

建站工具营销页把高彩度渐变集中在大幅展示区，深色画布承托作品，链接与选中状态共用强调色。若访客需要看清模板效果，把宽度优先给预览，`surface.showcase` 限于预览外围，`state.selected` 配合描边和文字标记当前模板。

大预览减少同屏可比较的作品数。需要横向比价时改用等宽缩略图，统一裁切比例。用浅色、深色和高饱和作品分别切换模板，检查选中标记能否持续辨认，窄屏能否直接找到对应的试用入口。

## 从图片中发现灵感 · [Pinterest 原文](https://raw.githubusercontent.com/VoltAgent/awesome-design-md/990a5dcc995de6690a4af28ad65c2cad0b2eb475/design-md/pinterest/DESIGN.md)

发现首页让不同纵横比的照片按列错落排列，浅暖底色衬托图像，固定的注册入口保持可见。若构图影响选择，给素材保留原比例，用 `grid.minWidth` 控制列数，用统一间距区分图片。将持续可见的入口留给本页高频动作，例如查看已选素材。

错落排列让跨列顺序更难预测。需要按时间核对发布记录时用规则行。混排长图、方图和横图，慢速加载时检查预留尺寸，键盘逐项移动时确认焦点可见且不被固定入口遮挡。

## 浏览时持续控制播放 · [Spotify 原文](https://raw.githubusercontent.com/VoltAgent/awesome-design-md/990a5dcc995de6690a4af28ad65c2cad0b2eb475/design-md/spotify/DESIGN.md)

这份网页播放器风格演绎用相近的深灰区分界面层级，封面提供主要色彩，强调色突出操作。若封面频繁变化，分别定义 `surface.library` 和 `surface.controls`，让控制区位置稳定，用图标和可读名称表达播放状态。缩窄窗口时先收起次要信息，保留当前曲目和播放开关。

相近底色容易掩盖控件边界。需要逐项编辑元数据时，优先保证行列对应和输入框可辨。换成缺图、暗色封面和超长标题，滚动列表后用键盘暂停，检查焦点、曲名和状态反馈。

## 对照实测

同一组内容、同一视口，每轮只改一个因素。产品介绍比较分段底色与大预览对找到指定示例的影响。媒体库比较错落排列与规则行对找图、返回原位置的影响。记录首次误点、完成时间和键盘受阻位置。若找图更快但返回困难，可将错落排列限定在发现页，收藏页采用规则行。
