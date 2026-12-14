import { createFileRoute } from "@tanstack/react-router";
import { getSql } from "@/lib/db";
import { defaultShop } from "@/lib/shop-defaults";

const FALLBACK_PRODUCTS = [
  { id: "p1", code: "MAGGI-70", name: "Maggi 2-Minute Noodles 70g", unitPrice: 14, mrp: 15, quantity: 42 },
  { id: "p2", code: "AMUL-MILK", name: "Amul Taaza Milk 500ml", unitPrice: 28, mrp: 29, quantity: 30 },
  { id: "p3", code: "TATA-SALT", name: "Tata Salt 1 kg", unitPrice: 28, mrp: 30, quantity: 50 },
  { id: "p4", code: "ATTA-5KG", name: "Aashirvaad Atta 5 kg", unitPrice: 245, mrp: 265, quantity: 18 },
  { id: "p5", code: "PARLE-G", name: "Parle-G Gold Biscuits", unitPrice: 10, mrp: 10, quantity: 64 },
  { id: "p6", code: "TATA-TEA", name: "Tata Tea Gold 250g", unitPrice: 155, mrp: 165, quantity: 22 },
];

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...CORS_HEADERS,
    },
  });
}

async function ensurePublicTables() {
  const sql = await getSql();
  await sql`
    create table if not exists public_shop_config (
      shop_code text primary key,
      shop_name text not null,
      tagline text not null default '',
      address text not null default '',
      city text not null default '',
      phone text not null default '',
      whatsapp text not null default '',
      hours text not null default '',
      products_json text not null default '[]',
      updated_at timestamptz not null default now()
    )
  `;
  return sql;
}

export const Route = createFileRoute("/api/public/shop")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS_HEADERS }),
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url);
          const code = (url.searchParams.get("code") || "DEFAULT").trim().toUpperCase();
          const sql = await ensurePublicTables();
          const rows = await sql<{
            shop_code: string;
            shop_name: string;
            tagline: string;
            address: string;
            city: string;
            phone: string;
            whatsapp: string;
            hours: string;
            products_json: string;
            updated_at: string;
          }>`select * from public_shop_config where shop_code = ${code} limit 1`;

          const row =
            rows[0] ??
            (
              await sql<{
                shop_code: string;
                shop_name: string;
                tagline: string;
                address: string;
                city: string;
                phone: string;
                whatsapp: string;
                hours: string;
                products_json: string;
                updated_at: string;
              }>`select * from public_shop_config order by updated_at desc limit 1`
            )[0];

          if (!row) {
            const fallback = defaultShop();
            return jsonResponse({
              shop: {
                code,
                name: fallback.name,
                tagline: fallback.tagline,
                address: fallback.address,
                city: fallback.city,
                phone: fallback.phone,
                whatsapp: fallback.whatsapp,
                hours: fallback.hours,
              },
              products: FALLBACK_PRODUCTS,
            });
          }

          let products: unknown[] = [];
          try {
            products = JSON.parse(row.products_json) as unknown[];
          } catch {
            products = [];
          }

          return jsonResponse({
            shop: {
              code: row.shop_code,
              name: row.shop_name,
              tagline: row.tagline,
              address: row.address,
              city: row.city,
              phone: row.phone,
              whatsapp: row.whatsapp,
              hours: row.hours,
            },
            products,
          });
        } catch (err) {
          return jsonResponse(
            { error: err instanceof Error ? err.message : "Failed to load shop" },
            500,
          );
        }
      },
      POST: async ({ request }) => {
        try {
          const body = (await request.json()) as {
            code?: string;
            shop?: {
              name?: string;
              tagline?: string;
              address?: string;
              city?: string;
              phone?: string;
              whatsapp?: string;
              hours?: string;
            };
            products?: Array<{
              id: string;
              code: string;
              name: string;
              unitPrice: number;
              mrp?: number | null;
              quantity: number;
            }>;
          };

          const code = (body.code || "DEFAULT").trim().toUpperCase();
          const shop = body.shop ?? {};
          const productsJson = JSON.stringify(body.products ?? []);
          const sql = await ensurePublicTables();

          const fallback = defaultShop();
          await sql`
            insert into public_shop_config (
              shop_code, shop_name, tagline, address, city, phone, whatsapp, hours, products_json, updated_at
            ) values (
              ${code},
              ${shop.name || fallback.name},
              ${shop.tagline || ""},
              ${shop.address || ""},
              ${shop.city || ""},
              ${shop.phone || ""},
              ${shop.whatsapp || ""},
              ${shop.hours || ""},
              ${productsJson},
              now()
            )
            on conflict (shop_code) do update set
              shop_name = excluded.shop_name,
              tagline = excluded.tagline,
              address = excluded.address,
              city = excluded.city,
              phone = excluded.phone,
              whatsapp = excluded.whatsapp,
              hours = excluded.hours,
              products_json = excluded.products_json,
              updated_at = now()
          `;

          return jsonResponse({ ok: true, code });
        } catch (err) {
          return jsonResponse(
            { error: err instanceof Error ? err.message : "Failed to publish shop" },
            500,
          );
        }
      },
    },
  },
});
