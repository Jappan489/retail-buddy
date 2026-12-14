import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Bell,
  Clock,
  Home,
  MapPin,
  Minus,
  Phone,
  Plus,
  Search,
  ShoppingBag,
  ShoppingCart,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ImageCapture } from "@/components/image-capture";
import { useStockStore } from "@/lib/store";
import {
  buildOrderWhatsAppText,
  encodeOrder,
  shopPageUrl,
} from "@/lib/shop-order";
import { formatINR } from "@/lib/utils";
import { openWhatsApp } from "@/lib/whatsapp";
import { extractShoppingListFromImage, hashString } from "@/lib/ocr";
import {
  demoListFromCatalog,
  matchListToCatalog,
  parseListText,
} from "@/lib/list-ocr";

export const Route = createFileRoute("/shop")({
  component: PublicShopPage,
});

type CartLine = {
  code: string;
  name: string;
  price: number;
  qty: number;
};

function PublicShopPage() {
  const shop = useStockStore((s) => s.shop);
  const products = useStockStore((s) => s.products);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [fulfill, setFulfill] = useState<"pickup" | "delivery">("pickup");
  const [q, setQ] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("");
  const [listBusy, setListBusy] = useState(false);

  const CATEGORIES = [
    { id: "fruits", label: "Fruits & Vegetables", emoji: "🍎", bg: "bg-[#FDECEC]", query: "apple fruit veg tomato potato onion" },
    { id: "dairy", label: "Dairy & Eggs", emoji: "🥛", bg: "bg-[#E9F3FF]", query: "milk curd paneer butter egg amul dairy" },
    { id: "snacks", label: "Snacks & Namkeen", emoji: "🍟", bg: "bg-[#FFF5D6]", query: "maggi chips biscuit namkeen bhujia parle" },
    { id: "staples", label: "Staples", emoji: "🌾", bg: "bg-[#F5EFE6]", query: "atta rice dal sugar salt oil ghee" },
    { id: "beverages", label: "Beverages", emoji: "🥤", bg: "bg-[#FFF0E0]", query: "tea coffee juice cola sharbat water" },
    { id: "care", label: "Personal Care", emoji: "🧴", bg: "bg-[#E9F4FF]", query: "soap shampoo paste oil cream" },
  ];

  const catalog = useMemo(() => {
    let list = products.filter((p) =>
      shop.showOutOfStock ? true : p.quantity > 0,
    );
    const t = q.trim().toLowerCase();
    if (t) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(t) ||
          p.code.toLowerCase().includes(t),
      );
    } else if (categoryFilter) {
      const cat = CATEGORIES.find((c) => c.id === categoryFilter);
      if (cat) {
        const keywords = cat.query.split(" ");
        const matched = list.filter((p) =>
          keywords.some((k) => p.name.toLowerCase().includes(k)),
        );
        if (matched.length > 0) list = matched;
      }
    }
    return list;
  }, [products, shop.showOutOfStock, q, categoryFilter]);

  const bump = (p: { code: string; name: string; price: number }, d: number) => {
    setCart((prev) => {
      const hit = prev.find((c) => c.code === p.code);
      if (!hit) return d > 0 ? [...prev, { ...p, qty: 1 }] : prev;
      const qty = hit.qty + d;
      if (qty <= 0) return prev.filter((c) => c.code !== p.code);
      return prev.map((c) => (c.code === p.code ? { ...c, qty } : c));
    });
  };

  const applyListPhoto = async (dataUrl: string) => {
    setListBusy(true);
    try {
      const extracted = await extractShoppingListFromImage(dataUrl);
      const guesses = extracted.text
        ? parseListText(extracted.text)
        : demoListFromCatalog(products, hashString(dataUrl.slice(0, 800)));
      const matched = matchListToCatalog(guesses, products);
      let n = 0;
      for (const row of matched) {
        if (!row.product) continue;
        for (let i = 0; i < row.qty; i++) {
          bump(
            {
              code: row.product.code,
              name: row.product.name,
              price: row.product.unitPrice,
            },
            1,
          );
        }
        n++;
      }
      if (n) toast.success(`${n} items from your list`);
      else toast.message("Could not read the list — add by tap");
    } catch {
      toast.error("Could not read list photo");
    } finally {
      setListBusy(false);
    }
  };

  const total = cart.reduce((s, c) => s + c.qty * c.price, 0);
  const wa = (shop.whatsapp || shop.phone).replace(/\D/g, "");

  const send = () => {
    if (!cart.length) {
      toast.error("Add items first");
      return;
    }
    if (!name.trim()) {
      toast.error("Your name please");
      return;
    }
    const payload = {
      v: 1 as const,
      name: name.trim(),
      phone: phone.trim(),
      note: note.trim(),
      fulfill,
      lines: cart.map((c) => ({
        productCode: c.code,
        productName: c.name,
        quantity: c.qty,
        unitPrice: c.price,
      })),
      total,
    };
    const token = encodeOrder(payload);
    const text = buildOrderWhatsAppText({
      shopName: shop.name,
      payload,
      token,
    });
    const digits = wa.length === 10 ? `91${wa}` : wa;
    if (!digits) {
      toast.error("Shop WhatsApp not set");
      return;
    }
    openWhatsApp(
      `https://wa.me/${digits}?text=${encodeURIComponent(text)}`,
    );
    toast.success("WhatsApp opening with your order");
  };

  const cartCount = cart.reduce((s, c) => s + c.qty, 0);

  return (
    <div className="min-h-svh bg-bg pb-24">
      {/* Top Location Header */}
      <header
        className="sticky top-0 z-30 border-b border-border/60 bg-surface/95 px-4 py-2.5 backdrop-blur-md"
        style={{ paddingTop: "calc(var(--grok-banner-h, 0px) + 0.65rem)" }}
      >
        <div className="mx-auto flex max-w-lg items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-dim text-primary">
              <MapPin className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                Shop Location
              </p>
              <p className="truncate text-[13px] font-bold text-fg">
                {shop.address || shop.city || shop.name}
              </p>
            </div>
          </div>
          <Link
            to="/"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-elevated text-fg ring-1 ring-border/70"
            aria-label="Store Admin"
          >
            <Bell className="size-4" />
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-lg space-y-4 px-3.5 pt-3">
        {/* FreshMart Green Hero Banner */}
        <div className="relative overflow-hidden rounded-[var(--radius-2xl)] bg-gradient-to-br from-[#16a34a] to-[#15803d] p-5 text-white shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                {shop.logoDataUrl ? (
                  <img
                    src={shop.logoDataUrl}
                    alt=""
                    className="h-8 w-8 rounded-lg object-cover ring-1 ring-white/30"
                  />
                ) : null}
                <h1 className="truncate text-[1.4rem] font-extrabold tracking-tight">
                  {shop.name}
                </h1>
              </div>
              <p className="mt-1 text-[13px] font-medium text-emerald-50/95">
                {shop.tagline || "Sab Kuch, Aapke Ghar Tak!"}
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] text-emerald-50">
                {shop.hours ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-black/15 px-2.5 py-0.5">
                    <Clock className="size-3" />
                    {shop.hours}
                  </span>
                ) : null}
                {shop.phone ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-black/15 px-2.5 py-0.5">
                    <Phone className="size-3" />
                    {shop.phone}
                  </span>
                ) : null}
              </div>
            </div>
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-3xl shadow-inner backdrop-blur-xs">
              🛍️
            </div>
          </div>
        </div>

        {/* Pill Search Bar */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search for groceries..."
            className="h-11 rounded-full border-border bg-surface pl-10 pr-4 shadow-2xs"
          />
        </div>

        {/* Shop by Category 3x2 Grid */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-extrabold text-fg">
              Shop by Category
            </h2>
            {categoryFilter ? (
              <button
                type="button"
                onClick={() => setCategoryFilter("")}
                className="text-[12px] font-bold text-primary"
              >
                See All →
              </button>
            ) : (
              <span className="text-[12px] font-bold text-primary">
                See All →
              </span>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {CATEGORIES.map((cat) => {
              const active = categoryFilter === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() =>
                    setCategoryFilter((prev) => (prev === cat.id ? "" : cat.id))
                  }
                  className={`flex flex-col items-center gap-1.5 rounded-2xl border p-2.5 text-center transition-all ${
                    active
                      ? "border-primary bg-primary-dim/60 shadow-xs"
                      : "border-border/70 bg-surface hover:bg-elevated"
                  }`}
                >
                  <span
                    className={`flex h-11 w-11 items-center justify-center rounded-xl text-2xl ${cat.bg}`}
                  >
                    {cat.emoji}
                  </span>
                  <span className="line-clamp-2 text-[11px] font-bold leading-tight text-fg">
                    {cat.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Fresh & Healthy Promo Card */}
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#EAF7EE] p-4 dark:bg-emerald-950/35">
          <div className="space-y-1.5">
            <p className="text-[14px] font-extrabold leading-snug text-fg">
              Fresh &amp; Healthy Groceries
            </p>
            <p className="text-[11.5px] font-medium text-muted">
              Delivered Fast from {shop.name}
            </p>
            <a
              href="#shop-catalog"
              className="inline-flex items-center gap-1 rounded-full bg-[#15803d] px-3.5 py-1.5 text-[11.5px] font-bold text-white shadow-xs"
            >
              Order Now →
            </a>
          </div>
          <span className="text-4xl">🧺</span>
        </div>

        <ImageCapture
          onChange={(url) => void applyListPhoto(url)}
          label="Photo of your shopping list"
        />
        {listBusy ? (
          <p className="text-center text-sm text-primary">Reading list…</p>
        ) : null}

        <div id="shop-catalog" className="space-y-2">
          <h2 className="text-[15px] font-extrabold text-fg">
            {categoryFilter
              ? CATEGORIES.find((c) => c.id === categoryFilter)?.label
              : "All Items"}
          </h2>
          {catalog.length === 0 ? (
            <p className="rounded-[var(--radius-xl)] border border-dashed border-border px-4 py-10 text-center text-sm text-muted">
              Catalogue is empty right now.
            </p>
          ) : (
            <ul className="space-y-2">
            {catalog.map((p) => {
              const qty = cart.find((c) => c.code === p.code)?.qty ?? 0;
              return (
                <li
                  key={p.id}
                  className="flex items-center gap-3 rounded-[var(--radius-xl)] bg-surface px-3 py-2.5 shadow-[var(--shadow-card)]"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-fg">
                      {p.name}
                    </p>
                    <p className="text-[11px] text-muted">
                      {shop.showPrices ? formatINR(p.unitPrice) : "Ask shop"}
                      {p.quantity <= 0 ? " · out of stock" : ""}
                    </p>
                  </div>
                  {p.quantity <= 0 ? (
                    <span className="text-[11px] text-muted">—</span>
                  ) : qty === 0 ? (
                    <Button
                      size="sm"
                      onClick={() =>
                        bump(
                          { code: p.code, name: p.name, price: p.unitPrice },
                          1,
                        )
                      }
                    >
                      Add
                    </Button>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="icon"
                        variant="secondary"
                        className="h-9 w-9"
                        onClick={() =>
                          bump(
                            { code: p.code, name: p.name, price: p.unitPrice },
                            -1,
                          )
                        }
                      >
                        <Minus className="size-4" />
                      </Button>
                      <span className="w-6 text-center tabular text-sm font-semibold">
                        {qty}
                      </span>
                      <Button
                        size="icon"
                        variant="secondary"
                        className="h-9 w-9"
                        onClick={() =>
                          bump(
                            { code: p.code, name: p.name, price: p.unitPrice },
                            1,
                          )
                        }
                      >
                        <Plus className="size-4" />
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        </div>

        <p className="px-1 text-center text-[11px] text-subtle">
          Staff view · <Link to="/" className="underline">Home</Link> ·{" "}
          {shopPageUrl()}
        </p>
      </div>

      {cart.length === 0 ? (
        <nav
          aria-label="Shop navigation"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 px-4 py-2 backdrop-blur-md"
          style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}
        >
          <div className="mx-auto grid max-w-lg grid-cols-4 text-center text-[11px] font-semibold">
            <a href="#" className="flex flex-col items-center gap-0.5 text-primary">
              <Home className="size-5" />
              <span>Home</span>
            </a>
            <Link to="/orders" className="flex flex-col items-center gap-0.5 text-muted">
              <ShoppingBag className="size-5" />
              <span>Orders</span>
            </Link>
            <a
              href="#shop-catalog"
              className="relative flex flex-col items-center gap-0.5 text-muted"
            >
              <span className="relative">
                <ShoppingCart className="size-5" />
                {cartCount > 0 ? (
                  <span className="absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[9px] font-bold text-white">
                    {cartCount}
                  </span>
                ) : null}
              </span>
              <span>Cart</span>
            </a>
            <Link to="/profile" className="flex flex-col items-center gap-0.5 text-muted">
              <UserRound className="size-5" />
              <span>Account</span>
            </Link>
          </div>
        </nav>
      ) : null}

      {cart.length > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 px-3 py-3 backdrop-blur-md">
          <div className="mx-auto max-w-lg space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
              />
              <Input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="WhatsApp no."
                inputMode="tel"
              />
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setFulfill("pickup")}
                className={`h-9 flex-1 rounded-full text-xs font-semibold ${
                  fulfill === "pickup"
                    ? "bg-fg text-bg"
                    : "bg-muted-surface text-muted"
                }`}
              >
                Pickup
              </button>
              <button
                type="button"
                onClick={() => setFulfill("delivery")}
                className={`h-9 flex-1 rounded-full text-xs font-semibold ${
                  fulfill === "delivery"
                    ? "bg-fg text-bg"
                    : "bg-muted-surface text-muted"
                }`}
              >
                Delivery
              </button>
            </div>
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Note (optional)"
            />
            <Button className="h-12 w-full gap-2 text-base" onClick={send}>
              <ShoppingBag className="size-4" />
              Order now · {formatINR(total)}
            </Button>
            {wa ? (
              <a
                href={`https://wa.me/${wa.length === 10 ? `91${wa}` : wa}`}
                className="flex h-10 items-center justify-center gap-2 text-sm font-medium text-success"
              >
                <Phone className="size-3.5" />
                Chat shop on WhatsApp
              </a>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
