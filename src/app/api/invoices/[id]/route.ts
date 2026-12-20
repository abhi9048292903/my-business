import { NextResponse } from "next/server";
import { cancelInvoice, getInvoice } from "@/lib/billing";
import { requireMerchant } from "@/lib/auth";
import { jsonError, originFrom, readJson } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: Request, ctx: Ctx) {
  const auth = requireMerchant(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await ctx.params;
  const invoice = getInvoice(auth.merchantId, id);
  if (!invoice) return jsonError("Invoice not found", 404);
  return NextResponse.json({ invoice, payUrl: `${originFrom(request)}/pay/${invoice.id}` });
}

export async function PATCH(request: Request, ctx: Ctx) {
  const auth = requireMerchant(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const { id } = await ctx.params;
    const body = await readJson<{ action?: string }>(request);
    if (body.action !== "cancel") return jsonError("Unsupported action");
    return NextResponse.json({ invoice: cancelInvoice(auth.merchantId, id) });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Could not update bill");
  }
}
