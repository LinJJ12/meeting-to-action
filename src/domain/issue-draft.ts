import { z } from "zod";

/**
 * 行动转化契约 issue-draft@1.0（"转成什么"）。
 * 与 minutes-contract@1.0 一样不拥有事实：负责人、期限、状态等一律留在
 * analysis-schema@1.0。草稿只承载编辑性 issue 文案（标题、问题描述、背景、
 * 预期结果）、条目 id 引用与逐条 basis 标注；确定性代码负责结构、id 映射与
 * 「会议事实 / AI 建议」边界的校验（决议 ②：与 proposal@1.0 各自独立版本线）。
 */
export const ISSUE_DRAFT_CONTRACT_VERSION = "1.0" as const;
export const ISSUE_BASIS_VALUES = ["meeting-fact", "ai-suggestion", "to-confirm"] as const;
export const ISSUE_DRAFT_ERROR_CODES = [
  "ISSUES_MEETING_MISMATCH",
  "ISSUES_CONTRACT_UNSUPPORTED",
  "ISSUES_REF_UNKNOWN",
  "ISSUES_BASIS_MISMATCH",
  "ISSUES_VERBATIM_REUSE",
  "ISSUES_SCHEMA_INVALID",
] as const;
export type IssueErrorCode = (typeof ISSUE_DRAFT_ERROR_CODES)[number];
export const IssueDraftSchema = z
  .object({
    id: z.string().min(1),
    title: z.string().min(1),
    basis: z.enum(ISSUE_BASIS_VALUES),
    refs: z.array(z.string().min(1)).min(1),
    description: z.string().min(1),
    background: z.string().min(1),
    expectedOutcome: z.string().min(1),
    acceptanceCriteria: z.array(z.string().min(1)).optional(),
    labels: z.array(z.string().min(1)).optional(),
    searchHint: z.string().min(1).optional(),
  })
  .strict();
export const IssueDraftDocumentSchema = z
  .object({
    contractVersion: z.literal(ISSUE_DRAFT_CONTRACT_VERSION),
    meetingId: z.string().min(1),
    issues: z.array(IssueDraftSchema).min(1),
  })
  .strict();
export type IssueBasis = (typeof ISSUE_BASIS_VALUES)[number];
export type IssueDraft = z.infer<typeof IssueDraftSchema>;
export type IssueDraftDocument = z.infer<typeof IssueDraftDocumentSchema>;
