---
paths:
  - "src/app/api/**"
  - "src/lib/**"
---
# API and server rules

- Start every route with `requireMerchant` (or `requireUser` before a business exists); pass `auth.merchantId` down.
- Export `runtime = "nodejs"` and `dynamic = "force-dynamic"` (node:sqlite needs Node).
- Read bodies with `readJson`, return errors with `jsonError(message, status)`. Never leak stack traces.
- Any id from the client must be looked up with `merchant_id = ?`. If it is not found, treat it as not found (404), not forbidden.
- Add a test in `tests/` for new logic, including a check that another business cannot read or change the data.
