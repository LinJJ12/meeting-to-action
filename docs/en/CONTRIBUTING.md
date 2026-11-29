[简体中文（主版）](../../CONTRIBUTING.md) | English

# Contributing Guide

This document is the single authoritative source for collaboration: code style, directory responsibilities, testing and verification, and commit/PR processes all defer to it. For the condensed version aimed at AI assistants see [AGENTS.md](../../AGENTS.md); in case of conflict this document wins.

This project's collaboration conventions were finalized by the phase-1 collaboration spec (issue #32, now closed) and take effect for new code; changes to this document go through a PR, not verbal changes in comments.

## Requirements

- Node.js ≥ 20 (matching the `engines` field in `package.json`) and npm
- Plugin packaging and its regression tests need system `tar`; formatting and other tests are provided by in-repo dependencies

## Quick start

```sh
npm ci
npm run preflight
```

`preflight` is the only full gate in this repository, executed in order:

| Step | Command | Purpose |
|---|---|---|
| 1 | `npm run typecheck` | Strict TypeScript compilation (`strict` + `noUncheckedIndexedAccess` + `exactOptionalPropertyTypes`) |
| 2 | `npm run lint` | ESLint correctness check (no warnings; no style or complexity rules) |
| 3 | `npm run build` | Build `dist/` |
| 4 | `npm test` | Full vitest suite |
| 5 | `npm run mcp:smoke` | stdio MCP smoke test on compiled artifacts |
| 6 | `npm run plugin:build` | Build the single-plugin upload archive and the local plugin marketplace |
| 7 | `npm run format:check` | Prettier format check (`src tests scripts`) |

Run the full preflight before committing. CI runs the same seven steps on push and pull requests (Node 22/24 matrix) and is authoritative; PRs should also include local preflight results in the "Verification" section.

For individual scripts: `npm run format` auto-formats, `npm run skill:schema` regenerates the contract schemas inside the Skill, and `npm run plugin:check-installed` verifies the plugin installation on a local Codex.

## Collaboration workflow (six stages)

Process convention effective from 2026-11-29. A development task passes through six stages: **Brainstorm (requirements clarification) → Design (solution design) → Plan (task planning) → Execute (implementation) → Verify (validation and review) → Ship (delivery and continuity)**. Each stage carries three constraints: a **Skill** (how the agent acts), an **Artifact** (material that persists confirmed facts), and a **Gate** (a pass condition that stops work when unmet).

- The six stages are a **risk map, not a pipeline**: reinforce whichever stage tends to lose control first. Going back is a normal move — Execute finding the design unsupportable returns to Design, Verify finding a missed requirement returns to Plan; pressing forward despite conflicting evidence drags small problems into expensive rework.
- **Scale by task size**: single-file, low-risk fixes take the direct path (direct conversation + preflight + an ordinary PR); tasks that cross modules, touch contracts, privacy, or releases, or need multi-person relay and long-term maintenance, must go through the full stages.
- Stage practice in this repository follows the #39 decision-version milestones (issue splitting, acceptance criteria, one topic per PR).

### 1. Brainstorm · Requirements clarification

**Gate: key trade-offs are confirmed; do not move on to design or implementation before that.**

- **Facts vs decisions**: facts findable in the repo, issues, or contract documents (affected modules, existing conventions, contract state) are looked up by the AI, not pushed to humans; trade-offs with business consequences (scope, priority, compatibility cost, privacy stance, what NOT to do) must be decided by the maintainer. The AI may lay out options with a recommended answer, but must not decide for the team.
- Ask one question at a time and wait for the answer; walk the decision tree branch by branch. Dumping several questions at once lets the unanswered ones get silently defaulted.
- **Artifact**: conclusions go into the issue's "Scope / Non-goals / Acceptance" or the plan comment. "Ask when unsure; never turn guesses into implementation" thereby becomes a checkable behavior.

### 2. Design · Solution design

**Gate: boundaries and test entry points are confirmed.**

- Design material stays short, with five elements: goal and boundaries, where it enters the existing system, interface/contract impact, compatibility and degradation strategy, and **explicit non-goals**.
- **Test seams first**: decide where results will be observed before implementing (prefer existing seams — CLI/MCP entry points, validator negative probes, contract tests); do not invent observation points on the fly during execution.
- Respect existing contract documents (DATA-SCHEMA / MINUTES-CONTRACT / ISSUE-DRAFT-CONTRACT / PROPOSAL-CONTRACT) and existing decisions in `docs/design/`: when a new plan conflicts, either change the plan or explicitly revise and explain in the PR — never bypass.
- Keep terminology consistent with the contract documents and the domain vocabulary in [INDEX.md](INDEX.md); do not invent a parallel vocabulary.

### 3. Plan · Task planning

**Gate: every task can state its completion conditions; the breakdown is approved by the maintainer before work starts.**

- **Vertical slices**: each task cuts a narrow but complete path through contract, implementation, entry points, and tests, demoable and verifiable on its own — never horizontal slices by technical layer ("change the schema" and "change the renderer" each finish but do not fit together).
- Size each slice to **fit stably in a single fresh session**; declare blocking order explicitly when slices depend on each other.
- Every task carries acceptance criteria (given… when… then…, or a checkable list); a slice that cannot state "what it delivers end to end" is not yet split right.
- **Artifact**: milestones and task breakdowns in the roadmap / issues (worked example: the M2.x split in §10 of the #39 decision version).

### 4. Execute · Implementation

**Gate: the current slice has fresh, reproducible verification evidence; without evidence, do not advance to the next one.**

- Implementation input is the Plan's output: do not work from memory, do not widen scope on your own; out-of-scope findings go to a new issue.
- **Test first**: write the failing test (RED), then the minimal implementation to turn it green (GREEN). Where strict unit tests do not fit (protocols, complex UI), use contract checks or integration runs instead — but the observation point must be a seam chosen at the Design stage.
- **Short feedback loop**: run unit tests and typechecking frequently while working; run the full preflight once at the end (see "Quick start"); one change, one topic, small commits.
- When failures repeat and point at the plan itself, go back to Design and re-examine the boundaries instead of force-fixing at the execution layer.

### 5. Verify · Validation and review

**Gate: blockers cleared and fresh verification evidence in the PR "Verification" section; unresolved blockers block release.**

- **Dual-axis review** (practiced since PRs #55/#56, codified here): pin the comparison point (e.g., a definite `origin/main...HEAD` diff) and review two axes independently —
  - **Standards axis**: does the code conform to this repo's conventions (each section of this document, error-code discipline, privacy red lines, documentation sync duties)?
  - **Spec axis**: does the implementation faithfully cover every scope item and acceptance criterion of the originating issue/plan — no scope creep, no omissions?
  - Present the two reports **separately, without merging or reranking**, so "well-written code" cannot average away "the wrong requirement"; triage findings into Blocker / Should-fix / Nit; unresolved blockers block release.
- **Never self-certify completion**: every "verified" claim must include the commands run and output summaries; "it should pass" is not evidence. The AI sweeps the diff, traces call chains, runs tests, and inspects error branches; whether risk is acceptable, whether the requirement is interpreted correctly, and what blocks release are maintainer judgments.
- Mechanical checks defer to preflight + CI (see "Quick start" and "Testing and verification"); tests only answer the questions they encode, so the Spec axis walks requirement assertions (e.g., "published output must not contain analysis sentence text") and data flows manually.
- For privacy-relevant changes, add a **silent-leak probe**: specifically check whether transcript content or user data could surface where it must not — published renders, logs, error details.

### 6. Ship · Delivery and continuity

**Gate: the release and continuation path is closed; merging code is not completing delivery.**

- PR four-part structure and CHANGELOG / release records (see "Branches, commits, and PRs").
- **Record leftovers**: items unfinished due to scheduling or scope go back into an issue or the roadmap, not memory.
- **Reflux learnings**: when the same problem keeps appearing in review, write the conclusion back into this guide or the relevant contract document via a PR, not just into comments; one-off schedules and temporary fields do not enter long-term conventions.
- **Cross-session handoff**: when a long task is interrupted, record — current goal, what is done, sources (reference issues/PRs/document paths, **do not duplicate content**; copies create a second source of truth that expires first), verification status, remaining risks, next steps. Temporary handoffs live locally or in comments, not in long-term repository documents.

Methodology reference: [From AI writing code to AI workflows — six stages](https://czm15053.github.io/ai-workflow-six-stages/) (read 2026-11-29); Skill/Artifact/Gate and the scaling principle come from that article. The repository-specific mapping in this section (preflight, contract documents, four-part PRs, privacy red lines) follows this document.

## Code style

- 2-space indent, UTF-8, LF, trailing newline at end of file; soft line-width limit of 100 characters (set by `.editorconfig` and `.prettierrc.json`)
- **Formatting is enforced by Prettier**: `src`, `tests`, and `scripts` must pass `format:check`; do not hand-write "Prettier-looking" code to bypass it
- **ESLint covers correctness only**: `npm run lint` must be warning-free; the rule set is `@eslint/js` recommended plus typescript-eslint recommended plus two type-aware rules (`no-floating-promises`, `no-misused-promises`). No style or complexity rules, no autofix (style belongs to Prettier)
- Double quotes, semicolons at statement ends
- No large-scale reformatting: when editing an existing file, format only the lines you touch; if a whole-file reformat is truly needed, make it a **separate format commit** (history is protected via `.git-blame-ignore-revs`)
- Comments are primarily Chinese, explaining the "why" (trade-offs, reasons, boundaries) rather than restating code; code identifiers are English
- Public contract modules (schema, limits, error handling) must have comments explaining purpose and boundaries

### TypeScript

- The strict options in `tsconfig.json` must not be relaxed
- Named exports only; do not add `export default`
- ESM relative imports must include the `.js` suffix (required by NodeNext)
- Use `!` non-null assertions only when the invariant is locally provable; prefer explicit guards in production code; allowed in tests
- External errors follow `stable error code: one-line detail`; details must not echo user field values; **new error codes must be synced to `docs/guides/MCP.md` and its English variant under `docs/en/guides/`**

### Naming

| Object | Convention |
|---|---|
| File names | kebab-case |
| Types / classes | PascalCase |
| Constants | SCREAMING_SNAKE_CASE |
| Functions / variables | camelCase |

## Generated artifacts and dependency boundaries

- Do not hand-edit generated artifacts such as `dist/` or `skills/meeting-to-action/references/*.schema.json`
- After changing `MeetingAnalysisSchema` / `MinutesDocumentSchema`, run `npm run skill:schema` and commit the regenerated schemas in the **same PR**
- Plugin artifacts are produced only via `npm run plugin:build`; the manifests under `plugin/` are the source
- New runtime/dev dependencies must be justified and license-checked in the PR
- Do not introduce: databases, network listeners, persistent storage, or a self-built model pipeline. For a new model provider, open an issue first and reuse the abstraction in `src/providers/`

## Test data and privacy red lines

- **Samples containing real meeting content or personal information must never be committed** (this includes test fixtures, examples, and doc samples)
- Verification records in issues/PRs only include aggregate numbers (e.g., "10 of 12 fully preserved"), never transcript excerpts
- Third-party datasets must have their license and authorized use checked before entering the repository; data without commit authorization is used for local verification only
- Fixtures and examples must not contain credentials, keys, or real accounts

## Testing and verification

- Any behavior change comes with tests; a pure refactor must prove tests are unchanged (or only moved)
- Contract changes (`analysis-schema@1.0` / `minutes-contract@1.0`, `src/domain/schema.ts`, the error-code set) must:
  - Sync `docs/en/contracts/DATA-SCHEMA.md` / `docs/contracts/MINUTES-CONTRACT.md` / `docs/guides/MCP.md`
  - Re-run `npm run skill:schema` when `MeetingAnalysisSchema` / `MinutesDocumentSchema` are involved
  - Note the contract impact in the PR title
- Run the full `npm run preflight` before committing; include local results in the PR "Verification" section (tsc / eslint / vitest summary lines / build / smoke / format:check)
- CI runs the same seven steps on push and pull requests (Node 22/24) and is authoritative; include local results in the PR "Verification" section as well

## Documentation conventions

- Distinguish "currently implemented" from "future plans"; never present plans as existing features
- Behavior or contract changes must sync the corresponding documents (DATA-SCHEMA / MINUTES-CONTRACT / MCP / PLUGIN-INSTALL / CLIENT-SETUP, etc., chosen by scope of impact)
- Core user-facing documents exist as bilingual pairs: a Chinese main version (at the repo root or in `docs/`, no suffix) + a same-named English variant under `docs/en/`; **changes to a main version must be synced to the English variant**. Naming and authority conventions are in the "documentation language rules" section of [INDEX.md](INDEX.md)
- New documents must be registered in the [INDEX.md](INDEX.md) index
- Directory responsibilities are in the "file structure conventions" section of [INDEX.md](INDEX.md); architecture and delivery plans are in [AGENT-TOOLKIT.md](design/AGENT-TOOLKIT.md)

## Branches, commits, and PRs

- Branches: `<type>/<short-topic>`; common types: `feat` / `fix` / `docs` / `style` / `test` / `improve` / `integration` / `project`; one branch, one topic
- Commits: `<type>(<scope>): <topic>`, scope is the module name (`core` / `mcp` / `plugin` / `normalize` / `cli`, etc.); module-level changes must carry a scope; cross-module behavior fixes carry an issue reference (e.g., `fix(mcp): ... (#24)`)
- PRs use the four-part structure: **What was done / Changes / Verification / Scope**; the "Scope" section states explicitly what is NOT done
- At least one maintainer approval before merging; keep the merge-commit style

## Pre-commit checklist

- [ ] `npm run preflight` fully passes
- [ ] Behavior changes come with tests; contract changes synced docs and generated schemas
- [ ] No real meeting content, personal information, credentials, or unauthorized data was committed
- [ ] `dist/` and generated schemas were not hand-edited
- [ ] PR title, four-part body, and issue references are complete
- [ ] Key trade-offs were confirmed before work started (cross-module, contract, privacy, or release changes)
- [ ] Dual-axis review completed: Standards and Spec axes reviewed separately, findings triaged, blockers cleared
