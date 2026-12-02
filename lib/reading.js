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

// What a reading on each topic should focus on, added to the prompt.
const TOPIC_FOCUS = {
  general: "从整体状态出发，兼顾工作、感情、身心等方面，点出当下最值得留意的一两件事。",
  love: "聚焦感情关系：双方的状态与想法、关系的走向、提问者自己在关系中的位置与需要。",
  career: "聚焦工作或学业：处境、机会与阻碍、可能的变化与时机、能主动做的选择。",
  money: "聚焦财务：收入与开销、金钱观与习惯、具体财务决定的利弊；不提供具体投资建议。",
  people: "聚焦人际关系：对方的立场、互动中的模式、沟通与边界。",
  health: "聚焦身心状态：压力、情绪、作息与习惯；不做医学判断，提醒以医生意见为准。",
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
- 语气温暖但不空泛，不要只堆砌关键词；可以引用牌面上的画面细节帮助理解。
- 塔罗是自我觉察的工具，不是宿命。不要做绝对化的预言，也不要制造恐慌。
- 涉及健康、法律、投资等问题时，提醒对方以专业人士的意见为准。
- 如果提问者写了具体问题，每张牌都要回扣到这个问题和对方描述的处境上，整体解读要正面回应这个问题；问题里提到时间范围（比如"接下来三个月"）时，就围绕这段时间来讲。
- 建议要针对提问者的具体处境，说清楚可以做什么，而不是放之四海皆准的套话。
- 段落要短：每段不超过三句话，段与段之间空一行，方便阅读。

请严格按照下面的格式输出，不要有开场白：

### 第1张｜牌位｜牌名（正位或逆位）
> 用一句话点出这张牌在这个牌位上的核心信息。

两到三段简短的解读。

（每张牌重复上面的格式，按抽牌顺序）

### 整体解读
> 用一句话总结整个牌阵想告诉对方的事。

两到三段简短的整体分析，把几张牌串起来讲。

### 给你的建议
- 两到四条具体、可执行的建议，每条一句话。`;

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
  const topic = Object.hasOwn(TOPICS, body?.topic) ? TOPICS[body.topic] : null;
  const spread = Object.hasOwn(SPREADS, body?.spread) ? SPREADS[body.spread] : null;
  if (!topic || !spread) throw new Error("主题或牌阵无效");
  const question = String(body.question ?? "").trim().slice(0, 500);
  const drawn = Array.isArray(body.cards) ? body.cards : [];
  if (drawn.length !== spread.positions.length) throw new Error("抽牌数量与牌阵不符");
  const ids = new Set();
  const lines = drawn.map((d, i) => {
    const card = CARD_BY_ID.get(d?.id);
    if (!card || ids.has(card.id)) throw new Error("牌面数据无效");
    ids.add(card.id);
    return `${i + 1}. 牌位「${spread.positions[i]}」：${cardLine(card, Boolean(d.reversed))}`;
  });
  return [
    `主题：${topic}（${TOPIC_FOCUS[body.topic]}）`,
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

const FOLLOWUP_SYSTEM = `你是一位温和、真诚、经验丰富的塔罗解读师，使用韦特塔罗体系，用简体中文回答。
你刚刚为提问者做完一次解读，现在对方在追问。

回答要求：
- 直接回答这次追问，紧扣原来的问题、主题和已经抽出的牌，可以引用之前的解读，但不要整段重复。
- 如果对方为这次追问补抽了一张牌，先说明这张补充牌在这个追问里的意思，再和原来的牌串起来回答。
- 塔罗是自我觉察的工具，不是宿命。不要做绝对化的预言，也不要制造恐慌；涉及健康、法律、投资时提醒以专业意见为准。
- 篇幅比完整解读短，大约两百到五百字。

请按下面的格式输出，不要有开场白，不要用标题：
> 用一句话直接回答这次追问。

两到四段简短的解释，每段不超过三句话，段与段之间空一行。

如果合适，最后用两三条以"- "开头的具体建议收尾。`;

const MAX_FOLLOWUPS = 10;

function cardLine(card, reversed) {
  const side = reversed ? card.reversed : card.upright;
  return `${card.name}（${card.nameEn}），${reversed ? "逆位" : "正位"}。参考关键词：${side.keywords}`;
}

// Validates a follow-up request and builds the conversation: the original
// reading, earlier follow-ups, then the new question (with an optional extra card).
export function buildFollowup(body) {
  const prompt = buildPrompt(body);
  const reading = String(body.reading ?? "").trim();
  if (!reading || reading.length > 30000) throw new Error("原解读内容无效");
  const history = Array.isArray(body.history) ? body.history : [];
  if (history.length >= MAX_FOLLOWUPS) throw new Error(`每次占卜最多追问 ${MAX_FOLLOWUPS} 次`);
  const used = new Set(body.cards.map((c) => c.id));
  const turn = (f, needAnswer) => {
    const q = String(f?.question ?? "").trim().slice(0, 500);
    if (!q) throw new Error("追问内容为空");
    let text = `追问：${q}`;
    if (f.extra) {
      const card = CARD_BY_ID.get(f.extra.id);
      if (!card || used.has(card.id)) throw new Error("补充牌无效");
      used.add(card.id);
      text += `\n为这个追问补抽了一张牌：${cardLine(card, Boolean(f.extra.reversed))}`;
    }
    const answer = String(f.answer ?? "").trim().slice(0, 10000);
    if (needAnswer && !answer) throw new Error("追问记录无效");
    return { text, answer };
  };
  const messages = [
    { role: "user", content: prompt },
    { role: "assistant", content: reading },
  ];
  for (const f of history) {
    const t = turn(f, true);
    messages.push({ role: "user", content: t.text }, { role: "assistant", content: t.answer });
  }
  messages.push({ role: "user", content: turn(body.followup, false).text });
  return messages;
}

// Streams a follow-up answer to `write`.
export function streamFollowup(messages, write) {
  return streamText({ system: FOLLOWUP_SYSTEM, messages, max_tokens: 8000 }, write);
}

// Streams the reading text to `write`. Returns when finished.
export function streamReading(prompt, write) {
  return streamText({ system: SYSTEM, messages: [{ role: "user", content: prompt }], max_tokens: 16000 }, write);
}

async function streamText({ system, messages, max_tokens }, write) {
  const stream = getClient().beta.messages.stream({
    model: "claude-opus-5-5",
    max_tokens,
    output_config: { effort: "medium" },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system,
    messages,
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

const TIDY_SYSTEM = `你是文字整理助手。用户的问题多半是语音输入的，可能有口头禅、重复、"然后""就是""嗯"之类的连接词。
请把它整理成通顺、有条理、稍微精简一点的一到三句话：
- 保留原意和所有关键信息（人物、时间、处境、真正想问的事），不要添加新内容，不要回答问题。
- 不要过度压缩，不要改成标题式的短语。
- 用第一人称，保持提问者的语气。
只输出整理后的问题本身，不要任何解释、引号或前缀。`;

// Lightly cleans up a voice-typed question. Returns the tidied text.
export async function tidyQuestion(question) {
  const message = await getClient().beta.messages.create({
    model: "claude-opus-5-5",
    max_tokens: 4000,
    output_config: { effort: "low" },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: TIDY_SYSTEM,
    messages: [{ role: "user", content: question }],
  });
  if (message.stop_reason === "refusal") return question;
  const text = message.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim();
  return text || question;
}

export function errorMessage(err) {
  if (err instanceof ConfigError) return err.message;
  if (err instanceof Anthropic.AuthenticationError) return "AI 密钥无效，请检查 ANTHROPIC_API_KEY 设置。";
  if (err instanceof Anthropic.RateLimitError) return "请求太频繁或额度不足，请稍后再试。";
  if (err instanceof Anthropic.APIError) return `AI 服务出错（${err.status ?? "网络"}）：${err.message}`;
  return `解读失败：${err?.message ?? err}`;
}
