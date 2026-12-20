import { NextResponse } from "next/server";
import { clearSessionCookie, destroySession } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  destroySession(request);
  const response = NextResponse.json({ ok: true });
  clearSessionCookie(response);
  return response;
}
