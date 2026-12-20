---
name: add-api-route
description: Step-by-step for adding a new API route to Hisaab with auth, business scoping and tests. Use when creating any new file under src/app/api.
---
# Add an API route

1. Put the logic in `src/lib/billing.ts` (or a new file in src/lib) as a function taking `merchantId` first.
   Every SQL statement filters by `merchant_id = ?`.
2. Create `src/app/api/<name>/route.ts`:
   ```ts
   import { NextResponse } from "next/server";
   import { requireMerchant } from "@/lib/auth";
   import { jsonError, readJson } from "@/lib/http";

   export const runtime = "nodejs";
   export const dynamic = "force-dynamic";

   export async function GET(request: Request) {
     const auth = requireMerchant(request);
     if (auth instanceof NextResponse) return auth;
     return NextResponse.json({ /* fn(auth.merchantId) */ });
   }
   ```
3. Call it from the client with `api()` from `src/lib/client/types.ts` (it handles login and business redirects).
4. Add tests in `tests/`, including one for another business being blocked.
5. Add the route to the API table in README.md.
6. Run `npm test` and `npx tsc --noEmit`.
