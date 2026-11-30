import { win32 } from "node:path";
import type { EvidenceRef, MeetingAnalysis, MeetingInput } from "../domain/schema.js";
import type { IssueBasis, IssueDraft, IssueDraftDocument } from "../domain/issue-draft.js";
import { validateIssueDraft } from "../core/issue-draft.js";
import {
  ACTION_STATUS_LABELS,
  DECISION_STATUS_LABELS,
  FACT_KIND_LABELS,
  formatEvidenceLocator,
  indexSegments,
} from "./minutes.js";
import { escapeMarkdownInline as text } from "./escape.js";

export interface RenderIssueDraftOptions {
  /**
   * 引句公开度（决议 ①）：默认 true（本地审阅版，全溯源）；false 为发布版渲染。
   * 发布版排除三类文本：EvidenceRef 逐字引文（原文依据只剩文件/segment/行号/
   * 时间戳定位）、analysis 语句性字段（关联条目的 statement/title 等常与逐字稿
   * 原文逐字相同，按隐私优先取保守缺省不渲染）与分歧描述；宿主撰写的四段正文
   * 属决议三层模型的第二层，不受此开关控制，由 SKILL 发布确认步把关。
   */
  quotes?: boolean;
}

interface IssueFact {
  kind: keyof typeof FACT_KIND_LABELS;
  summary: string;
  evidence: EvidenceRef[];
  status?: string;
  assignee?: string;
  dueDate?: string;
}
type IssueFactIndex = Map<string, IssueFact[]>;

const BASIS_BADGES: Record<IssueBasis, string | undefined> = {
  "meeting-fact": undefined,
  "ai-suggestion": "分类：AI 建议（由会议内容推导，未经会议确认）",
  "to-confirm": "分类：待确认（本条是否成立待确认）",
};
const QUOTE_LIMIT = 200;

/**
 * Render a validated issue draft. Like renderMinutesDocument this validates the
 * contract first (failures surface as IssueDraftContractError); the renderer
 * only resolves referenced analysis facts and formats deterministic copy.
 */
export function renderIssueDraftDocument(
  input: MeetingInput,
  analysis: MeetingAnalysis,
  document: IssueDraftDocument,
  options: RenderIssueDraftOptions = {},
): string {
  const validated = validateIssueDraft(input, analysis, document);
  const publish = options.quotes === false;
  const facts = indexIssueFacts(analysis);
  const segments = indexSegments(input);
  const sourceNames = new Map(input.sources.map((source) => [source.id, source.fileName]));
  const locate = (ref: EvidenceRef) => {
    const locator = formatEvidenceLocator(ref, QUOTE_LIMIT, false, segments, !publish);
    const fileName = publish ? sourceNames.get(ref.sourceId) : undefined;
    // 发布定位只需要文件名，避免带出宿主传入的目录。
    const name = fileName ? text(win32.basename(fileName)) : "";
    return name ? name + " / " + locator : locator;
  };
  const blocks: string[] = ["# Issue 草稿：" + text(input.meeting.title)];
  const metaLine = renderMetaLine(input);
  if (metaLine !== undefined) blocks.push(metaLine);
  const conflicts = renderConflictWarning(analysis, publish);
  if (conflicts !== undefined) blocks.push(conflicts);
  for (const issue of validated.issues)
    blocks.push(renderIssue(issue, renderSourceLine(input), facts, locate, publish));
  blocks.push(DISCLAIMER);
  return blocks.join("\n\n") + "\n";
}

/**
 * 与 minutes 渲染器的 DISCLAIMER 同位的诚实脚注：草稿未经发布确认，正文为编辑性
 * 整理，事实以 analysis 条目为准。
 */
const DISCLAIMER =
  "本文件为草稿，未经发布确认；标题与正文为编辑性整理，非事实断言；事实与证据以各 issue 关联的 analysis 条目为准。";

function renderMetaLine(input: MeetingInput): string {
  const parts = ["会议 ID：" + text(input.meeting.id)];
  if (input.meeting.date !== undefined) parts.push("会议日期：" + text(input.meeting.date));
  return parts.join(" ｜ ");
}

/** 每个 issue 段落的自包含会议来源行；日期缺失显式标注，不编造。 */
function renderSourceLine(input: MeetingInput): string {
  return (
    "来源会议：" +
    text(input.meeting.title) +
    "（" +
    (input.meeting.date === undefined ? "日期未提供" : text(input.meeting.date)) +
    "）"
  );
}

/**
 * 决议 ⑤（软门禁）：conflicts 非空时输出显著警告段，提示发布前向参会人确认，
 * 不阻断渲染——分歧未必与待发布 issue 相关。发布版只列分歧 id，不渲染描述。
 */
function renderConflictWarning(analysis: MeetingAnalysis, publish: boolean): string | undefined {
  if (!analysis.conflicts.length) return undefined;
  const lines = analysis.conflicts.map((conflict) => {
    const detail = publish ? "" : "：" + text(conflict.description);
    return "> - 未解决分歧 " + text(conflict.id) + detail;
  });
  return ["> **发布前请确认**：源会议存在以下未解决分歧。", ...lines].join("\n");
}

function renderIssue(
  issue: IssueDraft,
  sourceLine: string,
  facts: IssueFactIndex,
  locate: (ref: EvidenceRef) => string,
  publish: boolean,
): string {
  const lines: string[] = ["## [" + text(issue.id) + "] " + text(issue.title)];
  lines.push(sourceLine);
  const badge = BASIS_BADGES[issue.basis];
  if (badge !== undefined) lines.push("> " + badge);
  lines.push(
    "**问题描述**",
    "",
    text(issue.description),
    "",
    "**背景**",
    "",
    text(issue.background),
    "",
    "**预期结果**",
    "",
    text(issue.expectedOutcome),
  );
  if (issue.acceptanceCriteria?.length)
    lines.push(
      "",
      "**建议验收标准**（AI 建议，供评审参考）",
      "",
      ...issue.acceptanceCriteria.map((criterion) => "- " + text(criterion)),
    );
  if (issue.labels?.length)
    lines.push("", "**建议标签**：" + issue.labels.map((label) => text(label)).join("、"));
  lines.push(
    "",
    "**关联会议条目**",
    "",
    ...issue.refs.map((ref) => renderRefSummary(ref, facts, publish)),
  );
  lines.push("", "**原文依据**", "", ...renderIssueEvidence(issue.refs, facts, locate));
  return lines.join("\n");
}

/**
 * 事实只从 analysis 解析（负责人/期限/状态），草稿永远不重打事实——
 * 这是跨交付物一致性（roadmap §5.5）的结构性保证。发布版不渲染
 * statement/title 等语句性文本（见 RenderIssueDraftOptions.quotes 注释）。
 */
function renderRefSummary(ref: string, facts: IssueFactIndex, publish: boolean): string {
  const entries = facts.get(ref);
  if (!entries?.length) return "- `" + text(ref) + "`：未解析到分析条目（引用不可达）";
  return entries.map((fact) => "- " + formatRefLine(ref, fact, publish)).join("\n");
}

function formatRefLine(ref: string, fact: IssueFact, publish: boolean): string {
  let label: string = FACT_KIND_LABELS[fact.kind];
  if (fact.status !== undefined && (fact.kind === "action" || fact.kind === "decision")) {
    const labels = fact.kind === "action" ? ACTION_STATUS_LABELS : DECISION_STATUS_LABELS;
    label += " · " + (labels[fact.status as keyof typeof labels] ?? text(fact.status));
  }
  let line = "`" + text(ref) + "`（" + label + "）";
  if (!publish) line += "：" + text(fact.summary);
  if (fact.kind === "action")
    line +=
      (publish ? "—" : " —") +
      " 负责人：" +
      (fact.assignee === undefined ? "未指定" : text(fact.assignee)) +
      " ｜ 期限：" +
      (fact.dueDate === undefined ? "未指定" : text(fact.dueDate));
  return line;
}

function renderIssueEvidence(
  refs: readonly string[],
  facts: IssueFactIndex,
  locate: (ref: EvidenceRef) => string,
): string[] {
  const lines: string[] = [];
  for (const ref of refs)
    for (const fact of facts.get(ref) ?? []) {
      if (!fact.evidence.length) continue;
      lines.push("- " + text(ref) + " — 证据：" + locate(fact.evidence[0]!));
      for (const extra of fact.evidence.slice(1)) lines.push("  - 证据：" + locate(extra));
    }
  return lines.length ? lines : ["- 无证据。"];
}

function indexIssueFacts(analysis: MeetingAnalysis): IssueFactIndex {
  const facts: IssueFactIndex = new Map();
  const add = (id: string, fact: IssueFact): void => {
    const entries = facts.get(id);
    if (entries) entries.push(fact);
    else facts.set(id, [fact]);
  };
  for (const item of analysis.decisions)
    add(item.id, {
      kind: "decision",
      summary: item.statement,
      evidence: item.evidence,
      status: item.status,
    });
  for (const item of analysis.actionItems)
    add(item.id, {
      kind: "action",
      summary: item.title,
      evidence: item.evidence,
      status: item.status,
      ...(item.assignee === undefined ? {} : { assignee: item.assignee }),
      ...(item.dueDate === undefined ? {} : { dueDate: item.dueDate }),
    });
  for (const item of analysis.risks)
    add(item.id, { kind: "risk", summary: item.description, evidence: item.evidence });
  for (const item of analysis.openQuestions)
    add(item.id, { kind: "openQuestion", summary: item.question, evidence: item.evidence });
  for (const item of analysis.conflicts)
    add(item.id, { kind: "conflict", summary: item.description, evidence: item.evidence });
  return facts;
}
