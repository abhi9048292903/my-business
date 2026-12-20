import { NextResponse } from "next/server";
import { createCustomer, listCustomers } from "@/lib/billing";
import { requireMerchant } from "@/lib/auth";
import { jsonError, readJson } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = requireMerchant(request);
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json({ customers: listCustomers(auth.merchantId) });
}

export async function POST(request: Request) {
  const auth = requireMerchant(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = await readJson<{ name?: string; mobile?: string }>(request);
    if (!body.name?.trim()) return jsonError("Customer name is required");
    return NextResponse.json({ customer: createCustomer(auth.merchantId, { name: body.name, mobile: body.mobile }) }, { status: 201 });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Could not add customer");
  }
}
