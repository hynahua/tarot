// Vercel serverless function: POST /api/followup
// Body: { question, topic, spread, cards, reading, history: [{ question, extra?, answer }],
//         followup: { question, extra?: { id, reversed } } }
// Auth: a Clerk session token, or x-app-password before Clerk is set up (lib/auth.js).
import { buildFollowup, checkConfig, errorMessage, streamFollowup } from "../lib/reading.js";
import { authenticate } from "../lib/auth.js";
import { QuotaError, useQuota } from "../lib/quota.js";
import { langOfRequest, screenQuestion } from "../lib/guard.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "只支持 POST" });
    return;
  }
  const user = await authenticate(req);
  if (!user) {
    res.status(401).json({ error: "请先登录" });
    return;
  }
  let messages, body;
  try {
    body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
    messages = buildFollowup(body);
  } catch (err) {
    res.status(400).json({ error: err.message });
    return;
  }

  try {
    checkConfig();
  } catch (err) {
    res.status(500).json({ error: errorMessage(err) });
    return;
  }

  const screen = await screenQuestion(body.followup?.question, { mode: "followup", lang: langOfRequest(req) });
  if (!screen.ok) {
    res.status(422).json({ error: screen.message, blocked: screen.reason });
    return;
  }

  try {
    await useQuota(user, "followup");
  } catch (err) {
    if (!(err instanceof QuotaError)) console.error(err);
    res.status(err instanceof QuotaError ? 429 : 500).json({ error: err instanceof QuotaError ? err.message : errorMessage(err) });
    return;
  }

  res.writeHead(200, {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-store",
  });
  try {
    await streamFollowup(messages, (text) => res.write(text));
  } catch (err) {
    console.error(err);
    res.write(`\n\n⚠️ ${errorMessage(err)}`);
  }
  res.end();
}
