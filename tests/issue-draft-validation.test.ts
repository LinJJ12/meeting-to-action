import { it, expect } from "vitest";
import { validateIssueDraft, IssueDraftContractError } from "../src/core/issue-draft.js";
import { MeetingAnalysisSchema, type MeetingAnalysis } from "../src/domain/schema.js";
import { analysisFixture, inputFixture } from "./support/minutes-fixtures.js";
import { issueDraftFixture, mutatedIssueDraft } from "./support/issue-fixtures.js";

const codeOf = (error: unknown): string =>
  error instanceof IssueDraftContractError ? error.code : "";

it("accepts the valid fixture draft", () => {
  const document = validateIssueDraft(inputFixture(), analysisFixture(), issueDraftFixture());
  expect(document.issues).toHaveLength(4);
});

it("rejects an unsupported contract version before structure checks", () => {
  const draft = { ...issueDraftFixture(), contractVersion: "9.9" };
  expect(() => validateIssueDraft(inputFixture(), analysisFixture(), draft)).toThrow(
    IssueDraftContractError,
  );
  try {
    validateIssueDraft(inputFixture(), analysisFixture(), draft);
  } catch (error) {
    expect(codeOf(error)).toBe("ISSUES_CONTRACT_UNSUPPORTED");
  }
});

it("rejects structural violations with the schema code", () => {
  const unknownField = mutatedIssueDraft((draft) => {
    draft.issues[0].assignee = "某人";
  });
  expect(() => validateIssueDraft(inputFixture(), analysisFixture(), unknownField)).toThrow(
    /ISSUES_SCHEMA_INVALID/,
  );
  const badBasis = mutatedIssueDraft((draft) => {
    draft.issues[0].basis = "confirmed";
  });
  expect(() => validateIssueDraft(inputFixture(), analysisFixture(), badBasis)).toThrow(
    /ISSUES_SCHEMA_INVALID/,
  );
  const emptyRefs = mutatedIssueDraft((draft) => {
    draft.issues[0].refs = [];
  });
  expect(() => validateIssueDraft(inputFixture(), analysisFixture(), emptyRefs)).toThrow(
    /ISSUES_SCHEMA_INVALID/,
  );
  const emptyIssues = mutatedIssueDraft((draft) => {
    draft.issues = [];
  });
  expect(() => validateIssueDraft(inputFixture(), analysisFixture(), emptyIssues)).toThrow(
    /ISSUES_SCHEMA_INVALID/,
  );
});

it("rejects a draft that refers to another meeting", () => {
  const draft = mutatedIssueDraft((draft) => {
    draft.meetingId = "meeting-other";
  });
  try {
    validateIssueDraft(inputFixture(), analysisFixture(), draft);
    throw new Error("expected ISSUES_MEETING_MISMATCH");
  } catch (error) {
    expect(codeOf(error)).toBe("ISSUES_MEETING_MISMATCH");
  }
});

it("rejects duplicate refs within one issue with the schema code", () => {
  const draft = mutatedIssueDraft((draft) => {
    draft.issues[0].refs = ["a1", "a1"];
  });
  expect(() => validateIssueDraft(inputFixture(), analysisFixture(), draft)).toThrow(
    /ISSUES_SCHEMA_INVALID/,
  );
  expect(() => validateIssueDraft(inputFixture(), analysisFixture(), draft)).toThrow(
    /refs 不能有重复引用/,
  );
  // 隐私红线回归（对齐 minutes-validation 的不回显探针）：消息不得携带被拒值。
  try {
    validateIssueDraft(inputFixture(), analysisFixture(), draft);
  } catch (error) {
    expect((error as Error).message).not.toContain("a1");
  }
});

it("rejects duplicate issue ids with the schema code", () => {
  const draft = mutatedIssueDraft((draft) => {
    draft.issues[1].id = draft.issues[0].id;
  });
  expect(() => validateIssueDraft(inputFixture(), analysisFixture(), draft)).toThrow(
    /ISSUES_SCHEMA_INVALID/,
  );
  expect(() => validateIssueDraft(inputFixture(), analysisFixture(), draft)).toThrow(
    /issues\[\]\.id/,
  );
  try {
    validateIssueDraft(inputFixture(), analysisFixture(), draft);
  } catch (error) {
    expect((error as Error).message).not.toContain("issue-1");
  }
});

it("rejects meeting-fact issues citing every non-established status", () => {
  const base = JSON.parse(JSON.stringify(analysisFixture()));
  const cases: Array<[string, string, string]> = [
    ["decisions", "proposed", "decision status=proposed"],
    ["decisions", "unclear", "decision status=unclear"],
    ["decisions", "rejected", "decision status=rejected"],
    ["decisions", "superseded", "decision status=superseded"],
    ["actionItems", "proposed", "action status=proposed"],
    ["actionItems", "unknown", "action status=unknown"],
  ];
  for (const [group, status, detail] of cases) {
    const mutated = MeetingAnalysisSchema.parse({
      ...base,
      [group]: base[group].map((item: any) =>
        item.id === (group === "decisions" ? "d1" : "a1") ? { ...item, status } : item,
      ),
    });
    const draft = mutatedIssueDraft((draft) => {
      draft.issues = [draft.issues[0]];
      draft.issues[0].refs = [group === "decisions" ? "d1" : "a1"];
    });
    try {
      validateIssueDraft(inputFixture(), mutated, draft);
      throw new Error("expected ISSUES_BASIS_MISMATCH for " + detail);
    } catch (error) {
      expect((error as Error).message).toContain("ISSUES_BASIS_MISMATCH");
      expect((error as Error).message).toContain(detail);
    }
  }
});

it("rejects host prose that verbatim-reuses transcript sentences", () => {
  // 泄漏探针实例回归：d1.statement 与 seg4 原文逐字相同（9 个 CJK token，≥6）。
  const draft = mutatedIssueDraft((draft) => {
    draft.issues[2].background = "会议记录：发布窗口定在下周三。请按此执行。";
  });
  try {
    validateIssueDraft(inputFixture(), analysisFixture(), draft);
    throw new Error("expected ISSUES_VERBATIM_REUSE");
  } catch (error) {
    expect((error as Error).message).toContain("ISSUES_VERBATIM_REUSE");
    expect((error as Error).message).toContain("issues[2].background");
    // 隐私红线：错误消息不得回显命中的逐字稿文本。
    expect((error as Error).message).not.toContain("发布窗口定在下周三");
  }
});

it("tolerates short transcript phrases below the 6-token fingerprint", () => {
  // 「review the API next Friday」= 5 个拉丁词 token，低于指纹窗口：合法短语放行。
  const draft = mutatedIssueDraft((draft) => {
    draft.issues[0].description = "推进 review the API next Friday 的收尾。";
  });
  expect(validateIssueDraft(inputFixture(), analysisFixture(), draft).issues).toHaveLength(4);
});

it("rejects unknown refs with the ref code", () => {
  const draft = mutatedIssueDraft((draft) => {
    draft.issues[0].refs = ["a1", "nope"];
  });
  try {
    validateIssueDraft(inputFixture(), analysisFixture(), draft);
    throw new Error("expected ISSUES_REF_UNKNOWN");
  } catch (error) {
    expect(codeOf(error)).toBe("ISSUES_REF_UNKNOWN");
  }
});

it("rejects meeting-fact issues citing non-established entries", () => {
  // a2 是 proposed 行动项：不能作为会议事实引用（状态不升级）。
  const proposedAction = mutatedIssueDraft((draft) => {
    draft.issues[0].refs = ["a2"];
  });
  try {
    validateIssueDraft(inputFixture(), analysisFixture(), proposedAction);
    throw new Error("expected ISSUES_BASIS_MISMATCH");
  } catch (error) {
    expect(codeOf(error)).toBe("ISSUES_BASIS_MISMATCH");
    expect((error as Error).message).toContain("action status=proposed");
  }
  // 非 confirmed 决定同样拒绝。
  const analysis = MeetingAnalysisSchema.parse({
    ...JSON.parse(JSON.stringify(analysisFixture())),
    decisions: [
      {
        id: "d1",
        statement: "发布窗口定在下周三。",
        status: "proposed",
        evidence: analysisFixture().decisions[0]!.evidence,
        confidence: "high",
      },
    ],
  });
  const proposedDecision = issueDraftFixture();
  expect(() => validateIssueDraft(inputFixture(), analysis, proposedDecision)).toThrow(
    /ISSUES_BASIS_MISMATCH/,
  );
});

it("accepts meeting-fact issues citing every established entry kind", () => {
  const analysis = analysisFixture();
  const statuses = ["accepted", "done", "in_progress", "blocked"] as const;
  for (const status of statuses) {
    const draft = mutatedIssueDraft((draft) => {
      draft.issues[0].refs = ["a1"];
    });
    const mutated: MeetingAnalysis = MeetingAnalysisSchema.parse({
      ...JSON.parse(JSON.stringify(analysis)),
      actionItems: analysis.actionItems.map((item) =>
        item.id === "a1" ? { ...item, status } : item,
      ),
    });
    expect(validateIssueDraft(inputFixture(), mutated, draft).issues[0]!.refs).toEqual(["a1"]);
  }
  // 风险/待确认问题/分歧本身即记录在案的事实，任何状态语义都不存在。
  const openKinds = mutatedIssueDraft((draft) => {
    draft.issues[0].refs = ["r1", "q1", "cf1"];
  });
  expect(validateIssueDraft(inputFixture(), analysisFixture(), openKinds).issues[0]!.refs).toEqual([
    "r1",
    "q1",
    "cf1",
  ]);
});

it("does not apply basis restrictions to suggestion and to-confirm issues", () => {
  const draft = mutatedIssueDraft((draft) => {
    draft.issues[1].refs = ["a2"];
    draft.issues[2].basis = "to-confirm";
    draft.issues[2].refs = ["a2"];
  });
  expect(validateIssueDraft(inputFixture(), analysisFixture(), draft).issues).toHaveLength(4);
});
