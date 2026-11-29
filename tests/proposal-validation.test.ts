import { it, expect } from "vitest";
import { validateProposal, ProposalContractError } from "../src/core/proposal.js";
import { MeetingAnalysisSchema } from "../src/domain/schema.js";
import { analysisFixture, inputFixture } from "./support/minutes-fixtures.js";
import { proposalFixture, mutatedProposal } from "./support/proposal-fixtures.js";

const codeOf = (error: unknown): string =>
  error instanceof ProposalContractError ? error.code : "";

it("accepts the valid fixture proposal", () => {
  const document = validateProposal(inputFixture(), analysisFixture(), proposalFixture());
  expect(document.proposal.sections).toHaveLength(5);
});

it("rejects an unsupported contract version before structure checks", () => {
  const draft = { ...proposalFixture(), contractVersion: "9.9" };
  try {
    validateProposal(inputFixture(), analysisFixture(), draft);
    throw new Error("expected PROPOSAL_CONTRACT_UNSUPPORTED");
  } catch (error) {
    expect(codeOf(error)).toBe("PROPOSAL_CONTRACT_UNSUPPORTED");
  }
});

it("rejects structural violations with the schema code", () => {
  const unknownField = mutatedProposal((draft) => {
    draft.proposal.sections[0].claims[0].owner = "某人";
  });
  expect(() => validateProposal(inputFixture(), analysisFixture(), unknownField)).toThrow(
    /PROPOSAL_SCHEMA_INVALID/,
  );
  const badKind = mutatedProposal((draft) => {
    draft.proposal.sections[0].kind = "summary";
  });
  expect(() => validateProposal(inputFixture(), analysisFixture(), badKind)).toThrow(
    /PROPOSAL_SCHEMA_INVALID/,
  );
  const badBasis = mutatedProposal((draft) => {
    draft.proposal.sections[0].claims[0].basis = "confirmed";
  });
  expect(() => validateProposal(inputFixture(), analysisFixture(), badBasis)).toThrow(
    /PROPOSAL_SCHEMA_INVALID/,
  );
  const emptySections = mutatedProposal((draft) => {
    draft.proposal.sections = [];
  });
  expect(() => validateProposal(inputFixture(), analysisFixture(), emptySections)).toThrow(
    /PROPOSAL_SCHEMA_INVALID/,
  );
  const emptyClaims = mutatedProposal((draft) => {
    draft.proposal.sections[0].claims = [];
  });
  expect(() => validateProposal(inputFixture(), analysisFixture(), emptyClaims)).toThrow(
    /PROPOSAL_SCHEMA_INVALID/,
  );
});

it("rejects a proposal that refers to another meeting", () => {
  const draft = mutatedProposal((draft) => {
    draft.meetingId = "meeting-other";
  });
  try {
    validateProposal(inputFixture(), analysisFixture(), draft);
    throw new Error("expected PROPOSAL_MEETING_MISMATCH");
  } catch (error) {
    expect(codeOf(error)).toBe("PROPOSAL_MEETING_MISMATCH");
  }
});

it("rejects duplicate claim ids and duplicate refs with the schema code", () => {
  const duplicateId = mutatedProposal((draft) => {
    draft.proposal.sections[1].claims[0].id = "claim-1";
  });
  expect(() => validateProposal(inputFixture(), analysisFixture(), duplicateId)).toThrow(
    /claims\[\]\.id/,
  );
  try {
    validateProposal(inputFixture(), analysisFixture(), duplicateId);
  } catch (error) {
    expect((error as Error).message).not.toContain("claim-1");
  }
  const duplicateRefs = mutatedProposal((draft) => {
    draft.proposal.sections[0].claims[0].refs = ["d1", "d1"];
  });
  expect(() => validateProposal(inputFixture(), analysisFixture(), duplicateRefs)).toThrow(
    /refs 不能有重复引用/,
  );
  try {
    validateProposal(inputFixture(), analysisFixture(), duplicateRefs);
  } catch (error) {
    expect((error as Error).message).not.toContain("d1");
  }
});

it("accepts meeting-fact claims citing every established action status", () => {
  const base = JSON.parse(JSON.stringify(analysisFixture()));
  for (const status of ["accepted", "in_progress", "done", "blocked"]) {
    const mutated = MeetingAnalysisSchema.parse({
      ...base,
      actionItems: base.actionItems.map((item: any) =>
        item.id === "a1" ? { ...item, status } : item,
      ),
    });
    const draft = mutatedProposal((draft) => {
      draft.proposal.sections = [
        {
          kind: "background",
          claims: [
            { id: "claim-x", text: "灰度名单整理推进中。", basis: "meeting-fact", refs: ["a1"] },
          ],
        },
      ];
    });
    expect(validateProposal(inputFixture(), mutated, draft).proposal.sections).toHaveLength(1);
  }
});

it("rejects unknown refs with the ref code", () => {
  const draft = mutatedProposal((draft) => {
    draft.proposal.sections[0].claims[0].refs = ["ghost"];
  });
  try {
    validateProposal(inputFixture(), analysisFixture(), draft);
    throw new Error("expected PROPOSAL_REF_UNKNOWN");
  } catch (error) {
    expect(codeOf(error)).toBe("PROPOSAL_REF_UNKNOWN");
  }
});

it("rejects claim text that verbatim-reuses transcript sentences", () => {
  // seg2（灰度名单我来整理，周五之前给到。）远超 6 token，整句照抄必命中。
  const draft = mutatedProposal((draft) => {
    draft.proposal.sections[0].claims[0].text = "灰度名单我来整理，周五之前给到。所以要跟进。";
  });
  try {
    validateProposal(inputFixture(), analysisFixture(), draft);
    throw new Error("expected PROPOSAL_VERBATIM_REUSE");
  } catch (error) {
    expect((error as Error).message).toContain("PROPOSAL_VERBATIM_REUSE");
    expect((error as Error).message).toContain("claims[0].text");
    expect((error as Error).message).not.toContain("灰度名单我来整理");
  }
});

it("scans proposal title, clarification and alternativesRejected fields", () => {
  // 三个字段的扫描路径逐个钉住（删掉任一数组展开此用例变红）。
  const titled = mutatedProposal((draft) => {
    draft.proposal.title = "方案：发布窗口定在下周三。";
  });
  try {
    validateProposal(inputFixture(), analysisFixture(), titled);
    throw new Error("expected title hit");
  } catch (error) {
    expect((error as Error).message).toContain("proposal.title");
  }
  const clarified = mutatedProposal((draft) => {
    draft.proposal.sections[1].claims[0].clarification = "灰度名单我来整理，周五之前给到。";
  });
  try {
    validateProposal(inputFixture(), analysisFixture(), clarified);
    throw new Error("expected clarification hit");
  } catch (error) {
    expect((error as Error).message).toContain("proposal.sections[1].claims[0].clarification");
  }
  const rejected = mutatedProposal((draft) => {
    draft.proposal.sections[3].claims[0].alternativesRejected = "灰度名单我来整理，周五之前给到。";
  });
  try {
    validateProposal(inputFixture(), analysisFixture(), rejected);
    throw new Error("expected alternativesRejected hit");
  } catch (error) {
    expect((error as Error).message).toContain(
      "proposal.sections[3].claims[0].alternativesRejected",
    );
  }
});

it("rejects meeting-fact claims without refs or citing non-established entries", () => {
  const noRefs = mutatedProposal((draft) => {
    delete draft.proposal.sections[0].claims[0].refs;
  });
  try {
    validateProposal(inputFixture(), analysisFixture(), noRefs);
    throw new Error("expected PROPOSAL_BASIS_MISMATCH");
  } catch (error) {
    expect(codeOf(error)).toBe("PROPOSAL_BASIS_MISMATCH");
    expect((error as Error).message).toContain("必须携带至少一条 refs");
  }
  const proposedAction = mutatedProposal((draft) => {
    draft.proposal.sections[3].claims[0].refs = ["a2"];
  });
  try {
    validateProposal(inputFixture(), analysisFixture(), proposedAction);
    throw new Error("expected PROPOSAL_BASIS_MISMATCH");
  } catch (error) {
    expect(codeOf(error)).toBe("PROPOSAL_BASIS_MISMATCH");
    expect((error as Error).message).toContain("action status=proposed");
  }
});

it("does not apply basis restrictions to suggestion and to-confirm claims", () => {
  const draft = mutatedProposal((draft) => {
    // 建议/待确认 claim 可以引用 proposed 条目，也可以完全不引用。
    draft.proposal.sections[1].claims[0].refs = ["a2"];
    delete draft.proposal.sections[2].claims[0].clarification;
  });
  expect(validateProposal(inputFixture(), analysisFixture(), draft).proposal.sections).toHaveLength(
    5,
  );
});
