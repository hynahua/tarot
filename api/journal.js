// Vercel serverless function: the tarot journal, synced across devices.
//   GET                          → { configured, entries }
//   PUT    { entries: [...] }    → { ok: true }   (insert or replace by id)
//   DELETE { id }                → { ok: true }
// Header: x-app-password must match the APP_PASSWORD environment variable.
import { checkPassword } from "../lib/reading.js";
import { deleteEntry, journalConfigured, listEntries, saveEntries, storageEnvNames } from "../lib/journal.js";

export default async function handler(req, res) {
  if (!checkPassword(req.headers["x-app-password"])) {
    res.status(401).json({ error: "密码不正确" });
    return;
  }
  res.setHeader("Cache-Control", "no-store");
  if (!journalConfigured()) {
    // Storage not set up yet: the browser keeps the journal locally.
    res.status(200).json({ configured: false, entries: [], envNames: storageEnvNames() });
    return;
  }
  let body = req.body;
  try {
    if (typeof body === "string") body = JSON.parse(body || "{}");
  } catch {
    res.status(400).json({ error: "请求格式无效" });
    return;
  }
  try {
    if (req.method === "GET") {
      res.status(200).json({ configured: true, entries: await listEntries() });
    } else if (req.method === "PUT") {
      await saveEntries(body?.entries);
      res.status(200).json({ ok: true });
    } else if (req.method === "DELETE") {
      await deleteEntry(body?.id);
      res.status(200).json({ ok: true });
    } else {
      res.status(405).json({ error: "不支持的请求" });
    }
  } catch (err) {
    console.error(err);
    const bad = /无效|太长|不完整|上限/.test(err.message);
    res.status(bad ? 400 : 500).json({ error: err.message });
  }
}
