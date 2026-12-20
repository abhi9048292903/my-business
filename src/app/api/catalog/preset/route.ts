import { NextResponse } from "next/server";
import { applyCatalogPreset, listCategories, listItems } from "@/lib/billing";
import { requireMerchant } from "@/lib/auth";
import { jsonError, readJson } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = requireMerchant(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = await readJson<{
      businessType?: string;
      mode?: "replace" | "append";
    }>(request);

    if (!body.businessType) {
      return jsonError("Business type is required");
    }

    const stats = applyCatalogPreset(auth.merchantId, body.businessType, body.mode || "replace");
    return NextResponse.json({
      success: true,
      stats,
      items: listItems(auth.merchantId),
      categories: listCategories(auth.merchantId),
    });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Could not apply preset");
  }
}

