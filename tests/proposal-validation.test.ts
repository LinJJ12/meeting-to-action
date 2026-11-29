import { it, expect } from "vitest";
import { validateProposalDocument, ProposalContractError } from "../src/core/proposal.js";
import { analysisFixture } from "./support/minutes-fixtures.js";
import { proposalFixture, mutatedProposal } from "./support/proposal-fixtures.js";

const codeOf = (error: unknown): string =>
  error instanceof ProposalContractError ? error.code : "";

it("accepts the valid fixture proposal", () => {
  const document = validateProposalDocument(analysisFixture(), proposalFixture());
  expect(document.proposal.sections).toHaveLength(5);
});

it("rejects an unsupported contract version before structure checks", () => {
  const draft = { ...proposalFixture(), contractVersion: "9.9" };
  try {
    validateProposalDocument(analysisFixture(), draft);
    throw new Error("expected PROPOSAL_CONTRACT_UNSUPPORTED");
  } catch (error) {
    expect(codeOf(error)).toBe("PROPOSAL_CONTRACT_UNSUPPORTED");
  }
});

it("rejects structural violations with the schema code", () => {
  const unknownField = mutatedProposal((draft) => {
    draft.proposal.sections[0].claims[0].owner = "某人";
  });
  expect(() => validateProposalDocument(analysisFixture(), unknownField)).toThrow(
    /PROPOSAL_SCHEMA_INVALID/,
  );
  const badKind = mutatedProposal((draft) => {
    draft.proposal.sections[0].kind = "summary";
  });
  expect(() => validateProposalDocument(analysisFixture(), badKind)).toThrow(
    /PROPOSAL_SCHEMA_INVALID/,
  );
  const badBasis = mutatedProposal((draft) => {
    draft.proposal.sections[0].claims[0].basis = "confirmed";
  });
  expect(() => validateProposalDocument(analysisFixture(), badBasis)).toThrow(
    /PROPOSAL_SCHEMA_INVALID/,
  );
  const emptySections = mutatedProposal((draft) => {
    draft.proposal.sections = [];
  });
  expect(() => validateProposalDocument(analysisFixture(), emptySections)).toThrow(
    /PROPOSAL_SCHEMA_INVALID/,
  );
  const emptyClaims = mutatedProposal((draft) => {
    draft.proposal.sections[0].claims = [];
  });
  expect(() => validateProposalDocument(analysisFixture(), emptyClaims)).toThrow(
    /PROPOSAL_SCHEMA_INVALID/,
  );
});

it("rejects a proposal that refers to another meeting", () => {
  const draft = mutatedProposal((draft) => {
    draft.meetingId = "meeting-other";
  });
  try {
    validateProposalDocument(analysisFixture(), draft);
    throw new Error("expected PROPOSAL_MEETING_MISMATCH");
  } catch (error) {
    expect(codeOf(error)).toBe("PROPOSAL_MEETING_MISMATCH");
  }
});

it("rejects duplicate claim ids and duplicate refs with the schema code", () => {
  const duplicateId = mutatedProposal((draft) => {
    draft.proposal.sections[1].claims[0].id = "claim-1";
  });
  expect(() => validateProposalDocument(analysisFixture(), duplicateId)).toThrow(/claims\[\]\.id/);
  const duplicateRefs = mutatedProposal((draft) => {
    draft.proposal.sections[0].claims[0].refs = ["d1", "d1"];
  });
  expect(() => validateProposalDocument(analysisFixture(), duplicateRefs)).toThrow(
    /refs 不能有重复引用/,
  );
});

it("rejects unknown refs with the ref code", () => {
  const draft = mutatedProposal((draft) => {
    draft.proposal.sections[0].claims[0].refs = ["ghost"];
  });
  try {
    validateProposalDocument(analysisFixture(), draft);
    throw new Error("expected PROPOSAL_REF_UNKNOWN");
  } catch (error) {
    expect(codeOf(error)).toBe("PROPOSAL_REF_UNKNOWN");
  }
});

it("rejects meeting-fact claims without refs or citing non-established entries", () => {
  const noRefs = mutatedProposal((draft) => {
    delete draft.proposal.sections[0].claims[0].refs;
  });
  try {
    validateProposalDocument(analysisFixture(), noRefs);
    throw new Error("expected PROPOSAL_BASIS_MISMATCH");
  } catch (error) {
    expect(codeOf(error)).toBe("PROPOSAL_BASIS_MISMATCH");
    expect((error as Error).message).toContain("必须携带至少一条 refs");
  }
  const proposedAction = mutatedProposal((draft) => {
    draft.proposal.sections[3].claims[0].refs = ["a2"];
  });
  try {
    validateProposalDocument(analysisFixture(), proposedAction);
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
  expect(validateProposalDocument(analysisFixture(), draft).proposal.sections).toHaveLength(5);
});
