import { describe, expect, it } from "vitest";
import { callTool, toolErrorCode, toolErrorCodes, toolList } from "../src/mcp/tools.js";
import { validateAnalysis } from "../src/core/analysis.js";
import { renderMarkdown } from "../src/render/markdown.js";
import { renderProposalDocument } from "../src/render/proposal.js";
import { ProposalContractError } from "../src/core/proposal.js";
import { analysisFixture, inputFixture, minutesFixture } from "./support/minutes-fixtures.js";
import { issueDraftFixture } from "./support/issue-fixtures.js";
import { proposalFixture, mutatedProposal } from "./support/proposal-fixtures.js";

const input = inputFixture();
const analysis = analysisFixture();
const document = proposalFixture();
const evidenceMarkdown = renderMarkdown(validateAnalysis(input, analysis));
const renderReport = (extra: Record<string, unknown> = {}) =>
  callTool("render_report", { input, analysis, ...extra });
const parseOk = (result: ReturnType<typeof callTool>) => {
  expect(result.isError).not.toBe(true);
  return JSON.parse(result.content[0]!.text);
};
const errorCode = (result: ReturnType<typeof callTool>) => {
  expect(result.isError).toBe(true);
  return result.content[0]!.text.split(": ")[0]!;
};

describe("render_report proposal wiring", () => {
  it("defaults to proposal mode when a proposal document is supplied", () => {
    expect(parseOk(renderReport({ proposal: JSON.stringify(document) })).markdown).toBe(
      renderProposalDocument(input, analysis, document),
    );
  });

  it("keeps the evidence report byte-identical and still validates the proposal", () => {
    const result = parseOk(renderReport({ proposal: JSON.stringify(document), mode: "evidence" }));
    expect(result.markdown).toBe(evidenceMarkdown);
    const bad = mutatedProposal((draft) => {
      draft.proposal.sections[0].claims[0].refs = ["ghost"];
    });
    expect(errorCode(renderReport({ proposal: JSON.stringify(bad), mode: "evidence" }))).toBe(
      "PROPOSAL_REF_UNKNOWN",
    );
  });

  it("rejects verbatim reuse through render_report with the stable code", () => {
    const bad = mutatedProposal((draft) => {
      draft.proposal.sections[0].claims[0].text = "灰度名单我来整理，周五之前给到。所以要跟进。";
    });
    expect(errorCode(renderReport({ proposal: JSON.stringify(bad) }))).toBe(
      "PROPOSAL_VERBATIM_REUSE",
    );
  });

  it("rejects mode proposal without a draft with PROPOSAL_MISSING", () => {
    expect(errorCode(renderReport({ mode: "proposal" }))).toBe("PROPOSAL_MISSING");
  });

  it("rejects several deliverable drafts with INPUT_INVALID", () => {
    const minutes = JSON.stringify(minutesFixture());
    const issues = JSON.stringify(issueDraftFixture());
    const proposal = JSON.stringify(document);
    expect(errorCode(renderReport({ minutes, proposal }))).toBe("INPUT_INVALID");
    expect(errorCode(renderReport({ issues, proposal }))).toBe("INPUT_INVALID");
    expect(errorCode(renderReport({ minutes, issues, proposal }))).toBe("INPUT_INVALID");
  });

  it("maps minutes and issues modes over a proposal draft to their own missing codes", () => {
    expect(errorCode(renderReport({ proposal: JSON.stringify(document), mode: "minutes" }))).toBe(
      "MINUTES_MISSING",
    );
    expect(errorCode(renderReport({ proposal: JSON.stringify(document), mode: "issues" }))).toBe(
      "ISSUES_MISSING",
    );
  });

  it("returns the stable contract codes for invalid proposals", () => {
    const unsupported = mutatedProposal((draft) => {
      draft.contractVersion = "9.9";
    });
    expect(errorCode(renderReport({ proposal: JSON.stringify(unsupported) }))).toBe(
      "PROPOSAL_CONTRACT_UNSUPPORTED",
    );
    const mismatch = mutatedProposal((draft) => {
      draft.meetingId = "meeting-other";
    });
    expect(errorCode(renderReport({ proposal: JSON.stringify(mismatch) }))).toBe(
      "PROPOSAL_MEETING_MISMATCH",
    );
    const duplicate = mutatedProposal((draft) => {
      draft.proposal.sections[1].claims[0].id = "claim-1";
    });
    expect(errorCode(renderReport({ proposal: JSON.stringify(duplicate) }))).toBe(
      "PROPOSAL_SCHEMA_INVALID",
    );
    const unparseable = renderReport({ proposal: "{not-json" });
    expect(errorCode(unparseable)).toBe("INPUT_INVALID");
  });

  it("exposes the proposal JSON Schema from get_meeting_schema", () => {
    const result = parseOk(callTool("get_meeting_schema", { contractVersion: "1.0" })) as {
      proposal?: { properties?: Record<string, unknown> };
    };
    expect(result.proposal).toBeDefined();
    expect(Object.keys(result.proposal!.properties ?? {})).toEqual(
      expect.arrayContaining(["contractVersion", "meetingId", "proposal"]),
    );
  });

  it("keeps the tool list shape, read-only annotations and the extended mode enum", () => {
    expect(toolList.map((tool) => tool.name)).toEqual([
      "prepare_meeting",
      "split_transcript",
      "get_meeting_schema",
      "validate_analysis",
      "render_report",
    ]);
    for (const tool of toolList) {
      expect(tool.annotations.readOnlyHint).toBe(true);
      expect(tool.annotations.destructiveHint).toBe(false);
    }
    const render = toolList.find((tool) => tool.name === "render_report")!;
    expect(render.inputSchema.required).toEqual(["input", "analysis"]);
    const properties: any = render.inputSchema.properties;
    expect(Object.keys(properties).sort()).toEqual([
      "analysis",
      "appendix",
      "input",
      "issues",
      "minutes",
      "mode",
      "proposal",
      "quotes",
    ]);
    expect(properties.mode.enum).toEqual(["minutes", "actions", "evidence", "issues", "proposal"]);
  });

  it("maps every proposal contract error to its stable tool code", () => {
    const error = new ProposalContractError(
      "PROPOSAL_BASIS_MISMATCH",
      "meeting-fact claim 必须携带至少一条 refs",
    );
    expect(toolErrorCode(error)).toBe("PROPOSAL_BASIS_MISMATCH");
    for (const code of [
      "PROPOSAL_MISSING",
      "PROPOSAL_SCHEMA_INVALID",
      "PROPOSAL_CONTRACT_UNSUPPORTED",
      "PROPOSAL_MEETING_MISMATCH",
      "PROPOSAL_REF_UNKNOWN",
      "PROPOSAL_BASIS_MISMATCH",
      "PROPOSAL_VERBATIM_REUSE",
    ])
      expect(toolErrorCodes).toContain(code);
  });
});
