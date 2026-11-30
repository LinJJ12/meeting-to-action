# 技术方案展示契约 proposal@1.0

独立、带版本号的行动转化契约：它描述「会议分析 → 结构清楚的技术方案」，与 minutes-contract@1.0、issue-draft@1.0 一样**不拥有事实**。负责人、期限、状态等一律来自 `analysis-schema@1.0` 的 `decisions`、`actionItems`、`risks`、`openQuestions`、`conflicts`；方案只承载章节化 claim、逐条 basis 标注与可选 id 引用。

- 运行时契约：`src/domain/proposal.ts`（Zod，`.strict()`）；校验器：`validateProposal(input, analysis, draft)`（`src/core/proposal.ts`）；渲染器：`renderProposalDocument(input, analysis, document)`（`src/render/proposal.ts`）。
- 导出产物：`skills/meeting-to-action/references/proposal.schema.json`，由 `npm run skill:schema` 生成，随契约改动提交。
- 与 `issue-draft@1.0` 是两个独立契约（决议 ②）；basis 词汇表与 issue-draft@1.0 共用同一枚举；`analysis-schema@1.0` 不新增、不修改任何字段（决议 ⑥）。
- proposal 是本地文档：渲染始终携带完整证据，无 `quotes` 裁剪开关。
- 校验失败抛 `ProposalContractError`，`error.code` 为下文 6 个错误码之一，`error.message` 以错误码开头。

## 字段

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `contractVersion` | `"1.0"` | 是 | 契约版本；当前仅支持 1.0 |
| `meetingId` | string | 是 | 必须等于所引用 analysis 的 `meetingId` |
| `proposal.title` | string | 是 | 方案标题（编辑性文案） |
| `proposal.sections[]` | `{ kind, claims[] }` | 是 | ≥1 节；每节 ≥1 条 claim |
| `sections[].kind` | 枚举 | 是 | `background` / `goal` / `non-goal` / `requirement` / `approach` / `alternative` / `risk` / `acceptance` / `open-question` |
| `sections[].claims[].id` | string | 是 | 全文档唯一，供评审定位 |
| `sections[].claims[].text` | string | 是 | claim 文案 |
| `sections[].claims[].basis` | 枚举 | 是 | 与 issue-draft@1.0 共用：`meeting-fact` / `ai-suggestion` / `to-confirm` |
| `sections[].claims[].refs` | string[] | 视 basis | `meeting-fact` 强制 ≥1；建议/待确认可不引用；必须命中 analysis 五类条目 `id` 且不得重复 |
| `sections[].claims[].clarification` | string | 否 | 内联未定项标记（对应 spec-kit 的 `[NEEDS CLARIFICATION]`） |
| `sections[].claims[].alternativesRejected` | string | 否 | approach 用：为何拒绝更简单的替代方案 |

`kind` **可重复、可省略**：渲染器按 kind 分组、空缺跳过；同 kind 的 claim 合并到同一节并保留编辑顺序。骨架参考 spec-kit spec/plan 模板与 Google 设计文档惯例（背景/目标/非目标/需求/方案/方案对比/风险/验收/待确认）。

## basis 语义（与 issue-draft@1.0 同一规则）

| basis | 校验规则 | 渲染表现 |
| --- | --- | --- |
| `meeting-fact` | refs 强制 ≥1 且全部指向**已确立**条目：decision 仅 `confirmed`；action 仅 `accepted`/`in_progress`/`done`/`blocked`；risk/openQuestion/conflict 本身即会议记录在案的事实 | 无前缀 |
| `ai-suggestion` | refs 可选 | 前缀"**AI 建议**" |
| `to-confirm` | refs 可选 | 前缀"**待确认**" |

状态不升级：`meeting-fact` 引用 `proposed`/`unclear`/`rejected`/`superseded` 决定或 `proposed`/`unknown` 行动项一律拒绝。纯讨论内容（未形成五类条目）不能作为 `meeting-fact` 引用——如需锚定，先修订 analysis 再生成方案（决议 ⑥）。

## 校验规则（6 条，违反即拒绝）

1. `draft.meetingId === analysis.meetingId` → `PROPOSAL_MEETING_MISMATCH`
2. `contractVersion` 必须受支持（当前为 `1.0`）→ `PROPOSAL_CONTRACT_UNSUPPORTED`（优先于结构检查）
3. 所有 `refs` 必须命中 analysis 五类事实条目的 `id`，且不得重复 → `PROPOSAL_REF_UNKNOWN` / `PROPOSAL_SCHEMA_INVALID`
4. `basis === "meeting-fact"` 的 claim 必须携带 refs ≥1 且全部指向已确立条目 → `PROPOSAL_BASIS_MISMATCH`
5. 结构必须严格符合 Zod 契约（未知字段拒绝、`sections`/`claims` 非空、字面量版本等）；`claims[].id` 必须全文档唯一 → `PROPOSAL_SCHEMA_INVALID`
6. **逐字复用守卫**（确定性 EDM/DLP 对标）：宿主正文字段（`proposal.title`、`claims[].text`、`clarification`、`alternativesRejected`）不得逐字复用逐字稿原文——6-token 指纹比对（token = Unicode 字母/数字词或单个表意字符：CJK 统一表意字（含扩展 A/B）、假名、谚文及泰/老挝/高棉/缅甸文；恰 6 token 命中，短于 6 token 的短语与短段不受限；大小写与标点差异不影响判定；指纹按单 segment 构建，跨段拼接的复用不可见）→ `PROPOSAL_VERBATIM_REUSE`。proposal 虽为本地文档，claim 照抄原句仍是编辑层失职：原文由溯源附录承载，宿主只写自己的措辞。改写式复用与语义忠实度需要模型判断，不在确定性边界内，由 SKILL 自检步与人工评审把关

## 错误码

| code | 触发条件 |
| --- | --- |
| `PROPOSAL_SCHEMA_INVALID` | 结构不符合契约（规则 3/5），消息含字段路径与违规处数 |
| `PROPOSAL_CONTRACT_UNSUPPORTED` | `contractVersion` 不是受支持版本（规则 2） |
| `PROPOSAL_MEETING_MISMATCH` | `meetingId` 与 analysis 不一致（规则 1） |
| `PROPOSAL_REF_UNKNOWN` | `refs` 指向 analysis 中不存在的条目（规则 3） |
| `PROPOSAL_BASIS_MISMATCH` | `meeting-fact` 缺 refs 或引用了未确立条目（规则 4） |
| `PROPOSAL_VERBATIM_REUSE` | 宿主正文逐字复用了逐字稿原文（规则 6）；CLI 消息列出命中字段路径（不回显文本），MCP 返回稳定码 |

接线层另有两个入口错误码，不属于 `validateProposal` 的契约错误：`PROPOSAL_MISSING`（要求 `proposal` 模式但未提供草稿）与 `RENDER_MODE_INVALID`（渲染器收到非法模式值）。`PROPOSAL_MISSING` 在 CLI 以 `<code>: <message>` 写入 stderr 并 exit 1；非法 `--mode` 值是 CLI 的参数错误（打印用法提示并 exit 1），MCP 侧则返回 `RENDER_MODE_INVALID` 稳定码；MCP 把两类失败都映射为 `isError: true`。

## 渲染与接线

渲染器输出一份本地技术方案文档：文档头（标题、会议 ID/日期）、未解决分歧警告段（软门禁，决议 ⑤）、按固定 kind 顺序分节的 claim（basis 前缀、"待澄清"/"否决的替代方案"子行）、溯源附录（claim → 引用条目 → 证据定位；议题证据单列一节；未引用的 analysis 条目单列）与草稿脚注（事实以附录条目为准，"AI 建议"/"待确认"内容不构成事实断言）。**一次渲染至多一个交付物**：`--minutes`/`--issues`/`--proposal` 互斥。

CLI：

```sh
npm run dev -- report normalized.json --analysis analysis.json \
  [--proposal proposal.json] [--mode minutes|actions|evidence|issues|proposal] [--out proposal.md]
```

- 提供 `--proposal` 时默认模式为 `proposal`；`--mode proposal` 但缺 `--proposal` → `PROPOSAL_MISSING`；与其他交付物草稿同时给出 → 用法错误 exit 2。
- `--proposal` 读取或 JSON 解析失败 → `INPUT_JSON_INVALID`；契约校验失败 → `PROPOSAL_*` 码。提供 `--proposal` 时即使 `--mode evidence` 也会先校验该文档。

MCP `render_report`：

- 可选参数 `proposal`（JSON 字符串，受 2 MiB 内容上限约束）；与 `minutes`/`issues` 同时提供以 INPUT_INVALID 拒绝。
- `get_meeting_schema` 响应包含 `proposal` JSON Schema。
- 渲染前顺序固定：`validateAnalysis`（既有）→ `validateProposal`（有 proposal 时）→ 渲染；返回 `{markdown}`。

## 与 analysis-schema@1.0 的关系

- 不新增、不修改 `analysis-schema@1.0`；技术方案是叠加在事实之上的转化层契约。
- analysis 是事实唯一来源；渲染层把 id 解析回事实并显示状态标签（与 minutes/issue 渲染共用同一份常量表，跨交付物逐字一致）。
- 方案中的推导内容永远以"AI 建议"前缀呈现；外部写入不在本契约与渲染器内发生。

## 产品决策默认结论（2026-11-29 决议，issue #39）

1. **契约拆分**：`proposal@1.0` 与 `issue-draft@1.0` 各自独立版本线。
2. **章节结构**：九类 kind 可重复可省略，渲染按固定顺序分组——结构清晰但不僵化。与市面实现计划模板（awesome-copilot / create-implementation-plan / spec-kit / Google 设计文档）对齐；"依赖"与"测试策略"不设独立 kind，分别由 `requirement` 与 `acceptance` claim 承载，避免 kind 膨胀。
3. **事实边界**：方案的事实区只允许引用已确立条目；推导内容一律标"AI 建议"。
4. **未定项内联**：`clarification` 字段对应 spec-kit 的 `[NEEDS CLARIFICATION]`，不假装完整。
5. **验收标准**：由宿主撰写并进评测 rubric（写成可人工验证的行为）；渲染层不额外加提示文案。
6. **topics 无 ID**：v1.0 不动 `analysis-schema@1.0`，纯讨论内容不得作为 `meeting-fact` 引用。
7. **附录覆盖**：与 minutes 附录同原则——正文引用、全部议题证据和其余可引用条目的证据都保留在附录，不静默丢弃任何分析产物的出处。
8. **Rollout 不进方案**：实施步骤/里程碑属任务范畴，由 issue-draft@1.0 承载；方案只定义"是什么/为什么/怎么做"。
