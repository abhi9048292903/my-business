export type Shop = {
  id: string;
  business_name: string;
  mobile: string;
  upi_vpa: string;
  gstin: string | null;
  address: string | null;
  webhook_secret: string;
  printer_width: string;
  business_type?: string;
};

export type CatalogItem = {
  id: string;
  name: string;
  barcode: string | null;
  category_id: string | null;
  category_name?: string | null;
  unit: string;
  price_paise: number;
  gst_rate: number;
  stock_qty: number;
  low_stock_qty: number;
  track_stock?: number;
  item_type?: "product" | "service";
  skills?: string | null;
  service_type?: string | null;
};

export type Category = { id: string; name: string };

export type Party = {
  id: string;
  name: string;
  mobile: string | null;
  balance_paise: number;
};

export type BillLineView = {
  name: string;
  qty: number;
  unit?: string | null;
  line_total_paise: number;
  note?: string | null;
  gst_rate?: number;
};

export type BillView = {
  id: string;
  number: string;
  status: string;
  payment_mode: string;
  gst_mode: string;
  subtotal_paise: number;
  discount_paise: number;
  tax_paise: number;
  total_paise: number;
  upi_uri: string | null;
  customer_name?: string | null;
  notes?: string | null;
  created_at: string;
  utr?: string | null;
  local?: boolean;
  lines: BillLineView[];
};

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
  }
}

/**
 * JSON fetch helper. A 401 (logged out or session expired) sends the user to
 * /login; a NO_BUSINESS answer sends them to /setup. Auth endpoints handle their
 * own errors, so they are not redirected.
 */
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string; code?: string };
  if (!response.ok) {
    if (typeof window !== "undefined" && !path.startsWith("/api/auth/")) {
      if (response.status === 401 && window.location.pathname !== "/login") window.location.replace("/login");
      if (data.code === "NO_BUSINESS" && window.location.pathname !== "/setup") window.location.replace("/setup");
    }
    throw new ApiError(data.error || "Request failed", response.status, data.code);
  }
  return data;
}

export type Business = {
  id: string;
  business_name: string;
  business_type: string;
  upi_vpa: string;
  role: string;
};

export type Me = {
  user: { id: string; mobile: string; name: string | null };
  businesses: Business[];
  activeMerchantId: string | null;
};

/** Drops everything cached for the open business (catalog, profile). */
export function forgetShop() {
  localStorage.removeItem("hisaab-merchant");
  localStorage.removeItem("hisaab-catalog");
}

export function rememberShop(shop: Shop) {
  // A different business is now open: its catalog must not be mixed with the last one's.
  if (rememberedShop()?.id !== shop.id) localStorage.removeItem("hisaab-catalog");
  localStorage.setItem("hisaab-merchant", JSON.stringify(shop));
  localStorage.setItem("hisaab-print", shop.printer_width || "58");
  document.documentElement.dataset.print = shop.printer_width || "58";
}

export function rememberedShop(): Shop | null {
  try {
    const raw = localStorage.getItem("hisaab-merchant");
    return raw ? (JSON.parse(raw) as Shop) : null;
  } catch {
    return null;
  }
}
