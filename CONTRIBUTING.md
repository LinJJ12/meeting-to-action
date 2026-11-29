简体中文（主版） | [English](docs/en/CONTRIBUTING.md)

# 贡献指南

本文档是多人协作的唯一权威来源：代码风格、目录职责、测试与验证、提交与 PR 流程都以这里为准。面向 AI 协助者的精简版见 [AGENTS.md](AGENTS.md)，两者冲突时以本文档为准。

本项目的协作约定由一期协作规范（issue #32，已关闭）定稿而来，对新代码生效；修改本文档请走 PR，不在评论里做口头变更。

## 环境要求

- Node.js ≥ 20（与 `package.json` 的 `engines` 一致），npm
- 插件打包及其回归测试需要系统 `tar`；格式化及其他测试由仓库内依赖提供

## 快速开始

```sh
npm ci
npm run preflight
```

`preflight` 是本仓库唯一的完整门禁，依次执行：

| 步骤 | 命令 | 作用 |
|---|---|---|
| 1 | `npm run typecheck` | TypeScript 严格编译（`strict` + `noUncheckedIndexedAccess` + `exactOptionalPropertyTypes`） |
| 2 | `npm run lint` | ESLint 正确性检查（零告警；不做风格与复杂度检查） |
| 3 | `npm run build` | 构建 `dist/` |
| 4 | `npm test` | vitest 全量测试 |
| 5 | `npm run mcp:smoke` | 编译产物上的 stdio MCP 冒烟 |
| 6 | `npm run plugin:build` | 构建单插件上传包和本地插件市场 |
| 7 | `npm run format:check` | Prettier 格式检查（`src tests scripts`） |

提交前必须跑完整 preflight。CI 会在 push 与 PR 上运行同一套七步（Node 22/24 矩阵），以 CI 通过为准；PR 的「验证」段同时贴本地 preflight 结果。

单独使用某个脚本时：`npm run format` 自动格式化，`npm run skill:schema` 重新生成 Skill 内的契约 schema，`npm run plugin:check-installed` 在本地 Codex 上验证插件安装。

## 协作工作流（六阶段）

自 2026-11-29 起生效的流程约定。一个开发任务分为六个阶段：**Brainstorm 需求澄清 → Design 方案设计 → Plan 任务规划 → Execute 实现执行 → Verify 验证审查 → Ship 交付沉淀**。每个阶段由三件约束构成：**Skill**（Agent 怎样行动的行为约束）、**Artifact**（落盘保存已确认事实的材料）、**Gate**（不满足就停下的通过条件）。

- 六阶段是**风险地图不是流水线**：哪一段容易失控就先补哪一段。回退是正常动作——Execute 发现方案撑不住退回 Design，Verify 发现需求遗漏退回 Plan；发现证据与假设冲突后仍向前，才会把小问题拖成大返工。
- **按任务规模缩放**：单文件、低风险的小修走直通路径（直接对话 + preflight + 普通 PR）；跨模块、契约、隐私、发布相关，或需要多人接力长期维护的任务必须走全阶段。
- 本仓库的阶段实践参照 #39 决议版里程碑（issue 拆分、验收标准、一主题一 PR）。

### 1. Brainstorm · 需求澄清

**Gate：关键取舍已确认；未确认不进入方案与实现。**

- **事实与决策分工**：能从仓库、issue、契约文档查到的事实（受影响模块、既有约定、契约现状）由 AI 自查，不推给人；产生业务后果的取舍（范围、优先级、兼容成本、隐私口径、不做什么）必须由维护者拍板。AI 可以整理选项并给出推荐答案，不能替团队默认。
- 一次只问一个问题并等答案，沿决策树逐个澄清；一次抛出多个问题，未回答的项会被默认补全。
- **Artifact**：结论写入 issue 的「范围 / 不做 / 验收」或方案评论。「不确定的需求先问，不把猜测写成实现」由此落为可检查的行为。

### 2. Design · 方案设计

**Gate：边界与测试入口已确认。**

- 方案材料不求长，五要素：目标与边界、进入现有系统的位置、接口/契约影响、兼容与降级策略、**明确不做什么**。
- **测试接缝前置**：先定在哪些入口观察结果（优先复用现有接缝——CLI/MCP 入口、校验器负向探针、契约测试），执行阶段不临场发明观察点。
- 尊重既有契约文档（DATA-SCHEMA / MINUTES-CONTRACT / ISSUE-DRAFT-CONTRACT / PROPOSAL-CONTRACT）与 `docs/design/` 既有决议：新方案与之冲突时，要么改方案，要么在 PR 中显式修订并说明，不能绕开。
- 术语与契约文档、[INDEX.md](docs/INDEX.md) 的领域词汇保持一致，不另造一套词。

### 3. Plan · 任务规划

**Gate：每项任务都能说明完成条件；拆分经维护者确认后开工。**

- **垂直切片**：每个任务切一条窄但完整的路径，穿过契约、实现、入口、测试，可独立演示验证；不按技术层横切（「改 schema」「改渲染」各自完成却拼不起来）。
- 切片大小以**一个全新会话能稳定做完**为准；切片间有依赖的显式声明 blocking 顺序。
- 每项任务自带验收标准（给定…当…那么…，或可核对的清单）；写不出「做完能演示什么」的切片就是还没拆到位。
- **Artifact**：roadmap / issue 的里程碑与任务拆分（实践样例：#39 决议版 §10 的 M2.x 拆分）。

### 4. Execute · 实现执行

**Gate：当前切片拿到新鲜、可重复的验证证据；没有证据不推进下一项。**

- 实现的输入是 Plan 的产物：不凭印象开工，不自行扩大范围，范围外发现走新 issue。
- **测试先行**：先写失败测试（RED），最小实现转绿（GREEN）；协议、复杂 UI 等不适合严格单元测试的场景可改用契约检查或联调，但观察点必须是 Design 阶段定下的接缝。
- **短反馈循环**：改动过程中频繁跑单测与类型检查，完整 preflight 在收尾跑一次（见「快速开始」）；一次改动一个主题，小步提交。
- 失败反复出现且指向方案本身时退回 Design 重看边界，不在执行层硬修。

### 5. Verify · 验证审查

**Gate：Blocker 清零、新鲜验证证据进入 PR「验证」段；有未处理 Blocker 不进入发布。**

- **双轴审查**（自 PR #55/#56 起实践，本节成文）：钉死比较点（如 `origin/main...HEAD` 的确定 diff），Standards 轴与 Spec 轴独立审查——
  - **Standards 轴**：代码是否符合本仓库规范（本文各节、错误码纪律、隐私红线、文档同步义务）；
  - **Spec 轴**：实现是否忠实覆盖原始 issue/方案的每条范围与验收，有没有顺手扩范围或漏做。
  - 两轴报告**分开呈现、不合并不重排**，防止「代码写得好」平均掉「需求没做对」；发现项按 Blocker / Should-fix / Nit 分诊，Blocker 不处理不放行。
- **不得自证完成**：任何「已验证」的说法必须附运行命令与输出汇总，「应该能过」不算证据。AI 负责扫 diff、追调用链、跑测试、查异常分支；风险能否接受、需求解释是否正确、哪些问题阻塞发布，由维护者判断。
- 机械检查以 preflight + CI 为准（见「快速开始」与「测试与验证」）；测试只回答测试里写过的问题，Spec 轴需对照需求断言（如「发布版不出现 analysis 语句性文本」）与数据流人工走查。
- 涉及隐私面的改动加**静默泄漏探针**：专门走查逐字稿内容、用户信息是否会出现在发布版渲染、日志、错误细节等不该出现的位置。

### 6. Ship · 交付沉淀

**Gate：发布与接续路径闭环；代码合并不等于交付完成。**

- PR 四段结构与 CHANGELOG / release 留档（见「分支、提交与 PR」）。
- **遗留问题留档**：因排期、范围没做完的事写回 issue 或 roadmap，不靠记忆。
- **经验回流**：同类问题在 Review 反复出现时，把结论走 PR 写回本指南或对应契约文档，而不是只留在评论里；一次性排期、临时字段不进长期规范。
- **跨会话 Handoff**：长任务中断时记录——当前目标、已完成、依据（引用 issue/PR/文档路径，**不复制内容**，避免制造第二份先过期的事实源）、验证状态、剩余风险、下一步。临时 Handoff 放本地或评论，不入仓库长期文档。

方法论参考：[从 AI 写代码到 AI 工作流——六阶段](https://czm15053.github.io/ai-workflow-six-stages/)（2026-11-29 阅读）；Skill/Artifact/Gate 与缩放原则出自该文，本节的仓库化映射（preflight、契约文档、PR 四段、隐私红线）以本文为准。

## 代码风格

- 缩进 2 空格、UTF-8、LF、文件末尾保留换行；行宽软上限 100 字符（由 `.editorconfig` 与 `.prettierrc.json` 规定）
- **格式由 Prettier 强制**：`src`、`tests`、`scripts` 必须通过 `format:check`；不要手写「看起来像 Prettier」的代码绕过检查
- **ESLint 只做正确性检查**：`npm run lint` 必须零告警；规则集＝`@eslint/js` 推荐集 + typescript-eslint 推荐集 + 两条 type-aware 规则（`no-floating-promises`、`no-misused-promises`），不做风格/复杂度检查、不自动 fix（风格交给 Prettier）
- 双引号、语句末尾分号
- 不做大范围格式重排：修改既有文件时只格式化自己改动的行；如果确实需要整文件格式化，把它作为**独立的 format commit**（历史已用 `.git-blame-ignore-revs` 保护 blame）
- 注释以中文为主，解释「为什么」（取舍、原因、边界），不复述代码；代码标识符用英文
- 公共契约模块（schema、limits、错误处理）必须有说明用途与边界的注释

### TypeScript

- `tsconfig.json` 的严格选项不得放宽
- 只用具名导出，不新增 `export default`
- ESM 相对导入必须带 `.js` 后缀（NodeNext 要求）
- `!` 非空断言仅当不变量在局部可证时使用；生产代码优先显式 guard，测试中允许
- 对外错误遵循 `稳定错误码: 一行细节`，细节不得回显用户字段值；**新增错误码必须同步 `docs/guides/MCP.md` 与其 `docs/en/guides/` 英文变体**

### 命名

| 对象 | 约定 |
|---|---|
| 文件名 | kebab-case |
| 类型 / 类 | PascalCase |
| 常量 | SCREAMING_SNAKE_CASE |
| 函数 / 变量 | camelCase |

## 生成物与依赖边界

- 不手改 `dist/`、`skills/meeting-to-action/references/*.schema.json` 等生成物
- 改动 `MeetingAnalysisSchema` / `MinutesDocumentSchema` 后必须运行 `npm run skill:schema`，把重新生成的 schema 随**同一个 PR** 提交
- 插件产物只通过 `npm run plugin:build` 生成；`plugin/` 下的清单才是源码
- 新增运行时/开发依赖必须在 PR 中说明理由并检查许可证
- 不引入：数据库、网络监听、持久化存储、自研模型调用链路。需要新模型 Provider 时先开 issue 讨论，并复用 `src/providers/` 的抽象

## 测试数据与隐私红线

- **含真实会议内容或个人信息的样本一律不得提交进仓库**（tests fixtures、examples、docs 示例都算）
- issue / PR 中的验证记录只贴汇总数字（如「12 份中 10 份完整保留」），不贴逐字稿原文片段
- 第三方数据集入库前必须核查许可证与授权用途；无入库授权的数据只在本地验证
- fixtures 与示例不得包含凭据、密钥、真实账号

## 测试与验证

- 任何行为改动必须带测试；纯重构必须证明测试零改动（或仅位置移动）
- 契约改动（`analysis-schema@1.0` / `minutes-contract@1.0`、`src/domain/schema.ts`、错误码集合）必须：
  - 同步 `docs/en/contracts/DATA-SCHEMA.md` / `docs/contracts/MINUTES-CONTRACT.md` / `docs/guides/MCP.md`
  - 涉及 `MeetingAnalysisSchema` / `MinutesDocumentSchema` 时重跑 `npm run skill:schema`
  - 在 PR 标题中注明契约影响
- 提交前跑完整 `npm run preflight`；PR 的「验证」段贴本地结果（tsc / eslint / vitest 汇总行 / build / smoke / format:check）
- CI 在 push 与 PR 上运行同一套七步（Node 22/24），以 CI 通过为准；PR 的「验证」段同时贴本地结果

## 文档规范

- 区分「当前已实现」与「未来计划」，不把计划写成现有功能
- 行为或契约变化必须同步对应文档（DATA-SCHEMA / MINUTES-CONTRACT / MCP / PLUGIN-INSTALL / CLIENT-SETUP 等，按影响范围选择）
- 用户向核心文档为中英双语对：中文主版（根目录或 docs/，无后缀）+ `docs/en/` 下同名英文变体，**改动主版内容必须同步英文变体**；命名与权威版本约定见 [docs/INDEX.md](docs/INDEX.md) 的「文档语言规范」
- 新增文档必须登记进 [docs/INDEX.md](docs/INDEX.md) 索引
- 目录职责见 [docs/INDEX.md](docs/INDEX.md) 的「文件结构约定」；架构与交付计划见 [docs/en/design/AGENT-TOOLKIT.md](docs/en/design/AGENT-TOOLKIT.md)

## 分支、提交与 PR

- 分支：`<type>/<短主题>`，常用 type：`feat` / `fix` / `docs` / `style` / `test` / `improve` / `integration` / `project`；一个分支只做一个主题
- 提交：`<type>(<scope>): <主题>`，scope 用模块名（`core` / `mcp` / `plugin` / `normalize` / `cli` 等）；模块级改动必须带 scope；跨模块行为修复带 issue 引用（如 `fix(mcp): ... (#24)`）
- PR 使用四段结构：**做了什么 / 改动 / 验证 / 范围**；「范围」段明确「不做什么」
- 至少一名维护者 approve 后合并；保持 merge commit 方式

## 提交前检查清单

- [ ] `npm run preflight` 全部通过
- [ ] 行为改动带测试；契约改动同步了文档与生成的 schema
- [ ] 没有提交真实会议内容、个人信息、凭据或未授权数据
- [ ] 没有手改 `dist/` 与生成的 schema
- [ ] PR 标题、body 四段结构与 issue 引用完整
- [ ] 关键取舍在动手前已确认（跨模块、契约、隐私、发布类改动）
- [ ] 双轴审查已完成：Standards 与 Spec 分轴过查、发现项分诊、Blocker 清零
