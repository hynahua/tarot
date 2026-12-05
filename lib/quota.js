// Daily limits so strangers who sign up can't run up the AI bill.
// Counters live in Upstash Redis and reset at midnight Melbourne time.
// The owner has no limits. Limits can be changed with environment variables.
import { clerkEnabled } from "./auth.js";
import { journalConfigured, redis } from "./journal.js";

const LIMITS = {
  reading: ["DAILY_READINGS", 3],
  followup: ["DAILY_FOLLOWUPS", 1],
  tidy: ["DAILY_TIDY", 20],
  screen: ["DAILY_SCREEN", 30], // question checks before drawing (lib/guard.js)
};
const GUEST_LIMITS = {
  reading: ["DAILY_GUEST_READINGS", 1], // per network address
  tidy: ["DAILY_GUEST_TIDY", 3],
  screen: ["DAILY_GUEST_SCREEN", 10],
};
const GLOBAL = ["GLOBAL_DAILY_AI", 100]; // readings + follow-ups by everyone except the owner
const GLOBAL_GUEST = ["GLOBAL_DAILY_GUEST", 30]; // readings by all guests together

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
  if (user.guest) {
    if (!GUEST_LIMITS[kind]) throw new QuotaError("游客不能追问，登录后就可以追问和保存了。");
    if (!(await bump(`tarot:quota:${day}:${user.id}:${kind}`, num(GUEST_LIMITS[kind])))) {
      throw new QuotaError("游客今天的免费占卜次数用完了。注册登录后每天可以多占卜几次，还能保存记录。");
    }
    if (kind === "reading" && !(await bump(`tarot:quota:${day}:guests`, num(GLOBAL_GUEST)))) {
      throw new QuotaError("今天游客的占卜名额已经满了，注册登录后就可以继续。");
    }
  } else if (!(await bump(`tarot:quota:${day}:${user.id}:${kind}`, num(LIMITS[kind])))) {
    const what = { reading: "占卜", followup: "追问", tidy: "整理问题", screen: "检查问题" }[kind];
    throw new QuotaError(`今天的免费${what}次数用完了，明天（墨尔本时间零点后）再来吧。`);
  }
  if (kind !== "tidy" && kind !== "screen" && !(await bump(`tarot:quota:${day}:all`, num(GLOBAL)))) {
    throw new QuotaError("今天网站的总占卜次数已经满了，明天再来吧。");
  }
}
