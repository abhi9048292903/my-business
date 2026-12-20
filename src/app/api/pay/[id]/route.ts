import { NextResponse } from "next/server";
import { getPublicBill } from "@/lib/billing";
import { jsonError } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Public: the customer's payment page. Returns only this bill and the business name. */
export async function GET(_request: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const bill = getPublicBill(id);
  if (!bill) return jsonError("Bill not found", 404);
  return NextResponse.json(bill);
}
