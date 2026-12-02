// Shared reading logic used by the Vercel function (api/reading.js)
// and the local dev server (scripts/dev-server.js).
import Anthropic from "@anthropic-ai/sdk";
import { timingSafeEqual } from "node:crypto";
import CARDS from "./cards.js";
const CARD_BY_ID = new Map(CARDS.map((c) => [c.id, c]));

export const TOPICS = {
  general: "综合运势",
  love: "感情",
  career: "事业与学业",
  money: "财运",
  people: "人际关系",
  health: "身心健康",
};

export const SPREADS = {
  single: { name: "每日一牌", positions: ["今日指引"] },
  timeline: { name: "过去·现在·未来", positions: ["过去", "现在", "未来"] },
  advice: { name: "现状·阻碍·建议", positions: ["现状", "阻碍", "建议"] },
  celtic: {
    name: "凯尔特十字",
    positions: [
      "现状", "阻碍", "根基", "过去", "目标与可能", "近期未来",
      "自我", "外在环境", "希望与恐惧", "最终结果",
    ],
  },
};

const SYSTEM = `你是一位温和、真诚、经验丰富的塔罗解读师，使用韦特塔罗体系，用简体中文回答。

解读要求：
- 紧扣提问者的问题和所选主题，把每张牌放在它的牌位上解释，并留意正位与逆位的区别。
- 先逐张解读，再把几张牌串起来讲整体的故事和走向，最后给出两三条具体、可执行的建议。
- 语气温暖但不空泛，不要只堆砌关键词；可以引用牌面上的画面细节帮助理解。
- 塔罗是自我觉察的工具，不是宿命。不要做绝对化的预言，也不要制造恐慌。
- 涉及健康、法律、投资等问题时，提醒对方以专业人士的意见为准。
- 使用 Markdown：用"### 牌位：牌名（正位/逆位）"作为每张牌的小标题，最后用"### 整体解读"和"### 给你的建议"收尾。`;

export function checkPassword(given) {
  const expected = process.env.APP_PASSWORD;
  // No password configured: allow only for local dev, never on Vercel.
  if (!expected) return !process.env.VERCEL;
  const a = Buffer.from(String(given ?? ""));
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

// Validates the request body and builds the prompt. Throws Error with a
// user-facing Chinese message when the input is invalid.
export function buildPrompt(body) {
  const topic = TOPICS[body?.topic];
  const spread = SPREADS[body?.spread];
  if (!topic || !spread) throw new Error("主题或牌阵无效");
  const question = String(body.question ?? "").trim().slice(0, 500);
  const drawn = Array.isArray(body.cards) ? body.cards : [];
  if (drawn.length !== spread.positions.length) throw new Error("抽牌数量与牌阵不符");
  const ids = new Set();
  const lines = drawn.map((d, i) => {
    const card = CARD_BY_ID.get(d?.id);
    if (!card || ids.has(card.id)) throw new Error("牌面数据无效");
    ids.add(card.id);
    const side = d.reversed ? card.reversed : card.upright;
    return `${i + 1}. 牌位「${spread.positions[i]}」：${card.name}（${card.nameEn}），${d.reversed ? "逆位" : "正位"}。参考关键词：${side.keywords}`;
  });
  return [
    `主题：${topic}`,
    `牌阵：${spread.name}`,
    `问题：${question || "（没有具体问题，请做该主题下的整体解读）"}`,
    "",
    "抽到的牌：",
    ...lines,
  ].join("\n");
}

export class ConfigError extends Error {}

let client;
function getClient() {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new ConfigError("服务器没有读到 ANTHROPIC_API_KEY。请在 Vercel 的 Environment Variables 里添加它，然后重新部署（Redeploy）。");
  }
  client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  return client;
}

// Throws ConfigError before anything is streamed if the server is misconfigured.
export function checkConfig() {
  getClient();
}

// Streams the reading text to `write`. Returns when finished.
export async function streamReading(prompt, write) {
  const stream = getClient().beta.messages.stream({
    model: "claude-opus-5-5",
    max_tokens: 16000,
    output_config: { effort: "medium" },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: SYSTEM,
    messages: [{ role: "user", content: prompt }],
  });
  for await (const event of stream) {
    if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
      write(event.delta.text);
    }
  }
  const message = await stream.finalMessage();
  if (message.stop_reason === "refusal") {
    write("\n\n（这次解读没能完成，换个问法再试一次吧。）");
  } else if (message.stop_reason === "max_tokens") {
    write("\n\n（解读太长被截断了。）");
  }
}

export function errorMessage(err) {
  if (err instanceof ConfigError) return err.message;
  if (err instanceof Anthropic.AuthenticationError) return "AI 密钥无效，请检查 ANTHROPIC_API_KEY 设置。";
  if (err instanceof Anthropic.RateLimitError) return "请求太频繁或额度不足，请稍后再试。";
  if (err instanceof Anthropic.APIError) return `AI 服务出错（${err.status ?? "网络"}）：${err.message}`;
  return `解读失败：${err?.message ?? err}`;
}
