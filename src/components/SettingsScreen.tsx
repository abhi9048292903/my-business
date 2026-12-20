"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, forgetShop, rememberShop, type Me, type Shop } from "@/lib/client/types";

const THEMES = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "contrast", label: "Sunlight" },
];

const BUSINESS_TYPES = [
  { id: "freelance", label: "Freelance & Consulting" },
  { id: "staffing", label: "Human Resources & Staffing" },
  { id: "retail", label: "Retail & Goods" },
  { id: "hybrid", label: "Hybrid (Services & Goods)" },
];

export function SettingsScreen() {
  const [shop, setShop] = useState<Shop | null>(null);
  const [message, setMessage] = useState("");
  const [theme, setTheme] = useState("light");
  const [presetBusy, setPresetBusy] = useState(false);
  const [presetMode, setPresetMode] = useState<"append" | "replace">("append");
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    api<{ merchant: Shop }>("/api/merchant").then((data) => setShop(data.merchant)).catch(() => {});
    api<Me>("/api/auth/me").then(setMe).catch(() => {});
    setTheme(document.documentElement.dataset.theme || "light");
  }, []);

  if (!shop) return <p>Loading shop…</p>;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!shop) return;
    const data = await api<{ merchant: Shop }>("/api/merchant", {
      method: "PATCH",
      body: JSON.stringify({
        businessName: shop.business_name,
        mobile: shop.mobile,
        upiVpa: shop.upi_vpa,
        gstin: shop.gstin || "",
        address: shop.address || "",
        printerWidth: shop.printer_width,
        businessType: shop.business_type || "retail",
      }),
    });
    rememberShop(data.merchant);
    setShop(data.merchant);
    setMessage("Business profile saved successfully.");
  }

  async function applyPreset(type: string) {
    if (!confirm(`Are you sure you want to ${presetMode} ${type} services to your catalog?`)) return;
    setPresetBusy(true);
    setMessage("");
    try {
      const res = await api<{ success: boolean; stats: { itemsCount: number; categoriesCount: number } }>(
        "/api/catalog/preset",
        {
          method: "POST",
          body: JSON.stringify({ businessType: type, mode: presetMode }),
        }
      );
      setMessage(`Added ${res.stats.itemsCount} catalog items & ${res.stats.categoriesCount} categories for ${type}!`);
      // Update local storage catalog cache
      const freshCatalog = await api("/api/items");
      localStorage.setItem("hisaab-catalog", JSON.stringify(freshCatalog));
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed to load preset");
    } finally {
      setPresetBusy(false);
    }
  }

  async function switchBusiness(merchantId: string) {
    await api("/api/auth/switch", { method: "POST", body: JSON.stringify({ merchantId }) });
    forgetShop();
    window.location.assign("/");
  }

  async function logout() {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    forgetShop();
    window.location.assign("/login");
  }

  function chooseTheme(next: string) {
    setTheme(next);
    document.documentElement.dataset.theme = next;
    localStorage.setItem("hisaab-theme", next);
  }

  const origin = typeof window === "undefined" ? "" : window.location.origin;

  return (
    <div className="mx-auto max-w-lg pb-10">
      <p className="text-xs font-bold uppercase tracking-[0.16em] muted">Business Configuration</p>
      <h1 className="font-display text-4xl">Settings</h1>

      <div className="surface mt-4 grid gap-2 p-4">
        <div className="flex items-center justify-between">
          <p className="font-semibold">Your businesses</p>
          {me ? <p className="text-xs muted">+91 {me.user.mobile}</p> : null}
        </div>
        {me?.businesses.map((business) => {
          const open = business.id === shop.id;
          return (
            <button
              key={business.id}
              type="button"
              disabled={open}
              onClick={() => switchBusiness(business.id)}
              className={`rounded-2xl border p-3 text-left ${open ? "border-[var(--ink)] ring-1 ring-[var(--ink)]" : "border-[var(--line)]"}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-sm">{business.business_name}</span>
                <span className="text-xs font-bold muted">{open ? "Open now" : "Switch"}</span>
              </div>
              <p className="text-xs muted">{BUSINESS_TYPES.find((type) => type.id === business.business_type)?.label || business.business_type}</p>
            </button>
          );
        })}
        <Link href="/setup" className="btn btn-ghost text-sm">+ Add another business</Link>
        <button type="button" className="btn btn-ghost text-sm" onClick={logout}>Log out</button>
      </div>

      <form onSubmit={save} className="mt-4 grid gap-3">
        <div>
          <label className="text-sm font-semibold">What kind of business is this?</label>
          <div className="mt-1 grid grid-cols-2 gap-2">
            {BUSINESS_TYPES.map((type) => (
              <button
                key={type.id}
                type="button"
                className="pill h-auto min-h-12 whitespace-normal rounded-2xl px-3 py-2 text-center text-xs font-bold leading-tight"
                aria-pressed={(shop.business_type || "retail") === type.id}
                onClick={() => setShop({ ...shop, business_type: type.id })}
              >
                {type.label}
              </button>
            ))}
          </div>
        </div>

        <label className="text-sm font-semibold">Business name
          <input className="field mt-1" value={shop.business_name} onChange={(event) => setShop({ ...shop, business_name: event.target.value })} />
        </label>
        <label className="text-sm font-semibold">Business contact mobile <span className="font-normal muted">(printed on bills)</span>
          <input className="field mt-1" value={shop.mobile} onChange={(event) => setShop({ ...shop, mobile: event.target.value })} />
        </label>
        <label className="text-sm font-semibold">UPI ID <span className="font-normal muted">(payments from bill QR codes go here)</span>
          <input className="field mt-1" value={shop.upi_vpa} onChange={(event) => setShop({ ...shop, upi_vpa: event.target.value })} />
        </label>
        <label className="text-sm font-semibold">GSTIN <span className="font-normal muted">(optional, shown on tax invoices)</span>
          <input className="field mt-1" value={shop.gstin || ""} onChange={(event) => setShop({ ...shop, gstin: event.target.value })} />
        </label>
        <label className="text-sm font-semibold">Address
          <input className="field mt-1" value={shop.address || ""} onChange={(event) => setShop({ ...shop, address: event.target.value })} />
        </label>
        <div className="flex gap-2">
          {["58", "80"].map((width) => (
            <button key={width} type="button" className="pill" aria-pressed={shop.printer_width === width} onClick={() => setShop({ ...shop, printer_width: width })}>
              {width} mm print
            </button>
          ))}
        </div>
        <button className="btn btn-primary" type="submit">Save changes</button>
      </form>

      {/* Catalog & Service Presets */}
      <div className="surface mt-6 p-4">
        <p className="font-semibold text-base">Ready-made catalogs</p>
        <p className="text-xs muted mt-1">
          Start faster: add a ready list of common items or services, then edit prices to match yours.
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold">When loading:</span>
          <button
            type="button"
            className="pill text-xs"
            aria-pressed={presetMode === "append"}
            onClick={() => setPresetMode("append")}
          >
            Keep my items
          </button>
          <button
            type="button"
            className="pill text-xs"
            aria-pressed={presetMode === "replace"}
            onClick={() => setPresetMode("replace")}
          >
            Replace my items
          </button>
        </div>

        <div className="mt-3 grid gap-2">
          <button
            type="button"
            disabled={presetBusy}
            onClick={() => applyPreset("freelance")}
            className="btn btn-ghost h-auto justify-between gap-3 rounded-2xl px-3 py-2 text-left text-sm"
          >
            <span>+ Load Freelance Services (Web Dev, UI/UX, SEO, Consulting)</span>
            <span className="shrink-0 text-xs font-bold muted">hr / project</span>
          </button>
          <button
            type="button"
            disabled={presetBusy}
            onClick={() => applyPreset("staffing")}
            className="btn btn-ghost h-auto justify-between gap-3 rounded-2xl px-3 py-2 text-left text-sm"
          >
            <span>+ Load Human Resources & Staffing (Engineers, DevOps, Trades)</span>
            <span className="shrink-0 text-xs font-bold muted">month / day</span>
          </button>
          <button
            type="button"
            disabled={presetBusy}
            onClick={() => applyPreset("retail")}
            className="btn btn-ghost h-auto justify-between gap-3 rounded-2xl px-3 py-2 text-left text-sm"
          >
            <span>+ Load Retail / Grocery Goods</span>
            <span className="shrink-0 text-xs font-bold muted">pcs / kg</span>
          </button>
        </div>
      </div>

      <div className="mt-6">
        <p className="text-sm font-semibold">Theme</p>
        <div className="mt-2 flex gap-2">
          {THEMES.map((entry) => (
            <button key={entry.id} type="button" className="pill" aria-pressed={theme === entry.id} onClick={() => chooseTheme(entry.id)}>{entry.label}</button>
          ))}
        </div>
      </div>

      <div className="surface mt-6 grid gap-2 p-4 text-sm">
        <p className="font-semibold">Payment webhook</p>
        <p className="muted">Your bank or SMS forwarder posts here with header <span className="font-bold">x-webhook-secret</span>. The UPI PIN is never stored.</p>
        <code className="break-all">{origin}/api/webhooks/upi</code>
        <code className="break-all">{origin}/api/webhooks/sms</code>
        <code className="break-all">{shop.webhook_secret}</code>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => navigator.clipboard.writeText(shop.webhook_secret).then(() => setMessage("Secret copied"))}
        >
          Copy secret
        </button>
      </div>
      {message ? <p className="mt-3 font-semibold text-emerald-600">{message}</p> : null}
    </div>
  );
}
