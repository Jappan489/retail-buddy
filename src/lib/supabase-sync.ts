export type SupabaseConfig = {
  url: string;
  anonKey: string;
};

const DEFAULT_SUPA_URL = "https://jpvkpaqiyhngpnjfcikv.supabase.co";
const DEFAULT_SUPA_KEY = "sb_publishable_a3DlD5Ywys6plXDdQuI3FQ_29uZLIfg";

const KEY_URL = "rb_supa_url";
const KEY_ANON = "rb_supa_anon";

export function getSupabaseConfig(): SupabaseConfig {
  const envUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const envKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  if (typeof localStorage === "undefined") {
    return {
      url: envUrl || DEFAULT_SUPA_URL,
      anonKey: envKey || DEFAULT_SUPA_KEY,
    };
  }
  return {
    url: (localStorage.getItem(KEY_URL) || envUrl || DEFAULT_SUPA_URL)
      .trim()
      .replace(/\/+$/, ""),
    anonKey: (localStorage.getItem(KEY_ANON) || envKey || DEFAULT_SUPA_KEY).trim(),
  };
}

export function saveSupabaseConfig(url: string, anonKey: string) {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(KEY_URL, url.trim().replace(/\/+$/, ""));
  localStorage.setItem(KEY_ANON, anonKey.trim());
}

export function hasSupabaseConfig(cfg = getSupabaseConfig()): boolean {
  return Boolean(cfg.url && cfg.anonKey);
}

function headers(cfg: SupabaseConfig, extra?: Record<string, string>) {
  return {
    apikey: cfg.anonKey,
    ...(cfg.anonKey.startsWith("eyJ")
      ? { Authorization: `Bearer ${cfg.anonKey}` }
      : {}),
    "Content-Type": "application/json",
    ...extra,
  };
}

export async function publishCatalogSupabase(
  cfg: SupabaseConfig,
  payload: {
    code: string;
    shop: {
      name: string;
      tagline: string;
      address: string;
      city: string;
      phone: string;
      whatsapp: string;
      hours: string;
    };
    products: Array<{
      id: string;
      code: string;
      name: string;
      unitPrice: number;
      mrp?: number | null;
      quantity: number;
    }>;
  },
) {
  const res = await fetch(`${cfg.url}/rest/v1/public_shop_config`, {
    method: "POST",
    headers: headers(cfg, { Prefer: "resolution=merge-duplicates" }),
    body: JSON.stringify({
      shop_code: payload.code || "DEFAULT",
      shop_name: payload.shop.name,
      tagline: payload.shop.tagline,
      address: payload.shop.address,
      city: payload.shop.city,
      phone: payload.shop.phone,
      whatsapp: payload.shop.whatsapp,
      hours: payload.shop.hours,
      products_json: JSON.stringify(payload.products),
      updated_at: new Date().toISOString(),
    }),
  });
  if (!res.ok) throw new Error(`Supabase publish failed (${res.status})`);
}

export type RemoteOrder = {
  id: string;
  shopCode: string;
  customerName: string;
  customerPhone: string;
  note: string;
  fulfillment: "pickup" | "delivery";
  lines: Array<{
    productCode: string;
    productName: string;
    quantity: number;
    unitPrice: number;
  }>;
  total: number;
  status: string;
  createdAt: string;
};

export async function fetchOrdersSupabase(
  cfg: SupabaseConfig,
  shopCode: string,
): Promise<RemoteOrder[]> {
  const code = (shopCode || "DEFAULT").trim().toUpperCase();
  const res = await fetch(
    `${cfg.url}/rest/v1/public_shop_order?or=(shop_code.eq.${encodeURIComponent(code)},shop_code.eq.DEFAULT)&order=created_at.desc&limit=50`,
    { headers: headers(cfg) },
  );
  if (!res.ok) throw new Error(`Supabase fetch failed (${res.status})`);
  const rows = (await res.json()) as Array<{
    id: string;
    shop_code: string;
    customer_name: string;
    customer_phone: string;
    note: string;
    fulfillment: string;
    lines_json: string;
    total: number;
    status: string;
    created_at: string;
  }>;
  return rows.map((r) => {
    let lines: RemoteOrder["lines"] = [];
    try {
      lines = JSON.parse(r.lines_json) as RemoteOrder["lines"];
    } catch {
      lines = [];
    }
    return {
      id: r.id,
      shopCode: r.shop_code,
      customerName: r.customer_name,
      customerPhone: r.customer_phone,
      note: r.note,
      fulfillment: r.fulfillment === "delivery" ? "delivery" : "pickup",
      lines,
      total: Number(r.total) || 0,
      status: r.status,
      createdAt: r.created_at,
    };
  });
}

export async function updateOrderStatusSupabase(
  cfg: SupabaseConfig,
  id: string,
  status: string,
) {
  const res = await fetch(
    `${cfg.url}/rest/v1/public_shop_order?id=eq.${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: headers(cfg),
      body: JSON.stringify({ status }),
    },
  );
  if (!res.ok) throw new Error(`Supabase update failed (${res.status})`);
}
