import { NextResponse } from "next/server";
import { requireMerchant, requireUser, setActiveMerchant } from "@/lib/auth";
import { createMerchant, getMerchant, updateMerchant } from "@/lib/billing";
import { jsonError, readJson } from "@/lib/http";
import { isValidIndianMobile, isValidVpa } from "@/lib/upi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BUSINESS_TYPES = new Set(["freelance", "staffing", "retail", "hybrid"]);

/** The business currently open in this session. */
export async function GET(request: Request) {
  const auth = requireMerchant(request);
  if (auth instanceof NextResponse) return auth;
  const merchant = getMerchant(auth.merchantId);
  if (!merchant) return jsonError("Business not found", 404);
  return NextResponse.json({ merchant });
}

/** Adds a business to the logged-in user and opens it. */
export async function POST(request: Request) {
  const session = requireUser(request);
  if (session instanceof NextResponse) return session;
  try {
    const body = await readJson<{
      businessName?: string;
      mobile?: string;
      upiVpa?: string;
      gstin?: string;
      address?: string;
      businessType?: string;
      sampleCatalog?: boolean;
    }>(request);
    if (!body.businessName?.trim()) return jsonError("Business name is required");
    if (body.businessType && !BUSINESS_TYPES.has(body.businessType)) return jsonError("Choose a business type");
    // The verified login number is the default contact number for the business.
    const mobile = body.mobile?.trim() || session.user.mobile;
    if (!isValidIndianMobile(mobile)) return jsonError("Enter a 10-digit mobile number");
    if (!body.upiVpa || !isValidVpa(body.upiVpa)) return jsonError("Enter a UPI ID like shop@okaxis");
    const merchant = createMerchant({
      ownerUserId: session.user.id,
      businessName: body.businessName,
      mobile,
      upiVpa: body.upiVpa,
      gstin: body.gstin,
      address: body.address,
      businessType: body.businessType,
      sampleCatalog: body.sampleCatalog,
    });
    setActiveMerchant(session, merchant.id);
    return NextResponse.json({ merchant }, { status: 201 });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Could not save business");
  }
}

export async function PATCH(request: Request) {
  const auth = requireMerchant(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = await readJson<{
      businessName?: string;
      mobile?: string;
      upiVpa?: string;
      gstin?: string;
      address?: string;
      printerWidth?: string;
      businessType?: string;
    }>(request);
    if (body.mobile && !isValidIndianMobile(body.mobile)) return jsonError("Enter a 10-digit mobile number");
    if (body.upiVpa && !isValidVpa(body.upiVpa)) return jsonError("Enter a valid UPI ID");
    if (body.businessType && !BUSINESS_TYPES.has(body.businessType)) return jsonError("Choose a business type");
    if (body.printerWidth && body.printerWidth !== "58" && body.printerWidth !== "80") {
      return jsonError("Printer width must be 58 or 80");
    }
    const merchant = updateMerchant(auth.merchantId, {
      business_name: body.businessName?.trim(),
      mobile: body.mobile?.trim(),
      upi_vpa: body.upiVpa?.trim().toLowerCase(),
      gstin: body.gstin?.trim() || undefined,
      address: body.address?.trim(),
      printer_width: body.printerWidth,
      business_type: body.businessType?.trim(),
    });
    return NextResponse.json({ merchant });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Could not update business");
  }
}
