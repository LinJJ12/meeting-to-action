import { it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { MeetingAnalysisSchema } from "../src/domain/schema.js";
import { IssueDraftDocumentSchema } from "../src/domain/issue-draft.js";
import { ProposalDocumentSchema } from "../src/domain/proposal.js";
it("ships a Skill schema matching the runtime contract", () => {
  const bundled = JSON.parse(
    readFileSync(
      new URL("../skills/meeting-to-action/references/analysis.schema.json", import.meta.url),
      "utf8",
    ),
  );
  expect(bundled).toEqual(z.toJSONSchema(MeetingAnalysisSchema));
});

// 与 analysis.schema.json 同一守卫模式：生成的 schema 若与运行时契约漂移
// （改了 Zod 忘跑 npm run skill:schema）直接红灯，防止过期 schema 静默发布。
it("ships issue-draft and proposal schemas matching their runtime contracts", () => {
  const read = (name: string) =>
    JSON.parse(
      readFileSync(
        new URL("../skills/meeting-to-action/references/" + name, import.meta.url),
        "utf8",
      ),
    );
  expect(read("issue-draft.schema.json")).toEqual(z.toJSONSchema(IssueDraftDocumentSchema));
  expect(read("proposal.schema.json")).toEqual(z.toJSONSchema(ProposalDocumentSchema));
});

import { normalizeTranscript } from "../src/core/normalize.js";
import { validateAnalysis } from "../src/core/analysis.js";
import { renderMarkdown } from "../src/render/markdown.js";
import { renderMinutesDocument } from "../src/render/minutes.js";
import { renderIssueDraftDocument } from "../src/render/issue-draft.js";
import { renderProposalDocument } from "../src/render/proposal.js";
it("keeps the shipped edge-case demo traceable to the actual transcript", () => {
  const read = (name: string) =>
    readFileSync(new URL("../examples/agent-workflow/" + name, import.meta.url), "utf8");
  const input = normalizeTranscript(read("edge-cases.md"), "edge-cases.md");
  expect(JSON.parse(read("normalized.json"))).toEqual(input);
  const analysis = validateAnalysis(input, JSON.parse(read("analysis.json")));
  expect(renderMarkdown(analysis)).toBe(read("report.md"));
  expect(renderMinutesDocument(input, analysis, JSON.parse(read("minutes.json")))).toBe(
    read("minutes.md"),
  );
  expect(renderIssueDraftDocument(input, analysis, JSON.parse(read("issue-draft.json")))).toBe(
    read("issues.md"),
  );
  expect(renderProposalDocument(input, analysis, JSON.parse(read("proposal.json")))).toBe(
    read("technical-proposal.md"),
  );
  expect(analysis.actionItems.find((x) => x.id === "a1")?.assignee).toBeUndefined();
  expect(analysis.actionItems.find((x) => x.id === "a2")?.dueDate).toBe("next Friday");
  expect(analysis.decisions.find((x) => x.id === "d2")?.status).toBe("unclear");
});
