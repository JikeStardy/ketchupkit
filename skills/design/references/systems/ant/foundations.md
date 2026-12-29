# Ant Design｜排版、色彩与主题

官方文档 · [主题派生与覆盖](https://ant.design/docs/react/customize-theme/)

以 Ant Design React 6.7.5 的 Web 组件为例，先核对项目版本和自定义主题。字号按 CSS px，行高比无单位。调整企业产品的阅读层级、品牌色或暗色模式时加载。

## 规范要点（本地提炼）

[6.7.5 的默认种子](https://github.com/ant-design/ant-design/blob/6.7.5/components/theme/themes/seed.ts)中，fontSize 为 14，colorPrimary 为 #1677ff。主题算法从 Seed Token 推导 Map Token，再用 Alias Token 表达用途。ConfigProvider 的 theme 控制子树，components 可限定单个组件类型。组件级覆盖默认不会自行推导配套变量。通过 theme.useToken() 读取当前主题值，自绘内容也能跟随主题切换。

## 项目推导

先用真实数据比较阅读层级。审计列表以 fontSize 和 lineHeight 排正文，用 fontSizeLG 配合更高字重突出分组标题。时间戳用 colorTextSecondary，关键金额仍用 colorText。若数字需要逐行比对，为数字列启用等宽数字并右对齐。避免用浅灰小字压缩整张表，优先隐藏低频列并提供展开入口。

品牌全面切换时，在 ConfigProvider 设置 theme={{ token: { colorPrimary: '#2457b2' } }}。只需加重表头时，在 theme.components.Table 设置 headerBg，并为明暗主题分别核对前景。深色界面用 theme.darkAlgorithm 推导基础色。若把所有蓝色连同错误提示一起替换，用户将难以判断处理结果。失败状态使用 colorError，并写明失败原因。

## 验收

并排查看默认、品牌及深色主题。逐一检查链接、按钮悬停、键盘焦点和选中行。项目门槛为普通正文与实际合成背景的对比度至少 4.5∶1。缩放到 200% 时检查中文长标题和金额尾数。切换主题后，确认局部表头样式没有影响表单。
