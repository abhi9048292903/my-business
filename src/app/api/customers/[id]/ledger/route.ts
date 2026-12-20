import { NextResponse } from "next/server";
import { customerLedger, receiveKhataPayment } from "@/lib/billing";
import { requireMerchant } from "@/lib/auth";
import { jsonError, readJson } from "@/lib/http";
import { rupeesToPaise } from "@/lib/money";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: Request, ctx: Ctx) {
  const auth = requireMerchant(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const { id } = await ctx.params;
    return NextResponse.json(customerLedger(auth.merchantId, id));
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Not found", 404);
  }
}

export async function POST(request: Request, ctx: Ctx) {
  const auth = requireMerchant(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const { id } = await ctx.params;
    const body = await readJson<{ amountRupees?: number; note?: string }>(request);
    const ledger = receiveKhataPayment(auth.merchantId, id, rupeesToPaise(Number(body.amountRupees)), body.note);
    return NextResponse.json(ledger);
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Could not record payment");
  }
}
