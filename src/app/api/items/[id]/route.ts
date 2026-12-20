import { NextResponse } from "next/server";
import { archiveItem, updateItem } from "@/lib/billing";
import { requireMerchant } from "@/lib/auth";
import { jsonError, readJson } from "@/lib/http";
import { rupeesToPaise } from "@/lib/money";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, ctx: Ctx) {
  const auth = requireMerchant(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const { id } = await ctx.params;
    const body = await readJson<{
      name?: string;
      barcode?: string;
      categoryId?: string | null;
      unit?: string;
      priceRupees?: number;
      gstRate?: number;
      stockQty?: number;
      lowStockQty?: number;
      trackStock?: number;
      itemType?: "product" | "service";
      skills?: string | null;
      serviceType?: string | null;
    }>(request);
    if (!body.name?.trim()) return jsonError("Item name is required");
    const item = updateItem(auth.merchantId, id, {
      name: body.name,
      barcode: body.barcode,
      categoryId: body.categoryId,
      unit: body.unit || "pcs",
      pricePaise: rupeesToPaise(Number(body.priceRupees) || 0),
      gstRate: Number(body.gstRate) || 0,
      stockQty: Number(body.stockQty) || 0,
      lowStockQty: Number(body.lowStockQty ?? 5),
      trackStock: body.trackStock,
      itemType: body.itemType,
      skills: body.skills,
      serviceType: body.serviceType,
    });
    return NextResponse.json({ item });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Could not update item");
  }
}

export async function DELETE(request: Request, ctx: Ctx) {
  const auth = requireMerchant(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await ctx.params;
  archiveItem(auth.merchantId, id);
  return NextResponse.json({ ok: true });
}
