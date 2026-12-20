import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { listUserMerchants } from "@/lib/billing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Who is logged in, which businesses they have, and which one is open. */
export async function GET(request: Request) {
  const session = requireUser(request);
  if (session instanceof NextResponse) return session;
  return NextResponse.json({
    user: session.user,
    businesses: listUserMerchants(session.user.id),
    activeMerchantId: session.activeMerchantId,
  });
}
