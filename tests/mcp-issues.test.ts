import { describe, expect, it } from "vitest";
import { callTool, toolErrorCode, toolErrorCodes, toolList } from "../src/mcp/tools.js";
import { validateAnalysis } from "../src/core/analysis.js";
import { renderMarkdown } from "../src/render/markdown.js";
import { renderIssueDraftDocument } from "../src/render/issue-draft.js";
import { IssueDraftContractError } from "../src/core/issue-draft.js";
import { analysisFixture, inputFixture } from "./support/minutes-fixtures.js";
import { issueDraftFixture, mutatedIssueDraft } from "./support/issue-fixtures.js";

const input = inputFixture();
const analysis = analysisFixture();
const draft = issueDraftFixture();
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

describe("render_report issue-draft wiring", () => {
  it("defaults to issues mode when an issue draft is supplied", () => {
    expect(parseOk(renderReport({ issues: JSON.stringify(draft) })).markdown).toBe(
      renderIssueDraftDocument(input, analysis, draft),
    );
  });

  it("supports the quotes:false publish rendering", () => {
    const result = parseOk(renderReport({ issues: JSON.stringify(draft), quotes: false }));
    expect(result.markdown).toBe(
      renderIssueDraftDocument(input, analysis, draft, { quotes: false }),
    );
    expect(result.markdown).not.toContain("灰度名单我来整理");
  });

  it("keeps the evidence report byte-identical and still validates the draft", () => {
    const result = parseOk(renderReport({ issues: JSON.stringify(draft), mode: "evidence" }));
    expect(result.markdown).toBe(evidenceMarkdown);
    const bad = mutatedIssueDraft((draft) => {
      draft.issues[0].refs = ["ghost"];
    });
    const rejected = renderReport({ issues: JSON.stringify(bad), mode: "evidence" });
    expect(errorCode(rejected)).toBe("ISSUES_REF_UNKNOWN");
  });

  it("rejects mode issues without a draft with ISSUES_MISSING", () => {
    expect(errorCode(renderReport({ mode: "issues" }))).toBe("ISSUES_MISSING");
  });

  it("rejects supplying both deliverable drafts with INPUT_INVALID", () => {
    const result = renderReport({
      minutes: JSON.stringify({ schemaVersion: "1.0", contractVersion: "1.0" }),
      issues: JSON.stringify(draft),
    });
    expect(errorCode(result)).toBe("INPUT_INVALID");
  });

  it("maps minutes modes over an issues draft to MINUTES_MISSING", () => {
    expect(errorCode(renderReport({ issues: JSON.stringify(draft), mode: "actions" }))).toBe(
      "MINUTES_MISSING",
    );
  });

  it("returns the stable contract codes for invalid drafts", () => {
    const unsupported = mutatedIssueDraft((draft) => {
      draft.contractVersion = "9.9";
    });
    expect(errorCode(renderReport({ issues: JSON.stringify(unsupported) }))).toBe(
      "ISSUES_CONTRACT_UNSUPPORTED",
    );
    const mismatch = mutatedIssueDraft((draft) => {
      draft.meetingId = "meeting-other";
    });
    expect(errorCode(renderReport({ issues: JSON.stringify(mismatch) }))).toBe(
      "ISSUES_MEETING_MISMATCH",
    );
    const duplicate = mutatedIssueDraft((draft) => {
      draft.issues[1].id = draft.issues[0].id;
    });
    expect(errorCode(renderReport({ issues: JSON.stringify(duplicate) }))).toBe(
      "ISSUES_SCHEMA_INVALID",
    );
    const unparseable = renderReport({ issues: "{not-json" });
    expect(errorCode(unparseable)).toBe("INPUT_INVALID");
  });

  it("exposes the issue-draft JSON Schema from get_meeting_schema", () => {
    const result = parseOk(callTool("get_meeting_schema", { contractVersion: "1.0" })) as {
      issueDraft?: { properties?: Record<string, unknown> };
    };
    expect(result.issueDraft).toBeDefined();
    expect(Object.keys(result.issueDraft!.properties ?? {})).toEqual(
      expect.arrayContaining(["contractVersion", "meetingId", "issues"]),
    );
  });

  it("keeps the tool list shape and read-only annotations", () => {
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
    const render = toolList.find((tool) => tool.name === "render_report");
    expect(render!.inputSchema.required).toEqual(["input", "analysis"]);
  });

  it("maps every issue-draft contract error to its stable tool code", () => {
    const error = new IssueDraftContractError(
      "ISSUES_BASIS_MISMATCH",
      "meeting-fact 引用了未确立条目",
    );
    expect(toolErrorCode(error)).toBe("ISSUES_BASIS_MISMATCH");
    for (const code of [
      "ISSUES_MISSING",
      "ISSUES_SCHEMA_INVALID",
      "ISSUES_CONTRACT_UNSUPPORTED",
      "ISSUES_MEETING_MISMATCH",
      "ISSUES_REF_UNKNOWN",
      "ISSUES_BASIS_MISMATCH",
      "ISSUES_VERBATIM_REUSE",
    ])
      expect(toolErrorCodes).toContain(code);
  });
});
