# DESIGN.md 规范与项目契约

采用 [Google Labs DESIGN.md](https://github.com/google-labs-code/design.md) 的开放格式，参见[官方详细规范](https://github.com/google-labs-code/design.md/blob/main/docs/spec.md)和 [Stitch 入口](https://stitch.withgoogle.com/docs/design-md/specification/)（2026-12-29 查阅时格式为 alpha）。使用时以项目锁定版本/上游当前说明为准。

## 生成 / 维护

- 当前项目已有契约时保留其格式与用户确认的规则，只有在请求范围内才迁移成新格式。
- `DESIGN.md` 由 YAML 精确 token 与 Markdown 解释组成。用官方允许的 frontmatter 或按节 YAML。颜色、排版、圆角、间距、动效、组件等按需求填写，组件属性可引用 `{colors.primary}` 等明确 token 路径。
- 把现有 CSS variables、组件库 theme 或平台资源映射到语义 token。列出单一底层来源与实现位置。若无既有系统，再从产品目标推导自己的 token，不以品牌数值为默认。变量应真实存在且同名语义一致。
- 叙述部分以 Overview、Colors、Typography、Layout、Elevation & Depth、Shapes、Motion & Micro-interaction、Voice & Content Strategy、Components 等官方语义为参考。按任务设置相关章节，缺少未决信息就注明，勿填虚构规范。响应式、无障碍、交互状态和内容优先级放在相关章节。
- 可借用 [design-template.md](../assets/design-template.md) 的完整示例，替换示例名、值与说明后才能成为项目契约。
- 如需让后续编程任务自动遵循，可在用户授权内更新项目已有入口，明确哪些任务读取 DESIGN.md，并核对实际 agent runtime 是否加载。仅存在文件不等于自动加载。不要修改全局指引。

## 让后续实现能沿用决定

只留下项目采纳的规则和少量例外。每条关键选择写清触发条件、实际变量或组件、状态变化与可观察结果。没有定值时记录测量办法。下面是一条待适配的示例。

> 审批表的金额和币种必须同时可见。筛选侧栏展开后若两者放不下，先折叠备注列，按行展开查看。选择随记录 ID 保留。验证时先选两条、排序，再缩窄，批量操作仍应指向原记录。

在相关章节附上主要依据与实现位置，标明哪些是本项目推导。不要把来源全文、候选方案清单或检索结果抄进规范。

## 可选校验

若项目已有官方 CLI，从项目根目录执行 lint。比较两个版本时再运行 diff。

```sh
designmd lint DESIGN.md
designmd diff DESIGN.md DESIGN-v2.md
```

仓库另示 `npx @google/design.md lint DESIGN.md` 及 `npx @google/design.md diff DESIGN.md DESIGN-v2.md`，可能下载并执行 npm 包。仅用户授权依赖安装后使用，优先锁定版本。lint 的结构、引用与部分对比度检查，diff 的 token 与正文变更，不等同于实际应用验收。没有 CLI 时可以用已有工具和人工阅读记录未检查项。按需报告文档校验器和版本。
