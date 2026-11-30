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
 * 阈值论证（N = 6 个 token）：token 为 Unicode 字母/数字词或单个表意字符——
 * 「next Friday」（2 token）、「review the API」（3 token）等合法短语放行；
 * 「发布窗口定在下周三」（9 token，泄漏探针实例）与整句照抄命中。
 * 不足 6 个 token 的短逐字稿段不产生指纹，天然豁免。
 *
 * 覆盖范围（与 issue-draft / proposal 契约的规则 6 同步声明）：词 token 覆盖
 * 拉丁（含变音符号）、西里尔、希腊、希伯来、阿拉伯、天城文等以空格分词的
 * 文字；单字符 token 覆盖 CJK 统一表意字（含扩展 A/B）、假名、谚文，以及
 * 泰/老挝/高棉/缅甸文这类无空格分词系统的文字。补充平面符号与纯标点不产
 * token。此前版本只认 ASCII + CJK，导致俄/阿/泰等语言的整句照抄不被拦截。
 *
 * 已知边界（诚实披露，契约文档规则 6 同步声明）：
 * 1. 指纹按单 segment 文本构建——跨 segment 拼接的复用不可见（两段各不足
 *    6 token 时整句照抄不命中）；
 * 2. 不足 6 token 的短语与短段天然豁免（阈值语义，非缺陷）；
 * 3. 邻近词改写可部分逃逸（n-gram 的固有粒度）：宿主把长句每 6 个 token
 *    至少改写一处即可绕过——这正是期望的编辑行为，非缺陷。
 */

const NGRAM_SIZE = 6;

/**
 * 无空格分词的表意/音节文字：逐字符成为 token（与 CJK 同粒度）。
 * Script 属性对附加符号同样成立（如泰文声调符号），因此它们也逐字符计入，
 * 不会把词粘连成超长 token。
 */
const SINGLE_TOKEN_CHAR =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;

/** 词内字符：Unicode 字母、数字与组合标记（变音符号跟随其基字母）。 */
const WORD_CHAR = /[\p{L}\p{N}\p{M}]/u;

/** token = 词内字符连续段（小写化）或单个表意字符；其余按分隔处理。 */
function tokenize(text: string): string[] {
  // NFC 归一：é 的 NFC（U+00E9）与 NFD（e + U+0301）两种形态必须产生同一指纹。
  const normalized = text.normalize("NFC").toLowerCase();
  const tokens: string[] = [];
  let current = "";
  for (const char of normalized) {
    if (SINGLE_TOKEN_CHAR.test(char)) {
      if (current !== "") {
        tokens.push(current);
        current = "";
      }
      tokens.push(char);
    } else if (WORD_CHAR.test(char)) {
      current += char;
    } else if (current !== "") {
      tokens.push(current);
      current = "";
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
    const tokens = tokenize(entry.text);
    let reused = false;
    // 逐 gram 短路：命中即停，不为超大字段物化整个 gram 数组。
    for (let index = 0; !reused && index + NGRAM_SIZE <= tokens.length; index++) {
      reused = fingerprint.has(tokens.slice(index, index + NGRAM_SIZE).join("\u0000"));
    }
    if (reused) hits.push(entry.path);
  }
  return hits;
}
