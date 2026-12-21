import { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { listUserMerchants, userCanAccessMerchant } from "./billing";
import { getDb, one, transaction, type User } from "./db";
import { otpAllowedFor, sendOtp } from "./otp-provider";
import { isValidIndianMobile } from "./upi";

export const SESSION_COOKIE = "hisaab_session";

const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_RESEND_MS = 30 * 1000;
const OTP_MAX_PER_HOUR = 5;
const OTP_MAX_ATTEMPTS = 5;
const SESSION_TTL_MS = 60 * 24 * 60 * 60 * 1000;

export class AuthError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

function pepper(): string {
  const secret = process.env.AUTH_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") throw new Error("AUTH_SECRET must be set in production");
  return "hisaab-dev-only-secret";
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function otpHash(mobile: string, code: string): string {
  return sha256(`${pepper()}:otp:${mobile}:${code}`);
}

/** Accepts "98450 12345", "+91 9845012345", "09845012345"; returns the 10-digit number or null. */
export function normalizeMobile(raw: string | undefined | null): string | null {
  if (!raw) return null;
  let digits = raw.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return isValidIndianMobile(digits) ? digits : null;
}

export async function requestOtp(rawMobile: string): Promise<{ resendInSeconds: number; devCode?: string }> {
  const mobile = normalizeMobile(rawMobile);
  if (!mobile) throw new AuthError("Enter a valid 10-digit mobile number");
  if (!otpAllowedFor(mobile)) throw new AuthError("This demo is open to invited numbers only", 403);

  const now = Date.now();
  const recent = getDb()
    .prepare("SELECT created_at FROM otp_codes WHERE mobile = ? AND created_at >= ? ORDER BY created_at DESC")
    .all(mobile, new Date(now - 60 * 60 * 1000).toISOString()) as Array<{ created_at: string }>;
  if (recent.length) {
    const wait = OTP_RESEND_MS - (now - Date.parse(recent[0].created_at));
    if (wait > 0) throw new AuthError(`Please wait ${Math.ceil(wait / 1000)}s before asking for a new code`, 429);
  }
  if (recent.length >= OTP_MAX_PER_HOUR) throw new AuthError("Too many codes requested. Try again in an hour.", 429);

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const createdAt = new Date(now).toISOString();
  getDb()
    .prepare(
      "INSERT INTO otp_codes (id, mobile, code_hash, attempts, expires_at, created_at) VALUES (?, ?, ?, 0, ?, ?)",
    )
    .run(randomUUID(), mobile, otpHash(mobile, code), new Date(now + OTP_TTL_MS).toISOString(), createdAt);
  // Old rows are kept for an hour only so the rate limit above can count them.
  getDb().prepare("DELETE FROM otp_codes WHERE created_at < ?").run(new Date(now - 60 * 60 * 1000).toISOString());

  const delivery = await sendOtp(mobile, code);
  return { resendInSeconds: OTP_RESEND_MS / 1000, devCode: delivery.devCode };
}

export function verifyOtp(rawMobile: string, rawCode: string, userAgent?: string | null): { user: User; token: string; isNewUser: boolean } {
  const mobile = normalizeMobile(rawMobile);
  const code = (rawCode || "").replace(/\D/g, "");
  if (!mobile) throw new AuthError("Enter a valid 10-digit mobile number");
  if (code.length !== 6) throw new AuthError("Enter the 6-digit code");

  const row = one<{ id: string; code_hash: string; attempts: number; expires_at: string }>(
    "SELECT id, code_hash, attempts, expires_at FROM otp_codes WHERE mobile = ? ORDER BY created_at DESC LIMIT 1",
    mobile,
  );
  if (!row || row.code_hash === "used" || Date.parse(row.expires_at) < Date.now()) {
    throw new AuthError("Code expired. Ask for a new one.");
  }
  if (row.attempts >= OTP_MAX_ATTEMPTS) throw new AuthError("Too many wrong tries. Ask for a new code.", 429);

  const expected = Buffer.from(row.code_hash, "hex");
  const actual = Buffer.from(otpHash(mobile, code), "hex");
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    getDb().prepare("UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ?").run(row.id);
    const left = OTP_MAX_ATTEMPTS - row.attempts - 1;
    throw new AuthError(left > 0 ? `Wrong code. ${left} ${left === 1 ? "try" : "tries"} left.` : "Wrong code. Ask for a new one.");
  }

  return transaction(() => {
    // Mark used (keep the row so the hourly rate limit still counts it).
    getDb().prepare("UPDATE otp_codes SET code_hash = 'used' WHERE id = ?").run(row.id);
    const now = new Date().toISOString();
    let user = one<User>("SELECT * FROM users WHERE mobile = ?", mobile);
    const isNewUser = !user;
    if (!user) {
      getDb().prepare("INSERT INTO users (id, mobile, name, created_at, last_login_at) VALUES (?, ?, NULL, ?, ?)").run(randomUUID(), mobile, now, now);
      user = one<User>("SELECT * FROM users WHERE mobile = ?", mobile) as User;
    } else {
      getDb().prepare("UPDATE users SET last_login_at = ? WHERE id = ?").run(now, user.id);
    }
    claimLegacyBusinesses(user);

    const token = randomBytes(32).toString("base64url");
    const latest = listUserMerchants(user.id)[0];
    getDb()
      .prepare("INSERT INTO sessions (id, user_id, active_merchant_id, expires_at, created_at, user_agent) VALUES (?, ?, ?, ?, ?, ?)")
      .run(sha256(token), user.id, latest?.id || null, new Date(Date.now() + SESSION_TTL_MS).toISOString(), now, userAgent?.slice(0, 200) || null);
    return { user, token, isNewUser };
  });
}

/**
 * Businesses created before login existed have no owner. The first person to
 * verify the phone number saved on such a business becomes its owner, so
 * existing data carries over.
 */
function claimLegacyBusinesses(user: User) {
  const orphans = getDb()
    .prepare("SELECT id FROM merchant WHERE owner_user_id IS NULL AND mobile = ?")
    .all(user.mobile) as Array<{ id: string }>;
  const now = new Date().toISOString();
  for (const { id } of orphans) {
    getDb().prepare("UPDATE merchant SET owner_user_id = ? WHERE id = ?").run(user.id, id);
    getDb()
      .prepare("INSERT OR IGNORE INTO merchant_members (merchant_id, user_id, role, created_at) VALUES (?, ?, 'owner', ?)")
      .run(id, user.id, now);
  }
}

export type Session = { id: string; user: User; activeMerchantId: string | null };

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

export function getSession(request: Request): Session | null {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) return null;
  const id = sha256(token);
  const row = one<{ id: string; user_id: string; active_merchant_id: string | null; expires_at: string }>(
    "SELECT id, user_id, active_merchant_id, expires_at FROM sessions WHERE id = ?",
    id,
  );
  if (!row) return null;
  if (Date.parse(row.expires_at) < Date.now()) {
    getDb().prepare("DELETE FROM sessions WHERE id = ?").run(id);
    return null;
  }
  const user = one<User>("SELECT * FROM users WHERE id = ?", row.user_id);
  if (!user) return null;
  return { id: row.id, user, activeMerchantId: row.active_merchant_id };
}

export function setActiveMerchant(session: Session, merchantId: string) {
  if (!userCanAccessMerchant(session.user.id, merchantId)) throw new AuthError("You do not have access to that business", 403);
  getDb().prepare("UPDATE sessions SET active_merchant_id = ? WHERE id = ?").run(merchantId, session.id);
}

export function destroySession(request: Request) {
  const token = readCookie(request, SESSION_COOKIE);
  if (token) getDb().prepare("DELETE FROM sessions WHERE id = ?").run(sha256(token));
}

export function setSessionCookie(response: NextResponse, token: string) {
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_MS / 1000,
  });
}

export function clearSessionCookie(response: NextResponse) {
  response.cookies.set(SESSION_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
}

/** For routes that need a signed-in user. Returns a 401 response to send back otherwise. */
export function requireUser(request: Request): Session | NextResponse {
  const session = getSession(request);
  if (!session) return NextResponse.json({ error: "Please log in", code: "AUTH" }, { status: 401 });
  return session;
}

/**
 * For routes that work on the active business. The membership is re-checked on
 * every request, so removing someone from a business takes effect immediately.
 * Pass `merchantId` to act on a specific business the user belongs to (offline sync).
 */
export function requireMerchant(request: Request, merchantId?: string | null): { session: Session; merchantId: string } | NextResponse {
  const session = requireUser(request);
  if (session instanceof NextResponse) return session;
  const target = merchantId || session.activeMerchantId;
  if (!target || !userCanAccessMerchant(session.user.id, target)) {
    return NextResponse.json({ error: "Set up your business first", code: "NO_BUSINESS" }, { status: 409 });
  }
  return { session, merchantId: target };
}
