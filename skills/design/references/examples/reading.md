# 阅读与对话｜看完这一屏，用户要做什么？

以下证据来自 Awesome DESIGN.md 的第三方网站分析，范围限于各节标明的页面。项目里的变量名是语义示例，先映射到已有 token。每次按首要任务选一案，只改一个视觉关系，与当前界面对照。

## 读懂产品说明，再决定是否试用

[Claude 原文](https://raw.githubusercontent.com/VoltAgent/awesome-design-md/990a5dcc995de6690a4af28ad65c2cad0b2eb475/design-md/claude/DESIGN.md) 的产品介绍页用衬线大标题和无衬线正文区分观点与解释。浅暖底上，主按钮靠暖色吸引注意，深底承载代码演示。

若读者常把示例代码当成操作入口，先把 `surface.demo` 限定在示例内部，标题、说明与 `action.primary` 共用一条左边线。让读者指出产品用途并开始试用，记录首击落点。若深色块抢走首击，改用浅底细边界。代码编辑器里用户本就需要直接操作代码，优先突出光标和选区。

## 打开空白对话，写下第一问

[Gemini 原文](https://raw.githubusercontent.com/VoltAgent/awesome-design-md/990a5dcc995de6690a4af28ad65c2cad0b2eb475/design-md/gemini/DESIGN.md) 描述未登录的对话首页。白色侧栏与背景略有区分，中央独立的白色输入框靠淡蓝光晕从留白中浮出。登录与下载按钮另用浅蓝填充。

把 `surface.composer` 和 `shadow.focus` 用于输入区，建议问题用低对比底色，键盘焦点保留清晰轮廓。先测用户能否直接点入输入区，再粘贴多行文字，检查工具与发送按钮有无遮挡。若任务是接着昨天的讨论，居中留白会挤掉历史记录，改让最近会话与输入区同时可见。

## 扫读多个标题，选一篇继续查

[Perplexity 原文](https://raw.githubusercontent.com/VoltAgent/awesome-design-md/990a5dcc995de6690a4af28ad65c2cad0b2eb475/design-md/perplexity/DESIGN.md) 在新闻标题使用衬线字，侧栏和分隔线用低强度墨色层次，深实色突出确认动作，彩色集中在徽标和套餐信息。

让 `type.storyTitle` 与 `type.meta` 在字形和字重上拉开距离，把来源和时间紧贴各自标题。用两条标题相近、来源不同的材料，测能否一次打开指定来源。若元数据常被看漏，先提高来源文字对比度。查错或查证页需要逐条辨认出处，可直接把来源提升为首列，省去展示性标题。

## 混合页面怎么选

知识助手的空白页先测第一问，出现检索结果后再测来源辨认。仅当页面承担产品解释时才引入演示区。用同一批中文长标题、中英混排和长链接，在窄屏与桌面各走一遍，再将文字放大到 200%。记录任务耗时、误点和被遮挡内容。若首问更快却更难找到来源，把输入区强调限定在空白态。
