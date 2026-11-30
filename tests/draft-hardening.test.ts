import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { callTool } from "../src/mcp/tools.js";
import { analysisFixture, inputFixture } from "./support/minutes-fixtures.js";
import { mutatedIssueDraft } from "./support/issue-fixtures.js";

describe("--no-quotes requires issues rendering", () => {
  it("rejects --no-quotes without --issues as a usage error", () => {
    const dir = mkdtempSync(join(tmpdir(), "no-quotes-"));
    try {
      const inputPath = join(dir, "normalized.json");
      const analysisPath = join(dir, "analysis.json");
      writeFileSync(inputPath, JSON.stringify(inputFixture()));
      writeFileSync(analysisPath, JSON.stringify(analysisFixture()));
      const run = (...args: string[]) =>
        spawnSync(process.execPath, ["--import", "tsx", resolve("src/cli.ts"), ...args], {
          encoding: "utf8",
          env: { ...process.env, OPENAI_API_KEY: "", OPENAI_MODEL: "" },
        });
      const alone = run("report", inputPath, "--analysis", analysisPath, "--no-quotes");
      expect(alone.status).toBe(2);
      const withMinutes = run(
        "report",
        inputPath,
        "--analysis",
        analysisPath,
        "--minutes",
        join(dir, "minutes.json"),
        "--no-quotes",
      );
      expect(withMinutes.status).toBe(2);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("rejects --no-quotes with an issue draft rendered in evidence mode", () => {
    const dir = mkdtempSync(join(tmpdir(), "no-quotes-mode-"));
    try {
      const inputPath = join(dir, "normalized.json");
      const analysisPath = join(dir, "analysis.json");
      const issuesPath = join(dir, "issues.json");
      writeFileSync(inputPath, JSON.stringify(inputFixture()));
      writeFileSync(analysisPath, JSON.stringify(analysisFixture()));
      writeFileSync(issuesPath, JSON.stringify(mutatedIssueDraft(() => {})));
      const run = (...args: string[]) =>
        spawnSync(process.execPath, ["--import", "tsx", resolve("src/cli.ts"), ...args], {
          encoding: "utf8",
          env: { ...process.env, OPENAI_API_KEY: "", OPENAI_MODEL: "" },
        });
      // evidence 模式会先校验草稿再输出证据报告：若 --no-quotes 被静默忽略，
      // 使用者会拿到带逐字引文的报告并误以为它是发布版。
      const evidence = run(
        "report",
        inputPath,
        "--analysis",
        analysisPath,
        "--issues",
        issuesPath,
        "--mode",
        "evidence",
        "--no-quotes",
      );
      expect(evidence.status).toBe(2);
      const issuesMode = run(
        "report",
        inputPath,
        "--analysis",
        analysisPath,
        "--issues",
        issuesPath,
        "--mode",
        "issues",
        "--no-quotes",
        "--out",
        join(dir, "issues.md"),
      );
      expect(issuesMode.status).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("MCP quotes requires issues rendering", () => {
  it("rejects quotes when no issue draft is supplied", () => {
    const result = callTool("render_report", {
      input: inputFixture(),
      analysis: analysisFixture(),
      quotes: false,
    });
    expect(result.isError).toBe(true);
    expect(result.content[0]!.text.split(": ")[0]).toBe("INPUT_INVALID");
  });

  it("rejects quotes with an issue draft rendered in evidence mode", () => {
    const result = callTool("render_report", {
      input: inputFixture(),
      analysis: analysisFixture(),
      issues: JSON.stringify(mutatedIssueDraft(() => {})),
      quotes: false,
      mode: "evidence",
    });
    expect(result.isError).toBe(true);
    expect(result.content[0]!.text.split(": ")[0]).toBe("INPUT_INVALID");
  });
});
