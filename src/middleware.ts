import { NextResponse, type NextRequest } from "next/server";

/**
 * Sends visitors without a session cookie to /login before any app screen loads.
 * This only checks that the cookie exists; every API route validates the session
 * itself, so a forged cookie gets nothing.
 */
export function middleware(request: NextRequest) {
  if (request.cookies.has("hisaab_session")) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  // Public: login, customer pay pages, all APIs (they answer 401 themselves), Next assets, PWA files.
  matcher: ["/((?!login|pay/|api/|_next/|icon|manifest.json|sw.js|favicon.ico).*)"],
};
