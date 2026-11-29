import { it, expect } from "vitest";
import { renderMinutesDocument } from "../src/render/minutes.js";
import { renderIssueDraftDocument } from "../src/render/issue-draft.js";
import { renderProposalDocument } from "../src/render/proposal.js";
import { ACTION_STATUS_LABELS, DECISION_STATUS_LABELS } from "../src/render/minutes.js";
import { inputFixture, analysisFixture, minutesFixture } from "./support/minutes-fixtures.js";
import { issueDraftFixture, mutatedIssueDraft } from "./support/issue-fixtures.js";
import { proposalFixture } from "./support/proposal-fixtures.js";

// roadmap §5.5 第 4 条：不同交付物中的任务、负责人和决策保持一致。
// minutes 与 issues 喂同一份 analysis，事实（负责人/期限/状态标签）必须逐字一致。
const input = inputFixture();
const analysis = analysisFixture();
const minutes = minutesFixture();
const draft = mutatedIssueDraft((draft) => {
  draft.issues.push({
    id: "issue-5",
    title: "跟进提议中的监控补充",
    basis: "ai-suggestion",
    refs: ["a2"],
    description: "监控补充仍是提议状态，建议建 issue 跟进。",
    background: "尚未被会议接受。",
    expectedOutcome: "明确是否补监控以及验收口径。",
  });
});

it("renders identical action facts in minutes and issue documents", () => {
  const minutesOut = renderMinutesDocument(input, analysis, minutes);
  const issuesOut = renderIssueDraftDocument(input, analysis, draft);
  for (const item of analysis.actionItems) {
    const statusLabel = ACTION_STATUS_LABELS[item.status];
    expect(statusLabel, "状态标签必须存在").toBeDefined();
    // 同一行动项的状态标签在两份交付物中逐字一致。
    expect(minutesOut).toContain(statusLabel!);
    expect(issuesOut).toContain(statusLabel!);
    if (item.assignee !== undefined) {
      expect(minutesOut).toContain(item.assignee);
      expect(issuesOut).toContain("负责人：" + item.assignee);
    }
    if (item.dueDate !== undefined) {
      expect(minutesOut).toContain(item.dueDate);
      expect(issuesOut).toContain("期限：" + item.dueDate);
    }
  }
  // 已确认决定在两份交付物中携带同一个状态标签。
  const confirmed = analysis.decisions.find((item) => item.status === "confirmed");
  expect(confirmed).toBeDefined();
  expect(minutesOut).toContain(DECISION_STATUS_LABELS.confirmed);
  expect(issuesOut).toContain("决定 · " + DECISION_STATUS_LABELS.confirmed);
});

it("never retypes facts into the issue draft: labels come from the shared constant table", () => {
  // 状态标签由渲染层从 analysis 解析，而非草稿文案：草稿里的编辑性文字
  // 与事实标签分别渲染，保证状态不升级（proposed 不出现在 meeting-fact 引用中）。
  const issuesOut = renderIssueDraftDocument(input, analysis, draft);
  expect(issuesOut).toContain("`a2`（行动项 · " + ACTION_STATUS_LABELS.proposed + "）");
  // ai-suggestion 徽标与事实标签同时存在：建议可以引用未确立条目，但状态如实显示。
  expect(issuesOut).toContain("分类：AI 建议（由会议内容推导，未经会议确认）");
});

it("extends fact consistency to the proposal deliverable (three-way)", () => {
  // minutes / issues / proposal 喂同一份 analysis：共享事实的状态标签与取值
  // 必须在三份交付物中逐字一致（roadmap §5.5 第 4 条）。
  const minutesOut = renderMinutesDocument(input, analysis, minutes);
  const issuesOut = renderIssueDraftDocument(input, analysis, issueDraftFixture());
  const proposalOut = renderProposalDocument(input, analysis, proposalFixture());
  const inProgress = ACTION_STATUS_LABELS.in_progress;
  const blocked = ACTION_STATUS_LABELS.blocked;
  // 同一行动项 a1 的状态标签在三份交付物中同形：minutes 表格行、issue 关联行、
  // proposal 附录行。
  expect(minutesOut).toContain("| 整理灰度名单 | 苏禾 | 周五 | " + inProgress + " |");
  expect(issuesOut).toContain("整理灰度名单 — 负责人：苏禾 ｜ 期限：周五");
  expect(proposalOut).toContain("a1（行动项 · " + inProgress + "）— 证据：");
  // a3 无期限：minutes 表格显示占位，issue 显示"未指定"，proposal 只列状态。
  expect(minutesOut).toContain("| 确认灰度比例 | 陈屿 | 未指定 | " + blocked + " |");
  expect(issuesOut).toContain("负责人：陈屿 ｜ 期限：未指定");
  expect(proposalOut).toContain("a3（行动项 · " + blocked + "）— 证据：");
  // 已确认决定在三份交付物中携带同一个状态标签。
  const confirmedLabel = DECISION_STATUS_LABELS.confirmed;
  expect(minutesOut).toContain(confirmedLabel);
  expect(issuesOut).toContain("决定 · " + confirmedLabel);
  expect(proposalOut).toContain("d1（决定 · " + confirmedLabel + "）— 证据：");
});
