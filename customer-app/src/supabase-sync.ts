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
  return {
    url: (localStorage.getItem(KEY_URL) || envUrl || DEFAULT_SUPA_URL)
      .trim()
      .replace(/\/+$/, ""),
    anonKey: (localStorage.getItem(KEY_ANON) || envKey || DEFAULT_SUPA_KEY).trim(),
  };
}

export function saveSupabaseConfig(url: string, anonKey: string) {
  localStorage.setItem(KEY_URL, url.trim().replace(/\/+$/, ""));
  localStorage.setItem(KEY_ANON, anonKey.trim());
}

export function hasSupabaseConfig(cfg = getSupabaseConfig()): boolean {
  return Boolean(cfg.url && cfg.anonKey);
}

function headers(cfg: SupabaseConfig) {
  return {
    apikey: cfg.anonKey,
    ...(cfg.anonKey.startsWith("eyJ")
      ? { Authorization: `Bearer ${cfg.anonKey}` }
      : {}),
    "Content-Type": "application/json",
  };
}

export async function fetchShopSupabase(cfg: SupabaseConfig, shopCode: string) {
  const code = (shopCode || "DEFAULT").trim().toUpperCase();
  let res = await fetch(
    `${cfg.url}/rest/v1/public_shop_config?shop_code=eq.${encodeURIComponent(code)}&limit=1`,
    { headers: headers(cfg) },
  );
  if (!res.ok) throw new Error(`Supabase shop fetch failed (${res.status})`);
  let rows = (await res.json()) as Array<{
    shop_code: string;
    shop_name: string;
    tagline: string;
    address: string;
    city: string;
    phone: string;
    whatsapp: string;
    hours: string;
    products_json: string;
  }>;
  if (!rows.length) {
    res = await fetch(
      `${cfg.url}/rest/v1/public_shop_config?order=updated_at.desc&limit=1`,
      { headers: headers(cfg) },
    );
    if (res.ok) rows = (await res.json()) as typeof rows;
  }
  if (!rows.length) return null;
  const r = rows[0]!;
  let products: Array<{
    id: string;
    code: string;
    name: string;
    unitPrice: number;
    mrp?: number | null;
    quantity: number;
  }> = [];
  try {
    products = JSON.parse(r.products_json) as typeof products;
  } catch {
    products = [];
  }
  return {
    shop: {
      code: r.shop_code,
      name: r.shop_name,
      tagline: r.tagline,
      address: r.address,
      city: r.city,
      phone: r.phone,
      whatsapp: r.whatsapp,
      hours: r.hours,
    },
    products,
  };
}

export async function placeOrderSupabase(
  cfg: SupabaseConfig,
  payload: {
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
  },
) {
  const id = `ORD-${Date.now().toString(36).toUpperCase()}`;
  const res = await fetch(`${cfg.url}/rest/v1/public_shop_order`, {
    method: "POST",
    headers: headers(cfg),
    body: JSON.stringify({
      id,
      shop_code: (payload.shopCode || "DEFAULT").trim().toUpperCase(),
      customer_name: payload.customerName,
      customer_phone: payload.customerPhone,
      note: payload.note,
      fulfillment: payload.fulfillment,
      lines_json: JSON.stringify(payload.lines),
      total: payload.total,
      status: "new",
    }),
  });
  if (!res.ok) throw new Error(`Order failed (${res.status})`);
  return { ok: true, id };
}

export async function fetchCustomerOrdersSupabase(
  cfg: SupabaseConfig,
  phone: string,
) {
  const digits = phone.replace(/\D/g, "").slice(-10);
  if (!digits) return [];
  const res = await fetch(
    `${cfg.url}/rest/v1/public_shop_order?customer_phone=ilike.*${encodeURIComponent(digits)}*&order=created_at.desc&limit=50`,
    { headers: headers(cfg) },
  );
  if (!res.ok) return [];
  const rows = (await res.json()) as Array<{
    id: string;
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
    let lines: Array<{
      productCode: string;
      productName: string;
      quantity: number;
      unitPrice: number;
    }> = [];
    try {
      lines = JSON.parse(r.lines_json) as typeof lines;
    } catch {
      lines = [];
    }
    return {
      id: r.id,
      customerName: r.customer_name,
      customerPhone: r.customer_phone,
      note: r.note,
      fulfillment: (r.fulfillment === "delivery" ? "delivery" : "pickup") as
        | "pickup"
        | "delivery",
      lines,
      total: Number(r.total) || 0,
      status: r.status,
      createdAt: r.created_at,
    };
  });
}
