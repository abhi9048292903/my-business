import { NextResponse } from "next/server";
import { AuthError, requireUser, setActiveMerchant } from "@/lib/auth";
import { getMerchant } from "@/lib/billing";
import { jsonError, readJson } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Open a different business owned by the same login. */
export async function POST(request: Request) {
  const session = requireUser(request);
  if (session instanceof NextResponse) return session;
  try {
    const body = await readJson<{ merchantId?: string }>(request);
    if (!body.merchantId) return jsonError("merchantId is required");
    setActiveMerchant(session, body.merchantId);
    return NextResponse.json({ merchant: getMerchant(body.merchantId) });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Could not switch", error instanceof AuthError ? error.status : 400);
  }
}
