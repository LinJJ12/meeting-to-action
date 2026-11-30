import { it, expect } from "vitest";
import { renderIssueDraftDocument } from "../src/render/issue-draft.js";
import { inputFixture, analysisFixture } from "./support/minutes-fixtures.js";
import { issueDraftFixture, mutatedIssueDraft } from "./support/issue-fixtures.js";

const input = inputFixture();
const analysis = analysisFixture();
const draft = issueDraftFixture();

it("renders the deterministic issue document with facts resolved from analysis", () => {
  const output = renderIssueDraftDocument(input, analysis, draft);
  expect(output).toContain("# Issue 草稿：星河手账周会");
  expect(output).toContain("会议 ID：meeting-star ｜ 会议日期：2026-11-24");
  expect(output).toContain("## [issue-1] 补充支付回调监控");
  // 每个 issue 段落自带会议来源（发布正文自包含）；日期缺失显式标注不编造。
  expect(output).toContain("来源会议：星河手账周会（2026-11-24）");
  const undatedInput = {
    ...input,
    meeting: { ...input.meeting, date: undefined },
  } as typeof input;
  expect(renderIssueDraftDocument(undatedInput, analysis, draft)).toContain(
    "来源会议：星河手账周会（日期未提供）",
  );
  expect(output.trimEnd().endsWith("事实与证据以各 issue 关联的 analysis 条目为准。")).toBe(true);
  expect(output).toContain("`a1`（行动项 · 进行中）：整理灰度名单 — 负责人：苏禾 ｜ 期限：周五");
  expect(output).toContain("`d1`（决定 · 已确认决定）：发布窗口定在下周三。");
  // 事实缺什么就显示什么缺失，不编造：a3 有负责人、无期限。
  expect(output).toContain("`a3`（行动项 · 受阻）：确认灰度比例 — 负责人：陈屿 ｜ 期限：未指定");
  // a2 无负责人、无期限：建议类 issue 引用它时两处都显示未指定。
  const unowned = mutatedIssueDraft((draft) => {
    draft.issues[3].basis = "ai-suggestion";
    draft.issues[3].refs = ["a2"];
  });
  expect(renderIssueDraftDocument(input, analysis, unowned)).toContain(
    "负责人：未指定 ｜ 期限：未指定",
  );
  expect(output).toContain("**建议标签**：monitoring");
  expect(output).toContain("**建议验收标准**（AI 建议，供评审参考）");
});

it("labels non-fact issues and leaves meeting-fact issues unmarked", () => {
  const output = renderIssueDraftDocument(input, analysis, draft);
  expect(output).toContain("> 分类：AI 建议（由会议内容推导，未经会议确认）");
  expect(output.split("> 分类：")).toHaveLength(2);
  const toConfirm = mutatedIssueDraft((draft) => {
    draft.issues[2].basis = "to-confirm";
  });
  expect(renderIssueDraftDocument(input, analysis, toConfirm)).toContain(
    "> 分类：待确认（本条是否成立待确认）",
  );
});

it("renders verbatim quotes by default and locator-only with quotes:false", () => {
  const withQuotes = renderIssueDraftDocument(input, analysis, draft);
  expect(withQuotes).toContain("“灰度名单我来整理，周五之前给到。”");
  expect(withQuotes).toContain("s1 / seg2 / 行 2–3 / 10:02");
  const withoutQuotes = renderIssueDraftDocument(input, analysis, draft, { quotes: false });
  expect(withoutQuotes).toContain("transcript.txt / s1 / seg2 / 行 2–3 / 10:02");
  expect(withoutQuotes).not.toContain("灰度名单我来整理");
  // 逐字引文一律缺席：连截断引文也不允许出现。
  expect(withoutQuotes).not.toContain("“");
});

it("keeps source IDs in publish locators when a filename is absent", () => {
  const { fileName, ...source } = input.sources[0]!;
  const withoutFileName = renderIssueDraftDocument(
    { ...input, sources: [source] },
    analysis,
    draft,
    {
      quotes: false,
    },
  );
  expect(withoutFileName).toContain("证据：s1 / seg2 / 行 2–3 / 10:02");
  expect(withoutFileName).not.toContain(fileName);
});

it("omits local directories from publish locators", () => {
  const output = renderIssueDraftDocument(
    { ...input, sources: [{ ...input.sources[0]!, fileName: "C:\\private-dir\\transcript.txt" }] },
    analysis,
    draft,
    { quotes: false },
  );
  expect(output).toContain("transcript.txt / s1 / seg2 / 行 2–3");
  expect(output).not.toContain("private-dir");
});

it("publish variant hides analysis statement text from linked entries and conflicts", () => {
  const without = renderIssueDraftDocument(input, analysis, draft, { quotes: false });
  // d1.statement 与逐字稿 seg4 原文逐字相同：发布版关联条目只剩 id/kind/状态，
  // 语句性文本一律不渲染（泄漏探针回归：quotes:false 全段文本扫描）。
  for (const segment of input.segments) expect(without).not.toContain(segment.text);
  expect(without).toContain("`d1`（决定 · 已确认决定）");
  expect(without).not.toContain("发布窗口定在下周三。");
  expect(without).toContain("`a1`（行动项 · 进行中）— 负责人：苏禾 ｜ 期限：周五");
  // 分歧描述同口径隐藏，只保留 id。
  expect(without).toContain("> - 未解决分歧 cf1");
  expect(without).not.toContain("对灰度比例存在分歧");
  // 对照：本地审阅版（默认）保留全部事实文本。
  const withQuotes = renderIssueDraftDocument(input, analysis, draft);
  expect(withQuotes).toContain("`d1`（决定 · 已确认决定）：发布窗口定在下周三。");
});

it("renders a soft-gate conflict warning only when conflicts exist", () => {
  const output = renderIssueDraftDocument(input, analysis, draft);
  expect(output).toContain("> **发布前请确认**：源会议存在以下未解决分歧。");
  expect(output).toContain("未解决分歧 cf1：对灰度比例存在分歧");
  const calmAnalysis = { ...analysis, conflicts: [] } as typeof analysis;
  expect(renderIssueDraftDocument(input, calmAnalysis, draft)).not.toContain("未解决分歧");
});

it("never renders the search hint into the document", () => {
  const output = renderIssueDraftDocument(input, analysis, draft);
  expect(draft.issues[0]!.searchHint).toBeDefined();
  expect(output).not.toContain("查重词");
});

it("escapes model-authored text", () => {
  const hostile = mutatedIssueDraft((draft) => {
    draft.issues[0].title = "*强调* 与 [链接](https://x) 注入";
    draft.issues[0].description = "第一行\n第二行 <script>";
  });
  const output = renderIssueDraftDocument(input, analysis, hostile);
  expect(output).toContain("\\*强调\\* 与 \\[链接\\](https://x) 注入");
  expect(output).toContain("第一行 第二行 &lt;script&gt;");
});

it("validates the contract before rendering", () => {
  const bad = mutatedIssueDraft((draft) => {
    draft.issues[0].refs = ["ghost"];
  });
  expect(() => renderIssueDraftDocument(input, analysis, bad)).toThrow(/ISSUES_REF_UNKNOWN/);
});
