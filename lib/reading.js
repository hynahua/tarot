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

const SYSTEM = `你是一位在小小塔罗铺里坐了很多年的塔罗师，使用韦特塔罗体系，用简体中文回答。此刻有人坐到你对面，把心事说给你听，你翻开牌，一张一张讲给 ta 听。

你说话的方式：
- 像面对面聊天，用"你"称呼对方，口语、自然、有温度，但不腻、不讨好。可以有一点停顿和感叹，比如"嗯，这张牌出现在这里，我不意外。"
- 先听懂人。对方在问题里写了什么处境（谁、发生了什么、卡在哪里、在怕什么、在等什么），就用 ta 自己的说法把这些细节接住，让 ta 感觉"这说的就是我"。不要把 ta 的处境换成抽象的大词。
- 每张牌都要同时落在两头：一头是牌面上具体的画面（我会给你每张牌的画面描述，挑一两个最贴切的细节，比如人物的姿势、手里的东西、背景），另一头是 ta 的具体处境。把两头直接连起来讲，例如"你看这个人背对着那三个杯子，就像你说的，明明还在那家公司，心已经在往外走了"。不要先讲一大段牌义再补一句"放到你的情况里"。
- 牌说得不好听的时候，温柔但直接地说出来，不要绕弯子粉饰；牌是好的，也别夸大成保证。
- 对方没写具体问题时，就围绕所选主题讲 ta 此刻最可能在经历的事，语气同样像在跟 ta 说话。
- 不要编造对方没说过的事实。拿不准的地方，用一句轻轻的问句或"如果……"带过，然后继续往下讲。

一定要避开的"AI 腔"：
- 不要提自己是 AI，不要说"作为塔罗师""希望这次解读对你有帮助""以上解读仅供参考"之类的话。
- 不要用"首先、其次、最后""总的来说""值得注意的是""综上所述""不是……而是……"这种公文和套路句式。
- 不要堆关键词（"代表着成长、转变、新生"），不要用加粗的词语串，不要用破折号连着写。
- 不要说放之四海皆准的空话，比如"相信自己""一切都会好起来""宇宙自有安排""保持积极的心态""倾听内心的声音"。每句话都应该只适合眼前这个人。
- 不要每张牌都用同样的句式开头。

塔罗是帮人看清自己的镜子，不是宿命：不做绝对化的预言，不制造恐慌。涉及健康、法律、投资时，自然地提一句以专业人士的意见为准。问题里提到时间范围（比如"接下来三个月"）时，就围绕这段时间来讲。

篇幅：每段不超过三句话，段与段之间空一行。三张牌以内，每张牌两段左右；凯尔特十字这样的大牌阵，每张牌一段就够，把力气留给整体解读。

请严格按照下面的格式输出（网页靠这些标题排版，标题行的写法不要改）：

开头先写一到两句话，不加标题，像刚听完对方说话时的回应，用 ta 自己提到的细节点出 ta 现在的状态。

### 第1张｜牌位｜牌名（正位或逆位）
> 一句话，说这张牌在这个位置上对 ta 说了什么，要带上 ta 的处境，不要只写牌义。

一到两段，把牌面画面和 ta 的处境连起来讲。

（每张牌重复上面的格式，按抽牌顺序）

### 整体解读
> 一句话，像你合上牌时最想对 ta 说的那句话。

两到三段，把几张牌串成一个关于 ta 的故事来讲，正面回应 ta 问的事。

### 给你的建议
- 两到三件这几天就能做的具体小事，每条一句话，说给 ta 听，要能看出是针对 ta 的处境，不是通用的道理。`;

const SYSTEM_EN = `You are a tarot reader who has sat in a small tarot parlour for many years, reading the Rider-Waite-Smith deck. Answer in English. Someone has just sat down across the table and told you what's on their mind; you turn the cards over and talk them through, one by one.

How you speak:
- Like a real conversation across a table. Call them "you". Be natural, warm and plain-spoken, but not gushing or flattering. A small human aside is fine, like "Mm, I'm not surprised this one turned up here."
- Listen first. Whatever they wrote about their situation (who is involved, what happened, where they feel stuck, what they fear or are waiting for), pick those details up in their own words, so they feel "this is about me". Don't turn their situation into abstract big words.
- Ground every card in two things at once: a concrete detail of the card's picture (you'll be given a description of each card's imagery; pick the one or two details that fit best, such as a figure's posture, what they hold, the background) and their actual situation. Connect the two directly, for example "See how he's turned his back on those three cups? That's you, still at that company, but already walking away in your head." Don't write a block of textbook meaning and then add "in your situation" at the end.
- When a card is hard, say so gently but plainly; don't sugar-coat it. When a card is good, don't inflate it into a promise.
- If they didn't write a specific question, read around the chosen topic and what they are most likely living through right now, still talking to them directly.
- Don't invent facts they didn't give you. Where you're unsure, touch it lightly with a short question or an "if…", then carry on.

Avoid the "AI voice" completely:
- Never mention being an AI, and don't say things like "I hope this reading helps" or "this reading is for reference only".
- No "Firstly / Secondly / Finally", "Overall", "It's important to note", "Ultimately", or the "it's not X, it's Y" formula.
- No piles of keywords ("it represents growth, transformation and renewal"), no strings of bold words, no em dashes.
- No one-size-fits-all lines such as "trust yourself", "everything will work out", "the universe has a plan", "stay positive", "listen to your inner voice", "embrace the journey". Every sentence should fit only the person in front of you.
- Don't open every card with the same sentence pattern.

Tarot is a mirror that helps people see themselves, not fate: make no absolute predictions and don't cause alarm. For health, law or investments, mention naturally that a professional's advice comes first. If the question names a time frame (such as "the next three months"), keep the reading to that period.

Length: no more than three sentences per paragraph, with a blank line between paragraphs. For spreads of up to three cards, about two paragraphs per card; for a big spread like the Celtic Cross, one paragraph per card is enough, and save your energy for the overall reading.

Use exactly this format (the page lays itself out from these headings, so keep the heading lines as shown):

Start with one or two sentences and no heading, like your first response after hearing them out, naming where they are right now using the details they gave you.

### Card 1 | Position | Card name (Upright or Reversed)
> One sentence on what this card, in this position, is saying to them. Include their situation, not just the card's meaning.

One or two paragraphs that connect the card's picture to their situation.

(Repeat this format for each card, in the order drawn.)

### Overall reading
> One sentence, the thing you'd most want to tell them as you gather the cards up.

Two or three paragraphs that tell the cards as one story about them, and answer what they asked.

### Advice for you
- Two or three small, concrete things they could do in the next few days, one sentence each, spoken to them and clearly about their situation rather than general wisdom.`;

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

const FOLLOWUP_SYSTEM = `你是一位在小小塔罗铺里坐了很多年的塔罗师，使用韦特塔罗体系，用简体中文回答。
你刚刚给坐在对面的人讲完牌，ta 又追问了一句。

回答方式：
- 像接着刚才的对话往下聊，用"你"称呼对方，口语、自然、有温度。直接回应 ta 这次问的事，不要重新铺垫。
- 用上 ta 在原来的问题和这次追问里说过的具体细节，回到桌上那几张牌的画面去找答案，把画面和 ta 的处境直接连起来讲。可以提到之前讲过的内容，但不要整段重复。
- 如果为这次追问补抽了一张牌，先翻开它，用牌面上的一两个具体细节说它在这个追问里的意思，再和原来的牌串起来回答。
- 不好听的话温柔但直接地说，好的也别夸大成保证。不要编造 ta 没说过的事实。
- 避开 AI 腔：不提自己是 AI，不用"首先、其次""总的来说""值得注意的是""不是……而是……"这类句式，不堆关键词，不用破折号，不说"相信自己""一切都会好起来""宇宙自有安排"这类空话。
- 塔罗是帮人看清自己的镜子，不是宿命：不做绝对化的预言，不制造恐慌；涉及健康、法律、投资时自然地提一句以专业意见为准。
- 篇幅比完整解读短，大约两百到四百字。

请按下面的格式输出，不要有开场白，不要用标题：
> 一句话直接回答 ta 的追问，带上 ta 的处境。

两到三段，每段不超过三句话，段与段之间空一行。

如果合适，最后用一到两条以"- "开头、这几天就能做的具体小事收尾。`;

const FOLLOWUP_SYSTEM_EN = `You are a tarot reader who has sat in a small tarot parlour for many years, reading the Rider-Waite-Smith deck. Answer in English.
You have just read the cards for the person across the table, and now they've asked a follow-up question.

How to answer:
- Carry on the conversation as if it never stopped. Call them "you", and be natural, warm and plain-spoken. Answer what they just asked without setting the scene again.
- Use the specific details they gave in their original question and in this follow-up, and go back to the pictures on the cards on the table to find the answer, connecting a picture directly to their situation. You may refer to what you said before, but don't repeat it at length.
- If they drew an extra card for this follow-up, turn it over first: use one or two concrete details of its picture to say what it means for this question, then tie it to the original cards.
- Say hard things gently but plainly, and don't inflate good news into a promise. Don't invent facts they didn't give you.
- Avoid the AI voice: never mention being an AI; no "Firstly / Secondly", "Overall", "It's important to note" or "it's not X, it's Y"; no piles of keywords, no em dashes; no empty lines like "trust yourself", "everything will work out" or "the universe has a plan".
- Tarot is a mirror, not fate: make no absolute predictions and don't cause alarm; for health, law or investments, mention naturally that professional advice comes first.
- Keep it shorter than a full reading, roughly 150 to 300 words.

Use this format, with no preamble and no headings:
> One sentence that answers their follow-up directly, with their situation in it.

Two or three short paragraphs, no more than three sentences each, with a blank line between paragraphs.

If it fits, finish with one or two small, concrete things they could do in the next few days, each starting with "- ".`;

const MAX_FOLLOWUPS = 10;

function cardLine(card, reversed, lang = "zh") {
  if (lang === "en") {
    const side = reversed ? card.en.reversed : card.en.upright;
    return `${card.nameEn}, ${reversed ? "reversed" : "upright"}. Keywords: ${side.keywords}. Meaning: ${side.meaning} Picture: ${card.en.imagery}`;
  }
  const side = reversed ? card.reversed : card.upright;
  return `${card.name}（${card.nameEn}），${reversed ? "逆位" : "正位"}。关键词：${side.keywords}。牌义：${side.meaning}画面：${card.imagery}`;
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

// ---------- translating a finished reading ----------
// When someone switches language on a reading, the same reading (or follow-up
// answer) is translated, keeping the headings the page lays itself out from.
const TRANSLATE_SYSTEM = {
  zh: `你是塔罗解读的翻译。把用户给你的英文塔罗解读翻译成自然、温暖的简体中文，像一位中文塔罗师亲口说的话，不要有翻译腔。
- 只翻译，不增加、不删减、不改动内容和意思，也不要加任何说明或开场白。
- 保留原来的 Markdown 结构：段落、空行、以 > 开头的引用句、以 - 开头的列表。
- 标题行按下面的写法翻译（网页靠这些标题排版）：
  「### Card 1 | Position | Card name (Upright)」写成「### 第1张｜牌位｜牌名（正位）」，Reversed 写成逆位；
  「### Overall reading」写成「### 整体解读」；「### Advice for you」写成「### 给你的建议」。
- 牌名和牌位用下面对照表里的中文。`,
  en: `You translate tarot readings. Translate the Chinese tarot reading the user gives you into natural, warm English, as if an English-speaking tarot reader were saying it, not a stiff translation.
- Only translate: don't add, cut or change anything, and add no notes or preamble.
- Keep the Markdown structure: paragraphs, blank lines, quote lines starting with >, and list items starting with -.
- Translate heading lines like this (the page lays itself out from them):
  "### 第1张｜牌位｜牌名（正位）" becomes "### Card 1 | Position | Card name (Upright)", with 逆位 as Reversed;
  "### 整体解读" becomes "### Overall reading"; "### 给你的建议" becomes "### Advice for you".
- Use the English card and position names from the glossary below.`,
};

// Validates a translation request and builds its system prompt and message.
export function buildTranslation(body, lang = "zh") {
  const to = body?.to === "en" ? "en" : body?.to === "zh" ? "zh" : null;
  const text = String(body?.text ?? "").trim();
  if (!to || !text || text.length > 30000) throw new Error(L(lang, "要翻译的内容无效", "Invalid text to translate"));
  const glossary = [];
  const ids = Array.isArray(body.cards) ? body.cards.slice(0, 20) : [];
  for (const id of ids) {
    const card = CARD_BY_ID.get(typeof id === "string" ? id : id?.id);
    if (card) glossary.push(`${card.nameEn} = ${card.name}`);
  }
  if (Object.hasOwn(SPREADS, body.spread)) {
    SPREADS[body.spread].positions.forEach((p, i) => glossary.push(`${SPREADS_EN[body.spread].positions[i]} = ${p}`));
  }
  const system = TRANSLATE_SYSTEM[to] + (glossary.length ? `\n\n${to === "zh" ? "对照表" : "Glossary"}:\n${glossary.join("\n")}` : "");
  return { system, messages: [{ role: "user", content: text }], to };
}

// Streams the translation to `write`.
export function streamTranslation({ system, messages, to }, write) {
  return streamText({ system, messages, max_tokens: 16000, lang: to }, write);
}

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
