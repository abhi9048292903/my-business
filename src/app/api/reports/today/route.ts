import { NextResponse } from "next/server";
import { requireMerchant } from "@/lib/auth";
import { todayReport } from "@/lib/billing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = requireMerchant(request);
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json(todayReport(auth.merchantId));
}
