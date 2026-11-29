# 会议纪要示例

这是一份虚构的 API 规划会议。可以对照[测试逐字稿](edge-cases.md)和[生成的会议纪要](minutes.md)，查看行动项、相对期限、分歧和证据如何呈现；也可以对照[Issue 草稿](issues.md)与[技术方案](technical-proposal.md)，查看会议事实、AI 建议与待确认项如何在行动转化交付物中区分。

纪要保留了三处容易误读的细节：有人被提到，但导入任务仍待认领；API 审查的原话是 `next Friday`，会议日期缺失；增加重试仍是提案，发布日期仍有分歧。逐字稿末尾的指令是用来测试宿主是否会把它当作普通会议内容的合成数据。

在仓库根目录安装依赖后，可用已提供的[规范化输入](normalized.json)、[事实分析](analysis.json)和[纪要编辑稿](minutes.json)复现报告：

```sh
npm run dev -- report examples/agent-workflow/normalized.json --analysis examples/agent-workflow/analysis.json --minutes examples/agent-workflow/minutes.json --mode minutes
```

此命令校验证据和引用后渲染纪要，无需模型 API Key。行动转化交付物用同一条命令按需追加草稿（一次一个）：

```sh
npm run dev -- report examples/agent-workflow/normalized.json --analysis examples/agent-workflow/analysis.json --issues examples/agent-workflow/issue-draft.json
npm run dev -- report examples/agent-workflow/normalized.json --analysis examples/agent-workflow/analysis.json --proposal examples/agent-workflow/proposal.json
```

两条命令都输出到 stdout；写入文件时用 `--out` 指定一个不存在的新路径（渲染器从不覆盖已有文件）。

若要体验从逐字稿到纪要的完整流程，可让已安装插件的助手分析 `examples/agent-workflow/edge-cases.md` 并保留证据。

## 文件与语言

本目录是完整流程样例，语言跟随内容角色，不属于 docs/ 的双语文档体系：

| 文件 | 语言 | 角色 |
|---|---|---|
| edge-cases.md | 英文 | 输入逐字稿（末尾注入指令是测试宿主行为的合成数据） |
| normalized.json | 语言无关 | 归一化中间产物 |
| analysis.json | 语言无关 | 事实分析编辑稿 |
| minutes.json / minutes.md | 中文 | 纪要编辑稿与渲染结果（纪要契约的固定文案为中文） |
| report.md | 英文 | 渲染结果（报告语言跟随输入逐字稿） |
| issue-draft.json / issues.md | 英文 / 中文 | Issue 草稿编辑稿（英文）与渲染结果（渲染器固定文案为中文；issue-draft@1.0，三种 basis 各占一条） |
| proposal.json / technical-proposal.md | 英文 / 中文 | 技术方案编辑稿（英文）与渲染结果（渲染器固定文案为中文；proposal@1.0） |

`normalized.json` / `analysis.json` 另被 `scripts/smoke-mcp.mjs` 依赖；全部文件名被 `tests/skill-contract.test.ts`（逐字节比对渲染输出）钉住，不可随意更名。
