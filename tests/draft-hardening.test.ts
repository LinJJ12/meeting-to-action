import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { MeetingInputSchema } from "../src/domain/schema.js";
import { validateIssueDraft } from "../src/core/issue-draft.js";
import { callTool } from "../src/mcp/tools.js";
import { analysisFixture, inputFixture } from "./support/minutes-fixtures.js";
import { mutatedIssueDraft } from "./support/issue-fixtures.js";

const singleSegmentInput = (text: string) =>
  MeetingInputSchema.parse({
    schemaVersion: "1.0",
    meeting: { id: "meeting-star", title: "多语种逐字守卫" },
    sources: [{ id: "s1", kind: "transcript", format: "txt" }],
    segments: [{ id: "seg", sourceId: "s1", text, lineStart: 1, lineEnd: 1 }],
  });

describe("verbatim guard covers non-Latin scripts", () => {
  // 审查发现：旧 tokenize 只认 ASCII + CJK，俄/阿/泰整句照抄不被拦截。
  const cases: Array<{ name: string; transcript: string; copied: string }> = [
    {
      name: "Cyrillic",
      transcript: "Мы согласовали запуск продукта на следующей неделе",
      copied: "Итог: мы согласовали запуск продукта на следующей неделе.",
    },
    {
      name: "Arabic",
      transcript: "ناقشنا خطة الإطلاق الأسبوع القادم مع الفريق",
      copied: "الخلاصة: ناقشنا خطة الإطلاق الأسبوع القادم مع الفريق.",
    },
    {
      name: "Thai",
      transcript: "เราจะเปิดตัวผลิตภัณฑ์ในสัปดาห์หน้า",
      copied: "สรุป: เราจะเปิดตัวผลิตภัณฑ์ในสัปดาห์หน้า",
    },
  ];
  for (const item of cases)
    it(`rejects verbatim ${item.name} reuse`, () => {
      const draft = mutatedIssueDraft((draft) => {
        draft.issues[0].description = item.copied;
      });
      expect(() =>
        validateIssueDraft(singleSegmentInput(item.transcript), analysisFixture(), draft),
      ).toThrow(/ISSUES_VERBATIM_REUSE/);
    });

  it("still allows paraphrased prose in the same scripts", () => {
    const draft = mutatedIssueDraft((draft) => {
      draft.issues[0].description = "Сроки запуска и ответственные будут уточнены отдельно.";
    });
    expect(
      validateIssueDraft(
        singleSegmentInput("Мы согласовали запуск продукта на следующей неделе"),
        analysisFixture(),
        draft,
      ).issues,
    ).toHaveLength(4);
  });
});

describe("--no-quotes requires an issue draft", () => {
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
});

describe("MCP quotes requires an issue draft", () => {
  it("rejects quotes when no issue draft is supplied", () => {
    const result = callTool("render_report", {
      input: inputFixture(),
      analysis: analysisFixture(),
      quotes: false,
    });
    expect(result.isError).toBe(true);
    expect(result.content[0]!.text.split(": ")[0]).toBe("INPUT_INVALID");
  });
});
