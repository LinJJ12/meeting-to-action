import { IssueDraftDocumentSchema, type IssueDraftDocument } from "../../src/domain/issue-draft.js";
import { IssueDraftContractError, validateIssueDraft } from "../../src/core/issue-draft.js";
import { analysisFixture, inputFixture } from "./minutes-fixtures.js";

// 与 minutes-fixtures 共用同一份合法 input/analysis（meeting-star），
// 保证「同一 analysis 喂 minutes/issues」的一致性测试可以直接对拍。
export const issueDraftFixture = (): IssueDraftDocument =>
  IssueDraftDocumentSchema.parse({
    contractVersion: "1.0",
    meetingId: "meeting-star",
    issues: [
      {
        id: "issue-1",
        title: "补充支付回调监控",
        basis: "meeting-fact",
        refs: ["a1", "r1"],
        description: "支付回调失败率当前不可见，需要补充监控。",
        background: "会议确认监控缺口尚未补齐，a1 进行中。",
        expectedOutcome: "回调失败率有看板可见，异常时能告警。",
        acceptanceCriteria: ["监控覆盖支付回调主链路", "失败率超阈值时告警"],
        labels: ["monitoring"],
        searchHint: "灰度 回调 查重词",
      },
      {
        id: "issue-2",
        title: "确认灰度比例",
        basis: "ai-suggestion",
        refs: ["q1"],
        description: "会议未定灰度比例，建议建 issue 跟进。",
        background: "灰度比例 5% 还是 10% 未决。",
        expectedOutcome: "明确小范围灰度的放量比例。",
      },
      {
        id: "issue-3",
        title: "执行周三发布窗口",
        basis: "meeting-fact",
        refs: ["d1"],
        description: "发布窗口已定为下周三，按窗口执行发布。",
        background: "发布窗口为已确认决定。",
        expectedOutcome: "发布按窗口完成且不阻塞灰度。",
      },
      {
        id: "issue-4",
        title: "推进受阻的灰度比例确认",
        basis: "meeting-fact",
        refs: ["a3"],
        description: "灰度比例确认被阻塞，需要推动解决。",
        background: "会议记录该项处于受阻状态。",
        expectedOutcome: "阻塞解除并确认灰度比例。",
      },
    ],
  });

/** 复制一份合法草稿后按用例改坏，保持其余字段不变。 */
export const mutatedIssueDraft = (mutate: (draft: any) => void): IssueDraftDocument => {
  const draft: any = structuredClone(issueDraftFixture());
  mutate(draft);
  return draft as IssueDraftDocument;
};

export const validateDraft = (draft: unknown) =>
  validateIssueDraft(inputFixture(), analysisFixture(), draft);
export { IssueDraftContractError };
