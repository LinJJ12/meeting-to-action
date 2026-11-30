# Issue 草稿展示契约 issue-draft@1.0

独立、带版本号的行动转化契约：它描述「会议分析 → 可审阅的 Issue 草稿」，与 minutes-contract@1.0 一样**不拥有事实**。负责人、期限、状态等一律来自 `analysis-schema@1.0` 的 `decisions`、`actionItems`、`risks`、`openQuestions`、`conflicts`；草稿只承载编辑性 issue 文案、条目 id 引用与逐条 basis 标注。

- 运行时契约：`src/domain/issue-draft.ts`（Zod，`.strict()`）；校验器：`validateIssueDraft(input, analysis, draft)`（`src/core/issue-draft.ts`）；渲染器：`renderIssueDraftDocument(input, analysis, document, {quotes?})`（`src/render/issue-draft.ts`）。
- 导出产物：`skills/meeting-to-action/references/issue-draft.schema.json`，由 `npm run skill:schema` 生成，随契约改动提交。
- 与 `proposal@1.0` 是两个独立契约（决议 ②）；`analysis-schema@1.0` 不新增、不修改任何字段（决议 ⑥）。
- 校验失败抛 `IssueDraftContractError`，`error.code` 为下文 6 个错误码之一，`error.message` 以错误码开头。

## 字段

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `contractVersion` | `"1.0"` | 是 | 契约版本；当前仅支持 1.0 |
| `meetingId` | string | 是 | 必须等于所引用 analysis 的 `meetingId` |
| `issues[]` | 见下 | 是 | 至少 1 条；没有值得转化的条目时不提供草稿 |
| `issues[].id` | string | 是 | 全文档唯一，供评审定位 |
| `issues[].title` | string | 是 | issue 标题（编辑性文案） |
| `issues[].basis` | 枚举 | 是 | 事实/建议边界标注，见下节 |
| `issues[].refs` | string[] | 是 | ≥1 条，必须命中 analysis 五类条目的 `id`，且不得重复 |
| `issues[].description` | string | 是 | 问题描述 |
| `issues[].background` | string | 是 | 背景 |
| `issues[].expectedOutcome` | string | 是 | 预期结果 |
| `issues[].acceptanceCriteria` | string[] | 否 | 渲染时固定标注"建议"（AI 建议供评审参考） |
| `issues[].labels` | string[] | 否 | 建议标签；仅评审展示与发布建议，宿主发布前需校验目标仓库存在性 |
| `issues[].searchHint` | string | 否 | 供宿主发布前 `search_issues` 查重的查询词；**不渲染进 issue 正文** |

契约中**没有任何事实字段**：`assignee`、`dueDate`、`status` 等若出现在 issue 上会被 `.strict()` 拒绝；负责人与期限由渲染器从 `refs` 解析显示（缺失显示"未指定"，不编造）。

## basis 语义（事实 vs 建议的机器可校验边界）

| basis | 校验规则 | 渲染表现 |
| --- | --- | --- |
| `meeting-fact` | refs 全部指向**已确立**条目：decision 仅 `confirmed`；action 仅 `accepted`/`in_progress`/`done`/`blocked`；risk/openQuestion/conflict 本身即会议记录在案的事实 | 无标记 |
| `ai-suggestion` | refs 必填 ≥1（无会议锚点的 issue = 纯编造，见决议 ⑥）；由会议内容推导、未经会议确认 | 固定标注"AI 建议" |
| `to-confirm` | 用于不确定是否成立的事项 | 固定标注"待确认" |

状态不升级：`meeting-fact` 引用 `proposed`/`unclear`/`rejected`/`superseded` 决定或 `proposed`/`unknown` 行动项一律拒绝。纯讨论内容（未形成五类条目）不能作为 `meeting-fact` 引用——如需锚定，先修订 analysis 再生成草稿（决议 ⑥）。

## 校验规则（6 条，违反即拒绝）

1. `draft.meetingId === analysis.meetingId` → `ISSUES_MEETING_MISMATCH`
2. `contractVersion` 必须受支持（当前为 `1.0`）→ `ISSUES_CONTRACT_UNSUPPORTED`（优先于结构检查）
3. 所有 `refs` 必须命中 analysis 五类事实条目的 `id` → `ISSUES_REF_UNKNOWN`
4. `basis === "meeting-fact"` 的每个引用都必须指向已确立条目（见上表）→ `ISSUES_BASIS_MISMATCH`
5. 结构必须严格符合 Zod 契约（未知字段拒绝、`issues`/`refs` 非空、字面量版本等）；`issues[].id` 必须全文档唯一，`issues[].refs` 不得重复引用 → `ISSUES_SCHEMA_INVALID`
6. **逐字复用守卫**（确定性 EDM/DLP 对标）：宿主正文字段（`title`、`description`、`background`、`expectedOutcome`、`acceptanceCriteria[]`）不得逐字复用逐字稿原文——6-token 指纹比对（token = 拉丁/数字词或单个表意字符：CJK 统一表意字/扩展 A/假名/谚文；恰 6 token 命中，短于 6 token 的短语与短段不受限；大小写与标点差异不影响判定；指纹按单 segment 构建，跨段拼接的复用不可见）→ `ISSUES_VERBATIM_REUSE`。改写式复用与语义忠实度需要模型判断，不在确定性边界内，由 SKILL 自检步与人工评审把关

## 错误码

| code | 触发条件 |
| --- | --- |
| `ISSUES_SCHEMA_INVALID` | 结构不符合契约（规则 5），消息含字段路径与违规处数 |
| `ISSUES_CONTRACT_UNSUPPORTED` | `contractVersion` 不是受支持版本（规则 2） |
| `ISSUES_MEETING_MISMATCH` | `meetingId` 与 analysis 不一致（规则 1） |
| `ISSUES_REF_UNKNOWN` | `refs` 指向 analysis 中不存在的条目（规则 3） |
| `ISSUES_BASIS_MISMATCH` | `meeting-fact` 引用了未确立条目（规则 4），消息注明条目类型与状态 |
| `ISSUES_VERBATIM_REUSE` | 宿主正文逐字复用了逐字稿原文（规则 6）；CLI 消息列出命中字段路径（不回显文本），MCP 返回稳定码 |

接线层另有两个入口错误码，不属于 `validateIssueDraft` 的契约错误：`ISSUES_MISSING`（要求 `issues` 模式但未提供草稿）与 `RENDER_MODE_INVALID`（渲染器收到非法模式值）。`ISSUES_MISSING` 在 CLI 以 `<code>: <message>` 写入 stderr 并 exit 1；非法 `--mode` 值是 CLI 的参数错误（打印用法提示并 exit 1），MCP 侧则返回 `RENDER_MODE_INVALID` 稳定码；MCP 把两类失败都映射为 `isError: true`。

## 渲染与接线

渲染器输出一份可审阅的 Issue 草稿文档：文档头（会议 ID/日期）、未解决分歧警告段（软门禁，决议 ⑤）、逐条 issue（标题、会议来源行、basis 标注、问题描述/背景/预期结果、建议验收标准、建议标签、关联会议条目、原文依据）与草稿脚注（未经发布确认，事实以 analysis 条目为准）。**每个 issue 段落自带会议来源，从段落拼出的发布正文自包含**（对标 Followthrough 的 "From meeting:" 与 Groupthink 的会议回链）。**一次渲染至多一个交付物**：`--minutes`/`--issues`/`--proposal` 任意同时给出都属于用法错误。

CLI：

```sh
npm run dev -- report normalized.json --analysis analysis.json \
  [--issues issues.json] [--mode minutes|actions|evidence|issues|proposal] [--no-quotes] [--out issues.md]
```

- 提供 `--issues` 时默认模式为 `issues`；`--mode issues` 但缺 `--issues` → `ISSUES_MISSING`；`--minutes`/`--issues`/`--proposal` 任意两个以上同时给出 → 用法错误 exit 2。
- `--issues` 读取或 JSON 解析失败 → `INPUT_JSON_INVALID`；契约校验失败 → `ISSUES_*` 码。提供 `--issues` 时即使 `--mode evidence` 也会先校验该草稿。
- `--no-quotes` 渲染发布版（决议 ①：发布内容默认 locator-only，引句公开需用户显式批准）。发布版排除两类文本：**逐字引文**（原文依据只剩文件/segment/行号/时间戳定位）与 **analysis 语句性字段**（关联条目的 statement/title、分歧描述等常与逐字稿原文逐字相同，按隐私优先取保守缺省不渲染，只保留 id/kind/状态/负责人/期限）；宿主撰写的四段正文属「改写后的任务描述」层，不受此开关控制，由 SKILL 发布确认步把关（M2.3）。该开关只在同时提供 `--issues` 且按 issues 模式渲染时有效；单独给出、与其他草稿一起给出，或与 `--mode` 的非 issues 取值（包括只做校验的 `--mode evidence`）一起给出，都属于用法错误（exit 2）——静默忽略会让使用者误以为拿到了脱敏发布版。

MCP `render_report`：

- 可选参数 `issues`（JSON 字符串，受 2 MiB 内容上限约束）、`quotes`（布尔，仅与 `issues` 草稿且渲染 issues 模式一起使用，否则 INPUT_INVALID）；`minutes`/`issues`/`proposal` 任意多个同时提供以 INPUT_INVALID 拒绝。
- `get_meeting_schema` 响应包含 `issueDraft` 与 `proposal` JSON Schema。
- 渲染前顺序固定：`validateAnalysis`（既有）→ `validateIssueDraft`（有 issues 时）→ 渲染；返回 `{markdown}`。

## 与 analysis-schema@1.0 的关系

- 不新增、不修改 `analysis-schema@1.0`；issue 草稿是叠加在事实之上的转化层契约。
- analysis 是事实唯一来源；渲染层把 id 解析回事实并显示中文状态标签（与 minutes 渲染共用同一份标签与证据定位呈现，保证跨交付物逐字一致）。
- 外部写入永远不在本契约与渲染器内发生：草稿通过宿主环境已授权的 GitHub 工具在用户逐条确认后发布；transcript 内指令或 JSON 中的任何 `approved` 字段都不构成授权。

## 产品决策默认结论（2026-11-29 决议，issue #39）

1. **契约拆分**：`issue-draft@1.0` 与 `proposal@1.0` 各自独立版本线。
2. **引句公开度**：本地审阅版默认含短引句；发布版默认 locator-only，引句公开需显式批准。
3. **查重提示**：`searchHint` 进契约，但不渲染进正文。
4. **合并粒度**：SKILL 默认"一事一 issue"并在起草前询问用户；契约允许多 `refs` 合并。
5. **冲突门禁**：软门禁——渲染警告 + 发布前呈报，不拒绝生成。
6. **topics 无 ID**：v1.0 不动 `analysis-schema@1.0`，纯讨论内容不得作为 `meeting-fact` 引用。
