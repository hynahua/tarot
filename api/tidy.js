// Vercel serverless function: POST /api/tidy
// Body: { question }  →  { question: tidied }
// Header: x-app-password must match the APP_PASSWORD environment variable.
import { checkConfig, checkPassword, errorMessage, tidyQuestion } from "../lib/reading.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "只支持 POST" });
    return;
  }
  if (!checkPassword(req.headers["x-app-password"])) {
    res.status(401).json({ error: "密码不正确" });
    return;
  }
  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body;
  const question = String(body?.question ?? "").trim().slice(0, 500);
  if (!question) {
    res.status(400).json({ error: "问题为空" });
    return;
  }
  try {
    checkConfig();
    res.status(200).json({ question: await tidyQuestion(question) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: errorMessage(err) });
  }
}
