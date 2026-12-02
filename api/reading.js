// Vercel serverless function: POST /api/reading
// Body: { question, topic, spread, cards: [{ id, reversed }] }
// Header: x-app-password must match the APP_PASSWORD environment variable.
import { buildPrompt, checkConfig, checkPassword, errorMessage, streamReading } from "../lib/reading.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "只支持 POST" });
    return;
  }
  if (!checkPassword(req.headers["x-app-password"])) {
    res.status(401).json({ error: "密码不正确" });
    return;
  }
  let prompt;
  try {
    prompt = buildPrompt(typeof req.body === "string" ? JSON.parse(req.body) : req.body);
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

  res.writeHead(200, {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-store",
  });
  try {
    await streamReading(prompt, (text) => res.write(text));
  } catch (err) {
    console.error(err);
    res.write(`\n\n⚠️ ${errorMessage(err)}`);
  }
  res.end();
}
