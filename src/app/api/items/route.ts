import { NextResponse } from "next/server";
import { createItem, listCategories, listItems } from "@/lib/billing";
import { requireMerchant } from "@/lib/auth";
import { jsonError, readJson } from "@/lib/http";
import { rupeesToPaise } from "@/lib/money";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = requireMerchant(request);
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json({ items: listItems(auth.merchantId), categories: listCategories(auth.merchantId) });
}

export async function POST(request: Request) {
  const auth = requireMerchant(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = await readJson<{
      name?: string;
      barcode?: string;
      categoryId?: string;
      unit?: string;
      priceRupees?: number;
      gstRate?: number;
      stockQty?: number;
      lowStockQty?: number;
      trackStock?: number;
      itemType?: "product" | "service";
      skills?: string;
      serviceType?: string;
    }>(request);
    if (!body.name?.trim()) return jsonError("Item name is required");
    const item = createItem(auth.merchantId, {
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
    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Could not add item");
  }
}
