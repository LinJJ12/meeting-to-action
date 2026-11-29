# Output contract: analysis-schema@1.0

The generated `analysis.schema.json` in this folder describes the full payload accepted by Core's report command. It is exported from `src/domain/schema.ts` by `npm run skill:schema`; update it with Core changes. Unknown nested properties are rejected.

Required envelope: schemaVersion (literal "1.0"), meetingId (copy normalized input), generatedAt (UTC ISO timestamp), summary (string array), topics, decisions, actionItems, risks, openQuestions, conflicts. All arrays must be present; unused arrays are empty.

Required item fields:

| Array | Fields |
|---|---|
| topics | title, summary, evidence |
| decisions | id, statement, status, confidence, evidence |
| actionItems | id, title, status, confidence, evidence; optional description, assignee, dueDate |
| risks | id, description, severity, evidence |
| openQuestions | id, question, evidence |
| conflicts | id, description, evidence |

Decision status: confirmed, proposed, rejected, superseded, unclear. Action status: proposed, accepted, in_progress, done, blocked, unknown. Confidence: high, medium, low. Severity: low, medium, high, critical, unknown. IDs must be unique within each item category.

Each item's evidence array must be nonempty. Prefer `{sourceId, segmentId, lineStart, lineEnd, quote}` copied from the normalized input. Bounds are positive integers inclusive, must be supplied together and fall within the cited segment. Segments are canonical, non-overlapping timeline turns, so cited bounds always fall within exactly one segment. A quote must occur within the cited lines. Segment and source must match. Unknown optional values are omitted, never null or invented.

**One validator, every entry point.** The standalone `analyze` provider path, the `report` CLI command and the MCP `validate_analysis` / `render_report` tools all call the same `validateEvidence` implementation. A reference accepted by one path is accepted by all of them, and a reference rejected by one is rejected by all. Do not assume a rule is enforced on only one path.

**Optional presentation layer: minutes-contract@1.0.** Beyond this analysis payload, a separate, optional contract in [minutes.schema.json](minutes.schema.json) describes a compact reading draft: headings, compressed claim text and ID references. It never owns facts; owners, dates and statuses are resolved from the analysis arrays above. `report --minutes` and MCP `render_report` with `minutes` call the same `validateMinutes` implementation and reject the draft with `MINUTES_SCHEMA_INVALID`, `MINUTES_CONTRACT_UNSUPPORTED`, `MINUTES_MEETING_MISMATCH`, `MINUTES_REF_UNKNOWN`, `MINUTES_KIND_MISMATCH` or `MINUTES_ACTION_COVERAGE`. A minutes render never bypasses analysis/evidence validation, and omitting `minutes` leaves the evidence report byte-for-byte unchanged.

Textual support does not prove an interpretation is true. Historical comparisons, recommendations and issue drafts are separate narrative artifacts, not additional fields in this contract.

When a compact minutes or action checklist is requested, additionally author a minutes-contract document (above) and render it with `report --minutes` / MCP `render_report`. Do not replace the analysis payload with minutes: the analysis JSON remains the record that validation and evidence checks apply to.

**Additional action deliverables: issue-draft@1.0 and proposal@1.0.** Separate, optional contracts in [issue-draft.schema.json](issue-draft.schema.json) and [proposal.schema.json](proposal.schema.json) turn a validated analysis into reviewable issue drafts and technical proposals. Like minutes they never own facts: all facts live in the analysis arrays above, drafts reference them through `refs` (issues always carry at least one; a `meeting-fact` proposal claim must too), and a `basis` field separates `meeting-fact` (confirmed decisions and established actions only; risks, open questions and conflicts as recorded facts) from `ai-suggestion` and `to-confirm`. Validate and render through the same single-implementation entry points (`validateIssueDraft` / `validateProposal` and `renderIssueDraftDocument` / `renderProposalDocument`, reached via `report --issues` / `--proposal` or MCP `render_report` with `issues` / `proposal`) and expect `ISSUES_*` / `PROPOSAL_*` rejections for unknown refs, duplicate ids, meeting mismatches, basis violations and verbatim reuse of transcript text. At most one deliverable draft may be supplied per render call. Issue bodies and proposal derivations are reviewable drafts, and external issue creation stays outside this contract with the host's authorized tools.

Export headers such as `Demo User(00:01:37):` can populate optional speaker/timestamp fields. Evidence metadata, when supplied, must match its cited normalized segment; a mismatched label or timestamp is rejected, not rendered with a warning. Reports show these as source labels and timestamps; a label does not verify the actual speaker or task owner.
