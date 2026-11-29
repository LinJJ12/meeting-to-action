import { z } from "zod";
import type { MeetingAnalysis, MeetingInput } from "../domain/schema.js";
import {
  ISSUE_DRAFT_CONTRACT_VERSION,
  IssueDraftDocumentSchema,
  type IssueDraftDocument,
  type IssueErrorCode,
} from "../domain/issue-draft.js";
import { buildTranscriptFingerprint, findVerbatimReuse } from "./verbatim.js";

export type IssueFactKind = "decision" | "action" | "risk" | "openQuestion" | "conflict";
interface FactEntry {
  kind: IssueFactKind;
  status?: string;
}
/** 已确立的行动项状态：proposed/unknown 不算会议确立的事实。 */
const ESTABLISHED_ACTION_STATUSES = new Set(["accepted", "in_progress", "done", "blocked"]);

/** 确定性 issue-draft@1.0 校验失败；`code` 是 ISSUE_DRAFT_ERROR_CODES 之一。 */
export class IssueDraftContractError extends Error {
  readonly code: IssueErrorCode;
  constructor(code: IssueErrorCode, detail?: string) {
    super(detail ? code + ": " + detail : code);
    this.name = "IssueDraftContractError";
    this.code = code;
  }
}

/**
 * 校验宿主模型起草的 issue 草稿与其所转化的 analysis。
 * 只有「结构 + id 映射 + 事实/建议边界 + 逐字复用守卫」是确定性的；issue 的取舍、
 * 语义忠实度与验收标准起草仍属宿主模型（SKILL 自检步 + 人工评审把关）。
 * refs 必须命中真实 analysis 条目；`meeting-fact` 只能引用已确立条目——confirmed
 * 决定与不再是 proposed/unknown 的行动项（风险、待确认问题与分歧本身即会议记录
 * 在案的事实）。宿主正文字段不得逐字复用逐字稿原文（确定性 EDM/DLP 对标守卫）：
 * 标题、四段正文、验收标准照抄原文会被要求改写，语义忠实的措辞请引用 refs 而非
 * 复制原句。
 */
export function validateIssueDraft(
  input: MeetingInput,
  analysis: MeetingAnalysis,
  draft: unknown,
): IssueDraftDocument {
  const candidate =
    draft !== null && typeof draft === "object"
      ? (draft as { contractVersion?: unknown })
      : undefined;
  if (
    typeof candidate?.contractVersion === "string" &&
    candidate.contractVersion !== ISSUE_DRAFT_CONTRACT_VERSION
  )
    throw new IssueDraftContractError(
      "ISSUES_CONTRACT_UNSUPPORTED",
      "unsupported issue draft contract version",
    );
  let document: IssueDraftDocument;
  try {
    document = IssueDraftDocumentSchema.parse(draft);
  } catch (error) {
    throw new IssueDraftContractError("ISSUES_SCHEMA_INVALID", describeSchemaIssues(error));
  }
  if (document.meetingId !== analysis.meetingId)
    throw new IssueDraftContractError(
      "ISSUES_MEETING_MISMATCH",
      "issue draft and analysis refer to different meetings",
    );
  const facts = new Map<string, FactEntry[]>();
  const addFact = (id: string, kind: IssueFactKind, status?: string) => {
    const entry = { kind, ...(status === undefined ? {} : { status }) };
    const entries = facts.get(id);
    if (entries) entries.push(entry);
    else facts.set(id, [entry]);
  };
  for (const item of analysis.decisions) addFact(item.id, "decision", item.status);
  for (const item of analysis.actionItems) addFact(item.id, "action", item.status);
  for (const item of analysis.risks) addFact(item.id, "risk");
  for (const item of analysis.openQuestions) addFact(item.id, "openQuestion");
  for (const item of analysis.conflicts) addFact(item.id, "conflict");
  const issueIds = new Set<string>();
  for (const issue of document.issues) {
    if (issueIds.has(issue.id))
      throw new IssueDraftContractError("ISSUES_SCHEMA_INVALID", "issues[].id 必须在全文档内唯一");
    issueIds.add(issue.id);
    // refs 是 issue 的锚点集合：重复引用只会让关联条目与原文依据渲染两遍，
    // 属于宿主起草缺陷而非有效语义，按结构违规拒绝。
    if (new Set(issue.refs).size !== issue.refs.length)
      throw new IssueDraftContractError("ISSUES_SCHEMA_INVALID", "issues[].refs 不能有重复引用");
    for (const ref of issue.refs) {
      const entries = facts.get(ref);
      if (!entries)
        throw new IssueDraftContractError(
          "ISSUES_REF_UNKNOWN",
          "issue 引用了 analysis 中不存在的条目",
        );
      if (issue.basis !== "meeting-fact") continue;
      for (const entry of entries) {
        const established =
          entry.kind === "decision"
            ? entry.status === "confirmed"
            : entry.kind === "action"
              ? entry.status !== undefined && ESTABLISHED_ACTION_STATUSES.has(entry.status)
              : true;
        if (!established)
          throw new IssueDraftContractError(
            "ISSUES_BASIS_MISMATCH",
            "meeting-fact 引用了未确立条目（" +
              entry.kind +
              (entry.status === undefined ? "" : " status=" + entry.status) +
              "）",
          );
      }
    }
  }
  // 逐字复用守卫（确定性 EDM/DLP 对标）：宿主正文字段照抄逐字稿原文会随发布
  // 外流（决议 ① 隐私优先），按字段路径拒绝、不回显命中文本。语义层面的忠实度
  // 需要模型判断，不在此边界内——由 SKILL 自检步与人工评审把关。
  const fingerprint = buildTranscriptFingerprint(input);
  const hostTexts: Array<{ path: string; text: string }> = [];
  document.issues.forEach((issue, index) => {
    const base = "issues[" + index + "]";
    hostTexts.push(
      { path: base + ".title", text: issue.title },
      { path: base + ".description", text: issue.description },
      { path: base + ".background", text: issue.background },
      { path: base + ".expectedOutcome", text: issue.expectedOutcome },
      ...(issue.acceptanceCriteria ?? []).map((criterion, criterionIndex) => ({
        path: base + ".acceptanceCriteria[" + criterionIndex + "]",
        text: criterion,
      })),
    );
  });
  const reused = findVerbatimReuse(fingerprint, hostTexts);
  if (reused.length)
    throw new IssueDraftContractError(
      "ISSUES_VERBATIM_REUSE",
      "宿主正文与逐字稿存在逐字复用，请改写（命中字段）：" + reused.join("、"),
    );
  return document;
}

function describeSchemaIssues(error: unknown): string {
  if (!(error instanceof z.ZodError)) return "issue 草稿文档结构不合法";
  const first = error.issues[0];
  const path = first && first.path.length ? first.path.join(".") : "(root)";
  return (
    "字段 " +
    path +
    " 违反 issue-draft@" +
    ISSUE_DRAFT_CONTRACT_VERSION +
    "（共 " +
    error.issues.length +
    " 处）"
  );
}
