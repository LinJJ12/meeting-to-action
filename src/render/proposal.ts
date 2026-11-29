import type { EvidenceRef, MeetingAnalysis, MeetingInput } from "../domain/schema.js";
import type { ProposalClaim, ProposalDocument, ProposalSectionKind } from "../domain/proposal.js";
import { validateProposal } from "../core/proposal.js";
import {
  ACTION_STATUS_LABELS,
  DECISION_STATUS_LABELS,
  FACT_KIND_LABELS,
  formatEvidenceLocator,
  indexSegments,
  type SegmentMeta,
} from "./minutes.js";
import { escapeMarkdownInline as text } from "./escape.js";

interface ProposalFact {
  kind: keyof typeof FACT_KIND_LABELS;
  summary: string;
  evidence: EvidenceRef[];
  status?: string;
}
type ProposalFactIndex = Map<string, ProposalFact[]>;

/** 固定章节展示顺序：kind 可重复可省略，同 kind 的 claim 合并到同一节、空缺跳过。 */
const SECTION_KIND_ORDER: readonly ProposalSectionKind[] = [
  "background",
  "goal",
  "non-goal",
  "requirement",
  "approach",
  "alternative",
  "risk",
  "acceptance",
  "open-question",
];
const SECTION_KIND_LABELS: Record<ProposalSectionKind, string> = {
  background: "背景",
  goal: "目标",
  "non-goal": "非目标",
  requirement: "需求",
  approach: "方案",
  alternative: "方案对比",
  risk: "风险",
  acceptance: "验收标准",
  "open-question": "待确认问题",
};
const BASIS_PREFIXES = {
  "meeting-fact": "",
  "ai-suggestion": "**AI 建议**：",
  "to-confirm": "**待确认**：",
} as const;
const BASIS_LABELS = {
  "meeting-fact": "会议事实",
  "ai-suggestion": "AI 建议",
  "to-confirm": "待确认",
} as const;
const QUOTE_LIMIT = 200;
// 脚注措辞必须精确：正文中的 meeting-fact claim 是事实断言（其真实性由附录的
// analysis 条目保证），只有标注「AI 建议」「待确认」的内容不构成事实断言。
const DISCLAIMER =
  "本文件为草稿，未经发布确认；事实与证据以溯源附录中的 analysis 条目为准；标注「AI 建议」「待确认」的内容不构成事实断言。";

/**
 * Render a validated proposal document. proposal 是本地文档：不做 quotes 裁剪，
 * 溯源附录始终携带完整证据。与 issue 渲染器一样先校验契约再渲染。
 */
export function renderProposalDocument(
  input: MeetingInput,
  analysis: MeetingAnalysis,
  document: ProposalDocument,
): string {
  const validated = validateProposal(input, analysis, document);
  const facts = indexProposalFacts(analysis);
  const segments = indexSegments(input);
  const blocks: string[] = ["# 技术方案：" + text(validated.proposal.title)];
  blocks.push(renderMetaLine(input));
  const conflicts = renderConflictWarning(analysis);
  if (conflicts !== undefined) blocks.push(conflicts);
  blocks.push(renderSections(validated));
  blocks.push(renderTraceAppendix(analysis, validated, facts, segments));
  blocks.push(DISCLAIMER);
  return blocks.join("\n\n") + "\n";
}

function renderMetaLine(input: MeetingInput): string {
  const parts = ["会议 ID：" + text(input.meeting.id)];
  if (input.meeting.date !== undefined) parts.push("会议日期：" + text(input.meeting.date));
  return parts.join(" ｜ ");
}

/** 决议 ⑤（软门禁）：conflicts 非空时输出显著警告段，不阻断渲染。 */
function renderConflictWarning(analysis: MeetingAnalysis): string | undefined {
  if (!analysis.conflicts.length) return undefined;
  const lines = analysis.conflicts.map(
    (conflict) => "> - 未解决分歧 " + text(conflict.id) + "：" + text(conflict.description),
  );
  return ["> **发布前请确认**：源会议存在以下未解决分歧。", ...lines].join("\n");
}

function renderSections(document: ProposalDocument): string {
  const groups = new Map<ProposalSectionKind, ProposalClaim[]>();
  for (const section of document.proposal.sections)
    for (const claim of section.claims) {
      const bucket = groups.get(section.kind);
      if (bucket) bucket.push(claim);
      else groups.set(section.kind, [claim]);
    }
  const blocks: string[] = [];
  for (const kind of SECTION_KIND_ORDER) {
    const claims = groups.get(kind);
    if (!claims?.length) continue;
    const lines: string[] = ["## " + SECTION_KIND_LABELS[kind], ""];
    for (const claim of claims) lines.push(...renderClaim(claim));
    blocks.push(lines.join("\n"));
  }
  return blocks.join("\n\n");
}

/**
 * basis 前缀让「事实 / 建议」在正文一眼可辨（决议 ①⑤ 的呈现层）；事实 claim
 * 无前缀，其真实性由溯源附录的 analysis 条目保证。
 */
function renderClaim(claim: ProposalClaim): string[] {
  const lines = ["- " + BASIS_PREFIXES[claim.basis] + text(claim.text)];
  if (claim.clarification !== undefined) lines.push("  - 待澄清：" + text(claim.clarification));
  if (claim.alternativesRejected !== undefined)
    lines.push("  - 否决的替代方案：" + text(claim.alternativesRejected));
  return lines;
}

function renderTraceAppendix(
  analysis: MeetingAnalysis,
  document: ProposalDocument,
  facts: ProposalFactIndex,
  segments: Map<string, SegmentMeta>,
): string {
  const cited = new Set<ProposalFact>();
  const claimLines: string[] = [];
  for (const section of document.proposal.sections)
    for (const claim of section.claims) {
      const refs = claim.refs ?? [];
      const head =
        "- **" + text(claim.id) + "**（" + BASIS_LABELS[claim.basis] + "）：" + text(claim.text);
      if (!refs.length) {
        claimLines.push(head + " — 无引用");
        continue;
      }
      const evidenceLines: string[] = [];
      for (const ref of refs)
        for (const fact of facts.get(ref) ?? []) {
          cited.add(fact);
          evidenceLines.push(
            "  - " +
              text(ref) +
              "（" +
              factStatusLabel(fact) +
              "）— 证据：" +
              locator(fact.evidence[0], segments),
            ...fact.evidence.slice(1).map((ref2) => "    - 证据：" + locator(ref2, segments)),
          );
        }
      claimLines.push(head, ...(evidenceLines.length ? evidenceLines : ["  - 引用不可达"]));
    }
  const remaining = [...facts].flatMap(([id, entries]) =>
    entries
      .filter((fact) => !cited.has(fact))
      .flatMap((fact) => [
        "- " +
          text(id) +
          "（" +
          FACT_KIND_LABELS[fact.kind] +
          "）：" +
          text(fact.summary) +
          " — 证据：" +
          locator(fact.evidence[0], segments),
        // 附录全量原则（契约决议 7）：与 minutes 附录同构，多证据条目逐条展开，
        // 不静默丢弃第二条及之后的证据。
        ...fact.evidence.slice(1).map((extra) => "  - 证据：" + locator(extra, segments)),
      ]),
  );
  // 议题没有 id、不可被引用，但与 minutes 附录同原则：全部议题证据保留在附录，
  // 多证据议题逐条展开，不静默丢弃任何分析产物的出处。
  const topics = analysis.topics.flatMap((topic) => [
    "- " +
      text(topic.title) +
      "：" +
      text(topic.summary) +
      " — 证据：" +
      locator(topic.evidence[0], segments),
    ...topic.evidence.slice(1).map((extra) => "  - 证据：" + locator(extra, segments)),
  ]);
  return [
    "## 溯源附录",
    "### 条目证据",
    claimLines.length ? claimLines.join("\n") : "- 无 claim。",
    ...(topics.length ? ["### 议题证据", topics.join("\n")] : []),
    ...(remaining.length ? ["### 未在正文引用的分析条目", remaining.join("\n")] : []),
  ].join("\n\n");
}

function factStatusLabel(fact: ProposalFact): string {
  if (fact.status === undefined) return FACT_KIND_LABELS[fact.kind];
  // 状态标签与 minutes/issue 渲染共用同一份常量表（render/minutes.ts 导出），
  // 保证同一事实在所有交付物中的文案逐字一致（roadmap §5.5）。
  const labels: Record<string, string> =
    fact.kind === "action" ? ACTION_STATUS_LABELS : DECISION_STATUS_LABELS;
  const label = labels[fact.status];
  return FACT_KIND_LABELS[fact.kind] + (label ? " · " + label : "");
}

function locator(ref: EvidenceRef | undefined, segments: Map<string, SegmentMeta>): string {
  return formatEvidenceLocator(ref, QUOTE_LIMIT, false, segments);
}

function indexProposalFacts(analysis: MeetingAnalysis): ProposalFactIndex {
  const facts: ProposalFactIndex = new Map();
  const add = (id: string, fact: ProposalFact): void => {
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
    });
  for (const item of analysis.risks)
    add(item.id, { kind: "risk", summary: item.description, evidence: item.evidence });
  for (const item of analysis.openQuestions)
    add(item.id, { kind: "openQuestion", summary: item.question, evidence: item.evidence });
  for (const item of analysis.conflicts)
    add(item.id, { kind: "conflict", summary: item.description, evidence: item.evidence });
  return facts;
}
