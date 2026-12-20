import { NextResponse } from "next/server";
import { AuthError, setSessionCookie, verifyOtp } from "@/lib/auth";
import { listUserMerchants } from "@/lib/billing";
import { jsonError, readJson } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Step 2 of login: check the code, create the account if new, and start a session. */
export async function POST(request: Request) {
  try {
    const body = await readJson<{ mobile?: string; code?: string }>(request);
    const { user, token, isNewUser } = verifyOtp(body.mobile || "", body.code || "", request.headers.get("user-agent"));
    const response = NextResponse.json({ user, isNewUser, businesses: listUserMerchants(user.id) });
    setSessionCookie(response, token);
    return response;
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Could not verify code", error instanceof AuthError ? error.status : 500);
  }
}
