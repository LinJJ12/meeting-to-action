import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { validateAnalysis } from "../src/core/analysis.js";
import { renderMarkdown } from "../src/render/markdown.js";
import { renderIssueDraftDocument } from "../src/render/issue-draft.js";
import { analysisFixture, inputFixture } from "./support/minutes-fixtures.js";
import { issueDraftFixture, mutatedIssueDraft } from "./support/issue-fixtures.js";

const run = (...args: string[]) =>
  spawnSync(process.execPath, ["--import", "tsx", resolve("src/cli.ts"), ...args], {
    encoding: "utf8",
    env: { ...process.env, OPENAI_API_KEY: "", OPENAI_MODEL: "" },
  });

describe("report CLI issue-draft wiring", () => {
  let dir: string;
  let inputPath: string, analysisPath: string, issuesPath: string, minutesPath: string;
  const input = inputFixture(),
    analysis = analysisFixture(),
    draft = issueDraftFixture();

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "meeting-issues-cli-"));
    inputPath = join(dir, "normalized.json");
    analysisPath = join(dir, "analysis.json");
    issuesPath = join(dir, "issues.json");
    minutesPath = join(dir, "minutes.json");
    writeFileSync(inputPath, JSON.stringify(input));
    writeFileSync(analysisPath, JSON.stringify(analysis));
    writeFileSync(issuesPath, JSON.stringify(draft));
    writeFileSync(minutesPath, JSON.stringify({ schemaVersion: "1.0", contractVersion: "1.0" }));
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  const writeDraftFile = (name: string, value: unknown): string => {
    const path = join(dir, name);
    writeFileSync(path, typeof value === "string" ? value : JSON.stringify(value));
    return path;
  };

  it("renders the issue document with the default issues mode", () => {
    const out = join(dir, "issues-default.md");
    const result = run(
      "report",
      inputPath,
      "--analysis",
      analysisPath,
      "--issues",
      issuesPath,
      "--out",
      out,
    );
    expect(result.status).toBe(0);
    expect(readFileSync(out, "utf8")).toBe(renderIssueDraftDocument(input, analysis, draft));
  });

  it("keeps explicit --mode issues equivalent to the default", () => {
    const out = join(dir, "issues-mode.md");
    const result = run(
      "report",
      inputPath,
      "--analysis",
      analysisPath,
      "--issues",
      issuesPath,
      "--mode",
      "issues",
      "--out",
      out,
    );
    expect(result.status).toBe(0);
    expect(readFileSync(out, "utf8")).toBe(renderIssueDraftDocument(input, analysis, draft));
  });

  it("renders locator-only evidence with --no-quotes", () => {
    const out = join(dir, "issues-no-quotes.md");
    const result = run(
      "report",
      inputPath,
      "--analysis",
      analysisPath,
      "--issues",
      issuesPath,
      "--no-quotes",
      "--out",
      out,
    );
    expect(result.status).toBe(0);
    const markdown = readFileSync(out, "utf8");
    expect(markdown).toBe(renderIssueDraftDocument(input, analysis, draft, { quotes: false }));
    expect(markdown).not.toContain("灰度名单我来整理");
  });

  it("validates the draft even in evidence mode and keeps the evidence report identical", () => {
    const out = join(dir, "evidence.md");
    const result = run(
      "report",
      inputPath,
      "--analysis",
      analysisPath,
      "--issues",
      issuesPath,
      "--mode",
      "evidence",
      "--out",
      out,
    );
    expect(result.status).toBe(0);
    expect(readFileSync(out, "utf8")).toBe(renderMarkdown(validateAnalysis(input, analysis)));
    const bad = writeDraftFile(
      "issues-bad.json",
      mutatedIssueDraft((draft) => {
        draft.meetingId = "meeting-other";
      }),
    );
    const rejected = run(
      "report",
      inputPath,
      "--analysis",
      analysisPath,
      "--issues",
      bad,
      "--mode",
      "evidence",
    );
    expect(rejected.status).toBe(1);
    expect(rejected.stderr).toContain("ISSUES_MEETING_MISMATCH");
  });

  it("rejects mode issues without a draft with ISSUES_MISSING (exit 1)", () => {
    const result = run("report", inputPath, "--analysis", analysisPath, "--mode", "issues");
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("ISSUES_MISSING");
  });

  it("rejects minutes and issues together as a usage error (exit 2)", () => {
    const result = run(
      "report",
      inputPath,
      "--analysis",
      analysisPath,
      "--minutes",
      minutesPath,
      "--issues",
      issuesPath,
    );
    expect(result.status).toBe(2);
  });

  it("rejects minutes modes with an issues draft via MINUTES_MISSING (exit 1)", () => {
    const result = run(
      "report",
      inputPath,
      "--analysis",
      analysisPath,
      "--issues",
      issuesPath,
      "--mode",
      "minutes",
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("MINUTES_MISSING");
  });

  it("rejects verbatim reuse through the CLI with exit 1", () => {
    const bad = writeDraftFile(
      "issues-verbatim.json",
      mutatedIssueDraft((draft) => {
        draft.issues[2].background = "会议记录：发布窗口定在下周三。";
      }),
    );
    const result = run("report", inputPath, "--analysis", analysisPath, "--issues", bad);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("ISSUES_VERBATIM_REUSE");
    expect(result.stderr).toContain("issues[2].background");
  });

  it("reports unreadable or unparseable drafts as INPUT_JSON_INVALID", () => {
    const missing = run(
      "report",
      inputPath,
      "--analysis",
      analysisPath,
      "--issues",
      join(dir, "missing.json"),
    );
    expect(missing.status).toBe(1);
    expect(missing.stderr).toContain("INPUT_JSON_INVALID");
    const broken = writeDraftFile("issues-broken.json", "{not-json");
    const parsed = run("report", inputPath, "--analysis", analysisPath, "--issues", broken);
    expect(parsed.status).toBe(1);
    expect(parsed.stderr).toContain("INPUT_JSON_INVALID");
  });

  it("never overwrites an existing --out target", () => {
    const out = join(dir, "issues-default.md");
    expect(existsSync(out)).toBe(true);
    const result = run(
      "report",
      inputPath,
      "--analysis",
      analysisPath,
      "--issues",
      issuesPath,
      "--out",
      out,
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("OUT_PATH_UNUSABLE");
  });
});
