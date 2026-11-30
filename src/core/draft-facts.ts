import type { MeetingAnalysis } from "../domain/schema.js";

/** analysis 中可供交付物草稿引用的五类事实。 */
export type FactKind = "decision" | "action" | "risk" | "openQuestion" | "conflict";

/** 一条事实条目的校验视图：类别 + 决定/行动项的状态。 */
export interface FactEntry {
  kind: FactKind;
  status?: string;
}

/** 已确立的行动项状态：proposed/unknown 不算会议确立的事实。 */
const ESTABLISHED_ACTION_STATUSES = new Set(["accepted", "in_progress", "done", "blocked"]);

/**
 * 建立 id → 事实条目索引。issue-draft@1.0 与 proposal@1.0 共用同一份映射
 * （tests/draft-contract-parity.test.ts 对拍两个校验器的判定），避免两份
 * 手写循环漂移。
 */
export function collectFacts(analysis: MeetingAnalysis): Map<string, FactEntry[]> {
  const facts = new Map<string, FactEntry[]>();
  const addFact = (id: string, kind: FactKind, status?: string) => {
    const entry = { kind, ...(status === undefined ? {} : { status }) };
    const entries = facts.get(id);
    if (entries) entries.push(entry);
    else facts.set(id, [entry]);
  };
  for (const item of analysis.decisions) addFact(item.id, "decision", item.status);
  for (const item of analysis.actionItems) addFact(item.id, "action", item.status);
  for (const item of analysis.risks) addFact(item.id, "risk");
  for (const item of analysis.openQuestions) addFact(item.id, "openQuestion");
  for (const item of analysis.conflicts) addFact(item.id, "conflict");
  return facts;
}

/**
 * `meeting-fact` 引用的条目是否已确立：decision 仅 confirmed；action 仅
 * accepted/in_progress/done/blocked；risk/openQuestion/conflict 本身即会议
 * 记录在案的事实，恒为已确立。
 */
export function isEstablishedFact(entry: FactEntry): boolean {
  if (entry.kind === "decision") return entry.status === "confirmed";
  if (entry.kind === "action")
    return entry.status !== undefined && ESTABLISHED_ACTION_STATUSES.has(entry.status);
  return true;
}
