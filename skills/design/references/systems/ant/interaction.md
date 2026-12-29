# Ant Design｜企业表单校验与焦点

官方文档 · [Form 校验与定位](https://ant.design/components/form/) · [Input 焦点问题](https://ant.design/components/input/)

以 Ant Design React 6.7.5 的 Web 组件为例，先核对项目版本和自定义主题。延时单位为毫秒。创建、审批或批量编辑涉及异步校验时加载。

## 规范要点（本地提炼）

带 name 的 Form.Item 接管控件值和事件，初值由 Form 的 initialValues 提供。Switch 用 valuePropName="checked" 绑定。rules 定义校验，validateTrigger 决定触发时机，validateDebounce 延迟校验，validateFirst 可让规则在首次失败时停止。

提交失败可用 `scrollToFirstError={{ focus: true }}` 滚动并聚焦首个错误字段。Form 文档将 focus 标为 5.24.0。[5.23.0 源码](https://github.com/ant-design/ant-design/blob/5.23.0/components/form/Form.tsx) 已有聚焦逻辑，[5.24.0 发布记录](https://github.com/ant-design/ant-design/releases/tag/5.24.0) 说明该版修复了部分控件无法聚焦的问题。旧项目要分别验证滚动位置和实际焦点。自定义控件需传递 id 和引用，并支持聚焦。

## 项目推导

以新增供应商为例，名称用 Input，地区从受控选项中用 Select 选择，启用状态用 Switch。名称项设置 validateTrigger="onBlur" 和 validateFirst，依次检查必填、空白字符、远程重名。若要边输边查，改用 onChange 并设 validateDebounce={400}。仅采纳当前值对应的返回，网络失败提示“暂时无法核对名称，请重试”。把超时当作重名会诱导用户修改正确数据。

提交时由 onFinish 发起保存，请求期间主按钮显示 loading 并阻止重复提交。服务端发现并发重名时，用 form.setFields 将错误写回名称项，展开所在分组，再调用 scrollToField('name', { focus: true })。保留其他输入，给出“名称已存在，请填写完整注册名称”等可执行提示。

## 验收

仅用键盘提交两个空必填项，首错应在固定顶栏下方可见，焦点落在控件，读屏能读出标签和错误。模拟旧请求后返回、断网和双击保存，确认旧结果被忽略、可重试且只发起一次保存。修正后提交，确认错误清除并显示成功结果。
