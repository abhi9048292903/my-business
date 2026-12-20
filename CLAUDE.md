# Hisaab

Mobile-first billing app for small shops, service businesses and freelancers in India.
Next.js 15 (App Router) · React 19 · Tailwind v4 · SQLite via `node:sqlite` · TypeScript.

## Commands
- `npm run dev`: dev server. The OTP code is printed in the server console (`OTP_PROVIDER=console`).
- `npm test`: node test runner (tests/*.test.ts). Run it after every change to src/lib.
- `npx tsc --noEmit`: type check. Run before saying a change is done.
- `npx next build`: production build check.

## Rules that must never break
- **Every business owns its data.** Every table with business data has `merchant_id`, and every query
  filters by it. Every function in `src/lib/billing.ts` takes `merchantId` first. Never trust an id
  (item, category, customer, invoice) from the client without checking it belongs to that business.
- **API routes guard first:**
  `const auth = requireMerchant(request); if (auth instanceof NextResponse) return auth;`
  Use `requireUser` only for routes that run before a business exists (creating one, listing them).
  Public routes are only `/api/auth/*`, `/api/pay/[id]` and the webhooks (which look up the business by `x-webhook-secret`).
- **Money is integer paise** (`*_paise` columns). Convert at the edges with `src/lib/money.ts`.
- **Schema changes** go in `src/lib/schema.sql` plus a step in `migrate()` in `src/lib/db.ts`;
  bump `SCHEMA_VERSION`. Never delete user data in a migration.
- Never commit `data/` (the real database) or secrets (`AUTH_SECRET`, provider keys).

## Layout
- `src/lib/`: server logic (billing.ts, auth.ts, db.ts, otp-provider.ts). `src/lib/client/`: browser helpers (api(), offline outbox).
- `src/components/`: one screen per file. `src/app/`: thin pages and API routes.

## UI
See `.claude/rules/ui.md`. Custom CSS in `globals.css` must stay inside `@layer base` / `@layer components`,
or it will override Tailwind classes again.
