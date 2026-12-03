// Who is calling the API.
//
// With Clerk set up (CLERK_PUBLISHABLE_KEY or NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
// plus CLERK_SECRET_KEY), anyone can
// sign up with email or Google; the browser sends its Clerk session token and
// each account gets its own journal. The emails in OWNER_EMAIL are the site
// owner: no daily limits, and they inherit the journal saved before accounts.
//
// Without Clerk, the old shared APP_PASSWORD still works as a single owner
// account, so the site keeps working until Clerk is configured.
import { createClerkClient, verifyToken } from "@clerk/backend";
import { checkPassword } from "./reading.js";

// Clerk's own guides name the public key NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
// (Next.js) or VITE_/PUBLIC_ variants, so accept any of those names.
const PUBLISHABLE_NAMES = [
  "CLERK_PUBLISHABLE_KEY", "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
  "VITE_CLERK_PUBLISHABLE_KEY", "PUBLIC_CLERK_PUBLISHABLE_KEY",
];

function publishableKey() {
  for (const name of PUBLISHABLE_NAMES) {
    const v = process.env[name]?.trim();
    if (v) return v;
  }
  return "";
}

export function clerkEnabled() {
  return Boolean(publishableKey() && process.env.CLERK_SECRET_KEY?.trim());
}

export function publicConfig() {
  return clerkEnabled()
    ? { auth: "clerk", publishableKey: publishableKey() }
    : { auth: "password" };
}

const ownerEmails = () =>
  (process.env.OWNER_EMAIL ?? "").split(/[,;\s]+/).map((e) => e.trim().toLowerCase()).filter(Boolean);

let clerk;
const ownerCache = new Map(); // userId → boolean, per warm function instance

async function isOwner(userId) {
  const owners = ownerEmails();
  if (!owners.length) return false;
  if (!ownerCache.has(userId)) {
    clerk ??= createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY.trim(), apiUrl: process.env.CLERK_API_URL || undefined });
    const user = await clerk.users.getUser(userId);
    const verified = user.emailAddresses
      .filter((e) => e.verification?.status === "verified")
      .map((e) => e.emailAddress.toLowerCase());
    ownerCache.set(userId, verified.some((e) => owners.includes(e)));
  }
  return ownerCache.get(userId);
}

// The caller's network address, for counting guest use. On Vercel these
// headers are set by the platform, not by the browser.
function clientIp(req) {
  const h = req.headers;
  return String(h["x-real-ip"] ?? h["x-forwarded-for"] ?? req.socket?.remoteAddress ?? "unknown").split(",")[0].trim();
}

// Returns { id, owner, guest? } for the caller, or null if not allowed.
// With Clerk on, a visitor who chose "游客进入" sends x-guest: 1 and is
// identified by network address; guests can read but not save or follow up.
export async function authenticate(req) {
  if (!clerkEnabled()) {
    return checkPassword(req.headers["x-app-password"]) ? { id: "owner", owner: true } : null;
  }
  const token = String(req.headers.authorization ?? "").replace(/^Bearer\s+/i, "");
  if (!token) {
    return req.headers["x-guest"] === "1" ? { id: `guest:${clientIp(req)}`, owner: false, guest: true } : null;
  }
  try {
    // CLERK_JWT_KEY (optional) lets tokens be checked without a call to Clerk.
    const payload = await verifyToken(token, {
      secretKey: process.env.CLERK_SECRET_KEY.trim(),
      jwtKey: process.env.CLERK_JWT_KEY || undefined,
    });
    if (!payload?.sub) return null;
    return { id: payload.sub, owner: await isOwner(payload.sub) };
  } catch (err) {
    console.error("Clerk token rejected:", err?.message ?? err);
    return null;
  }
}
