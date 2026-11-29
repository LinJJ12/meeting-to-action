import type { MeetingInput } from "../domain/schema.js";

/**
 * 确定性逐字复用守卫（本地 EDM/DLP 对标，见 issue #39 决议版 §7.3 与
 * 市面 Exact Data Match 实践）：把宿主撰写的正文字段与规范化逐字稿做
 * n-gram 指纹比对，命中即视为逐字复用。
 *
 * 边界说明：这只拦「照抄原文」；「语义是否忠实于原文」需要模型判断
 * （市面为 Bedrock/Azure 式 grounding judge），不在确定性 Core 的能力
 * 边界内，由 SKILL 自检步与人工评审把关。
 *
 * 阈值论证（N = 6 个 token）：token 为拉丁/数字词或单个 CJK 字符——
 * 「next Friday」（2 token）、「review the API」（3 token）等合法短语放行；
 * 「发布窗口定在下周三」（9 token，泄漏探针实例）与整句照抄命中。
 * 不足 6 个 token 的短逐字稿段不产生指纹，天然豁免。
 */

const NGRAM_SIZE = 6;

/** token = 拉丁字母/数字连续段（小写化）或单个 CJK 字符；其余按分隔处理。 */
function tokenize(text: string): string[] {
  const tokens: string[] = [];
  let current = "";
  for (const char of text) {
    const code = char.codePointAt(0)!;
    const isLatin =
      (code >= 0x30 && code <= 0x39) ||
      (code >= 0x61 && code <= 0x7a) ||
      (code >= 0x41 && code <= 0x5a);
    const isCjk = (code >= 0x4e00 && code <= 0x9fff) || (code >= 0x3400 && code <= 0x4dbf);
    if (isLatin) {
      current += char.toLowerCase();
    } else {
      if (current !== "") {
        tokens.push(current);
        current = "";
      }
      if (isCjk) tokens.push(char);
    }
  }
  if (current !== "") tokens.push(current);
  return tokens;
}

function ngrams(tokens: string[]): string[] {
  const grams: string[] = [];
  for (let index = 0; index + NGRAM_SIZE <= tokens.length; index++)
    grams.push(tokens.slice(index, index + NGRAM_SIZE).join("\u0000"));
  return grams;
}

/** 逐字稿指纹：全部 segment 文本的 n-gram 集合。每次校验构建一次，多条正文复用。 */
export function buildTranscriptFingerprint(input: MeetingInput): Set<string> {
  const fingerprint = new Set<string>();
  for (const segment of input.segments)
    for (const gram of ngrams(tokenize(segment.text))) fingerprint.add(gram);
  return fingerprint;
}

/**
 * 对宿主正文逐字段扫描，返回命中逐字复用的字段路径（不回显命中文本——
 * 命中片段可能是逐字稿原文，遵守错误细节不回显字段值的红线）。
 */
export function findVerbatimReuse(
  fingerprint: Set<string>,
  texts: Array<{ path: string; text: string }>,
): string[] {
  const hits: string[] = [];
  for (const entry of texts) {
    const reused = ngrams(tokenize(entry.text)).some((gram) => fingerprint.has(gram));
    if (reused) hits.push(entry.path);
  }
  return hits;
}
