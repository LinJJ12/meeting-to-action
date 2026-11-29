import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { validateAnalysis } from "../src/core/analysis.js";
import { renderMarkdown } from "../src/render/markdown.js";
import { renderProposalDocument } from "../src/render/proposal.js";
import { analysisFixture, inputFixture } from "./support/minutes-fixtures.js";
import { proposalFixture, mutatedProposal } from "./support/proposal-fixtures.js";

const run = (...args: string[]) =>
  spawnSync(process.execPath, ["--import", "tsx", resolve("src/cli.ts"), ...args], {
    encoding: "utf8",
    env: { ...process.env, OPENAI_API_KEY: "", OPENAI_MODEL: "" },
  });

describe("report CLI proposal wiring", () => {
  let dir: string;
  let inputPath: string,
    analysisPath: string,
    proposalPath: string,
    minutesPath: string,
    issuesPath: string;
  const input = inputFixture(),
    analysis = analysisFixture(),
    document = proposalFixture();

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "meeting-proposal-cli-"));
    inputPath = join(dir, "normalized.json");
    analysisPath = join(dir, "analysis.json");
    proposalPath = join(dir, "proposal.json");
    minutesPath = join(dir, "minutes.json");
    issuesPath = join(dir, "issues.json");
    writeFileSync(inputPath, JSON.stringify(input));
    writeFileSync(analysisPath, JSON.stringify(analysis));
    writeFileSync(proposalPath, JSON.stringify(document));
    writeFileSync(minutesPath, JSON.stringify({ schemaVersion: "1.0", contractVersion: "1.0" }));
    writeFileSync(
      issuesPath,
      JSON.stringify({ contractVersion: "1.0", meetingId: "x", issues: [] }),
    );
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("renders the proposal document with the default proposal mode", () => {
    const out = join(dir, "proposal-default.md");
    const result = run(
      "report",
      inputPath,
      "--analysis",
      analysisPath,
      "--proposal",
      proposalPath,
      "--out",
      out,
    );
    expect(result.status).toBe(0);
    expect(readFileSync(out, "utf8")).toBe(renderProposalDocument(input, analysis, document));
  });

  it("rejects mode proposal without a draft with PROPOSAL_MISSING (exit 1)", () => {
    const result = run("report", inputPath, "--analysis", analysisPath, "--mode", "proposal");
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("PROPOSAL_MISSING");
  });

  it("rejects combining --proposal with another deliverable draft as usage error (exit 2)", () => {
    const withMinutes = run(
      "report",
      inputPath,
      "--analysis",
      analysisPath,
      "--minutes",
      minutesPath,
      "--proposal",
      proposalPath,
    );
    expect(withMinutes.status).toBe(2);
    const withIssues = run(
      "report",
      inputPath,
      "--analysis",
      analysisPath,
      "--issues",
      issuesPath,
      "--proposal",
      proposalPath,
    );
    expect(withIssues.status).toBe(2);
  });

  it("rejects all three deliverable drafts together as usage error (exit 2)", () => {
    const result = run(
      "report",
      inputPath,
      "--analysis",
      analysisPath,
      "--minutes",
      minutesPath,
      "--issues",
      issuesPath,
      "--proposal",
      proposalPath,
    );
    expect(result.status).toBe(2);
  });

  it("rejects minutes modes with a proposal draft via MINUTES_MISSING (exit 1)", () => {
    const result = run(
      "report",
      inputPath,
      "--analysis",
      analysisPath,
      "--proposal",
      proposalPath,
      "--mode",
      "actions",
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("MINUTES_MISSING");
  });

  it("validates the proposal even in evidence mode and keeps the evidence report identical", () => {
    const out = join(dir, "evidence.md");
    const result = run(
      "report",
      inputPath,
      "--analysis",
      analysisPath,
      "--proposal",
      proposalPath,
      "--mode",
      "evidence",
      "--out",
      out,
    );
    expect(result.status).toBe(0);
    expect(readFileSync(out, "utf8")).toBe(renderMarkdown(validateAnalysis(input, analysis)));
    const bad = join(dir, "proposal-bad.json");
    writeFileSync(
      bad,
      JSON.stringify(
        mutatedProposal((draft) => {
          draft.meetingId = "meeting-other";
        }),
      ),
    );
    const rejected = run(
      "report",
      inputPath,
      "--analysis",
      analysisPath,
      "--proposal",
      bad,
      "--mode",
      "evidence",
    );
    expect(rejected.status).toBe(1);
    expect(rejected.stderr).toContain("PROPOSAL_MEETING_MISMATCH");
  });

  it("reports unreadable or unparseable proposals as INPUT_JSON_INVALID", () => {
    const missing = run(
      "report",
      inputPath,
      "--analysis",
      analysisPath,
      "--proposal",
      join(dir, "missing.json"),
    );
    expect(missing.status).toBe(1);
    expect(missing.stderr).toContain("INPUT_JSON_INVALID");
    const broken = join(dir, "proposal-broken.json");
    writeFileSync(broken, "{not-json");
    const parsed = run("report", inputPath, "--analysis", analysisPath, "--proposal", broken);
    expect(parsed.status).toBe(1);
    expect(parsed.stderr).toContain("INPUT_JSON_INVALID");
  });
});
