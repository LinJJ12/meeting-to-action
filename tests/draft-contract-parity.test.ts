import { it, expect } from "vitest";
import { validateIssueDraft } from "../src/core/issue-draft.js";
import { validateProposal } from "../src/core/proposal.js";
import { MeetingAnalysisSchema } from "../src/domain/schema.js";
import { analysisFixture, inputFixture } from "./support/minutes-fixtures.js";
import { mutatedIssueDraft } from "./support/issue-fixtures.js";
import { mutatedProposal } from "./support/proposal-fixtures.js";

// 决议 ②：两条契约独立版本线，但「meeting-fact 只能引用已确立条目」的语义边界
// 必须逐字一致（#39 决议版 §5）。established 判定由两侧共用 src/core/draft-facts.ts
// 的同一实现，本文件仍用同一变异矩阵对拍两个校验器的接受/拒绝结论，防止任一侧
// 的接线回退成静默分叉。
const analysis = analysisFixture();

/** 把某条目改成指定状态，返回合法 analysis（其余不变）。 */
const withStatus = (group: "decisions" | "actionItems", id: string, status: string) =>
  MeetingAnalysisSchema.parse({
    ...JSON.parse(JSON.stringify(analysis)),
    [group]: analysis[group].map((item) => (item.id === id ? { ...item, status } : item)),
  });

const issueCiting = (ref: string) =>
  mutatedIssueDraft((draft) => {
    draft.issues = [
      {
        id: "issue-p",
        title: "对拍用例",
        basis: "meeting-fact",
        refs: [ref],
        description: "对拍",
        background: "对拍",
        expectedOutcome: "对拍",
      },
    ];
  });

const proposalCiting = (ref: string) =>
  mutatedProposal((draft) => {
    draft.proposal.sections = [
      {
        kind: "background",
        claims: [{ id: "claim-p", text: "对拍", basis: "meeting-fact", refs: [ref] }],
      },
    ];
  });

const cases: Array<{
  name: string;
  group: "decisions" | "actionItems" | "none";
  id: string;
  status?: string;
  expectReject: boolean;
}> = [
  { name: "confirmed decision", group: "decisions", id: "d1", expectReject: false },
  {
    name: "proposed decision",
    group: "decisions",
    id: "d1",
    status: "proposed",
    expectReject: true,
  },
  { name: "unclear decision", group: "decisions", id: "d1", status: "unclear", expectReject: true },
  {
    name: "rejected decision",
    group: "decisions",
    id: "d1",
    status: "rejected",
    expectReject: true,
  },
  {
    name: "superseded decision",
    group: "decisions",
    id: "d1",
    status: "superseded",
    expectReject: true,
  },
  { name: "in_progress action", group: "actionItems", id: "a1", expectReject: false },
  {
    name: "accepted action",
    group: "actionItems",
    id: "a1",
    status: "accepted",
    expectReject: false,
  },
  { name: "done action", group: "actionItems", id: "a1", status: "done", expectReject: false },
  { name: "blocked action", group: "actionItems", id: "a3", expectReject: false },
  { name: "proposed action", group: "actionItems", id: "a2", expectReject: true },
  { name: "unknown action", group: "actionItems", id: "a1", status: "unknown", expectReject: true },
];

for (const testCase of cases)
  it(`parity: ${testCase.name} — both validators agree`, () => {
    const target =
      testCase.group === "none"
        ? analysis
        : withStatus(
            testCase.group,
            testCase.id,
            testCase.status ??
              analysis[testCase.group].find((item) => item.id === testCase.id)!.status,
          );
    const ref = testCase.id;
    const issueError = (() => {
      try {
        validateIssueDraft(inputFixture(), target, issueCiting(ref));
        return undefined;
      } catch (error) {
        return error as Error;
      }
    })();
    const proposalError = (() => {
      try {
        validateProposal(inputFixture(), target, proposalCiting(ref));
        return undefined;
      } catch (error) {
        return error as Error;
      }
    })();
    if (testCase.expectReject) {
      expect(issueError?.message).toMatch(/ISSUES_BASIS_MISMATCH/);
      expect(proposalError?.message).toMatch(/PROPOSAL_BASIS_MISMATCH/);
    } else {
      expect(issueError).toBeUndefined();
      expect(proposalError).toBeUndefined();
    }
  });

it("parity: unknown refs are rejected on both sides with their own code family", () => {
  expect(() => validateIssueDraft(inputFixture(), analysis, issueCiting("ghost"))).toThrow(
    /ISSUES_REF_UNKNOWN/,
  );
  expect(() => validateProposal(inputFixture(), analysis, proposalCiting("ghost"))).toThrow(
    /PROPOSAL_REF_UNKNOWN/,
  );
});
