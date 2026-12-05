// Vercel serverless function: the tarot journal, synced across devices.
//   GET                          → { configured, user, entries }
//   PUT    { entries: [...] }    → { ok: true }   (insert or replace by id)
//   DELETE { id }                → { ok: true }
// The signed-in account (see lib/auth.js) decides whose journal is read and written.
import { authenticate } from "../lib/auth.js";
import { L, langOf } from "../lib/lang.js";
import { deleteEntry, journalConfigured, listEntries, saveEntries, storageEnvNames } from "../lib/journal.js";

export default async function handler(req, res) {
  const lang = langOf(req);
  const user = await authenticate(req);
  if (!user || user.guest) {
    res.status(401).json({ error: L(lang, "请先登录", "Please sign in first") });
    return;
  }
  res.setHeader("Cache-Control", "no-store");
  if (!journalConfigured()) {
    // Storage not set up yet: the browser keeps the journal locally.
    res.status(200).json({ configured: false, user: user.id, entries: [], envNames: storageEnvNames() });
    return;
  }
  let body = req.body;
  try {
    if (typeof body === "string") body = JSON.parse(body || "{}");
  } catch {
    res.status(400).json({ error: L(lang, "请求格式无效", "Invalid request") });
    return;
  }
  try {
    if (req.method === "GET") {
      res.status(200).json({ configured: true, user: user.id, entries: await listEntries(user) });
    } else if (req.method === "PUT") {
      await saveEntries(user, body?.entries);
      res.status(200).json({ ok: true });
    } else if (req.method === "DELETE") {
      await deleteEntry(user, body?.id);
      res.status(200).json({ ok: true });
    } else {
      res.status(405).json({ error: L(lang, "不支持的请求", "Unsupported request") });
    }
  } catch (err) {
    console.error(err);
    const bad = /无效|太长|不完整|上限/.test(err.message);
    res.status(bad ? 400 : 500).json({ error: err.message });
  }
}
