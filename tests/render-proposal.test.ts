import { it, expect } from "vitest";
import { renderProposalDocument } from "../src/render/proposal.js";
import { ACTION_STATUS_LABELS } from "../src/render/minutes.js";
import { inputFixture, analysisFixture } from "./support/minutes-fixtures.js";
import { proposalFixture, mutatedProposal } from "./support/proposal-fixtures.js";

const input = inputFixture();
const analysis = analysisFixture();
const document = proposalFixture();

it("renders sections in fixed kind order with basis prefixes", () => {
  const output = renderProposalDocument(input, analysis, document);
  expect(output).toContain("# 技术方案：支付回调监控与灰度推进方案");
  expect(output).toContain("会议 ID：meeting-star ｜ 会议日期：2026-11-24");
  const headings = output
    .split("\n")
    .filter((line) => line.startsWith("## "))
    .map((line) => line.slice(3));
  // 固定顺序：背景→目标→非目标→方案→验收标准；缺失的 kind（需求/方案对比/风险/待确认）跳过。
  expect(headings.slice(0, 5)).toEqual(["背景", "目标", "非目标", "方案", "验收标准"]);
  expect(output).toContain("- 发布窗口已定为下周三。");
  expect(output).toContain("- **AI 建议**：让支付回调失败率有看板可见并在异常时告警。");
  expect(output).toContain("- **待确认**：灰度比例待监控补齐后确认。");
  expect(output).toContain("  - 待澄清：是否纳入下期待确认");
  expect(output).toContain("  - 否决的替代方案：直接放开灰度比例——缺监控，风险不可见");
  // 同 kind 合并：背景节的两条 claim 在同一标题下。
  const backgroundBlock = output.split("## 背景")[1]!.split("## ")[0]!;
  expect(backgroundBlock).toContain("发布窗口已定为下周三。");
  expect(backgroundBlock).toContain("支付回调失败率当前不可见。");
});

it("renders a soft-gate conflict warning for unresolved conflicts", () => {
  const output = renderProposalDocument(input, analysis, document);
  expect(output).toContain("> **发布前请确认**：源会议存在以下未解决分歧。");
  expect(output).toContain("未解决分歧 cf1：对灰度比例存在分歧");
});

it("renders a trace appendix with resolved facts and lists uncited entries", () => {
  const output = renderProposalDocument(input, analysis, document);
  // 引用条目的状态标签与 minutes/issue 渲染共用同一常量表（§5.5 一致性）。
  expect(output).toContain("d1（决定 · 已确认决定）— 证据：");
  expect(output).toContain("a1（行动项 · " + ACTION_STATUS_LABELS.in_progress + "）— 证据：");
  expect(output).toContain("“发布窗口定在下周三。”");
  // proposal 是本地文档：始终携带完整引文（无 quotes 开关）。
  expect(output).toContain("“灰度名单我来整理，周五之前给到。”");
  // a2 未被任何 claim 引用 → 单列在未引用条目（a3 已被 claim-6 引用）。
  expect(output).toContain("### 未在正文引用的分析条目");
  expect(output).toContain("a2（行动项）：补充支付回调监控");
  // 议题证据与 minutes 附录同原则：全部议题保留出处，不静默丢弃。
  expect(output).toContain("### 议题证据");
  expect(output).toContain("登录改造：回归完成，准备灰度 — 证据：");
  // 无引用的建议 claim 显式声明，不伪造证据。
  expect(output).toContain(
    "**claim-3**（AI 建议）：让支付回调失败率有看板可见并在异常时告警。 — 无引用",
  );
  // 脚注精确区分：事实以附录条目为准，建议/待确认不构成事实断言。
  expect(output.trimEnd().endsWith("标注「AI 建议」「待确认」的内容不构成事实断言。")).toBe(true);
});

it("renders every evidence entry for topics and uncited analysis items", () => {
  // B1 回归（Spec Review K 项）：多证据条目不得静默截断——附录全量展开，
  // 与 minutes 附录行为一致。fixture 原本全单证据，截断路径对旧测试不可见。
  const multi = {
    ...JSON.parse(JSON.stringify(analysis)),
    topics: analysis.topics.map((topic) => ({
      ...topic,
      evidence: [...topic.evidence, topic.evidence[0]],
    })),
    actionItems: analysis.actionItems.map((item) =>
      item.id === "a3" ? { ...item, evidence: [...item.evidence, item.evidence[0]] } : item,
    ),
  };
  const output = renderProposalDocument(input, multi, document);
  // 议题证据：第二条证据以缩进行完整渲染。
  const topicBlock = output.split("### 议题证据")[1]!.split("### ")[0]!;
  expect(topicBlock).toContain("— 证据：s1 / seg1 / 行 1 / 10:00");
  expect(topicBlock).toContain("  - 证据：s1 / seg1 / 行 1 / 10:00");
  // a3 已被 fixture 的 claim-6 引用：两条证据在「条目证据」节全量展开。
  const citedBlock = output.split("### 条目证据")[1]!.split("### ")[0]!;
  expect(citedBlock).toContain("a3（行动项 · 受阻）— 证据：s1 / seg5 / 行 6 / 10:10");
  expect(citedBlock).toContain("    - 证据：s1 / seg5 / 行 6 / 10:10");
  // 未引用条目（a2/cf1）仍完整保留出处。
  const remainingBlock = output.split("### 未在正文引用的分析条目")[1]!;
  expect(remainingBlock).toContain("a2（行动项）：补充支付回调监控");
  expect(remainingBlock).toContain("cf1（分歧）：对灰度比例存在分歧");
});

it("escapes model-authored text", () => {
  const hostile = mutatedProposal((draft) => {
    draft.proposal.title = "*方案* [x](https://y)";
    draft.proposal.sections[1].claims[0].text = "第一行\n第二行 <b>";
  });
  const output = renderProposalDocument(input, analysis, hostile);
  expect(output).toContain("# 技术方案：\\*方案\\* \\[x\\](https://y)");
  expect(output).toContain("第一行 第二行 &lt;b&gt;");
});

it("validates the contract before rendering", () => {
  const bad = mutatedProposal((draft) => {
    draft.proposal.sections[0].claims[0].refs = ["ghost"];
  });
  expect(() => renderProposalDocument(input, analysis, bad)).toThrow(/PROPOSAL_REF_UNKNOWN/);
});
