import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  BarChart3,
  ChevronLeft,
  ClipboardList,
  Home,
  Menu,
  Package,
  Receipt,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Store,
  Truck,
  UserRound,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { SideMenu } from "@/components/side-menu";
import { FloatingDock } from "@/components/floating-dock";
import { HelpTip } from "@/components/help-tip";
import { AiHeaderButton, AiBuyerSheet } from "@/components/ai-buyer-card";
import { NoticeBell } from "@/components/notice-bell";
import { useActiveProfile, useStockStore } from "@/lib/store";
import { useT } from "@/lib/i18n-context";
import { useDockScroll } from "@/lib/use-dock-scroll";
import { bindOnlineFlush, clearQueue } from "@/lib/offline-queue";
import { isActivePath } from "@/lib/nav";
import {
  fetchOrdersSupabase,
  getSupabaseConfig,
  hasSupabaseConfig,
  publishCatalogSupabase,
} from "@/lib/supabase-sync";
import { encodeOrder } from "@/lib/shop-order";
import { bindAudioUnlock, playOrderAlertSound } from "@/lib/sound";

export function AppShell({
  children,
  title,
  subtitle,
  hideNav = false,
  hideSell: _hideSell = false,
  tipKey,
}: {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  hideNav?: boolean;
  hideSell?: boolean;
  tipKey?: string;
}) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const profile = useActiveProfile();
  const { t } = useT();
  const [menuOpen, setMenuOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const { dockHidden, keyboardOpen } = useDockScroll(mainRef);
  const submitSale = useStockStore((s) => s.submitSale);
  const importShopOrder = useStockStore((s) => s.importShopOrder);

  useEffect(() => {
    return bindOnlineFlush((items) => {
      let ok = 0;
      for (const item of items) {
        const payload = item.payload as Parameters<typeof submitSale>[0];
        try {
          const res = submitSale(payload);
          if (res.ok) ok += 1;
        } catch {
          /* keep going */
        }
      }
      clearQueue();
      if (ok) toast.success(t("offline.synced", { n: ok }));
    });
  }, [submitSale, t]);

  const shop = useStockStore((s) => s.shop);
  const shopCode = useStockStore((s) => s.shopCode);
  const products = useStockStore((s) => s.products);
  const shopOrders = useStockStore((s) => s.shopOrders);

  // Unlock WebAudio on first tap & poll Supabase globally for new customer orders
  useEffect(() => {
    const unbindAudio = bindAudioUnlock();
    const cfg = getSupabaseConfig();
    if (!hasSupabaseConfig(cfg)) return unbindAudio;

    let initialRun = true;
    const pollOrders = async () => {
      try {
        const remoteList = await fetchOrdersSupabase(cfg, shopCode || "DEFAULT");
        const existingNotes = useStockStore
          .getState()
          .shopOrders.map((o) => `${o.note || ""}||${o.customerName}|${o.total}`);

        let addedCount = 0;
        let lastCustomer = "";
        let lastTotal = 0;

        for (const remote of remoteList) {
          if (remote.status === "cancelled" || remote.status === "billed") continue;
          const already = existingNotes.some(
            (sig) =>
              sig.includes(`[${remote.id}]`) ||
              sig.endsWith(`||${remote.customerName}|${remote.total}`),
          );
          if (already) continue;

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
            addedCount += 1;
            lastCustomer = remote.customerName;
            lastTotal = remote.total;
          }
        }

        if (addedCount > 0) {
          playOrderAlertSound();
          toast.success(
            addedCount === 1
              ? `New order from ${lastCustomer} (₹${Math.round(lastTotal)})`
              : `${addedCount} new customer orders received!`,
            {
              duration: 6000,
              action: {
                label: "View",
                onClick: () => void navigate({ to: "/orders" }),
              },
            },
          );
        } else if (initialRun) {
          initialRun = false;
        }
      } catch {
        /* ignore transient network errors */
      }
    };

    void pollOrders();
    const timer = setInterval(() => void pollOrders(), 8000);
    return () => {
      unbindAudio();
      clearInterval(timer);
    };
  }, [shopCode, importShopOrder, navigate]);
  useEffect(() => {
    const cfg = getSupabaseConfig();
    if (!hasSupabaseConfig(cfg) || products.length === 0) return;
    const timer = setTimeout(() => {
      void publishCatalogSupabase(cfg, {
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
      }).catch(() => {});
    }, 1500);
    return () => clearTimeout(timer);
  }, [shop, shopCode, products]);
  const pendingOrders = shopOrders.filter((o) => o.status === "new").length;
  const initial = (profile?.name || "?").trim().charAt(0).toUpperCase();
  const isHome = pathname === "/";
  const dockState = hideNav ? "none" : dockHidden ? "hidden" : "visible";

  const sidebarItems: {
    to: string;
    search?: Record<string, string>;
    label: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    badge?: number;
  }[] = [
    { to: "/", label: t("nav.home"), icon: Home },
    { to: "/orders", label: t("menu.orders"), icon: ShoppingBag, badge: pendingOrders },
    { to: "/sell", search: { mode: "product" }, label: t("nav.sell"), icon: ShoppingCart },
    { to: "/stock", label: t("nav.stock"), icon: Package },
    { to: "/stock-in", label: t("menu.stockIn"), icon: ClipboardList },
    { to: "/crm", label: t("menu.crm"), icon: Users },
    { to: "/suppliers", label: t("menu.suppliers"), icon: Truck },
    { to: "/bills", label: t("nav.bills"), icon: Receipt },
    { to: "/ca", label: t("menu.ca"), icon: BarChart3 },
    { to: "/tools", label: t("menu.tools"), icon: Settings },
  ];

  const goBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      window.history.back();
      return;
    }
    void navigate({ to: "/" });
  };

  return (
    <div
      className="app-shell relative mx-auto flex h-svh max-h-svh w-full max-w-lg overflow-hidden bg-bg md:max-w-4xl lg:max-w-[1440px]"
      data-dock={dockState}
      data-keyboard={keyboardOpen ? "open" : "closed"}
    >
      {/* Desktop / Tablet FreshMart Sidebar */}
      {!hideNav ? (
        <aside className="hidden w-64 shrink-0 flex-col border-r border-border bg-surface px-3.5 py-4 lg:flex no-print">
          <div
            className="shrink-0"
            style={{ height: "var(--grok-banner-h, 0px)" }}
            aria-hidden
          />
          <Link to="/" className="flex items-center gap-3 px-2 pb-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-fg shadow-sm">
              <ShoppingCart className="size-5" strokeWidth={2.3} />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[16px] font-extrabold tracking-tight text-fg">
                {shop.name || t("appName")}
              </p>
              <p className="truncate text-[11px] font-medium text-muted">
                {shop.tagline || "Your Grocery Store"}
              </p>
            </div>
          </Link>

          <nav className="app-scroll flex-1 space-y-1 overflow-y-auto py-1" aria-label="Sidebar">
            {sidebarItems.map((item) => {
              const active = isActivePath(pathname, item.to);
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  search={item.search}
                  className={cn(
                    "flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-semibold transition-colors",
                    active
                      ? "bg-primary text-primary-fg shadow-sm"
                      : "text-muted hover:bg-elevated hover:text-fg",
                  )}
                >
                  <Icon className="size-[1.1rem] shrink-0" strokeWidth={2.1} />
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  {item.badge && item.badge > 0 ? (
                    <span
                      className={cn(
                        "flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold",
                        active
                          ? "bg-white text-primary"
                          : "bg-danger text-white",
                      )}
                    >
                      {item.badge}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </nav>

          <div className="mt-3 space-y-2 border-t border-border pt-3">
            <Link
              to="/shop-edit"
              className="flex items-center gap-2.5 rounded-xl bg-primary-dim/80 px-3 py-2.5 transition-colors hover:bg-primary-dim"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-fg">
                <Store className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold text-primary">My Store</p>
                <p className="truncate text-[12.5px] font-bold text-fg">
                  {shop.name || t("appName")}
                </p>
              </div>
            </Link>
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-semibold text-muted transition-colors hover:bg-elevated hover:text-fg"
            >
              <Menu className="size-4" />
              <span>{t("menu.more") || "All Tools"}</span>
            </button>
          </div>
        </aside>
      ) : null}

      <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        <div
          className="shrink-0 no-print"
          style={{ height: "var(--grok-banner-h, 0px)" }}
          aria-hidden
        />

        <header
          className="z-30 shrink-0 border-b border-border/60 bg-surface/90 px-3 pb-2 backdrop-blur-md no-print sm:px-5"
          style={{ paddingTop: "max(1.75rem, env(safe-area-inset-top))" }}
        >
          <div className="flex items-center gap-2.5">
            {!isHome ? (
              <button
                type="button"
                onClick={goBack}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-elevated text-fg ring-1 ring-border/70 lg:hidden"
                aria-label={t("common.back")}
              >
                <ChevronLeft className="size-5" strokeWidth={2.2} />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-elevated text-fg ring-1 ring-border/70 lg:hidden"
                aria-label={t("menu.open")}
              >
                <Menu className="size-[1.15rem]" strokeWidth={2} />
              </button>
            )}

            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              {isHome ? (
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-fg shadow-sm lg:hidden">
                  <ShoppingCart className="size-4" strokeWidth={2.4} />
                </span>
              ) : null}
              <div className="min-w-0">
                <p className="truncate text-[15px] font-bold tracking-tight text-fg">
                  {isHome ? shop.name || t("appName") : title || t("appName")}
                </p>
                <p className="truncate text-[11px] text-muted">
                  {isHome
                    ? shop.address || subtitle || profile?.name
                    : subtitle || profile?.name || ""}
                </p>
              </div>
              {tipKey ? <HelpTip tipKey={tipKey} side="bottom" /> : null}
            </div>

            {!isHome ? (
              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-elevated text-fg ring-1 ring-border/70 lg:hidden"
                aria-label={t("menu.open")}
              >
                <Menu className="size-[1.15rem]" />
              </button>
            ) : null}

            <NoticeBell />

            <AiHeaderButton open={aiOpen} onOpen={() => setAiOpen(true)} />

            <Link
              to="/profile"
              className={cn(
                "flex h-10 items-center gap-2 rounded-full bg-elevated px-2.5 text-xs font-bold text-fg ring-1 ring-border/70 transition-colors hover:bg-muted-surface",
                pathname.startsWith("/profile") && "ring-primary/50 bg-primary-dim",
              )}
              aria-label={t("nav.profile")}
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-fg">
                {initial && initial !== "?" ? (
                  initial
                ) : (
                  <UserRound className="size-3.5" />
                )}
              </span>
              <span className="hidden max-w-28 truncate sm:inline">
                {profile?.name || "Shop Owner"}
              </span>
            </Link>
          </div>
        </header>

        <main
          ref={mainRef}
          className="app-scroll min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain px-3 pt-3 sm:px-5"
          style={{
            paddingBottom: hideNav
              ? "max(1.25rem, env(safe-area-inset-bottom))"
              : "var(--dock-total)",
          }}
        >
          {children}
          <div className="h-4 shrink-0" aria-hidden />
        </main>

        {!hideNav ? (
          <div className="lg:hidden">
            <FloatingDock
              onMore={() => setMenuOpen(true)}
              moreOpen={menuOpen}
            />
          </div>
        ) : null}
      </div>

      <SideMenu open={menuOpen} onClose={() => setMenuOpen(false)} />
      <AiBuyerSheet open={aiOpen} onClose={() => setAiOpen(false)} />
    </div>
  );
}
