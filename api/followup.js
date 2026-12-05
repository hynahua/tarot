// Vercel serverless function: POST /api/followup
// Body: { question, topic, spread, cards, reading, history: [{ question, extra?, answer }],
//         followup: { question, extra?: { id, reversed } } }
// Auth: a Clerk session token, or x-app-password before Clerk is set up (lib/auth.js).
import { buildFollowup, checkConfig, errorMessage, streamFollowup } from "../lib/reading.js";
import { authenticate } from "../lib/auth.js";
import { QuotaError, useQuota } from "../lib/quota.js";
import { screenQuestion } from "../lib/guard.js";
import { L, langOf } from "../lib/lang.js";

export default async function handler(req, res) {
  const lang = langOf(req);
  if (req.method !== "POST") {
    res.status(405).json({ error: L(lang, "只支持 POST", "Only POST is supported") });
    return;
  }
  const user = await authenticate(req);
  if (!user) {
    res.status(401).json({ error: L(lang, "请先登录", "Please sign in first") });
    return;
  }
  let messages, body;
  try {
    body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
    messages = buildFollowup(body, lang);
  } catch (err) {
    res.status(400).json({ error: err.message });
    return;
  }

  try {
    checkConfig();
  } catch (err) {
    res.status(500).json({ error: errorMessage(err, lang) });
    return;
  }

  const screen = await screenQuestion(body.followup?.question, { mode: "followup", lang });
  if (!screen.ok) {
    res.status(422).json({ error: screen.message, blocked: screen.reason });
    return;
  }

  try {
    await useQuota(user, "followup", lang);
  } catch (err) {
    if (!(err instanceof QuotaError)) console.error(err);
    res.status(err instanceof QuotaError ? 429 : 500).json({ error: err instanceof QuotaError ? err.message : errorMessage(err, lang) });
    return;
  }

  res.writeHead(200, {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-store",
  });
  try {
    await streamFollowup(messages, (text) => res.write(text), lang);
  } catch (err) {
    console.error(err);
    res.write(`\n\n⚠️ ${errorMessage(err, lang)}`);
  }
  res.end();
}
