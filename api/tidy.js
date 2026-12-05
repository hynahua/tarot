// Vercel serverless function: POST /api/tidy
// Body: { question }  →  { question: tidied }
// Auth: a Clerk session token, or x-app-password before Clerk is set up (lib/auth.js).
import { checkConfig, errorMessage, tidyQuestion } from "../lib/reading.js";
import { authenticate } from "../lib/auth.js";
import { QuotaError, useQuota } from "../lib/quota.js";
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
  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body;
  const question = String(body?.question ?? "").trim().slice(0, 500);
  if (!question) {
    res.status(400).json({ error: L(lang, "问题为空", "The question is empty") });
    return;
  }
  try {
    checkConfig();
    await useQuota(user, "tidy", lang);
    res.status(200).json({ question: await tidyQuestion(question, lang) });
  } catch (err) {
    if (err instanceof QuotaError) return res.status(429).json({ error: err.message });
    console.error(err);
    res.status(500).json({ error: errorMessage(err, lang) });
  }
}
