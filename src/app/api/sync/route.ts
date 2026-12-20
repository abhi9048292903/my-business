import { NextResponse } from "next/server";
import { requireMerchant } from "@/lib/auth";
import { createInvoice, type CreateInvoiceInput } from "@/lib/billing";
import { jsonError, originFrom, readJson } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Flushes bills captured while offline. Totals are recomputed on the server.
 * Bills carry the business they were made in, so switching business before the
 * phone comes back online cannot post them to the wrong one.
 */
export async function POST(request: Request) {
  try {
    const body = await readJson<{ merchantId?: string; invoices?: CreateInvoiceInput[] }>(request);
    const auth = requireMerchant(request, body.merchantId);
    if (auth instanceof NextResponse) return auth;
    if (!body.invoices?.length) return NextResponse.json({ invoices: [] });
    const invoices = body.invoices.map((invoice) => {
      const saved = createInvoice(auth.merchantId, invoice);
      return { ...saved, payUrl: `${originFrom(request)}/pay/${saved.id}` };
    });
    return NextResponse.json({ invoices });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Sync failed");
  }
}
