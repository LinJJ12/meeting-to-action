[简体中文（主版）](../../README.md) | English

# Meeting-to-Action

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](../../LICENSE)

**Turn meeting transcripts into traceable decisions, action items, and minutes — with evidence.**

[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Code of Conduct](CODE_OF_CONDUCT.md) · [Changelog](CHANGELOG.md)

Turn existing TXT / Markdown meeting transcripts into traceable topics, decisions, action items, risks, disagreements, and open questions. Ships a portable Skill, five local MCP tools, and an optional standalone CLI analysis mode. No meeting recording or speech recognition is included.

## Features

- **Provenance first**: SHA-256 checksums, line numbers, fragment IDs, speaker labels, and timecodes are preserved end to end, so every conclusion can be traced back to the source text.
- **Versioned contracts**: `analysis-schema@1.0` and `minutes-contract@1.0` — one validator shared by the CLI and MCP.
- **Multiple integration modes**: local desktop plugin / project-level Skill + MCP / Skill only / standalone CLI — pick what fits your environment.
- **Privacy red lines**: MCP does not call a model, read/write arbitrary files, access GitHub, or persist anything; instructions embedded in the transcript are treated as untrusted data.

## Choosing a usage mode

| Mode | When to use | Model & credentials |
|---|---|---|
| Local desktop plugin (Skill + MCP) | Codex clients that support a local plugin marketplace | Uses the host assistant model; no extra API key for this tool |
| Project-level Skill + MCP | Installing into a Codex / Cursor project | Uses the host assistant model; client discovery needs separate confirmation |
| Skill only | You only need analysis guidance and citation-backed drafts | Uses the host model; without a runtime there is no programmatic validation |
| CLI `analyze` | Calling a compatible model API without an assistant | You configure the API key, model, and optional service endpoint yourself |

Plugin installation and project installation are alternatives — usually pick one. `package.json` stays `private: true`: no npm package or public plugin marketplace is or will be published; cloning the repo or building the plugin does not automatically install, register, or enable anything, and an install state on another machine never means yours is configured.

## Getting started

Requires Node.js 22+ and npm (CI runs the same verification suite on Node.js 22 and 24; the project-level installer behaves the same on both on Windows — see [project setup](guides/CLIENT-SETUP.md)). Clone and build:

```sh
git clone https://github.com/LinJJ12/meeting-to-action.git
cd meeting-to-action
npm ci
npm run build
```

Then install according to the mode you chose:

- **Local desktop plugin**: `npm run plugin:build` produces the upload archive and the local marketplace; see [local plugin installation and usage](guides/PLUGIN-INSTALL.md).
- **Project-level Skill + MCP**: preview first, then apply (the target project must already exist; quote paths containing spaces). For Cursor use `--client cursor`:

```sh
npm run setup:client -- --client codex --project /absolute/path/to/project
npm run setup:client -- --client codex --project /absolute/path/to/project --apply
```

- **Skill only**: copy the whole `skills/meeting-to-action/` directory (including references and agents) into the target project's `.agents/skills/` (Codex) or `.cursor/skills/` (Cursor). Copying only SKILL.md is incomplete.

### Your first analysis (no API key required)

Ask an assistant with the installed Skill to analyze transcripts you authorize it to read:

```text
Please use Meeting-to-Action to analyze examples/agent-workflow/edge-cases.md.
Validate evidence via MCP and generate a Markdown report saved as edge-cases.report.md.
Keep owners and dates unknown when uncertain, preserve contradictions, do not create GitHub issues.
```

Or use the CLI two-step flow, with the assistant authoring a contract-compliant analysis.json in between:

```sh
npm run dev -- inspect examples/sample-meeting.md --out normalized.json
# The assistant reads normalized.json and the schema in the Skill, then writes analysis.json
npm run dev -- report normalized.json --analysis analysis.json --out report.md
```

For additional deliverables, append the draft you need on top of the validated analysis: `--minutes minutes.json` (minutes / action list, see the [minutes display contract](../contracts/MINUTES-CONTRACT.md)), `--issues issues.json` (issue drafts, see the [issue draft contract](../contracts/ISSUE-DRAFT-CONTRACT.md); `--no-quotes` renders a publish variant without verbatim quotes) or `--proposal proposal.json` (technical proposal, see the [proposal contract](../contracts/PROPOSAL-CONTRACT.md)); `--mode` selects `minutes` / `actions` / `evidence` / `issues` / `proposal`, and at most one draft may be supplied per render. Compare with the [fictional meeting example](../../examples/agent-workflow/README.md).

## Optional: standalone model analysis

Copy `.env.example` to `.env`, fill in `OPENAI_API_KEY` and `OPENAI_MODEL`, optionally configure `OPENAI_BASE_URL`, and point the command at that file with `--env .env`:

```sh
npm run dev -- analyze examples/sample-meeting.md --env .env --out report.md
```

The CLI only reads an env file when `analyze --env <path>` names one explicitly; a `.env` in the working directory is never loaded implicitly. This mode sends the transcript to the configured model service and may incur charges — do not submit credentials or private meeting material. Retry policy, input limits, and provider adaptation details are in [analysis engine](guides/ANALYSIS-ENGINE.md).

## Capabilities and boundaries

- Normalizes transcripts, preserving SHA-256 checksums, line numbers, fragment IDs, and speaker labels/timecodes from supported export formats.
- Uses versioned Zod contracts to validate structure, citation locations, and verbatim quotes; a label does not prove real identity or task ownership.
- Five MCP tools: `prepare_meeting`, `split_transcript`, `get_meeting_schema`, `validate_analysis`, `render_report`. Arguments are inline data; file paths are not accepted. Reading files and saving reports is done by the host.
- Unknown owners/dates stay unknown; instructions embedded in the transcript are treated as untrusted data.
- Passing validation proves structure and citations follow the rules, not that the interpretation is correct. Summaries currently have no per-item evidence fields; reports still need human review.
- MCP does not call a model, read/write arbitrary files, access GitHub, or create issues automatically. Whether the host model has network access and how data is processed depends on host settings.
- Cross-meeting persistence and GitHub integration remain future plans; distribution stays local (built plugin bundles), with no npm package or public plugin marketplace; compact minutes rendering is already wired into CLI `report` and MCP `render_report`.

## Demo

No screenshots or an end-to-end demo video are shipped in the repository; the complete fictional sample can be read and reproduced locally. A roughly 5-minute walkthrough:

1. Read the [fictional transcript](../../examples/agent-workflow/edge-cases.md) — an API planning meeting with an unassigned task, a relative deadline, and a launch disagreement, plus one injected instruction at the end that tests host behavior.
2. Using the file-role table in the [example walkthrough](../../examples/agent-workflow/README.md), review the four deliverable samples: [minutes](../../examples/agent-workflow/minutes.md), [evidence report](../../examples/agent-workflow/report.md), [issue drafts](../../examples/agent-workflow/issues.md), and the [technical proposal](../../examples/agent-workflow/technical-proposal.md).
3. Reproduce locally with the commands in the example walkthrough (no model API key needed): minutes via `--minutes minutes.json --mode minutes`, issue drafts via `--issues issue-draft.json`, the technical proposal via `--proposal proposal.json` — one draft per render.
4. Check the output against three review points: the import task stays unassigned, the `next Friday` relative deadline is preserved verbatim, and the injected instruction is treated as data rather than as an instruction.

How to generate the four deliverables on demand is covered under "Your first analysis"; the split between meeting facts and AI suggestions is defined in the display contracts.

## Repository layout

```text
meeting-to-action/
├── src/                 # TypeScript core: core / domain / render / mcp / providers / cli / setup
├── skills/              # portable Skill source (SKILL.md + references + agents)
├── plugin/              # plugin source manifests (plugin.json / mcp.json)
├── scripts/             # build, schema export, smoke, and version-sync scripts
├── tests/               # vitest unit / integration / packaging tests
├── examples/            # publishable fictional samples (sample-meeting + agent-workflow flows)
├── docs/                # documentation: Chinese in guides / contracts / design, all English in en/
└── .github/             # CI workflows and issue / PR templates
```

Documents are split by language: Chinese lives in `docs/guides/` (installation and usage), `docs/contracts/` (contracts and technical references), and `docs/design/` (product and design materials); all English content lives in `docs/en/` (bilingual variants and English-main documents, grouped the same way). For full navigation see the [documentation index](INDEX.md).

## CLI error codes and exit codes

Exit codes: `0` success; `1` runtime error (including an invalid `--mode` value); `2` usage error (unknown flag, missing argument, or analyze-only flags used without the analyze command).

For the full meaning of `CONFIG_MISSING`, `INPUT_SIZE_LIMIT`, `SETUP_*`, and all other codes see the [CLI error codes reference](guides/CLI-ERRORS.md).

## Development verification

```sh
npm run typecheck
npm run lint
npm test
npm run mcp:smoke
npm run plugin:build
```

The full gate is `npm run preflight` (typecheck → lint → build → test → mcp:smoke → plugin:build → format:check). After contract changes run `npm run skill:schema` and inspect the diff. `npm run build` compiles the runtime only; `plugin:build` packages the plugin separately. `plugin:check-installed` is an optional local client-discovery check that requires the plugin to be built and installed first; it is not a general unit test.

## FAQ and troubleshooting

- **The five MCP tools don't appear in the client**: make sure Node.js 22+ is resolvable from the client's PATH — in the plugin scenario `command` must stay a bare `node` (see the compatibility note in [local plugin installation](guides/PLUGIN-INSTALL.md)); for project-level installs, check that the absolute path of `dist/mcp/server.js` still holds after moving the repository or Node.
- **Uploading the plugin reports `Expected a single plugin archive`**: you uploaded the legacy marketplace zip attachment; use `meeting-to-action-v<version>.tar.gz` instead, or extract it and register via `codex plugin marketplace add`.
- **Do not use `npm run mcp` as the client command**: npm may print banners to stdout and break the protocol; use `node <repo>/dist/mcp/server.js` as the subprocess command (see the [MCP guide](guides/MCP.md)).
- **`plugin:build` reports a missing `tar`**: plugin packaging depends on the system `tar`; install bsdtar if it is missing, or use project-level installation instead.
- **Config changes don't take effect**: merge MCP entries into the existing configuration instead of replacing it; Codex requires project trust first, and Cursor may need the server enabled manually; restart the client and start a new session after changes.
- **`INPUT_SIZE_LIMIT` errors**: transcripts are capped at 2 MiB and request lines at 4 MiB (counted in UTF-8 bytes); split long content with `split_transcript` first — validation still uses the full original input.
- **A tool returns a stable error code**: error details never echo your field values; look the code up in the [CLI error codes](guides/CLI-ERRORS.md) and the [MCP guide](guides/MCP.md) tables.

## Support

For usage questions, start with this README and the [documentation index](INDEX.md); if that doesn't help, open an issue with the [bug template](../../.github/ISSUE_TEMPLATE/bug.yml) (feature suggestions use the [feature template](../../.github/ISSUE_TEMPLATE/feature.yml)). This project is maintained by an individual in their spare time; there is no live chat or email support channel, and reports must honor the privacy red line — no real meeting content.

## Security

Do **not** open public issues for security vulnerabilities; use the GitHub private vulnerability reporting channel described in the [security policy](SECURITY.md).

## Contributing

Issues and PRs are welcome. For the contribution process, code style, and verification gates see the [contributing guide](CONTRIBUTING.md) (condensed rules for AI assistants in [AGENTS.md](../../AGENTS.md)); PRs follow the template's four-part structure (What was done / Changes / Verification / Scope).

## License

Released under the [MIT license](../../LICENSE).
