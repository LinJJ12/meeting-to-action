[简体中文（主版）](../../design/RELEASE-CHECKLIST.md) | English

# Release checklist

A pre-release checklist for maintainers covering the manual `v0.1.x` release flow (established by the 2026-12-01 M3.4 decision). The release shape follows the standing policy: a manual tag plus a GitHub Release with the plugin `tar.gz` attached; no npm package, no public plugin marketplace, and no release automation workflow. Mechanical checks are owned by `npm run preflight` and CI — this checklist only covers the manual verifications those cannot. Run every item per release; record only summaries (in a PR verification section or a tracking issue comment), never verbatim content.

## 1. Gates and mechanical checks

- [ ] `npm run preflight` passes all seven steps (typecheck → lint → build → test → mcp:smoke → plugin:build → format:check); record the test summary line.
- [ ] CI's four-job matrix (Ubuntu / Windows × Node 22 / 24) passes on the merged `main`; CI is the source of truth.
- [ ] The working tree is clean (`git status` shows no uncommitted changes) with no stray files at the repository root.

## 2. Version sync

- [ ] Run `node scripts/version-sync.mjs <semver>` to sync `src/version.ts`, `package.json`, and the `plugin/` manifests in one step; never edit version files by hand.
- [ ] `tests/version-consistency.test.ts` passes (it pins the alignment between CHANGELOG versions and `APP_VERSION`).
- [ ] The version follows the in-line `v0.1.x` increment policy (2026-11-28 decision); a minor bump is a separate discussion.

## 3. CHANGELOG archival

- [ ] The `[Unreleased]` section becomes `[x.y.z] - YYYY-MM-DD`, updated in both language variants with complete groups (Keep a Changelog).
- [ ] The compare links at the bottom of the file gain a `[x.y.z]` entry, and `[Unreleased]` points at `v<previous>...HEAD`.

## 4. Content and privacy spot checks

- [ ] Privacy spot check: skim the diffs of recently merged PRs to confirm no real meeting content, personal information, credentials, or unauthorized third-party data (local acceptance material such as `.local-client-check/` never enters the repository).
- [ ] No new unregistered files at the repository root; new documents are registered in [INDEX.md](../INDEX.md).
- [ ] README and guides claims stay consistent with the release shape (the "no npm", "no screenshots or demo video", and "capabilities and boundaries" wordings have not been overturned by this release).
- [ ] If contracts were untouched this cycle, confirm `skills/meeting-to-action/references/*.schema.json` has no uncommitted drift; if they changed, the regeneration already shipped in the same PR.

## 5. Packaging and artifact verification

- [ ] `npm run plugin:build` succeeds and produces `dist/meeting-to-action-v<version>.tar.gz`.
- [ ] Compute and record the plugin archive's SHA-256 (for the release notes and local verification).
- [ ] Archive byte reproducibility is guarded by existing tests and needs no manual work.

## 6. Release and post-release

- [ ] The tag points at the merged `main` tip commit and matches the version number.
- [ ] The GitHub Release attaches the plugin archive and its SHA-256; the notes include installation guidance (follow the v0.1.3 shape: overview, archive download, verification summary).
- [ ] Verify on the Release page that assets download and the notes contain no broken links.
- [ ] Post-release sync: the ROADMAP phase-status row, acceptance checkboxes in the tracking issue (e.g. #39), and any leftover items on record.

## Reminders

- A release changes no external commitments: `package.json` stays `private: true`; no npm package or public plugin marketplace is published.
- When a release involves rendered output, the privacy wording follows the publish-variant rendering (e.g. issue drafts with `quotes: false`).
- This checklist is a process check, not a quality proof: tests only answer what tests wrote down; requirement coverage is verified against the acceptance criteria of the corresponding issue.
