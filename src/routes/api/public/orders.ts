import { createFileRoute } from "@tanstack/react-router";
import { getSql } from "@/lib/db";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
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

async function ensureOrdersTable() {
  const sql = await getSql();
  await sql`
    create table if not exists public_shop_order (
      id text primary key,
      shop_code text not null,
      customer_name text not null,
      customer_phone text not null default '',
      note text not null default '',
      fulfillment text not null default 'pickup',
      lines_json text not null default '[]',
      total numeric not null default 0,
      status text not null default 'new',
      created_at timestamptz not null default now()
    )
  `;
  return sql;
}

export const Route = createFileRoute("/api/public/orders")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS_HEADERS }),
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url);
          const code = (url.searchParams.get("code") || "").trim().toUpperCase();
          const phone = (url.searchParams.get("phone") || "").replace(/\D/g, "");
          const sql = await ensureOrdersTable();

          type OrderRow = {
            id: string;
            shop_code: string;
            customer_name: string;
            customer_phone: string;
            note: string;
            fulfillment: string;
            lines_json: string;
            total: string;
            status: string;
            created_at: string;
          };

          let rows: OrderRow[];
          if (phone) {
            rows = await sql<OrderRow>`
              select * from public_shop_order
              where regexp_replace(customer_phone, '\D', '', 'g') like ${"%" + phone.slice(-10)}
              order by created_at desc
              limit 50
            `;
          } else if (code && code !== "ALL") {
            rows = await sql<OrderRow>`
              select * from public_shop_order
              where shop_code = ${code} or shop_code = 'DEFAULT'
              order by created_at desc
              limit 50
            `;
          } else {
            rows = await sql<OrderRow>`
              select * from public_shop_order
              order by created_at desc
              limit 50
            `;
          }

          const orders = rows.map((r) => {
            let lines: unknown[] = [];
            try {
              lines = JSON.parse(r.lines_json) as unknown[];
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

          return jsonResponse({ orders });
        } catch (err) {
          return jsonResponse(
            { error: err instanceof Error ? err.message : "Failed to load orders" },
            500,
          );
        }
      },
      POST: async ({ request }) => {
        try {
          const body = (await request.json()) as {
            shopCode?: string;
            customerName?: string;
            customerPhone?: string;
            note?: string;
            fulfillment?: "pickup" | "delivery";
            lines?: Array<{
              productCode: string;
              productName: string;
              quantity: number;
              unitPrice: number;
            }>;
            total?: number;
          };

          const lines = body.lines ?? [];
          if (!lines.length) {
            return jsonResponse({ error: "Cart is empty" }, 400);
          }

          const id = `ORD-${Date.now().toString(36).toUpperCase()}`;
          const shopCode = (body.shopCode || "DEFAULT").trim().toUpperCase();
          const customerName = (body.customerName || "Customer").trim();
          const customerPhone = (body.customerPhone || "").trim();
          const note = (body.note || "").trim();
          const fulfillment = body.fulfillment === "delivery" ? "delivery" : "pickup";
          const total =
            Number(body.total) ||
            lines.reduce((s, l) => s + Number(l.quantity) * Number(l.unitPrice), 0);

          const sql = await ensureOrdersTable();
          await sql`
            insert into public_shop_order (
              id, shop_code, customer_name, customer_phone, note, fulfillment, lines_json, total, status
            ) values (
              ${id},
              ${shopCode},
              ${customerName},
              ${customerPhone},
              ${note},
              ${fulfillment},
              ${JSON.stringify(lines)},
              ${total},
              'new'
            )
          `;

          return jsonResponse({ ok: true, id, status: "new" }, 201);
        } catch (err) {
          return jsonResponse(
            { error: err instanceof Error ? err.message : "Failed to place order" },
            500,
          );
        }
      },
      PATCH: async ({ request }) => {
        try {
          const body = (await request.json()) as {
            id?: string;
            status?: string;
          };
          if (!body.id || !body.status) {
            return jsonResponse({ error: "id and status are required" }, 400);
          }
          const sql = await ensureOrdersTable();
          await sql`
            update public_shop_order
            set status = ${body.status}
            where id = ${body.id}
          `;
          return jsonResponse({ ok: true });
        } catch (err) {
          return jsonResponse(
            { error: err instanceof Error ? err.message : "Failed to update order" },
            500,
          );
        }
      },
    },
  },
});
