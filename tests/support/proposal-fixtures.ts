import { ProposalDocumentSchema, type ProposalDocument } from "../../src/domain/proposal.js";
import { ProposalContractError, validateProposal } from "../../src/core/proposal.js";
import { analysisFixture, inputFixture } from "./minutes-fixtures.js";

// 与 minutes/issue fixtures 共用同一份合法 analysis（meeting-star）。
// a1 进行中、d1 已确认、r1/q1/cf1 本身即事实；a2 为 proposed 仅限建议类引用。
export const proposalFixture = (): ProposalDocument =>
  ProposalDocumentSchema.parse({
    contractVersion: "1.0",
    meetingId: "meeting-star",
    proposal: {
      title: "支付回调监控与灰度推进方案",
      sections: [
        {
          kind: "background",
          claims: [
            { id: "claim-1", text: "发布窗口已定为下周三。", basis: "meeting-fact", refs: ["d1"] },
            {
              id: "claim-2",
              text: "支付回调失败率当前不可见。",
              basis: "meeting-fact",
              refs: ["r1"],
            },
          ],
        },
        {
          kind: "goal",
          claims: [
            {
              id: "claim-3",
              text: "让支付回调失败率有看板可见并在异常时告警。",
              basis: "ai-suggestion",
            },
          ],
        },
        {
          kind: "non-goal",
          claims: [
            {
              id: "claim-4",
              text: "本期不改造支付主链路。",
              basis: "ai-suggestion",
              clarification: "是否纳入下期待确认",
            },
          ],
        },
        {
          kind: "approach",
          claims: [
            {
              id: "claim-5",
              text: "复用现有指标管道接入回调埋点，先补监控再谈放量。",
              basis: "meeting-fact",
              refs: ["a1"],
              alternativesRejected: "直接放开灰度比例——缺监控，风险不可见",
            },
            {
              id: "claim-6",
              text: "灰度比例待监控补齐后确认。",
              basis: "to-confirm",
              refs: ["q1", "a3"],
            },
          ],
        },
        {
          kind: "acceptance",
          claims: [
            { id: "claim-7", text: "回调失败率看板可查询并覆盖主链路。", basis: "ai-suggestion" },
          ],
        },
      ],
    },
  });

/** 复制一份合法方案后按用例改坏，保持其余字段不变。 */
export const mutatedProposal = (mutate: (draft: any) => void): ProposalDocument => {
  const draft: any = structuredClone(proposalFixture());
  mutate(draft);
  return draft as ProposalDocument;
};

export const validateDoc = (draft: unknown) =>
  validateProposal(inputFixture(), analysisFixture(), draft);
export { ProposalContractError };
