// Vercel serverless function: POST /api/translate
// Body: { text, to: "zh" | "en", cards?: [id], spread? }  →  the translated text, streamed.
// Used when someone switches language on a reading that was written in the other one.
// Auth: a Clerk session token, or x-app-password before Clerk is set up (lib/auth.js).
import { buildTranslation, checkConfig, errorMessage, streamTranslation } from "../lib/reading.js";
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
  let job;
  try {
    job = buildTranslation(typeof req.body === "string" ? JSON.parse(req.body) : req.body, lang);
  } catch (err) {
    res.status(400).json({ error: err.message });
    return;
  }
  try {
    checkConfig();
    await useQuota(user, "translate", lang);
  } catch (err) {
    if (!(err instanceof QuotaError)) console.error(err);
    res.status(err instanceof QuotaError ? 429 : 500).json({ error: err instanceof QuotaError ? err.message : errorMessage(err, lang) });
    return;
  }
  res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
  try {
    await streamTranslation(job, (text) => res.write(text));
  } catch (err) {
    console.error(err);
    res.write(`\n\n⚠️ ${errorMessage(err, lang)}`);
  }
  res.end();
}
