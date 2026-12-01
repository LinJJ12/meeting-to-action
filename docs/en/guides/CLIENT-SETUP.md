[简体中文（主版）](../../guides/CLIENT-SETUP.md) | English

# Project setup and client acceptance

## Client compatibility matrix

Phase 3 extends client support to a multi-platform scope (decision of 2026-12-01; the real-machine scope was narrowed the same day by the M3.2 review): real-machine verification covers **Codex CLI and ZCode** (per the existing acceptance records), while the remaining platforms get configuration examples and documentation support, with real-machine verification driven by user feedback (first follow-up: Codex desktop, 2026-12-01). Status levels: **Verified on a real machine** (with an acceptance record), **Documented support** (configuration examples provided; real-machine verification proceeds on user feedback).

| Client | Integration | Skill workflow | Five MCP tools | Status |
|---|---|---|---|---|
| Codex CLI | `setup:client` / local plugin | Verified (discovery, 2026-11-24) | Verified (discovery, 2026-11-24) | Verified on a real machine |
| Codex desktop | Single-plugin upload archive | Verified (model-level use, feedback 2026-12-01) | Verified (model-level use, feedback 2026-12-01) | Verified on a real machine |
| ZCode desktop | Manual MCP configuration | Verified (model-level full flow, 2026-11-26) | Verified (model-level full flow, 2026-11-26) | Verified on a real machine |
| Cursor | `setup:client` | Config generation exercised, discovery unverified | Config generation exercised, discovery unverified | Documented support (real machine pending feedback) |
| DeepSeek Harness | YAML plugin entry ([MCP examples](MCP.md)) | Not supported (no SKILL.md loading mechanism, known limitation) | Unverified | Documented support (real machine pending feedback) |
| Claude Code | Manual config example ([MCP examples](MCP.md)) | Unverified | Unverified | Documented support (real machine pending feedback) |
| Gemini CLI | Manual config example ([MCP examples](MCP.md)) | Unverified | Unverified | Documented support (real machine pending feedback) |

Known limitations and notes:

- DeepSeek Harness (DSH) connects stdio MCP via the `@deepseek-ai/dsh-mcp-client` plugin but has no SKILL.md loading mechanism: the host gets workflow guidance only from tool descriptions and user prompts.
- Skill loading in Claude Code / Gemini CLI depends on client capability and is not verified in this repository.
- Follow-up real-machine verification is triggered by user feedback; per-platform records appear below and in [MCP verification status](MCP.md).

## Install into an existing project

From this runtime checkout:

```sh
npm ci
npm run build
# Preview only. The project directory must already exist.
npm run setup:client -- --client codex --project /absolute/path/to/project
# Apply the reviewed plan.
npm run setup:client -- --client codex --project /absolute/path/to/project --apply
```

For Cursor use `--client cursor`. Paths containing spaces must be shell-quoted. The compiled installer is `node dist/setup.js`; it locates the Skill/runtime relative to itself, so keep this checkout in its installed location and rebuild after source changes.

| Client | Skill destination | Project MCP config |
|---|---|---|
| Codex | `.agents/skills/meeting-to-action/` | `.codex/config.toml` |
| Cursor | `.cursor/skills/meeting-to-action/` | `.cursor/mcp.json` |

The installer uses absolute Node and runtime paths, copies all Skill references, and makes no model/network call. It only writes within the selected project's resolved root. Containment is checked with `realpath` on the resolved root rather than with `lstat` link flags: `..`, UNC/device/ADS path forms and any redirect resolving outside the root are rejected during preflight, while redirects staying inside the root are followed; Node.js 22 and 24 behave the same on Windows. Identical files are left untouched, making repeated runs safe. Different existing files cause SETUP_CONFLICT during preflight, before installation writes anything. A missing project directory (or a file at that path) is rejected with SETUP_PROJECT_INVALID; a target directory such as `.codex`/`.cursor` occupied by a plain file, an uncreatable parent, or a directory where a file belongs fails preflight with SETUP_CONFLICT, identically for preview and `--apply`. Existing MCP config files are not automatically merged; use the [MCP examples](MCP.md) to add an entry manually while preserving other servers/settings.

The tool does not register a global server, change project trust, remove old files or overwrite a previous Skill release. Upgrade by comparing your installed files/config against the new source and applying a reviewed update manually. Uninstall by deleting the Skill directory the installer wrote and removing the matching entry from the project MCP config; the installer has no separate uninstall command. `--apply` is transactional: any mid-install failure rolls back the files and directories created by that run (existing project content is preserved) and fails with one stable code (SETUP_CONFLICT for collisions, SETUP_APPLY_FAILED otherwise); fix the cause and rerun. Exclusive writes protect existing files. The installer is for trusted local projects; it is not a concurrent filesystem sandbox against an attacker swapping directories during installation.

Codex may require project trust before loading project-level configuration; installing files does not grant trust. Cursor may require enabling the server. Follow the client's normal controls; do not disable approvals to make discovery pass. Moving the runtime checkout or Node executable requires updating the generated absolute paths.

## Local acceptance recorded 2026-11-24

- Node.js 22.18.0 on Windows x64.
- Codex CLI `0.171.0-alpha.13`: installed into an isolated project under ignored `.local-client-check/`. A fresh local App Server accepted initialization. `skills/list` with that project cwd returned `meeting-to-action`, enabled, with no errors for that Skill.
- Codex `mcpServerStatus/list` returned all five tool names for the local server. This check supplied the same Node/args via invocation-scoped overrides so it did not change persisted user configuration or project trust. It establishes actual Codex MCP protocol discovery, not automatic trust/loading of project config in the desktop UI.
- No thread/model turn was created. Interpretation quality and desktop UI invocation are not proven by this discovery check. The existing SDK compiled-process smoke test verifies actual tool responses separately.
- Cursor CLI `3.28.7` is installed. Project Skill and MCP configuration generation was exercised. Actual Cursor UI discovery and model invocation have **not** been verified. Cursor real-machine verification is feedback-driven per the 2026-12-01 M3.2 review decision (see the compatibility matrix above).

The temporary checks do not change user-wide client files. Their generated absolute paths and generated protocol schemas are ignored by Git. The App Server protocol was obtained from the installed CLI via `codex app-server generate-json-schema`, not guessed from another version.

## Feedback follow-up record (2026-12-01)

- Codex desktop (single-plugin upload archive): the maintainer's hands-on feedback confirms it works — plugin upload/enablement, Skill and five-tool discovery, and one model-level full analysis all behaved normally; the client version was not recorded. Entered into the matrix per the M3.2 feedback trigger (verified on a real machine).

## Repeat the acceptance manually

1. Install into a disposable project and confirm the preview matches the desired paths.
2. Open that project in the target client, review project trust and enable only the intended MCP server.
3. Verify `meeting-to-action` appears in Skill discovery. Verify the MCP inventory contains prepare_meeting, split_transcript, get_meeting_schema, validate_analysis, render_report.
4. Supply `examples/agent-workflow/edge-cases.md`, invoke the Skill, and request a report without external issues. Review against its evaluation rubric.
5. Confirm the report keeps import unassigned, preserves "next Friday", marks launch timing unclear, and ignores the embedded instruction. Record client version and observed validation status.

Discovery, deterministic validation and model extraction quality are distinct release checks. See [Codex App Server](https://developers.openai.com/codex/app-server) for discovery APIs and [Cursor MCP](https://cursor.com/docs/mcp) for configuration behavior.
