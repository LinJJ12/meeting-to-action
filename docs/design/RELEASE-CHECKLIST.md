简体中文（主版） | [English](../en/design/RELEASE-CHECKLIST.md)

# 发布检查清单

面向维护者的 `v0.1.x` 手动发布流程检查清单（2026-12-01 M3.4 决议建立）。发布形态沿用既有口径：手动 tag + GitHub Release + 插件 `tar.gz` 附件；不发 npm 包、不进公共插件市场、不使用发布自动化工作流。机械检查以 `npm run preflight` 与 CI 为准，本清单只补「机械检查覆盖不到的人工核对项」。每次发布逐项执行，核对记录只贴汇总（PR 验证段或跟踪 issue 评论），不复制逐字内容。

## 1. 门禁与机械检查

- [ ] `npm run preflight` 七步全绿（typecheck → lint → build → test → mcp:smoke → plugin:build → format:check），记录测试汇总行。
- [ ] 合并后 `main` 的 CI 四矩阵（Ubuntu / Windows × Node 22 / 24）通过；以 CI 结果为准。
- [ ] 工作树干净（`git status` 无未提交改动），根目录无临时文件。

## 2. 版本联动

- [ ] 用 `node scripts/version-sync.mjs <semver>` 一次性同步 `src/version.ts`、`package.json`、`plugin/` 清单，不手改版本文件。
- [ ] `tests/version-consistency.test.ts` 全绿（CHANGELOG 版本号与 `APP_VERSION` 对齐由它把关）。
- [ ] 版本号遵守 `v0.1.x` 线内递增口径（2026-11-28 决议），是否升级次版本另议。

## 3. CHANGELOG 归档

- [ ] `[Unreleased]` 段归档为 `[x.y.z] - YYYY-MM-DD`，中英双语成对、分组完整（Keep a Changelog）。
- [ ] 文件底部版本对比链接新增 `[x.y.z]` 条目，`[Unreleased]` 指向 `v<上一版本>...HEAD`。

## 4. 内容与隐私抽查

- [ ] 隐私抽查：抽走近期合并 PR 的 diff，确认无真实会议内容、个人信息、凭据、未授权第三方数据（`.local-client-check/` 等本地验收材料不入库）。
- [ ] 根目录无新增未登记文件；若新增文档已登记进 [INDEX.md](../INDEX.md)。
- [ ] README 与 guides 的能力声明和发布形态一致（「不发 npm」「无截图与演示视频」「能力与边界」等口径未被本期改动推翻）。
- [ ] 本期未改契约时，确认 `skills/meeting-to-action/references/*.schema.json` 无未提交漂移；改过契约则已在同一 PR 重新生成。

## 5. 打包与产物核对

- [ ] `npm run plugin:build` 成功，产物含 `dist/meeting-to-action-v<版本>.tar.gz`。
- [ ] 计算并记录插件包 SHA-256（发布说明与本地核对用）。
- [ ] 归档字节可复现由既有测试把关，不需要人工干预。

## 6. 发布与发布后

- [ ] tag 打在合并后 `main` 的顶端提交上，tag 名与版本号一致。
- [ ] GitHub Release 附插件包资产与 SHA-256，发布说明含安装指引（参考 v0.1.3 格式：概览、安装包下载、验证汇总）。
- [ ] Release 页核对资产可下载、说明无断链。
- [ ] 发布后同步：ROADMAP 阶段状态行、跟踪 issue（如 #39）的验收勾选、遗留问题留档。

## 约束提醒

- 发布不改变对外承诺：`package.json` 保持 `private: true`，不发布 npm 包或公共插件市场。
- 发布版若涉及渲染输出，隐私口径以发布版渲染（如 Issue 草稿 `quotes: false`）为准。
- 本清单是流程检查，不是质量证明：测试只回答测试里写过的问题，需求覆盖以对应 issue 的验收标准核对。
