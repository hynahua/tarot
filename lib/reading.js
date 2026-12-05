// Shared reading logic used by the Vercel function (api/reading.js)
// and the local dev server (scripts/dev-server.js).
import Anthropic from "@anthropic-ai/sdk";
import { timingSafeEqual } from "node:crypto";
import CARDS from "./cards.js";
import { L } from "./lang.js";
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

export const TOPICS_EN = {
  general: "General outlook",
  love: "Love",
  career: "Career & study",
  money: "Money",
  people: "Relationships",
  health: "Wellbeing",
};

const TOPIC_FOCUS_EN = {
  general: "Start from their overall state, touching on work, love and wellbeing, and point out the one or two things most worth attention right now.",
  love: "Focus on the relationship: how both people feel and think, where it is heading, and the asker's own place and needs in it.",
  career: "Focus on work or study: the situation, opportunities and obstacles, likely changes and timing, and choices they can actively make.",
  money: "Focus on finances: income and spending, attitudes and habits around money, and the pros and cons of specific money decisions; give no specific investment advice.",
  people: "Focus on the relationship with other people: the other person's position, patterns in how they interact, communication and boundaries.",
  health: "Focus on body and mind: stress, emotions, sleep and habits; make no medical judgements, and remind them that a doctor's advice comes first.",
};

export const SPREADS_EN = {
  single: { name: "Daily card", positions: ["Today's guidance"] },
  timeline: { name: "Past · Present · Future", positions: ["Past", "Present", "Future"] },
  advice: { name: "Situation · Obstacle · Advice", positions: ["Situation", "Obstacle", "Advice"] },
  celtic: {
    name: "Celtic Cross",
    positions: [
      "Present", "Challenge", "Foundation", "Past", "Goal & potential", "Near future",
      "Self", "Environment", "Hopes & fears", "Outcome",
    ],
  },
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

const SYSTEM_EN = `You are a warm, sincere and experienced tarot reader using the Rider-Waite-Smith tradition. Answer in English.

How to read:
- Stay close to the asker's question and chosen topic. Explain each card in its position, and pay attention to whether it is upright or reversed.
- Be warm but not vague; don't just pile up keywords. You may point to details in the card's picture to help explain it.
- Tarot is a tool for self-reflection, not fate. Don't make absolute predictions or cause alarm.
- For questions about health, law or investments, remind them to rely on a professional's advice.
- If the asker wrote a specific question, tie every card back to that question and the situation they described, and make the overall reading answer the question directly. If the question names a time frame (such as "the next three months"), keep the reading to that period.
- Make the advice specific to the asker's situation and say clearly what they can do, rather than generic platitudes.
- Keep paragraphs short: no more than three sentences each, with a blank line between paragraphs.

Use exactly this format, with no preamble:

### Card 1 | Position | Card name (Upright or Reversed)
> One sentence that captures this card's core message in this position.

Two or three short paragraphs of reading.

(Repeat this format for each card, in the order drawn.)

### Overall reading
> One sentence summing up what the whole spread wants to tell them.

Two or three short paragraphs that tie the cards together.

### Advice for you
- Two to four specific, practical suggestions, one sentence each.`;

export function checkPassword(given) {
  // Trim both sides: a space or line break pasted into the Vercel setting (or
  // typed on a phone keyboard) shouldn't make the right password fail.
  const expected = process.env.APP_PASSWORD?.trim();
  // No password configured: allow only for local dev, never on Vercel.
  if (!expected) return !process.env.VERCEL;
  const a = Buffer.from(String(given ?? "").trim());
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

// Validates the request body and builds the prompt. Throws Error with a
// user-facing message (in `lang`) when the input is invalid.
export function buildPrompt(body, lang = "zh") {
  const en = lang === "en";
  const topic = Object.hasOwn(TOPICS, body?.topic) ? (en ? TOPICS_EN : TOPICS)[body.topic] : null;
  const spread = Object.hasOwn(SPREADS, body?.spread) ? (en ? SPREADS_EN : SPREADS)[body.spread] : null;
  if (!topic || !spread) throw new Error(L(lang, "主题或牌阵无效", "Invalid topic or spread"));
  const question = String(body.question ?? "").trim().slice(0, 500);
  const drawn = Array.isArray(body.cards) ? body.cards : [];
  if (drawn.length !== spread.positions.length) throw new Error(L(lang, "抽牌数量与牌阵不符", "The number of cards doesn't match the spread"));
  const ids = new Set();
  const lines = drawn.map((d, i) => {
    const card = CARD_BY_ID.get(d?.id);
    if (!card || ids.has(card.id)) throw new Error(L(lang, "牌面数据无效", "Invalid card data"));
    ids.add(card.id);
    return en
      ? `${i + 1}. Position "${spread.positions[i]}": ${cardLine(card, Boolean(d.reversed), lang)}`
      : `${i + 1}. 牌位「${spread.positions[i]}」：${cardLine(card, Boolean(d.reversed), lang)}`;
  });
  if (en) {
    return [
      `Topic: ${topic} (${TOPIC_FOCUS_EN[body.topic]})`,
      `Spread: ${spread.name}`,
      `Question: ${question || "(No specific question; give an overall reading for this topic.)"}`,
      "",
      "Cards drawn:",
      ...lines,
    ].join("\n");
  }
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

const FOLLOWUP_SYSTEM_EN = `You are a warm, sincere and experienced tarot reader using the Rider-Waite-Smith tradition. Answer in English.
You have just given the asker a reading, and now they have a follow-up question.

How to answer:
- Answer this follow-up directly, staying close to the original question, topic and the cards already drawn. You may refer to the earlier reading, but don't repeat it at length.
- If they drew an extra card for this follow-up, first explain what that card means for this question, then tie it together with the original cards.
- Tarot is a tool for self-reflection, not fate. Don't make absolute predictions or cause alarm; for health, law or investments, remind them to rely on professional advice.
- Keep it shorter than a full reading, roughly 150 to 350 words.

Use this format, with no preamble and no headings:
> One sentence that answers the follow-up directly.

Two to four short paragraphs of explanation, no more than three sentences each, with a blank line between paragraphs.

If it fits, finish with two or three specific suggestions, each starting with "- ".`;

const MAX_FOLLOWUPS = 10;

function cardLine(card, reversed, lang = "zh") {
  if (lang === "en") {
    const side = reversed ? card.en.reversed : card.en.upright;
    return `${card.nameEn}, ${reversed ? "reversed" : "upright"}. Reference keywords: ${side.keywords}`;
  }
  const side = reversed ? card.reversed : card.upright;
  return `${card.name}（${card.nameEn}），${reversed ? "逆位" : "正位"}。参考关键词：${side.keywords}`;
}

// Validates a follow-up request and builds the conversation: the original
// reading, earlier follow-ups, then the new question (with an optional extra card).
export function buildFollowup(body, lang = "zh") {
  const prompt = buildPrompt(body, lang);
  const reading = String(body.reading ?? "").trim();
  if (!reading || reading.length > 30000) throw new Error(L(lang, "原解读内容无效", "Invalid original reading"));
  const history = Array.isArray(body.history) ? body.history : [];
  if (history.length >= MAX_FOLLOWUPS) throw new Error(L(lang, `每次占卜最多追问 ${MAX_FOLLOWUPS} 次`, `Each reading allows at most ${MAX_FOLLOWUPS} follow-up questions`));
  const used = new Set(body.cards.map((c) => c.id));
  const turn = (f, needAnswer) => {
    const q = String(f?.question ?? "").trim().slice(0, 500);
    if (!q) throw new Error(L(lang, "追问内容为空", "The follow-up question is empty"));
    let text = L(lang, `追问：${q}`, `Follow-up question: ${q}`);
    if (f.extra) {
      const card = CARD_BY_ID.get(f.extra.id);
      if (!card || used.has(card.id)) throw new Error(L(lang, "补充牌无效", "Invalid extra card"));
      used.add(card.id);
      text += L(lang, "\n为这个追问补抽了一张牌：", "\nAn extra card was drawn for this question: ") + cardLine(card, Boolean(f.extra.reversed), lang);
    }
    const answer = String(f.answer ?? "").trim().slice(0, 10000);
    if (needAnswer && !answer) throw new Error(L(lang, "追问记录无效", "Invalid follow-up history"));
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
export function streamFollowup(messages, write, lang = "zh") {
  return streamText({ system: L(lang, FOLLOWUP_SYSTEM, FOLLOWUP_SYSTEM_EN), messages, max_tokens: 8000, lang }, write);
}

// Streams the reading text to `write`. Returns when finished.
export function streamReading(prompt, write, lang = "zh") {
  return streamText({ system: L(lang, SYSTEM, SYSTEM_EN), messages: [{ role: "user", content: prompt }], max_tokens: 16000, lang }, write);
}

async function streamText({ system, messages, max_tokens, lang }, write) {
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
    write(L(lang, "\n\n（这次解读没能完成，换个问法再试一次吧。）", "\n\n(This reading couldn't be finished. Try asking in a different way.)"));
  } else if (message.stop_reason === "max_tokens") {
    write(L(lang, "\n\n（解读太长被截断了。）", "\n\n(The reading was too long and got cut off.)"));
  }
}

const TIDY_SYSTEM = `你是文字整理助手。用户的问题多半是语音输入的，可能有口头禅、重复、"然后""就是""嗯"之类的连接词。
请把它整理成通顺、有条理、稍微精简一点的一到三句话：
- 保留原意和所有关键信息（人物、时间、处境、真正想问的事），不要添加新内容，不要回答问题。
- 不要过度压缩，不要改成标题式的短语。
- 用第一人称，保持提问者的语气。
只输出整理后的问题本身，不要任何解释、引号或前缀。`;

const TIDY_SYSTEM_EN = `You are a text tidying assistant. The user's question was probably dictated by voice and may contain filler words, repetition, and words like "um", "like" or "so yeah".
Rewrite it as one to three smooth, well-organised, slightly more concise sentences:
- Keep the original meaning and every key detail (people, time, situation, what they really want to know). Don't add anything new and don't answer the question.
- Don't over-compress it or turn it into a headline.
- Use the first person and keep the asker's tone.
Output only the tidied question itself, with no explanation, quotes or prefix.`;

// Lightly cleans up a voice-typed question. Returns the tidied text.
export async function tidyQuestion(question, lang = "zh") {
  const message = await getClient().beta.messages.create({
    model: "claude-opus-5-5",
    max_tokens: 4000,
    output_config: { effort: "low" },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: L(lang, TIDY_SYSTEM, TIDY_SYSTEM_EN),
    messages: [{ role: "user", content: question }],
  });
  if (message.stop_reason === "refusal") return question;
  const text = message.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim();
  return text || question;
}

export function errorMessage(err, lang = "zh") {
  if (err instanceof ConfigError) return err.message;
  if (err instanceof Anthropic.AuthenticationError) return L(lang, "AI 密钥无效，请检查 ANTHROPIC_API_KEY 设置。", "The AI key is invalid. Check the ANTHROPIC_API_KEY setting.");
  if (err instanceof Anthropic.RateLimitError) return L(lang, "请求太频繁或额度不足，请稍后再试。", "Too many requests or not enough credit. Please try again later.");
  if (err instanceof Anthropic.APIError) return L(lang, `AI 服务出错（${err.status ?? "网络"}）：${err.message}`, `The AI service returned an error (${err.status ?? "network"}): ${err.message}`);
  return L(lang, `解读失败：${err?.message ?? err}`, `The reading failed: ${err?.message ?? err}`);
}
