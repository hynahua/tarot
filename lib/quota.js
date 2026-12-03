// Daily limits so strangers who sign up can't run up the AI bill.
// Counters live in Upstash Redis and reset at midnight Melbourne time.
// The owner has no limits. Limits can be changed with environment variables.
import { clerkEnabled } from "./auth.js";
import { journalConfigured, redis } from "./journal.js";

const LIMITS = {
  reading: ["DAILY_READINGS", 3],
  followup: ["DAILY_FOLLOWUPS", 10],
  tidy: ["DAILY_TIDY", 20],
};
const GLOBAL = ["GLOBAL_DAILY_AI", 100]; // readings + follow-ups by everyone except the owner

const num = ([name, fallback]) => {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};

export class QuotaError extends Error {}

function today() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Melbourne" }).format(new Date());
}

async function bump(key, limit) {
  const n = await redis(["INCR", key]);
  if (n === 1) await redis(["EXPIRE", key, 2 * 24 * 3600]);
  return n <= limit;
}

// Throws QuotaError (with a message for the user) when the caller is over a limit.
export async function useQuota(user, kind) {
  if (user.owner || !clerkEnabled()) return;
  if (!journalConfigured()) throw new QuotaError("网站还在设置中，暂时只对站长开放，请稍后再来。");
  const day = today();
  if (!(await bump(`tarot:quota:${day}:${user.id}:${kind}`, num(LIMITS[kind])))) {
    const what = { reading: "占卜", followup: "追问", tidy: "整理问题" }[kind];
    throw new QuotaError(`今天的免费${what}次数用完了，明天（墨尔本时间零点后）再来吧。`);
  }
  if (kind !== "tidy" && !(await bump(`tarot:quota:${day}:all`, num(GLOBAL)))) {
    throw new QuotaError("今天网站的总占卜次数已经满了，明天再来吧。");
  }
}
