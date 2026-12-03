// Server-side tarot journal, stored in Upstash Redis (added from the Vercel
// dashboard: Storage → Upstash Redis). Talks to Upstash's REST API with fetch,
// so no extra dependency is needed. All entries live in one Redis hash.
const KEY = "tarot:journal";
const MAX_ENTRY_BYTES = 200_000;
const MAX_ENTRIES = 2000;

function redisConfig() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url: url.replace(/\/$/, ""), token } : null;
}

export function journalConfigured() {
  return Boolean(redisConfig());
}

async function redis(command) {
  const cfg = redisConfig();
  const res = await fetch(cfg.url, {
    method: "POST",
    headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
    body: JSON.stringify(command),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) throw new Error(`云端存储出错：${data.error ?? res.status}`);
  return data.result;
}

export async function listEntries() {
  const flat = (await redis(["HGETALL", KEY])) ?? [];
  const entries = [];
  for (let i = 1; i < flat.length; i += 2) {
    try { entries.push(JSON.parse(flat[i])); } catch { /* skip a corrupt row */ }
  }
  return entries.sort((a, b) => (b.ts ?? 0) - (a.ts ?? 0));
}

// Validates entries from the browser; throws Error with a Chinese message.
function checkEntry(e) {
  if (!e || typeof e !== "object") throw new Error("日记格式无效");
  if (typeof e.id !== "string" || !/^[a-z0-9]{4,40}$/.test(e.id)) throw new Error("日记编号无效");
  if (typeof e.ts !== "number" || !Array.isArray(e.cards) || typeof e.reading !== "string") throw new Error("日记内容不完整");
  const json = JSON.stringify(e);
  if (Buffer.byteLength(json) > MAX_ENTRY_BYTES) throw new Error("这条日记太长了");
  return json;
}

export async function saveEntries(entries) {
  if (!Array.isArray(entries) || !entries.length || entries.length > 500) throw new Error("日记数量无效");
  const args = [];
  for (const e of entries) {
    const { _pending, ...clean } = e;
    args.push(clean.id, checkEntry(clean));
  }
  if ((await redis(["HLEN", KEY])) >= MAX_ENTRIES) throw new Error("日记条数已达上限");
  await redis(["HSET", KEY, ...args]);
}

export async function deleteEntry(id) {
  if (typeof id !== "string" || !/^[a-z0-9]{4,40}$/.test(id)) throw new Error("日记编号无效");
  await redis(["HDEL", KEY, id]);
}
