import { it, expect } from "vitest";
import { renderMinutesDocument } from "../src/render/minutes.js";
import { renderIssueDraftDocument } from "../src/render/issue-draft.js";
import { ACTION_STATUS_LABELS, DECISION_STATUS_LABELS } from "../src/render/minutes.js";
import { inputFixture, analysisFixture, minutesFixture } from "./support/minutes-fixtures.js";
import { issueDraftFixture, mutatedIssueDraft } from "./support/issue-fixtures.js";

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
