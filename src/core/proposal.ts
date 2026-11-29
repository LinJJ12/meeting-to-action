import { z } from "zod";
import type { MeetingAnalysis } from "../domain/schema.js";
import {
  PROPOSAL_CONTRACT_VERSION,
  ProposalDocumentSchema,
  type ProposalDocument,
  type ProposalErrorCode,
} from "../domain/proposal.js";

export type ProposalFactKind = "decision" | "action" | "risk" | "openQuestion" | "conflict";
interface FactEntry {
  kind: ProposalFactKind;
  status?: string;
}
/** 已确立的行动项状态：proposed/unknown 不算会议确立的事实。 */
const ESTABLISHED_ACTION_STATUSES = new Set(["accepted", "in_progress", "done", "blocked"]);

/** 确定性 proposal@1.0 校验失败；`code` 是 PROPOSAL_ERROR_CODES 之一。 */
export class ProposalContractError extends Error {
  readonly code: ProposalErrorCode;
  constructor(code: ProposalErrorCode, detail?: string) {
    super(detail ? code + ": " + detail : code);
    this.name = "ProposalContractError";
    this.code = code;
  }
}

/**
 * 校验宿主模型起草的技术方案与其所依据的 analysis。
 * 只有「结构 + id 映射 + 事实/建议边界」是确定性的；章节取舍、方案推导与
 * 验收标准起草仍属宿主模型。`meeting-fact` claim 必须携带 refs 且全部指向
 * 已确立条目（confirmed 决定与非 proposed/unknown 行动项；风险、待确认问题
 * 与分歧本身即会议记录在案的事实）——背景/事实区不允许把提议升格为事实。
 */
export function validateProposalDocument(
  analysis: MeetingAnalysis,
  draft: unknown,
): ProposalDocument {
  const candidate =
    draft !== null && typeof draft === "object"
      ? (draft as { contractVersion?: unknown })
      : undefined;
  if (
    typeof candidate?.contractVersion === "string" &&
    candidate.contractVersion !== PROPOSAL_CONTRACT_VERSION
  )
    throw new ProposalContractError(
      "PROPOSAL_CONTRACT_UNSUPPORTED",
      "unsupported proposal contract version",
    );
  let document: ProposalDocument;
  try {
    document = ProposalDocumentSchema.parse(draft);
  } catch (error) {
    throw new ProposalContractError("PROPOSAL_SCHEMA_INVALID", describeSchemaIssues(error));
  }
  if (document.meetingId !== analysis.meetingId)
    throw new ProposalContractError(
      "PROPOSAL_MEETING_MISMATCH",
      "proposal and analysis refer to different meetings",
    );
  const facts = new Map<string, FactEntry[]>();
  const addFact = (id: string, kind: ProposalFactKind, status?: string) => {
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
  const claimIds = new Set<string>();
  for (const section of document.proposal.sections)
    for (const claim of section.claims) {
      if (claimIds.has(claim.id))
        throw new ProposalContractError(
          "PROPOSAL_SCHEMA_INVALID",
          "claims[].id 必须在全文档内唯一",
        );
      claimIds.add(claim.id);
      const refs = claim.refs ?? [];
      // refs 是 claim 的锚点集合：重复引用只会让附录证据渲染两遍，按结构违规拒绝。
      if (new Set(refs).size !== refs.length)
        throw new ProposalContractError("PROPOSAL_SCHEMA_INVALID", "claims[].refs 不能有重复引用");
      for (const ref of refs) {
        const entries = facts.get(ref);
        if (!entries)
          throw new ProposalContractError(
            "PROPOSAL_REF_UNKNOWN",
            "claim 引用了 analysis 中不存在的条目",
          );
        if (claim.basis !== "meeting-fact") continue;
        for (const entry of entries) {
          const established =
            entry.kind === "decision"
              ? entry.status === "confirmed"
              : entry.kind === "action"
                ? entry.status !== undefined && ESTABLISHED_ACTION_STATUSES.has(entry.status)
                : true;
          if (!established)
            throw new ProposalContractError(
              "PROPOSAL_BASIS_MISMATCH",
              "meeting-fact 引用了未确立条目（" +
                entry.kind +
                (entry.status === undefined ? "" : " status=" + entry.status) +
                "）",
            );
        }
      }
      if (claim.basis === "meeting-fact" && refs.length === 0)
        throw new ProposalContractError(
          "PROPOSAL_BASIS_MISMATCH",
          "meeting-fact claim 必须携带至少一条 refs",
        );
    }
  return document;
}

function describeSchemaIssues(error: unknown): string {
  if (!(error instanceof z.ZodError)) return "proposal 文档结构不合法";
  const first = error.issues[0];
  const path = first && first.path.length ? first.path.join(".") : "(root)";
  return (
    "字段 " +
    path +
    " 违反 proposal@" +
    PROPOSAL_CONTRACT_VERSION +
    "（共 " +
    error.issues.length +
    " 处）"
  );
}
