import { useEffect, useMemo, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Calendar,
  Camera,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Package,
  ShoppingBag,
  TrendingUp,
  Trophy,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useShallow } from "zustand/react/shallow";
import { AppShell } from "@/components/app-shell";
import { PageGuide } from "@/components/page-guide";
import { HomeSearch } from "@/components/home-search";
import { ProductList } from "@/components/product-list";
import { StockBucketTabs } from "@/components/stock-bucket-tabs";
import { PaymentBadge } from "@/components/payment-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { bucketCounts, filterByBucket } from "@/lib/stock-buckets";
import { selectDashboard, useStockStore } from "@/lib/store";
import { toast } from "sonner";
import { addedTotal } from "@/lib/shop-migrate";
import type { StockBucket } from "@/lib/types";
import { formatDate, formatINR } from "@/lib/utils";
import { useT } from "@/lib/i18n-context";
import { FeatureSurface } from "@/components/feature-surface";
import { VoiceHint } from "@/components/voice-hint";
import { ExpiryPopup } from "@/components/expiry-popup";
import { isOnline, readQueue } from "@/lib/offline-queue";
import { remainingAmount } from "@/lib/payment";

export const Route = createFileRoute("/")({
  component: HomePage,
});

function HomePage() {
  const { t } = useT();
  const products = useStockStore((s) => s.products);
  const invoices = useStockStore((s) => s.invoices);
  const sales = useStockStore((s) => s.sales);
  const customers = useStockStore((s) => s.customers);
  const shop = useStockStore((s) => s.shop);
  const shopOrders = useStockStore((s) => s.shopOrders);
  const settings = useStockStore((s) => s.settings);
  const syncDemoData = useStockStore((s) => s.syncDemoData);
  const stats = useStockStore(useShallow(selectDashboard));
  const [bucket, setBucket] = useState<StockBucket>("current");
  const [chartRange, setChartRange] = useState<"week" | "month">("week");
  const [showMoney, setShowMoney] = useState(false);
  const [showActivity, setShowActivity] = useState(false);

  const counts = bucketCounts(products, settings);
  const filtered = filterByBucket(products, bucket, settings).slice(0, 3);
  const lowStockList = filterByBucket(products, "reorder", settings).slice(0, 4);
  const recentIn = invoices.filter((i) => i.kind === "stock_in").slice(0, 2);
  const recentSales = sales.slice(0, 4);

  const todayStr = new Date().toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  // Build Sales Overview series from real sales
  const salesChartData = useMemo(() => {
    const days = chartRange === "week" ? 7 : 14;
    const now = new Date();
    const rows: { day: string; sales: number }[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      const label =
        chartRange === "week"
          ? d.toLocaleDateString("en-US", { weekday: "short" })
          : d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
      const total = sales
        .filter((s) => s.createdAt.startsWith(iso))
        .reduce((sum, s) => sum + s.totalRevenue, 0);
      rows.push({ day: label, sales: Math.round(total) });
    }
    return rows;
  }, [sales, chartRange]);

  // Top selling products aggregated from sales lines
  const topSelling = useMemo(() => {
    const map = new Map<string, { name: string; code: string; units: number }>();
    for (const s of sales) {
      for (const line of s.lines) {
        const key = line.productCode || line.productName;
        const prev = map.get(key);
        if (prev) {
          prev.units += line.quantity;
        } else {
          map.set(key, {
            name: line.productName,
            code: line.productCode,
            units: line.quantity,
          });
        }
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.units - a.units)
      .slice(0, 4);
  }, [sales]);

  const maxTopUnits = topSelling[0]?.units || 1;

  return (
    <AppShell
      title={t("home.title")}
      subtitle={t("home.subtitle", {
        units: stats.totalUnits,
        skus: stats.skus,
      })}
    >
      <VoiceHint text={t("home.emptyHint")} />
      <div className="space-y-4 fade-in">
        <ExpiryPopup />

        {/* Welcome Header (Desktop + Tablet) */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[1.45rem] font-extrabold tracking-tight text-fg sm:text-[1.65rem]">
              Welcome back!
            </h1>
            <p className="text-[13px] text-muted">
              Here&apos;s what&apos;s happening at your store today.
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-border bg-surface px-3.5 py-1.5 text-[12px] font-semibold text-fg shadow-xs">
            <Calendar className="size-3.5 text-primary" />
            <span>{todayStr}</span>
          </div>
        </div>

        {/* Mobile FreshMart Hero Banner */}
        <div className="relative overflow-hidden rounded-[var(--radius-2xl)] bg-gradient-to-br from-[#16a34a] to-[#15803d] p-4 text-white shadow-sm sm:hidden">
          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-100">
                {shop.address || "Neighborhood Kirana POS"}
              </p>
              <h2 className="mt-0.5 truncate text-xl font-extrabold tracking-tight">
                {shop.name || t("appName")}
              </h2>
              <p className="mt-0.5 text-[12px] text-emerald-50/90">
                {shop.tagline || "Sab Kuch, Aapke Ghar Tak!"}
              </p>
            </div>
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-2xl backdrop-blur-xs">
              🛒
            </span>
          </div>
          <div className="relative z-10 mt-3 grid grid-cols-2 gap-2">
            <Link to="/sell" search={{ mode: "product" }}>
              <Button
                size="sm"
                className="h-10 w-full gap-1.5 rounded-xl bg-white font-bold text-[#15803d] hover:bg-emerald-50"
              >
                <ShoppingBag className="size-4" />
                {t("sell.title")}
              </Button>
            </Link>
            <Link to="/stock-in">
              <Button
                size="sm"
                className="h-10 w-full gap-1.5 rounded-xl bg-[#052e16]/35 font-bold text-white hover:bg-[#052e16]/50"
              >
                <Camera className="size-4" />
                {t("home.photoStock")}
              </Button>
            </Link>
          </div>
        </div>

        <HomeSearch products={products} />

        <PageGuide
          text={t("guide.home")}
          steps={[t("guide.home1"), t("guide.home2"), t("guide.home3")]}
        />

        {sales.length === 0 ? (
          <Card className="border-warning/30 bg-warning/5" data-testid="home-demo-cta">
            <CardContent className="space-y-2 py-4">
              <p className="text-sm leading-relaxed text-muted">{t("demo.homeCta")}</p>
              <Button
                className="h-11 w-full"
                onClick={() => {
                  const added = syncDemoData();
                  toast.success(
                    addedTotal(added)
                      ? t("demo.filled", { n: addedTotal(added) })
                      : t("demo.already"),
                  );
                }}
              >
                {t("demo.load")}
              </Button>
            </CardContent>
          </Card>
        ) : null}

        <StatusStrips />

        {/* 4 Pastel KPI Cards */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-[var(--radius-xl)] bg-[#EAF7EE] p-4 dark:bg-emerald-950/35">
            <div className="flex items-center justify-between">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#16A34A] text-white shadow-xs">
                <ShoppingBag className="size-4" />
              </span>
              <span className="text-[11px] font-bold text-[#15803D] dark:text-emerald-300">
                ↑ {formatINR(stats.todayRev)} today
              </span>
            </div>
            <p className="mt-3 text-[1.45rem] font-extrabold tracking-tight tabular text-fg">
              {formatINR(stats.salesRevenue)}
            </p>
            <p className="text-[12px] font-medium text-muted">Total Sales</p>
          </div>

          <div className="rounded-[var(--radius-xl)] bg-[#EAF3FF] p-4 dark:bg-sky-950/35">
            <div className="flex items-center justify-between">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2563EB] text-white shadow-xs">
                <Package className="size-4" />
              </span>
              <span className="text-[11px] font-bold text-[#1D4ED8] dark:text-sky-300">
                ↑ {stats.todayCount} today
              </span>
            </div>
            <p className="mt-3 text-[1.45rem] font-extrabold tracking-tight tabular text-fg">
              {sales.length + shopOrders.length}
            </p>
            <p className="text-[12px] font-medium text-muted">Total Orders</p>
          </div>

          <div className="rounded-[var(--radius-xl)] bg-[#FFF6E9] p-4 dark:bg-amber-950/35">
            <div className="flex items-center justify-between">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F59E0B] text-white shadow-xs">
                <Users className="size-4" />
              </span>
              <span className="text-[11px] font-bold text-[#B45309] dark:text-amber-300">
                {stats.todayCredit > 0
                  ? `${formatINR(stats.todayCredit)} due`
                  : "All clear"}
              </span>
            </div>
            <p className="mt-3 text-[1.45rem] font-extrabold tracking-tight tabular text-fg">
              {customers.length}
            </p>
            <p className="text-[12px] font-medium text-muted">Customers</p>
          </div>

          <div className="rounded-[var(--radius-xl)] bg-[#F3EEFF] p-4 dark:bg-violet-950/35">
            <div className="flex items-center justify-between">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#7C3AED] text-white shadow-xs">
                <BarChart3 className="size-4" />
              </span>
              <span className="text-[11px] font-bold text-[#6D28D9] dark:text-violet-300">
                {stats.skus} SKUs
              </span>
            </div>
            <p className="mt-3 text-[1.45rem] font-extrabold tracking-tight tabular text-fg">
              {formatINR(stats.profit)}
            </p>
            <p className="text-[12px] font-medium text-muted">Profit</p>
          </div>
        </div>

        {/* Middle Row: Sales Overview Chart + Low Stock Alert */}
        <div className="grid gap-4 lg:grid-cols-12">
          <Card className="border-border/60 bg-surface lg:col-span-7">
            <CardContent className="space-y-3 py-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary-dim text-primary">
                    <TrendingUp className="size-4" />
                  </span>
                  <h2 className="text-[15px] font-bold text-fg">Sales Overview</h2>
                </div>
                <div className="flex rounded-lg border border-border bg-elevated p-0.5 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setChartRange("week")}
                    className={`rounded-md px-2.5 py-1 transition-colors ${
                      chartRange === "week"
                        ? "bg-surface text-fg shadow-xs"
                        : "text-muted"
                    }`}
                  >
                    This Week
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartRange("month")}
                    className={`rounded-md px-2.5 py-1 transition-colors ${
                      chartRange === "month"
                        ? "bg-surface text-fg shadow-xs"
                        : "text-muted"
                    }`}
                  >
                    14 Days
                  </button>
                </div>
              </div>

              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={salesChartData}
                    margin={{ top: 10, right: 8, left: -16, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="freshMartGreen" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#16A34A" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#16A34A" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5ECE8" />
                    <XAxis
                      dataKey="day"
                      tick={{ fontSize: 11, fill: "#64746B" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: "#64746B" }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v: number) =>
                        v >= 1000 ? `${Math.round(v / 1000)}k` : String(v)
                      }
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#15803D",
                        border: "none",
                        borderRadius: "9999px",
                        color: "#FFFFFF",
                        fontSize: "12px",
                        fontWeight: 700,
                        padding: "4px 12px",
                      }}
                      itemStyle={{ color: "#FFFFFF" }}
                      labelStyle={{ display: "none" }}
                      formatter={(value: number) => [formatINR(value), "Sales"]}
                    />
                    <Area
                      type="monotone"
                      dataKey="sales"
                      stroke="#16A34A"
                      strokeWidth={2.5}
                      fill="url(#freshMartGreen)"
                      dot={{ r: 3.5, fill: "#16A34A", strokeWidth: 2, stroke: "#FFFFFF" }}
                      activeDot={{ r: 5.5, fill: "#15803D", stroke: "#FFFFFF", strokeWidth: 2 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card className="border-rose-200/70 bg-[#FEF2F2] dark:border-rose-900/40 dark:bg-rose-950/25 lg:col-span-5">
            <CardContent className="space-y-3 py-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-100 text-rose-600 dark:bg-rose-900/50 dark:text-rose-300">
                    <AlertTriangle className="size-4" />
                  </span>
                  <h2 className="text-[15px] font-bold text-fg">Low Stock Alert</h2>
                </div>
                <Link
                  to="/stock"
                  search={{ bucket: "reorder" }}
                  className="text-[12px] font-bold text-rose-600 hover:underline dark:text-rose-300"
                >
                  View All →
                </Link>
              </div>

              {lowStockList.length === 0 ? (
                <div className="rounded-xl bg-surface/90 px-4 py-8 text-center text-sm text-muted">
                  All products are well stocked!
                </div>
              ) : (
                <div className="space-y-2">
                  {lowStockList.map((item) => (
                    <Link
                      key={item.id}
                      to="/stock"
                      search={{ bucket: "reorder" }}
                      className="flex items-center justify-between gap-3 rounded-xl bg-surface px-3 py-2.5 shadow-2xs transition-colors hover:bg-elevated"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-sm font-bold text-rose-600 dark:bg-rose-950/60">
                          {item.name.charAt(0).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-bold text-fg">
                            {item.name}
                          </p>
                          <p className="text-[11.5px] font-semibold text-rose-600 dark:text-rose-400">
                            Only {item.quantity} left
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="size-4 shrink-0 text-muted" />
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Bottom Row: Recent Orders + Top Selling Products */}
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="border-border/60 bg-surface">
            <CardContent className="space-y-3 py-4">
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-bold text-fg">Recent Orders</h2>
                <Link
                  to="/bills"
                  className="text-[12px] font-bold text-primary hover:underline"
                >
                  View All →
                </Link>
              </div>
              {recentSales.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted">
                  {t("home.emptyActivity")}
                </p>
              ) : (
                <div className="divide-y divide-border/70">
                  {recentSales.map((sale) => (
                    <Link
                      key={sale.id}
                      to="/bills/$saleId"
                      params={{ saleId: sale.id }}
                      className="flex items-center justify-between gap-2 py-2.5 transition-colors hover:bg-elevated/60"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-950/50">
                          <Package className="size-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-bold text-fg">
                            {sale.billNo}
                          </p>
                          <p className="truncate text-[11px] text-muted">
                            {sale.customerSnapshot?.name || sale.soldByName || "Walk-in"}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="text-[13px] font-bold tabular text-fg">
                          {formatINR(sale.totalRevenue)}
                        </span>
                        <PaymentBadge sale={sale} />
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="border-border/60 bg-surface">
            <CardContent className="space-y-3 py-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-100 text-amber-600 dark:bg-amber-950/50">
                    <Trophy className="size-4" />
                  </span>
                  <h2 className="text-[15px] font-bold text-fg">
                    Top Selling Products
                  </h2>
                </div>
                <span className="rounded-lg border border-border bg-elevated px-2.5 py-1 text-[11px] font-semibold text-muted">
                  All Time
                </span>
              </div>

              {topSelling.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted">
                  No sales recorded yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {topSelling.map((item) => {
                    const pct = Math.max(
                      12,
                      Math.round((item.units / maxTopUnits) * 100),
                    );
                    return (
                      <div key={item.code || item.name} className="space-y-1">
                        <div className="flex items-center justify-between text-[13px]">
                          <span className="truncate font-semibold text-fg">
                            {item.name}
                          </span>
                          <span className="shrink-0 font-bold tabular text-muted">
                            {item.units} units
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-elevated">
                          <div
                            className="h-full rounded-full bg-primary transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <FeatureSurface
          badges={{
            review: stats.pendingInvoices,
            orders: shopOrders.filter((o) => o.status === "new").length,
          }}
        />

        <Card className="border-0">
          <CardContent className="space-y-3 py-4">
            <h2 className="text-[15px] font-semibold text-fg">
              {t("home.sections")}
            </h2>
            <StockBucketTabs
              value={bucket}
              onChange={setBucket}
              counts={counts}
            />
            <ProductList
              products={filtered}
              emptyText={t("bucket.empty")}
              compact
            />
            <Link
              to="/stock"
              search={{ bucket }}
              className="flex items-center justify-center gap-1 py-1 text-sm font-semibold text-primary"
            >
              {t("home.openStock")}
              <ChevronRight className="size-4" />
            </Link>
          </CardContent>
        </Card>

        <section className="space-y-2">
          <button
            type="button"
            onClick={() => setShowMoney((v) => !v)}
            className="flex w-full items-center justify-between gap-2 rounded-[var(--radius-xl)] border-0 bg-surface px-4 py-3.5 text-left shadow-[var(--shadow-card)]"
          >
            <span className="text-[15px] font-semibold text-fg">
              {t("home.pnl")}
            </span>
            {showMoney ? (
              <ChevronUp className="size-4 text-muted" />
            ) : (
              <ChevronDown className="size-4 text-muted" />
            )}
          </button>
          {showMoney ? (
            <div className="grid grid-cols-2 gap-2">
              <Stat
                label={t("home.purchase")}
                value={formatINR(stats.purchase)}
                icon={ArrowDownRight}
                tone="info"
              />
              <Stat
                label={t("home.sales")}
                value={formatINR(stats.salesRevenue)}
                icon={ArrowUpRight}
                tone="success"
              />
              <Stat
                label={t("home.gross")}
                value={formatINR(stats.profit)}
                icon={TrendingUp}
                tone={stats.profit >= 0 ? "success" : "danger"}
              />
              <Stat
                label={t("home.perPiece")}
                value={formatINR(stats.profitPerPiece)}
                icon={TrendingUp}
                tone="default"
              />
            </div>
          ) : null}
        </section>

        <section className="space-y-2 pb-2">
          <button
            type="button"
            onClick={() => setShowActivity((v) => !v)}
            className="flex w-full items-center justify-between gap-2 rounded-[var(--radius-xl)] border-0 bg-surface px-4 py-3.5 text-left shadow-[var(--shadow-card)]"
          >
            <span className="text-[15px] font-semibold text-fg">
              {t("home.activity")}
            </span>
            {showActivity ? (
              <ChevronUp className="size-4 text-muted" />
            ) : (
              <ChevronDown className="size-4 text-muted" />
            )}
          </button>
          {showActivity ? (
            recentIn.length === 0 && recentSales.length === 0 ? (
              <div className="rounded-[var(--radius-xl)] border border-dashed border-border-strong bg-surface px-4 py-6 text-center text-sm text-muted">
                {t("home.emptyActivity")}
              </div>
            ) : (
              <div className="space-y-2">
                {recentIn.map((inv) => (
                  <Card key={inv.id} className="border-0">
                    <CardContent className="flex items-start justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-fg">
                          {inv.supplier || inv.invoiceNo || t("bills.purchases")}
                        </p>
                        <p className="text-[11px] text-muted">
                          {inv.createdByName || "—"} · {formatDate(inv.createdAt)}
                        </p>
                      </div>
                    </CardContent>
                  </Card>
                ))}
                {recentSales.map((sale) => (
                  <Link
                    key={sale.id}
                    to="/bills/$saleId"
                    params={{ saleId: sale.id }}
                  >
                    <Card className="border-0 transition-colors hover:bg-elevated">
                      <CardContent className="flex items-center justify-between gap-3 py-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-fg">
                            {sale.billNo}
                          </p>
                          <p className="text-[11px] text-muted">
                            {sale.soldByName || "—"} · {formatDate(sale.createdAt)}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-sm font-semibold tabular">
                            {formatINR(sale.totalRevenue)}
                          </p>
                          <PaymentBadge sale={sale} />
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                ))}
              </div>
            )
          ) : null}
        </section>
      </div>
    </AppShell>
  );
}

function StatusStrips() {
  const { t } = useT();
  const sales = useStockStore((s) => s.sales);
  const [offline, setOffline] = useState(!isOnline());
  const [queued, setQueued] = useState(0);

  useEffect(() => {
    const sync = () => {
      setOffline(!isOnline());
      setQueued(readQueue().length);
    };
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  const openCredit = sales.reduce((a, s) => a + remainingAmount(s), 0);
  const dueBills = sales.filter((s) => remainingAmount(s) > 0).length;

  if (!offline && queued === 0 && openCredit <= 0) return null;

  return (
    <div className="space-y-2">
      {offline || queued > 0 ? (
        <Link
          to="/tools"
          className="flex min-h-11 items-center justify-between rounded-[var(--radius-lg)] bg-warning/12 px-3 py-2 text-[12px] font-semibold text-warning"
        >
          <span>
            {offline ? t("offline.chip") : t("offline.queued", { n: queued })}
          </span>
          <ChevronRight className="size-4" />
        </Link>
      ) : null}
      {openCredit > 0 ? (
        <Link
          to="/whatsapp"
          className="flex min-h-11 items-center justify-between rounded-[var(--radius-lg)] bg-danger/10 px-3 py-2 text-[12px] font-semibold text-danger"
        >
          <span>
            {t("home.dueStrip", { amount: formatINR(openCredit), n: dueBills })}
          </span>
          <ChevronRight className="size-4" />
        </Link>
      ) : null}
    </div>
  );
}

function MiniStat({
  label,
  value,
  warn,
}: {
  label: string;
  value: string;
  warn?: boolean;
}) {
  return (
    <div className="rounded-[var(--radius-lg)] bg-elevated px-2 py-2.5 text-center">
      <p
        className={`text-base font-bold tabular ${warn ? "text-warning" : "text-fg"}`}
      >
        {value}
      </p>
      <p className="truncate text-[10px] font-medium text-muted">{label}</p>
    </div>
  );
}

function Stat({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: "default" | "success" | "danger" | "info";
}) {
  const toneClass =
    tone === "success"
      ? "text-success"
      : tone === "danger"
        ? "text-danger"
        : tone === "info"
          ? "text-info"
          : "text-primary";
  return (
    <Card className="border-0">
      <CardContent className="space-y-1 py-3">
        <div className="flex items-center gap-1.5 text-muted">
          <Icon className={`size-3.5 shrink-0 ${toneClass}`} />
          <span className="truncate text-[11px] font-medium">{label}</span>
        </div>
        <p className="truncate text-base font-bold tracking-tight tabular text-fg">
          {value}
        </p>
      </CardContent>
    </Card>
  );
}
