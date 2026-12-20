---
name: release-check
description: Checklist to run before deploying Hisaab to production. Use when asked to release, deploy, or go live.
disable-model-invocation: true
---
# Release check

Run each step and report pass/fail. Stop at the first failure and explain it.

1. `git status`: nothing unexpected; `data/` and secrets are not tracked.
2. `npx tsc --noEmit`, `npm test`, `npx next build` all pass.
3. Production env is set: `AUTH_SECRET` (long and random), `OTP_PROVIDER` is not `console`, provider keys present,
   `NODE_ENV=production`.
4. Migration tested on a copy of the production database (`user_version` = current `SCHEMA_VERSION`, `PRAGMA foreign_key_check` clean).
5. Backups are running and a restore has been tried.
6. Smoke test on the live URL: login with OTP, create bill, UPI QR shows correct amount, public /pay link opens, logout.
7. Use the `reviewer` agent on the changes since the last release.
