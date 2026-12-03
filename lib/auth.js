// Who is calling the API.
//
// With Clerk set up (CLERK_PUBLISHABLE_KEY + CLERK_SECRET_KEY), anyone can
// sign up with email or Google; the browser sends its Clerk session token and
// each account gets its own journal. The emails in OWNER_EMAIL are the site
// owner: no daily limits, and they inherit the journal saved before accounts.
//
// Without Clerk, the old shared APP_PASSWORD still works as a single owner
// account, so the site keeps working until Clerk is configured.
import { createClerkClient, verifyToken } from "@clerk/backend";
import { checkPassword } from "./reading.js";

export function clerkEnabled() {
  return Boolean(process.env.CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY);
}

export function publicConfig() {
  return clerkEnabled()
    ? { auth: "clerk", publishableKey: process.env.CLERK_PUBLISHABLE_KEY }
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
    clerk ??= createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY, apiUrl: process.env.CLERK_API_URL || undefined });
    const user = await clerk.users.getUser(userId);
    const verified = user.emailAddresses
      .filter((e) => e.verification?.status === "verified")
      .map((e) => e.emailAddress.toLowerCase());
    ownerCache.set(userId, verified.some((e) => owners.includes(e)));
  }
  return ownerCache.get(userId);
}

// Returns { id, owner } for a signed-in caller, or null.
export async function authenticate(req) {
  if (!clerkEnabled()) {
    return checkPassword(req.headers["x-app-password"]) ? { id: "owner", owner: true } : null;
  }
  const token = String(req.headers.authorization ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  try {
    // CLERK_JWT_KEY (optional) lets tokens be checked without a call to Clerk.
    const payload = await verifyToken(token, {
      secretKey: process.env.CLERK_SECRET_KEY,
      jwtKey: process.env.CLERK_JWT_KEY || undefined,
    });
    if (!payload?.sub) return null;
    return { id: payload.sub, owner: await isOwner(payload.sub) };
  } catch (err) {
    console.error("Clerk token rejected:", err?.message ?? err);
    return null;
  }
}
