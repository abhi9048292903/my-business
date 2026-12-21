import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

process.env.HISAAB_DB = path.join(mkdtempSync(path.join(tmpdir(), "hisaab-auth-")), "t.db");

function cookieRequest(token: string) {
  return new Request("http://localhost/api/merchant", { headers: { cookie: `hisaab_session=${token}` } });
}

test("phone OTP login creates a user and a session", async () => {
  const auth = await import("../src/lib/auth.ts");
  assert.equal(auth.normalizeMobile("+91 98450 12345"), "9845012345");
  assert.equal(auth.normalizeMobile("09845012345"), "9845012345");
  assert.equal(auth.normalizeMobile("12345"), null);

  const sent = await auth.requestOtp("9845012345");
  assert.match(sent.devCode || "", /^\d{6}$/);
  await assert.rejects(() => auth.requestOtp("9845012345"), /wait/i);

  const wrong = sent.devCode === "000000" ? "111111" : "000000";
  assert.throws(() => auth.verifyOtp("9845012345", wrong), /Wrong code/);

  const { user, token, isNewUser } = auth.verifyOtp("9845012345", sent.devCode!);
  assert.equal(isNewUser, true);
  assert.equal(user.mobile, "9845012345");
  // A code works once only.
  assert.throws(() => auth.verifyOtp("9845012345", sent.devCode!), /expired/i);

  const session = auth.getSession(cookieRequest(token));
  assert.equal(session?.user.id, user.id);
  assert.equal(session?.activeMerchantId, null);
  assert.equal(auth.getSession(cookieRequest("forged")), null);
});

test("wrong codes lock out after five tries", async () => {
  const auth = await import("../src/lib/auth.ts");
  const sent = await auth.requestOtp("9000000001");
  const wrong = sent.devCode === "000000" ? "111111" : "000000";
  for (let i = 0; i < 5; i += 1) assert.throws(() => auth.verifyOtp("9000000001", wrong));
  assert.throws(() => auth.verifyOtp("9000000001", sent.devCode!), /Too many/);
});

test("one login runs several businesses and their data stays apart", async () => {
  const auth = await import("../src/lib/auth.ts");
  const billing = await import("../src/lib/billing.ts");
  const sent = await auth.requestOtp("9811111111");
  const { user, token } = auth.verifyOtp("9811111111", sent.devCode!);

  const shop = billing.createMerchant({ ownerUserId: user.id, businessName: "Kirana", mobile: user.mobile, upiVpa: "kirana@okaxis", businessType: "retail" });
  const studio = billing.createMerchant({ ownerUserId: user.id, businessName: "Design Studio", mobile: user.mobile, upiVpa: "studio@okaxis", businessType: "freelance" });
  assert.equal(billing.listUserMerchants(user.id).length, 2);

  // Each business got its own copy of the preset, with its own ids.
  const shopItems = billing.listItems(shop.id);
  const studioItems = billing.listItems(studio.id);
  assert.ok(shopItems.some((item) => item.name === "Sugar"));
  assert.ok(!studioItems.some((item) => item.name === "Sugar"));
  // Loading the retail preset into the studio does not touch the shop's rows.
  billing.applyCatalogPreset(studio.id, "retail", "append");
  const studioSugar = billing.listItems(studio.id).find((item) => item.name === "Sugar");
  const shopSugar = billing.listItems(shop.id).find((item) => item.name === "Sugar");
  assert.ok(studioSugar && shopSugar && studioSugar.id !== shopSugar.id);

  // Invoice numbers restart per business.
  const line = { itemId: shopSugar.id, name: "Sugar", qty: 1, unitPricePaise: 5200, gstRate: 5, unit: "kg" };
  const a = billing.createInvoice(shop.id, { paymentMode: "CASH", gstMode: "GST", lines: [line] });
  const b = billing.createInvoice(studio.id, { paymentMode: "CASH", gstMode: "GST", lines: [line] });
  assert.equal(a.number, b.number);
  // The studio bill used the shop's item id: billed, but the shop's stock is untouched.
  assert.equal(b.lines[0].item_id, null);
  assert.equal(billing.listItems(shop.id).find((item) => item.id === shopSugar.id)?.stock_qty, shopSugar.stock_qty - 1);

  // One business cannot read or cancel another's bills.
  assert.equal(billing.getInvoice(studio.id, a.id), undefined);
  assert.throws(() => billing.cancelInvoice(studio.id, a.id), /not found/);
  assert.equal(billing.listInvoices(studio.id).length, 1);

  // Webhook secrets pick the right business.
  assert.equal(billing.assertWebhookSecret(studio.webhook_secret).id, studio.id);
  assert.throws(() => billing.assertWebhookSecret("nope"), /Invalid/);

  // Switching is limited to businesses the user belongs to.
  const session = auth.getSession(cookieRequest(token))!;
  auth.setActiveMerchant(session, studio.id);
  assert.equal(auth.getSession(cookieRequest(token))?.activeMerchantId, studio.id);
  const sent2 = await auth.requestOtp("9822222222");
  const stranger = auth.verifyOtp("9822222222", sent2.devCode!);
  const strangerSession = auth.getSession(cookieRequest(stranger.token))!;
  assert.throws(() => auth.setActiveMerchant(strangerSession, shop.id), /access/);
});

test("a business made before login existed is claimed by its phone number", async () => {
  const auth = await import("../src/lib/auth.ts");
  const billing = await import("../src/lib/billing.ts");
  const legacy = billing.createMerchant({ businessName: "Old Shop", mobile: "9833333333", upiVpa: "old@okaxis", sampleCatalog: false });
  const sent = await auth.requestOtp("9833333333");
  const { user, token } = auth.verifyOtp("9833333333", sent.devCode!);
  assert.deepEqual(billing.listUserMerchants(user.id).map((m) => m.id), [legacy.id]);
  assert.equal(auth.getSession(cookieRequest(token))?.activeMerchantId, legacy.id);
});

test("demo screen OTP works in production and honours the allowlist", async () => {
  const auth = await import("../src/lib/auth.ts");
  const env = process.env as Record<string, string | undefined>;
  const saved = { NODE_ENV: env.NODE_ENV, AUTH_SECRET: env.AUTH_SECRET, OTP_PROVIDER: env.OTP_PROVIDER, OTP_SCREEN_ALLOWLIST: env.OTP_SCREEN_ALLOWLIST };
  try {
    env.NODE_ENV = "production";
    env.AUTH_SECRET = "test-secret-for-production-mode-check";
    env.OTP_PROVIDER = "console";
    await assert.rejects(() => auth.requestOtp("9000000101"), /OTP_PROVIDER/);

    env.OTP_PROVIDER = "screen";
    env.OTP_SCREEN_ALLOWLIST = "+91 90000 00102, 9000000103";
    const sent = await auth.requestOtp("9000000102");
    assert.match(sent.devCode || "", /^\d{6}$/);
    await assert.rejects(() => auth.requestOtp("9000000104"), /invited numbers only/);

    env.OTP_SCREEN_ALLOWLIST = "";
    assert.match((await auth.requestOtp("9000000105")).devCode || "", /^\d{6}$/);
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete env[key];
      else env[key] = value;
    }
  }
});
