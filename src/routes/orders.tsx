import { useCallback, useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Cloud, RefreshCw, UploadCloud } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/app-shell";
import { PageGuide } from "@/components/page-guide";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useStockStore } from "@/lib/store";
import { formatINR } from "@/lib/utils";
import { useT } from "@/lib/i18n-context";
import { encodeOrder } from "@/lib/shop-order";
import {
  fetchOrdersSupabase,
  getSupabaseConfig,
  hasSupabaseConfig,
  publishCatalogSupabase,
  saveSupabaseConfig,
  updateOrderStatusSupabase,
} from "@/lib/supabase-sync";

export const Route = createFileRoute("/orders")({
  component: OrdersPage,
});

function OrdersPage() {
  const { t } = useT();
  const orders = useStockStore((s) => s.shopOrders);
  const shop = useStockStore((s) => s.shop);
  const shopCode = useStockStore((s) => s.shopCode);
  const products = useStockStore((s) => s.products);
  const importShopOrder = useStockStore((s) => s.importShopOrder);
  const setStatus = useStockStore((s) => s.setShopOrderStatus);
  const bill = useStockStore((s) => s.billShopOrder);
  const [raw, setRaw] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [showCloud, setShowCloud] = useState(() => !hasSupabaseConfig());
  const [supaUrl, setSupaUrl] = useState(() => getSupabaseConfig().url);
  const [supaKey, setSupaKey] = useState(() => getSupabaseConfig().anonKey);

  const publishCatalog = useCallback(async () => {
    const payload = {
      code: shopCode || "DEFAULT",
      shop: {
        name: shop.name,
        tagline: shop.tagline,
        address: shop.address,
        city: shop.city,
        phone: shop.phone,
        whatsapp: shop.whatsapp,
        hours: shop.hours,
      },
      products: products.map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        unitPrice: p.unitPrice,
        mrp: p.mrp,
        quantity: p.quantity,
      })),
    };
    try {
      const cfg = getSupabaseConfig();
      if (hasSupabaseConfig(cfg)) {
        await publishCatalogSupabase(cfg, payload);
        toast.success("Catalog published to Supabase for Customer APK");
        return;
      }
      const res = await fetch("/api/public/shop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) toast.success("Catalog published to Customer App");
    } catch {
      toast.error("Could not publish catalog");
    }
  }, [shopCode, shop, products]);

  const syncOrders = useCallback(
    async (silent = false) => {
      setSyncing(true);
      try {
        const cfg = getSupabaseConfig();
        let remoteList: Array<{
          id: string;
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
        }> = [];

        if (hasSupabaseConfig(cfg)) {
          remoteList = await fetchOrdersSupabase(cfg, shopCode || "DEFAULT");
        } else {
          const res = await fetch(
            `/api/public/orders?code=${encodeURIComponent(shopCode || "DEFAULT")}`,
          );
          if (!res.ok) return;
          const data = (await res.json()) as { orders?: typeof remoteList };
          remoteList = data.orders ?? [];
        }

        let added = 0;
        const existingNotes = new Set(
          useStockStore.getState().shopOrders.map((o) => `${o.customerName}|${o.total}|${o.lines.length}`),
        );
        for (const remote of remoteList) {
          if (remote.status === "cancelled" || remote.status === "billed") continue;
          const sig = `${remote.customerName}|${remote.total}|${remote.lines.length}`;
          if (existingNotes.has(sig)) continue;
          const token = encodeOrder({
            v: 1,
            name: remote.customerName,
            phone: remote.customerPhone,
            note: `[${remote.id}] ${remote.note}`.trim(),
            fulfill: remote.fulfillment,
            lines: remote.lines,
            total: remote.total,
          });
          const imported = importShopOrder(token);
          if (imported.ok) {
            existingNotes.add(sig);
            added += 1;
          }
        }
        if (!silent) {
          toast.success(
            added > 0
              ? `Synced ${added} new customer order(s)`
              : "Orders are up to date",
          );
        }
      } catch {
        if (!silent) toast.error("Could not sync live orders");
      } finally {
        setSyncing(false);
      }
    },
    [shopCode, importShopOrder],
  );

  useEffect(() => {
    void syncOrders(true);
    const id = setInterval(() => void syncOrders(true), 15000);
    return () => clearInterval(id);
  }, [syncOrders]);

  const syncRemoteStatus = async (note: string | null | undefined, status: string) => {
    const m = note?.match(/\[(ORD-[A-Z0-9]+)\]/);
    if (!m?.[1]) return;
    try {
      const cfg = getSupabaseConfig();
      if (hasSupabaseConfig(cfg)) {
        await updateOrderStatusSupabase(cfg, m[1], status);
        return;
      }
      await fetch("/api/public/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: m[1], status }),
      });
    } catch {
      /* non-fatal */
    }
  };

  const paste = () => {
    const res = importShopOrder(raw);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setRaw("");
    toast.success(t("ord.imported"));
  };

  return (
    <AppShell title={t("ord.title")} subtitle={t("ord.sub")}>
      <div className="space-y-3.5 fade-in">
        <PageGuide text={t("guide.orders")} />

        <div className="grid grid-cols-3 gap-2">
          <Button
            variant="secondary"
            className="gap-1.5"
            onClick={() => void syncOrders(false)}
            disabled={syncing}
          >
            <RefreshCw className={`size-4 ${syncing ? "animate-spin" : ""}`} />
            Sync Orders
          </Button>
          <Button
            variant="outline"
            className="gap-1.5"
            onClick={() => void publishCatalog()}
          >
            <UploadCloud className="size-4" />
            Publish
          </Button>
          <Button
            variant="outline"
            className="gap-1.5"
            onClick={() => setShowCloud((v) => !v)}
          >
            <Cloud className="size-4" />
            Cloud
          </Button>
        </div>

        {showCloud ? (
          <Card className="border-primary/25 bg-primary-dim/30">
            <CardContent className="space-y-2.5 py-4">
              <p className="text-xs font-bold text-fg">
                Supabase Cloud Sync (connects Shop APK ↔ Customer APK)
              </p>
              <Input
                value={supaUrl}
                onChange={(e) => setSupaUrl(e.target.value)}
                placeholder="https://xxxxx.supabase.co"
              />
              <Input
                value={supaKey}
                onChange={(e) => setSupaKey(e.target.value)}
                placeholder="Supabase Anon Public Key"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-muted">
                  Shop Code: <strong className="text-fg">{shopCode || "DEFAULT"}</strong>
                </span>
                <Button
                  size="sm"
                  onClick={() => {
                    saveSupabaseConfig(supaUrl, supaKey);
                    setShowCloud(false);
                    toast.success("Supabase connected! Tap Publish & Sync Orders.");
                  }}
                >
                  Save Cloud Keys
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : null}
        <Card className="border-0">
          <CardContent className="space-y-2 py-4">
            <p className="text-sm text-muted">{t("ord.pasteHint")}</p>
            <textarea
              value={raw}
              onChange={(e) => setRaw(e.target.value)}
              rows={4}
              className="w-full rounded-[var(--radius-md)] border border-border bg-elevated px-3 py-2 font-mono text-xs"
              placeholder="SS1.eyJ2IjoxLC4uLi or full WhatsApp text"
            />
            <Button className="w-full" onClick={paste}>
              {t("ord.import")}
            </Button>
          </CardContent>
        </Card>

        {orders.length === 0 ? (
          <p className="rounded-[var(--radius-xl)] border border-dashed border-border px-4 py-8 text-center text-sm text-muted">
            {t("ord.empty")}
          </p>
        ) : (
          <ul className="space-y-2">
            {orders.map((o) => (
              <li key={o.id}>
                <Card className="border-0">
                  <CardContent className="space-y-2 py-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-fg">{o.customerName}</p>
                        <p className="text-xs text-muted">
                          {o.customerPhone || "—"} · {o.fulfillment} · {o.status}
                        </p>
                      </div>
                      <p className="tabular font-semibold">{formatINR(o.total)}</p>
                    </div>
                    <ul className="text-xs text-muted">
                      {o.lines.map((l) => (
                        <li key={l.productCode}>
                          {l.productName} × {l.quantity}
                        </li>
                      ))}
                    </ul>
                    {o.status !== "billed" && o.status !== "cancelled" ? (
                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          variant="secondary"
                          onClick={() => {
                            const res = bill(o.id);
                            if (!res.ok) toast.error(res.error);
                            else {
                              toast.success(res.billNo);
                              void syncRemoteStatus(o.note, "billed");
                            }
                          }}
                        >
                          {t("ord.bill")}
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => {
                            setStatus(o.id, "cancelled");
                            void syncRemoteStatus(o.note, "cancelled");
                          }}
                        >
                          {t("common.cancel")}
                        </Button>
                      </div>
                    ) : o.saleId ? (
                      <Link to="/bills/$saleId" params={{ saleId: o.saleId }}>
                        <Button variant="outline" className="w-full">
                          {t("bills.openPrint")}
                        </Button>
                      </Link>
                    ) : null}
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>
    </AppShell>
  );
}
