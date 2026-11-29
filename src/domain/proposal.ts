import { z } from "zod";
// basis 词汇表与 issue-draft@1.0 共用同一枚举：两条契约对「会议事实 / AI 建议」
// 的语义边界必须逐字一致（#39 决议版 §5）。JSON Schema 产物仍各自独立导出。
import { ISSUE_BASIS_VALUES, type IssueBasis } from "./issue-draft.js";

/**
 * 行动转化契约 proposal@1.0（技术方案文档）。
 * 与 minutes/issue-draft 一样不拥有事实：负责人、期限、状态等一律留在
 * analysis-schema@1.0。方案只承载章节化 claim（背景/目标/需求/方案/验收等）、
 * 逐条 basis 标注与可选 id 引用；确定性代码负责结构、id 映射与事实/建议边界
 * （决议 ②：与 issue-draft@1.0 各自独立版本线）。
 */
export const PROPOSAL_CONTRACT_VERSION = "1.0" as const;
export const PROPOSAL_SECTION_KINDS = [
  "background",
  "goal",
  "non-goal",
  "requirement",
  "approach",
  "alternative",
  "risk",
  "acceptance",
  "open-question",
] as const;
export const PROPOSAL_ERROR_CODES = [
  "PROPOSAL_MEETING_MISMATCH",
  "PROPOSAL_CONTRACT_UNSUPPORTED",
  "PROPOSAL_REF_UNKNOWN",
  "PROPOSAL_BASIS_MISMATCH",
  "PROPOSAL_SCHEMA_INVALID",
] as const;
export type ProposalErrorCode = (typeof PROPOSAL_ERROR_CODES)[number];
export type ProposalSectionKind = (typeof PROPOSAL_SECTION_KINDS)[number];
export const ProposalClaimSchema = z
  .object({
    id: z.string().min(1),
    text: z.string().min(1),
    basis: z.enum(ISSUE_BASIS_VALUES),
    // meeting-fact 的 claim 由校验器强制 refs 非空；建议/待确认可不引用。
    refs: z.array(z.string().min(1)).optional(),
    clarification: z.string().min(1).optional(),
    alternativesRejected: z.string().min(1).optional(),
  })
  .strict();
export const ProposalSectionSchema = z
  .object({
    kind: z.enum(PROPOSAL_SECTION_KINDS),
    claims: z.array(ProposalClaimSchema).min(1),
  })
  .strict();
export const ProposalBodySchema = z
  .object({
    title: z.string().min(1),
    sections: z.array(ProposalSectionSchema).min(1),
  })
  .strict();
export const ProposalDocumentSchema = z
  .object({
    contractVersion: z.literal(PROPOSAL_CONTRACT_VERSION),
    meetingId: z.string().min(1),
    proposal: ProposalBodySchema,
  })
  .strict();
export type ProposalBasis = IssueBasis;
export type ProposalClaim = z.infer<typeof ProposalClaimSchema>;
export type ProposalSection = z.infer<typeof ProposalSectionSchema>;
export type ProposalBody = z.infer<typeof ProposalBodySchema>;
export type ProposalDocument = z.infer<typeof ProposalDocumentSchema>;
