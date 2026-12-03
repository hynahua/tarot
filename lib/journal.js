// Server-side tarot journal, stored in Upstash Redis (added from the Vercel
// dashboard: Storage → Upstash Redis). Talks to Upstash's REST API with fetch,
// so no extra dependency is needed. All entries live in one Redis hash.
// Each account's journal is its own Redis hash. The journal saved before
// accounts existed is handed to the owner the first time they open theirs.
const LEGACY_KEY = "tarot:journal";
const keyFor = (user) => `tarot:journal:u:${user.id}`;
const MAX_ENTRY_BYTES = 200_000;
const MAX_ENTRIES = 2000;

// Finds the Upstash REST endpoint and token. Vercel's Upstash integration
// names the variables KV_REST_API_URL / KV_REST_API_TOKEN, Upstash's own docs
// use UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN, and the Connect dialog
// can add a custom prefix (e.g. STORAGE_KV_REST_API_URL), so accept all of
// those. As a last resort, derive them from a rediss:// connection URL, whose
// password is the same as the REST token on Upstash.
const PAIRS = [["KV_REST_API_URL", "KV_REST_API_TOKEN"], ["REDIS_REST_URL", "REDIS_REST_TOKEN"]];

function redisConfig(env = process.env) {
  for (const [urlSuffix, tokenSuffix] of PAIRS) {
    const keys = Object.keys(env).filter((k) => k.endsWith(urlSuffix) && env[k]).sort((a, b) => a.length - b.length);
    for (const k of keys) {
      const token = env[k.slice(0, -urlSuffix.length) + tokenSuffix];
      if (token) return { url: env[k].trim().replace(/\/$/, ""), token: token.trim() };
    }
  }
  for (const k of Object.keys(env).filter((k) => /(^|_)(KV|REDIS)_URL$/.test(k))) {
    try {
      const u = new URL(env[k]);
      if (u.protocol === "rediss:" && u.password && u.hostname.endsWith("upstash.io")) {
        return { url: `https://${u.hostname}`, token: decodeURIComponent(u.password) };
      }
    } catch { /* not a URL */ }
  }
  return null;
}

export function journalConfigured() {
  return Boolean(redisConfig());
}

// Names (never values) of storage-looking variables the server can see,
// shown on the journal page to help diagnose a missing connection.
export function storageEnvNames(env = process.env) {
  return Object.keys(env).filter((k) => /KV|REDIS|UPSTASH/.test(k)).sort();
}

export async function redis(command) {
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

// The owner also inherits the password-mode journal ("owner", used while only
// APP_PASSWORD is set), so turning on Clerk later doesn't hide anything.
async function adoptLegacy(user) {
  if (!user.owner) return;
  const target = keyFor(user);
  for (const old of [LEGACY_KEY, keyFor({ id: "owner" })]) {
    if (old === target || !(await redis(["EXISTS", old]))) continue;
    const flat = (await redis(["HGETALL", old])) ?? [];
    // keep the owner's own copy when the same entry exists in both
    for (let i = 0; i < flat.length; i += 2) await redis(["HSETNX", target, flat[i], flat[i + 1]]);
    await redis(["DEL", old]);
  }
}

export async function listEntries(user) {
  await adoptLegacy(user);
  const flat = (await redis(["HGETALL", keyFor(user)])) ?? [];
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

export async function saveEntries(user, entries) {
  if (!Array.isArray(entries) || !entries.length || entries.length > 500) throw new Error("日记数量无效");
  const args = [];
  for (const e of entries) {
    const { _pending, ...clean } = e;
    args.push(clean.id, checkEntry(clean));
  }
  await adoptLegacy(user);
  if ((await redis(["HLEN", keyFor(user)])) >= MAX_ENTRIES) throw new Error("日记条数已达上限");
  await redis(["HSET", keyFor(user), ...args]);
}

export async function deleteEntry(user, id) {
  if (typeof id !== "string" || !/^[a-z0-9]{4,40}$/.test(id)) throw new Error("日记编号无效");
  await redis(["HDEL", keyFor(user), id]);
}
