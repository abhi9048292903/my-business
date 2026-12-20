import { NextResponse } from "next/server";
import { AuthError, requestOtp } from "@/lib/auth";
import { jsonError, readJson } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Step 1 of login: send a 6-digit code to the phone number. */
export async function POST(request: Request) {
  try {
    const body = await readJson<{ mobile?: string }>(request);
    const result = await requestOtp(body.mobile || "");
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Could not send code", error instanceof AuthError ? error.status : 500);
  }
}
