# Hisaab

Mobile-first billing till and amount-locked UPI POS for small businesses, freelancers, agencies, and retail counters. Bill in seconds with locked UPI QR totals, offline khata ledgers, and support for physical inventory, freelance contracts, and human resource staffing placements.

## Run

```bash
npm install
npm test
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Log in with a mobile number and a 6-digit code. In development the code is shown on the login screen and printed in the server log. A new number then sets up its first business: type (Freelance, Human Resources & Staffing, Retail, or Hybrid), name and UPI ID. GSTIN and address are optional.

### Accounts and businesses

- One login (phone number) can own several businesses, for example a shop and a freelance practice. Each business has its own catalog, bills, invoice numbers, khata, purchases, UPI ID and webhook secret.
- Switch or add businesses in **Settings → Your businesses**.
- A business created before login existed belongs to whoever first logs in with the mobile number saved on it.

| Env var | Purpose |
| --- | --- |
| `AUTH_SECRET` | Required in production. Used to hash login codes. |
| `OTP_PROVIDER` | `console` (default, development only, refused in production). `screen` = **demo only**: shows the code on the login screen, also in production. Add a real SMS or WhatsApp provider in `src/lib/otp-provider.ts` before real customers use the app. |
| `OTP_SCREEN_ALLOWLIST` | With `OTP_PROVIDER=screen`: comma-separated mobiles that may log in (e.g. `9845012345,9000000000`). Empty = any number, so anyone with the link could log in as any number. |

### Business Types & Services
- **Freelance & Consulting**: Hourly (`hr`), daily (`day`), and fixed-project (`project`) deliverables for web development, UI/UX design, cloud architecture, and marketing.
- **Human Resources & Staffing**: Placement and contract billing for specialized human resources (e.g. Senior Frontend Engineer, DevOps Specialist, Certified Electricians, Data Technicians) billed per `month`, `day`, `shift`, or `resource`, with dedicated skill tagging.
- **Retail & Store**: Physical goods with barcode scanner, stock counts, and low-stock alerts.
- **Hybrid**: Mix of services and physical products.

## Layout

```
src/app/                  screens and API routes
src/app/api/              merchant, items, catalog presets, invoices, webhooks, khata, purchases, sync
src/components/           till, payment sheet, catalog & services, khata, settings
src/lib/schema.sql        SQLite schema
src/lib/billing.ts        invoices, stock, services, ledger, reconciliation
src/lib/pricing.ts        inclusive GST, line and bill discounts
src/lib/seed.ts           pre-seeded catalogs for freelance, staffing/HR, and retail
src/lib/offline (client)  IndexedDB outbox
data/hisaab.db            created on first run
```

## Money

Amounts are integer paise. Selling prices are tax-inclusive. In GST mode the till pulls CGST and SGST out of the line (half each, intra-state). Non-GST mode charges the same shelf price with no tax breakup. Services automatically default to standard 18% GST with unmanaged inventory (`track_stock = 0`).

## Data

| Table | Holds |
| --- | --- |
| `users`, `sessions`, `otp_codes` | Phone login. Codes and session tokens are stored only as hashes |
| `merchant`, `merchant_members` | Businesses and who can open them. Every other table has `merchant_id` |
| `merchant` columns | Shop name, mobile, UPI ID, GSTIN, business type, webhook secret, printer width |
| `categories`, `items` | Name, barcode, GST rate, stock, item type (`product` / `service`), skills, service type |
| `customers`, `ledger_entries` | Khata. Positive balance means the customer owes the business |
| `invoices`, `invoice_lines` | `UNPAID`, `PAID`, `CREDIT`, `CANCELLED` |
| `stock_movements` | Sale, purchase, cancel, manual count (physical goods only) |
| `purchases`, `purchase_lines` | Distributor bills after OCR review |
| `payment_events` | Webhook and SMS attempts |

## API

| Method | Path | Role |
| --- | --- | --- |
| `POST` | `/api/auth/otp` | `{ mobile }` sends a login code (30 s resend wait, 5 an hour) |
| `POST` | `/api/auth/verify` | `{ mobile, code }` logs in (5 tries per code) and sets an httpOnly session cookie |
| `GET` | `/api/auth/me` | Logged-in user, their businesses, the open one |
| `POST` | `/api/auth/switch` | `{ merchantId }` opens another of the user's businesses |
| `POST` | `/api/auth/logout` | Ends the session |
| `POST` | `/api/merchant` | Add a business to the logged-in user and open it |
| `GET`, `PATCH` | `/api/merchant` | Read or edit the open business |
| `POST` | `/api/catalog/preset` | Load / append service catalogs (freelance, staffing, retail) |
| `GET`, `POST` | `/api/items` | Catalog (items & services) |
| `PATCH`, `DELETE` | `/api/items/:id` | Edit or archive item / service |
| `POST` | `/api/invoices` | Price the cart, cut stock (if product), open UPI / cash / udhar |
| `GET` | `/api/invoices/:id` | Bill detail |
| `PATCH` | `/api/invoices/:id` | `{ "action": "cancel" }` restocks (if product) and reverses khata |
| `GET` | `/api/invoices/:id/pdf` | Thermal-width PDF with QR |
| `GET` | `/api/invoices/:id/events` | Server-sent payment status |
| `POST` | `/api/webhooks/upi` | `{ invoiceId, amountPaise, utr }` marks `PAID` only if the amount matches |
| `POST` | `/api/webhooks/sms` | `{ text }` parses a credit SMS |
| `POST` | `/api/voice/parse` | Speech transcript to catalog lines (supports hrs, days, months, resources) |
| `POST` | `/api/purchases` | `action: "parse"` or save stock |
| `POST` | `/api/sync` | Flush offline bills. Totals are recomputed |
| `GET`, `POST` | `/api/customers` and `/api/customers/:id/ledger` | Khata |
| `GET` | `/pay/:id`, `/api/pay/:id` | Public customer page: one bill, QR, and an `upi://` button. No login |

All other `/api` routes need a session and work on the open business. Webhooks find the business by its `x-webhook-secret`.

UPI payload shape: `upi://pay?pa=shop@okaxis&am=104.00&cu=INR&tn=INV1001&tr=INV1001`.

WhatsApp gets a link to `/pay/:id` (an `upi://` link is a poor fit for WhatsApp’s button URL). That page is the payment card: amount, QR, and **Pay with UPI**, which opens GPay, PhonePe, Paytm, or BHIM. If `WHATSAPP_TOKEN` is added later, `src/lib/whatsapp.ts` already builds the Cloud API interactive payload around that https link.

## Offline

The catalog is cached on the phone. If the network fails mid-bill, the bill is written to IndexedDB and a QR is still shown from the cached UPI ID. Coming back online posts `/api/sync`. `clientId` makes that retry safe. The service worker caches the app shell in production.

## Voice, scan, print

- Microphone uses the browser speech recognizer (`en-IN`), then the parser. A text box is there for the same sentences.
- Barcode uses the camera where `BarcodeDetector` exists, or a typed code. A USB scanner works in the search box.
- Purchase photos use Tesseract in the browser. Nothing is saved until the lines are confirmed. **Load sample distributor bill** shows the path without a camera.
- Print uses the 58 mm or 80 mm receipt. PDF is the same bill for sharing.

## Security notes

Every app screen and API needs a phone login, and each query is limited to a business the user belongs to. The webhook secret is shown in Settings to the business owner, who is the one who configures the bank. Run behind HTTPS in production (the session cookie is `Secure` there). Customer payment pages reveal only that one bill.
