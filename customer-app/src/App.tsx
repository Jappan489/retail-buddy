import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Bell,
  Calendar,
  CheckCircle2,
  Clock,
  Home,
  MapPin,
  Minus,
  PackageCheck,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  ShoppingCart,
  Store,
  Truck,
  UserRound,
} from "lucide-react";
import {
  fetchCustomerOrdersSupabase,
  fetchShopSupabase,
  getSupabaseConfig,
  hasSupabaseConfig,
  placeOrderSupabase,
  saveSupabaseConfig,
} from "./supabase-sync";

type Product = {
  id: string;
  code: string;
  name: string;
  unitPrice: number;
  mrp?: number | null;
  quantity: number;
};

type ShopInfo = {
  code: string;
  name: string;
  tagline: string;
  address: string;
  city: string;
  phone: string;
  whatsapp: string;
  hours: string;
};

type CartLine = {
  code: string;
  name: string;
  price: number;
  qty: number;
};

type CustomerOrder = {
  id: string;
  customerName: string;
  customerPhone: string;
  note?: string;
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

type Tab = "home" | "orders" | "cart" | "account";

const DEFAULT_SHOP_API =
  typeof window !== "undefined" && window.location.hostname === "localhost"
    ? ""
    : "https://retail-buddy.vercel.app";

const CATEGORIES = [
  {
    id: "fruits",
    label: "Fruits & Vegetables",
    emoji: "🍎",
    bg: "bg-[#FDECEC]",
    query: "apple fruit veg tomato potato onion",
  },
  {
    id: "dairy",
    label: "Dairy & Eggs",
    emoji: "🥛",
    bg: "bg-[#E9F3FF]",
    query: "milk curd paneer butter egg amul dairy",
  },
  {
    id: "snacks",
    label: "Snacks & Namkeen",
    emoji: "🍟",
    bg: "bg-[#FFF5D6]",
    query: "maggi chips biscuit namkeen bhujia parle",
  },
  {
    id: "staples",
    label: "Staples",
    emoji: "🌾",
    bg: "bg-[#F5EFE6]",
    query: "atta rice dal sugar salt oil ghee",
  },
  {
    id: "beverages",
    label: "Beverages",
    emoji: "🥤",
    bg: "bg-[#FFF0E0]",
    query: "tea coffee juice cola sharbat water",
  },
  {
    id: "care",
    label: "Personal Care",
    emoji: "🧴",
    bg: "bg-[#E9F4FF]",
    query: "soap shampoo paste oil cream",
  },
];

function formatINR(n: number) {
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

export function App() {
  const [tab, setTab] = useState<Tab>("home");
  const [shopBaseUrl, setShopBaseUrl] = useState(
    () => localStorage.getItem("rb_shop_url") ?? DEFAULT_SHOP_API,
  );
  const [supaUrl, setSupaUrl] = useState(() => getSupabaseConfig().url);
  const [supaKey, setSupaKey] = useState(() => getSupabaseConfig().anonKey);
  const [shopCode, setShopCode] = useState(
    () => localStorage.getItem("rb_shop_code") || "DEFAULT",
  );
  const [shop, setShop] = useState<ShopInfo>({
    code: "DEFAULT",
    name: "FreshMart",
    tagline: "Sab Kuch, Aapke Ghar Tak!",
    address: "Sector 12, New Delhi",
    city: "",
    phone: "",
    whatsapp: "",
    hours: "7 AM – 10 PM",
  });
  const [products, setProducts] = useState<Product[]>([]);
  const [loadingShop, setLoadingShop] = useState(true);
  const [q, setQ] = useState("");
  const [catId, setCatId] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);

  // Customer checkout & profile
  const [name, setName] = useState(() => localStorage.getItem("rb_cust_name") || "");
  const [phone, setPhone] = useState(() => localStorage.getItem("rb_cust_phone") || "");
  const [address, setAddress] = useState(
    () => localStorage.getItem("rb_cust_addr") || "",
  );
  const [addressTag, setAddressTag] = useState<"Home" | "Work" | "Other">("Home");
  const [savedAddresses, setSavedAddresses] = useState<
    Array<{ tag: "Home" | "Work" | "Other"; text: string }>
  >(() => {
    try {
      return JSON.parse(localStorage.getItem("rb_saved_addrs") || "[]") as Array<{
        tag: "Home" | "Work" | "Other";
        text: string;
      }>;
    } catch {
      return [];
    }
  });
  const todayIso = new Date().toISOString().slice(0, 10);
  const tomorrowIso = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const [deliveryTiming, setDeliveryTiming] = useState<"instant" | "scheduled">(
    "instant",
  );
  const [deliveryDate, setDeliveryDate] = useState(todayIso);
  const [deliverySlot, setDeliverySlot] = useState("10 AM – 1 PM");
  const [customTime, setCustomTime] = useState("18:00");
  const [note, setNote] = useState("");
  const [fulfill, setFulfill] = useState<"pickup" | "delivery">("delivery");
  const [placing, setPlacing] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [orderFilter, setOrderFilter] = useState<"all" | "active" | "history">("all");
  const [orders, setOrders] = useState<CustomerOrder[]>(() => {
    try {
      return JSON.parse(localStorage.getItem("rb_cust_orders") || "[]") as CustomerOrder[];
    } catch {
      return [];
    }
  });

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  };

  const apiBase = shopBaseUrl.trim().replace(/\/+$/, "");

  const loadShop = useCallback(async () => {
    setLoadingShop(true);
    try {
      const cfg = getSupabaseConfig();
      if (hasSupabaseConfig(cfg)) {
        const res = await fetchShopSupabase(cfg, shopCode);
        if (res) {
          setShop(res.shop);
          setProducts(res.products);
        }
        return;
      }
      const res = await fetch(
        `${apiBase}/api/public/shop?code=${encodeURIComponent(shopCode)}`,
      );
      if (res.ok) {
        const data = (await res.json()) as {
          shop: ShopInfo;
          products: Product[];
        };
        if (data.shop) setShop(data.shop);
        if (Array.isArray(data.products)) setProducts(data.products);
      }
    } catch {
      /* keep cached/default */
    } finally {
      setLoadingShop(false);
    }
  }, [apiBase, shopCode]);

  const mergeOrders = (remote: CustomerOrder[]) => {
    setOrders((prev) => {
      const map = new Map<string, CustomerOrder>();
      for (const o of prev) map.set(o.id, o);
      for (const o of remote) map.set(o.id, o);
      const merged = Array.from(map.values()).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
      localStorage.setItem("rb_cust_orders", JSON.stringify(merged));
      return merged;
    });
  };

  const loadOrders = useCallback(async () => {
    const cleanPhone = phone.replace(/\D/g, "");
    if (cleanPhone.length < 10) return;
    try {
      const cfg = getSupabaseConfig();
      if (hasSupabaseConfig(cfg)) {
        const list = await fetchCustomerOrdersSupabase(cfg, cleanPhone);
        if (list.length > 0) mergeOrders(list);
        return;
      }
      const res = await fetch(
        `${apiBase}/api/public/orders?phone=${encodeURIComponent(cleanPhone)}`,
      );
      if (!res.ok) return;
      const data = (await res.json()) as { orders?: CustomerOrder[] };
      if (Array.isArray(data.orders) && data.orders.length > 0) {
        mergeOrders(data.orders);
      }
    } catch {
      /* offline */
    }
  }, [apiBase, phone]);

  useEffect(() => {
    void loadShop();
  }, [loadShop]);

  useEffect(() => {
    void loadOrders();
    const id = setInterval(() => void loadOrders(), 8000);
    return () => clearInterval(id);
  }, [loadOrders]);

  const reorder = (o: CustomerOrder) => {
    setCart(
      o.lines.map((l) => ({
        code: l.productCode,
        name: l.productName,
        price: l.unitPrice,
        qty: l.quantity,
      })),
    );
    setTab("cart");
    showToast(`Added ${o.lines.length} item(s) to your cart!`);
  };

  const filteredOrders = useMemo(() => {
    if (orderFilter === "all") return orders;
    return orders.filter((o) => {
      const isDone =
        o.status === "delivered" || o.status === "billed" || o.status === "cancelled";
      return orderFilter === "history" ? isDone : !isDone;
    });
  }, [orders, orderFilter]);

  const activeOrder = useMemo(
    () =>
      orders.find(
        (o) =>
          o.status !== "delivered" &&
          o.status !== "billed" &&
          o.status !== "cancelled",
      ) ?? null,
    [orders],
  );

  const catalog = useMemo(() => {
    let list = products.filter((p) => p.quantity > 0);
    const term = q.trim().toLowerCase();
    if (term) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(term) ||
          p.code.toLowerCase().includes(term),
      );
    } else if (catId) {
      const cat = CATEGORIES.find((c) => c.id === catId);
      if (cat) {
        const keys = cat.query.split(" ");
        const matched = list.filter((p) =>
          keys.some((k) => p.name.toLowerCase().includes(k)),
        );
        if (matched.length > 0) list = matched;
      }
    }
    return list;
  }, [products, q, catId]);

  const bump = (p: Product, delta: number) => {
    setCart((prev) => {
      const hit = prev.find((c) => c.code === p.code);
      if (!hit) {
        return delta > 0
          ? [...prev, { code: p.code, name: p.name, price: p.unitPrice, qty: 1 }]
          : prev;
      }
      const nextQty = hit.qty + delta;
      if (nextQty <= 0) return prev.filter((c) => c.code !== p.code);
      return prev.map((c) => (c.code === p.code ? { ...c, qty: nextQty } : c));
    });
  };

  const cartCount = cart.reduce((s, c) => s + c.qty, 0);
  const cartTotal = cart.reduce((s, c) => s + c.qty * c.price, 0);

  const placeOrder = async () => {
    if (!cart.length) {
      showToast("Add items to your cart first");
      return;
    }
    if (!name.trim()) {
      showToast("Please enter your name");
      return;
    }
    if (phone.replace(/\D/g, "").length < 10) {
      showToast("Please enter a valid 10-digit phone number");
      return;
    }
    if (fulfill === "delivery" && !address.trim()) {
      showToast("Please enter or select a delivery address");
      return;
    }
    localStorage.setItem("rb_cust_name", name.trim());
    localStorage.setItem("rb_cust_phone", phone.trim());
    localStorage.setItem("rb_cust_addr", address.trim());

    if (fulfill === "delivery" && address.trim()) {
      setSavedAddresses((prev) => {
        const next = [
          { tag: addressTag, text: address.trim() },
          ...prev.filter((a) => a.tag !== addressTag),
        ].slice(0, 3);
        localStorage.setItem("rb_saved_addrs", JSON.stringify(next));
        return next;
      });
    }

    setPlacing(true);
    const scheduleLabel =
      deliveryTiming === "instant"
        ? "Instant (~15-20 mins)"
        : `${deliveryDate === todayIso ? "Today" : deliveryDate === tomorrowIso ? "Tomorrow" : deliveryDate} · ${
            deliverySlot === "Custom" ? customTime : deliverySlot
          }`;
    const fullNote = [
      fulfill === "delivery" && address.trim()
        ? `📍 ${addressTag}: ${address.trim()}`
        : "",
      `🕒 ${fulfill === "delivery" ? "Delivery" : "Pickup"}: ${scheduleLabel}`,
      note.trim(),
    ]
      .filter(Boolean)
      .join(" · ");
    const orderLines = cart.map((c) => ({
      productCode: c.code,
      productName: c.name,
      quantity: c.qty,
      unitPrice: c.price,
    }));

    try {
      let orderId = `ORD-${Date.now()}`;
      const cfg = getSupabaseConfig();
      if (hasSupabaseConfig(cfg)) {
        const out = await placeOrderSupabase(cfg, {
          shopCode,
          customerName: name.trim(),
          customerPhone: phone.trim(),
          note: fullNote,
          fulfillment: fulfill,
          lines: orderLines,
          total: cartTotal,
        });
        orderId = out.id;
      } else {
        const res = await fetch(`${apiBase}/api/public/orders`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            shopCode,
            customerName: name.trim(),
            customerPhone: phone.trim(),
            note: fullNote,
            fulfillment: fulfill,
            lines: orderLines,
            total: cartTotal,
          }),
        });

        const data = (await res.json()) as { ok?: boolean; id?: string; error?: string };
        if (!res.ok || !data.ok) {
          throw new Error(data.error || "Failed to submit order");
        }
        if (data.id) orderId = data.id;
      }

      const newOrder: CustomerOrder = {
        id: orderId,
        customerName: name.trim(),
        customerPhone: phone.trim(),
        note: fullNote,
        fulfillment: fulfill,
        lines: orderLines,
        total: cartTotal,
        status: "new",
        createdAt: new Date().toISOString(),
      };
      const updated = [newOrder, ...orders];
      setOrders(updated);
      localStorage.setItem("rb_cust_orders", JSON.stringify(updated));
      setCart([]);
      setNote("");
      setTab("orders");
      showToast(`Order ${newOrder.id} sent to ${shop.name}!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not send order");
    } finally {
      setPlacing(false);
    }
  };

  const statusPill = (status: string) => {
    const s = status.toLowerCase();
    if (s === "billed" || s === "delivered") {
      return "bg-[#EAF7EE] text-[#15803D]";
    }
    if (s === "cancelled") {
      return "bg-rose-100 text-rose-700";
    }
    return "bg-amber-100 text-amber-800";
  };

  return (
    <div className="mx-auto flex min-h-svh max-w-md flex-col bg-[#f4f7f5] pb-24">
      {/* Top Location Header */}
      <header
        className="sticky top-0 z-30 border-b border-[#e5ece8] bg-white/95 px-4 pb-3 backdrop-blur-md"
        style={{ paddingTop: "max(2rem, env(safe-area-inset-top))" }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EAF7EE] text-[#16A34A]">
              <MapPin className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64746b]">
                Shop Location
              </p>
              <p className="truncate text-[13px] font-bold text-[#141c17]">
                {shop.address || shop.city || shop.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadShop()}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#f4f7f5] text-[#141c17]"
            aria-label="Refresh store"
          >
            <Bell className="size-4" />
          </button>
        </div>
      </header>

      {toastMsg ? (
        <div className="fixed inset-x-0 top-16 z-50 mx-auto max-w-xs rounded-full bg-[#15803D] px-4 py-2 text-center text-xs font-bold text-white shadow-lg">
          {toastMsg}
        </div>
      ) : null}

      {/* Main Content */}
      <main className="flex-1 space-y-4 px-3.5 pt-3">
        {tab === "home" ? (
          <>
            {/* Green Hero Banner */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#16a34a] to-[#15803d] p-5 text-white shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h1 className="truncate text-[1.45rem] font-extrabold tracking-tight">
                    {shop.name}
                  </h1>
                  <p className="mt-0.5 text-[13px] font-medium text-emerald-50">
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
                <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-3xl">
                  🛍️
                </span>
              </div>
            </div>

            {/* Pill Search */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#64746b]" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search for groceries..."
                className="h-11 w-full rounded-full border border-[#e5ece8] bg-white pl-10 pr-4 text-sm outline-none focus:border-[#16a34a]"
              />
            </div>

            {/* Shop by Category 3x2 Grid */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-extrabold text-[#141c17]">
                  Shop by Category
                </h2>
                <button
                  type="button"
                  onClick={() => setCatId("")}
                  className="text-[12px] font-bold text-[#16a34a]"
                >
                  See All →
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                {CATEGORIES.map((c) => {
                  const active = catId === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCatId((prev) => (prev === c.id ? "" : c.id))}
                      className={`flex flex-col items-center gap-1.5 rounded-2xl border p-2.5 text-center transition-all ${
                        active
                          ? "border-[#16a34a] bg-[#EAF7EE]"
                          : "border-[#e5ece8] bg-white"
                      }`}
                    >
                      <span
                        className={`flex h-11 w-11 items-center justify-center rounded-xl text-2xl ${c.bg}`}
                      >
                        {c.emoji}
                      </span>
                      <span className="line-clamp-2 text-[11px] font-bold leading-tight text-[#141c17]">
                        {c.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Promo Banner */}
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#EAF7EE] p-4">
              <div className="space-y-1.5">
                <p className="text-[14px] font-extrabold text-[#141c17]">
                  Fresh &amp; Healthy Groceries
                </p>
                <p className="text-[11.5px] font-medium text-[#64746b]">
                  Delivered Fast from {shop.name}
                </p>
                <a
                  href="#catalog"
                  className="inline-flex items-center gap-1 rounded-full bg-[#15803d] px-3.5 py-1.5 text-[11.5px] font-bold text-white"
                >
                  Order Now →
                </a>
              </div>
              <span className="text-4xl">🧺</span>
            </div>

            {activeOrder ? (
              <button
                type="button"
                onClick={() => setTab("orders")}
                className={`flex w-full items-center justify-between gap-3 rounded-2xl p-3.5 text-left shadow-sm transition-transform active:scale-[0.99] ${
                  activeOrder.status === "late"
                    ? "bg-amber-500 text-white"
                    : "bg-[#141c17] text-white"
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15">
                    {activeOrder.status === "late" ? (
                      <AlertTriangle className="size-4" />
                    ) : activeOrder.status === "ready" ? (
                      <PackageCheck className="size-4" />
                    ) : activeOrder.status === "out_for_delivery" ? (
                      <Truck className="size-4" />
                    ) : (
                      <Clock className="size-4" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-extrabold">
                      {getTrackerInfo(activeOrder.status, activeOrder.fulfillment, shop.name).title}
                    </p>
                    <p className="truncate text-[11px] text-white/80">
                      {getTrackerInfo(activeOrder.status, activeOrder.fulfillment, shop.name).sub}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-extrabold">
                  {getTrackerInfo(activeOrder.status, activeOrder.fulfillment, shop.name).eta}
                </span>
              </button>
            ) : null}

            {/* Catalog */}
            <section id="catalog" className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-extrabold text-[#141c17]">
                  {catId
                    ? CATEGORIES.find((c) => c.id === catId)?.label
                    : "Available Items"}
                </h2>
                {loadingShop ? (
                  <RefreshCw className="size-4 animate-spin text-[#16a34a]" />
                ) : null}
              </div>

              {catalog.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#cfd9d3] bg-white px-4 py-10 text-center text-sm text-[#64746b]">
                  No items match right now.
                </div>
              ) : (
                <ul className="space-y-2">
                  {catalog.map((p) => {
                    const inCart = cart.find((c) => c.code === p.code)?.qty ?? 0;
                    return (
                      <li
                        key={p.id || p.code}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-[#e5ece8] bg-white p-3"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[14px] font-bold text-[#141c17]">
                            {p.name}
                          </p>
                          <p className="mt-0.5 text-[12px] font-semibold text-[#16a34a]">
                            {formatINR(p.unitPrice)}
                            {p.mrp && p.mrp > p.unitPrice ? (
                              <span className="ml-1.5 text-[11px] font-normal text-[#94a39b] line-through">
                                {formatINR(p.mrp)}
                              </span>
                            ) : null}
                          </p>
                        </div>

                        {inCart === 0 ? (
                          <button
                            type="button"
                            onClick={() => bump(p, 1)}
                            className="rounded-xl bg-[#EAF7EE] px-4 py-2 text-xs font-extrabold text-[#15803D] hover:bg-[#16a34a] hover:text-white"
                          >
                            + Add
                          </button>
                        ) : (
                          <div className="flex items-center gap-1.5 rounded-xl bg-[#16a34a] px-1.5 py-1 text-white">
                            <button
                              type="button"
                              onClick={() => bump(p, -1)}
                              className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/15"
                              aria-label="Decrease"
                            >
                              <Minus className="size-3.5" />
                            </button>
                            <span className="w-5 text-center text-xs font-extrabold">
                              {inCart}
                            </span>
                            <button
                              type="button"
                              onClick={() => bump(p, 1)}
                              className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/15"
                              aria-label="Increase"
                            >
                              <Plus className="size-3.5" />
                            </button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </>
        ) : null}

        {tab === "cart" ? (
          <section className="space-y-3">
            <h2 className="text-lg font-extrabold text-[#141c17]">Your Cart</h2>
            {cart.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-[#cfd9d3] bg-white px-4 py-12 text-center">
                <ShoppingCart className="mx-auto size-10 text-[#94a39b]" />
                <p className="mt-2 text-sm font-semibold text-[#64746b]">
                  Your cart is empty
                </p>
                <button
                  type="button"
                  onClick={() => setTab("home")}
                  className="mt-3 rounded-full bg-[#16a34a] px-5 py-2 text-xs font-bold text-white"
                >
                  Browse Groceries
                </button>
              </div>
            ) : (
              <>
                <ul className="space-y-2">
                  {cart.map((c) => (
                    <li
                      key={c.code}
                      className="flex items-center justify-between rounded-2xl bg-white p-3 shadow-2xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold">{c.name}</p>
                        <p className="text-xs text-[#64746b]">
                          {formatINR(c.price)} × {c.qty} ={" "}
                          <span className="font-bold text-[#141c17]">
                            {formatINR(c.price * c.qty)}
                          </span>
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 rounded-xl bg-[#EAF7EE] px-1.5 py-1 text-[#15803D]">
                        <button
                          type="button"
                          onClick={() =>
                            bump(
                              { id: c.code, code: c.code, name: c.name, unitPrice: c.price, quantity: 99 },
                              -1,
                            )
                          }
                          className="flex h-7 w-7 items-center justify-center rounded-lg bg-white"
                        >
                          <Minus className="size-3.5" />
                        </button>
                        <span className="w-5 text-center text-xs font-extrabold">
                          {c.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            bump(
                              { id: c.code, code: c.code, name: c.name, unitPrice: c.price, quantity: 99 },
                              1,
                            )
                          }
                          className="flex h-7 w-7 items-center justify-center rounded-lg bg-white"
                        >
                          <Plus className="size-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>

                <div className="space-y-2.5 rounded-3xl bg-white p-4 shadow-2xs">
                  <div className="flex gap-2">
                    {(["delivery", "pickup"] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setFulfill(mode)}
                        className={`h-9 flex-1 rounded-full text-xs font-bold capitalize ${
                          fulfill === mode
                            ? "bg-[#16a34a] text-white"
                            : "bg-[#f4f7f5] text-[#64746b]"
                        }`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your Name *"
                    className="h-10 w-full rounded-xl border border-[#e5ece8] px-3 text-sm outline-none focus:border-[#16a34a]"
                  />
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Phone / WhatsApp Number *"
                    inputMode="tel"
                    className="h-10 w-full rounded-xl border border-[#e5ece8] px-3 text-sm outline-none focus:border-[#16a34a]"
                  />
                  {fulfill === "delivery" ? (
                    <div className="space-y-2 rounded-2xl bg-[#f4f7f5] p-3">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-xs font-extrabold text-[#141c17]">
                          <MapPin className="size-3.5 text-[#16a34a]" />
                          Delivery Address
                        </span>
                        <div className="flex gap-1">
                          {(["Home", "Work", "Other"] as const).map((tag) => {
                            const saved = savedAddresses.find((a) => a.tag === tag);
                            return (
                              <button
                                key={tag}
                                type="button"
                                onClick={() => {
                                  setAddressTag(tag);
                                  if (saved) setAddress(saved.text);
                                }}
                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                  addressTag === tag
                                    ? "bg-[#16a34a] text-white"
                                    : "bg-white text-[#64746b]"
                                }`}
                              >
                                {tag}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      {savedAddresses.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {savedAddresses.map((a) => (
                            <button
                              key={a.tag}
                              type="button"
                              onClick={() => {
                                setAddressTag(a.tag);
                                setAddress(a.text);
                              }}
                              className={`max-w-full truncate rounded-xl border px-2.5 py-1 text-[11px] font-semibold ${
                                address.trim() === a.text
                                  ? "border-[#16a34a] bg-[#EAF7EE] text-[#15803D]"
                                  : "border-[#e5ece8] bg-white text-[#64746b]"
                              }`}
                            >
                              {a.tag}: {a.text}
                            </button>
                          ))}
                        </div>
                      ) : null}
                      <textarea
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        rows={2}
                        placeholder="House / Flat No., Street, Landmark *"
                        className="w-full rounded-xl border border-[#e5ece8] bg-white px-3 py-2 text-sm outline-none focus:border-[#16a34a]"
                      />
                    </div>
                  ) : null}

                  {/* Date & Time Slot Options */}
                  <div className="space-y-2 rounded-2xl bg-[#f4f7f5] p-3">
                    <span className="flex items-center gap-1.5 text-xs font-extrabold text-[#141c17]">
                      <Calendar className="size-3.5 text-[#16a34a]" />
                      {fulfill === "delivery" ? "Delivery Date & Time" : "Pickup Date & Time"}
                    </span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDeliveryTiming("instant")}
                        className={`h-8 flex-1 rounded-full text-[11px] font-bold ${
                          deliveryTiming === "instant"
                            ? "bg-[#16a34a] text-white"
                            : "bg-white text-[#64746b]"
                        }`}
                      >
                        Instant (~15m)
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeliveryTiming("scheduled")}
                        className={`h-8 flex-1 rounded-full text-[11px] font-bold ${
                          deliveryTiming === "scheduled"
                            ? "bg-[#16a34a] text-white"
                            : "bg-white text-[#64746b]"
                        }`}
                      >
                        Schedule Date &amp; Time
                      </button>
                    </div>

                    {deliveryTiming === "scheduled" ? (
                      <div className="space-y-2 pt-1">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDeliveryDate(todayIso)}
                            className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                              deliveryDate === todayIso
                                ? "bg-[#141c17] text-white"
                                : "bg-white text-[#64746b]"
                            }`}
                          >
                            Today
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeliveryDate(tomorrowIso)}
                            className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                              deliveryDate === tomorrowIso
                                ? "bg-[#141c17] text-white"
                                : "bg-white text-[#64746b]"
                            }`}
                          >
                            Tomorrow
                          </button>
                          <input
                            type="date"
                            min={todayIso}
                            value={deliveryDate}
                            onChange={(e) => setDeliveryDate(e.target.value)}
                            className="h-8 flex-1 rounded-xl border border-[#e5ece8] bg-white px-2 text-xs font-semibold outline-none focus:border-[#16a34a]"
                          />
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {[
                            "8 AM – 10 AM",
                            "10 AM – 1 PM",
                            "1 PM – 4 PM",
                            "4 PM – 7 PM",
                            "7 PM – 9:30 PM",
                            "Custom",
                          ].map((slot) => (
                            <button
                              key={slot}
                              type="button"
                              onClick={() => setDeliverySlot(slot)}
                              className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                                deliverySlot === slot
                                  ? "bg-[#16a34a] text-white"
                                  : "bg-white text-[#64746b]"
                              }`}
                            >
                              {slot}
                            </button>
                          ))}
                        </div>

                        {deliverySlot === "Custom" ? (
                          <input
                            type="time"
                            value={customTime}
                            onChange={(e) => setCustomTime(e.target.value)}
                            className="h-9 w-full rounded-xl border border-[#e5ece8] bg-white px-3 text-sm font-semibold outline-none focus:border-[#16a34a]"
                          />
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Note for shop (optional)"
                    className="h-10 w-full rounded-xl border border-[#e5ece8] px-3 text-sm outline-none focus:border-[#16a34a]"
                  />

                  <div className="flex items-center justify-between border-t border-[#e5ece8] pt-2.5">
                    <span className="text-sm font-semibold text-[#64746b]">Total</span>
                    <span className="text-lg font-extrabold text-[#141c17]">
                      {formatINR(cartTotal)}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={placing}
                    onClick={() => void placeOrder()}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#16a34a] text-sm font-extrabold text-white shadow-sm disabled:opacity-60"
                  >
                    <CheckCircle2 className="size-4" />
                    {placing ? "Sending Order..." : `Place Order · ${formatINR(cartTotal)}`}
                  </button>
                </div>
              </>
            )}
          </section>
        ) : null}

        {tab === "orders" ? (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-extrabold text-[#141c17]">
                  Orders &amp; History
                </h2>
                {orders.length > 0 ? (
                  <p className="text-[11px] text-[#64746b]">
                    {orders.length} order(s) · Total spent{" "}
                    <strong className="text-[#141c17]">
                      {formatINR(orders.reduce((s, o) => s + o.total, 0))}
                    </strong>
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => void loadOrders()}
                className="flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-[#16a34a] shadow-2xs"
              >
                <RefreshCw className="size-3.5" />
                Refresh
              </button>
            </div>

            {orders.length > 0 ? (
              <div className="flex gap-1.5 rounded-full bg-white p-1 shadow-2xs ring-1 ring-[#e5ece8]">
                {(
                  [
                    { id: "all", label: "All Orders" },
                    { id: "active", label: "Live / Active" },
                    { id: "history", label: "Past History" },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setOrderFilter(f.id)}
                    className={`h-8 flex-1 rounded-full text-xs font-bold transition-colors ${
                      orderFilter === f.id
                        ? "bg-[#16a34a] text-white"
                        : "text-[#64746b]"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            ) : null}

            {filteredOrders.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-[#cfd9d3] bg-white px-4 py-12 text-center text-sm text-[#64746b]">
                {orders.length === 0
                  ? "No orders yet. Place your first order from Home!"
                  : "No orders in this filter."}
              </div>
            ) : (
              <ul className="space-y-3">
                {filteredOrders.map((o) => {
                  const info = getTrackerInfo(o.status, o.fulfillment, shop.name);
                  const steps =
                    o.fulfillment === "pickup"
                      ? ["Placed", "Packing", "Items Ready", "Picked Up"]
                      : ["Placed", "Packing", "Items Ready", "On the Way"];
                  return (
                    <li
                      key={o.id}
                      className="overflow-hidden rounded-3xl bg-white shadow-2xs ring-1 ring-[#e5ece8]"
                    >
                      {/* Blinkit / Zomato Top Status Header */}
                      <div
                        className={`flex items-center justify-between gap-2 px-4 py-3 ${
                          info.isLate
                            ? "bg-amber-500 text-white"
                            : info.isCancelled
                              ? "bg-rose-600 text-white"
                              : info.step === 4
                                ? "bg-[#16a34a] text-white"
                                : "bg-[#141c17] text-white"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            {info.step < 4 && !info.isCancelled ? (
                              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                            ) : null}
                            <p className="truncate text-sm font-extrabold">{info.title}</p>
                          </div>
                          <p className="truncate text-[11px] text-white/80">{info.sub}</p>
                        </div>
                        <span className="shrink-0 rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-extrabold">
                          {info.eta}
                        </span>
                      </div>

                      <div className="space-y-3 p-4">
                        {/* 4-Step Visual Progress Bar */}
                        {!info.isCancelled ? (
                          <div className="grid grid-cols-4 gap-1.5">
                            {steps.map((label, idx) => {
                              const stepNum = idx + 1;
                              const done = info.step >= stepNum;
                              const current = info.step === stepNum && info.step < 4;
                              return (
                                <div key={label} className="space-y-1 text-center">
                                  <div
                                    className={`h-1.5 w-full rounded-full transition-colors ${
                                      done
                                        ? info.isLate
                                          ? "bg-amber-500"
                                          : "bg-[#16a34a]"
                                        : "bg-[#e5ece8]"
                                    } ${current ? "animate-pulse" : ""}`}
                                  />
                                  <p
                                    className={`truncate text-[10px] font-bold ${
                                      done ? "text-[#141c17]" : "text-[#94a39b]"
                                    }`}
                                  >
                                    {label}
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        ) : null}

                        {info.isLate ? (
                          <div className="flex items-center gap-2 rounded-2xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
                            <AlertTriangle className="size-4 shrink-0 text-amber-600" />
                            <span>
                              Sorry for the delay! Your order is marked priority and will reach you soon.
                            </span>
                          </div>
                        ) : null}

                        <div className="flex items-center justify-between text-[11px] text-[#64746b]">
                          <span className="font-bold text-[#141c17]">{o.id}</span>
                          <span className="capitalize">
                            {o.fulfillment} ·{" "}
                            {new Date(o.createdAt).toLocaleString("en-IN", {
                              day: "numeric",
                              month: "short",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>

                        {o.note ? (
                          <p className="rounded-xl bg-[#f4f7f5] px-2.5 py-1.5 text-[11px] font-medium text-[#141c17]">
                            {o.note}
                          </p>
                        ) : null}

                        <ul className="space-y-0.5 border-t border-[#e5ece8] pt-2 text-xs text-[#64746b]">
                          {o.lines.map((l) => (
                            <li key={l.productCode} className="flex justify-between">
                              <span>
                                {l.productName} × {l.quantity}
                              </span>
                              <span className="font-semibold text-[#141c17]">
                                {formatINR(l.quantity * l.unitPrice)}
                              </span>
                            </li>
                          ))}
                        </ul>

                        <div className="flex items-center justify-between border-t border-[#e5ece8] pt-2 text-xs font-extrabold text-[#141c17]">
                          <span>Total · {formatINR(o.total)}</span>
                          <button
                            type="button"
                            onClick={() => reorder(o)}
                            className="rounded-full bg-[#EAF7EE] px-3 py-1 text-[11px] font-extrabold text-[#15803D] hover:bg-[#16a34a] hover:text-white"
                          >
                            Reorder
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        ) : null}

        {tab === "account" ? (
          <section className="space-y-3">
            <h2 className="text-lg font-extrabold text-[#141c17]">Account &amp; Store</h2>
            <div className="space-y-3 rounded-3xl bg-white p-4 shadow-2xs">
              <div className="flex items-center gap-2 text-sm font-bold text-[#141c17]">
                <Store className="size-4 text-[#16a34a]" />
                <span>Connected Kirana Shop</span>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#64746b]">
                  Supabase Project URL (recommended for APK)
                </label>
                <input
                  value={supaUrl}
                  onChange={(e) => setSupaUrl(e.target.value)}
                  placeholder="https://xxxxx.supabase.co"
                  className="h-10 w-full rounded-xl border border-[#e5ece8] px-3 text-sm outline-none focus:border-[#16a34a]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#64746b]">
                  Supabase Anon Key
                </label>
                <input
                  value={supaKey}
                  onChange={(e) => setSupaKey(e.target.value)}
                  placeholder="eyJhbGciOi..."
                  className="h-10 w-full rounded-xl border border-[#e5ece8] px-3 text-sm outline-none focus:border-[#16a34a]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#64746b]">
                  Shop Code
                </label>
                <input
                  value={shopCode}
                  onChange={(e) => {
                    const v = e.target.value.toUpperCase();
                    setShopCode(v);
                    localStorage.setItem("rb_shop_code", v);
                  }}
                  placeholder="DEFAULT"
                  className="h-10 w-full rounded-xl border border-[#e5ece8] px-3 text-sm outline-none focus:border-[#16a34a]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#64746b]">
                  Fallback Shop Server URL (optional)
                </label>
                <input
                  value={shopBaseUrl}
                  onChange={(e) => {
                    setShopBaseUrl(e.target.value);
                    localStorage.setItem("rb_shop_url", e.target.value);
                  }}
                  placeholder="https://retail-buddy.vercel.app"
                  className="h-10 w-full rounded-xl border border-[#e5ece8] px-3 text-sm outline-none focus:border-[#16a34a]"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  saveSupabaseConfig(supaUrl, supaKey);
                  void loadShop();
                  showToast("Connected & refreshed shop catalog!");
                }}
                className="h-10 w-full rounded-xl bg-[#16a34a] text-xs font-extrabold text-white"
              >
                Save &amp; Sync Store
              </button>
            </div>
          </section>
        ) : null}
      </main>

      {/* Bottom 4-Tab Bar */}
      <nav
        aria-label="Customer navigation"
        className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-md border-t border-[#e5ece8] bg-white/95 px-4 py-2 backdrop-blur-md"
        style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}
      >
        <div className="grid grid-cols-4 text-center text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => setTab("home")}
            className={`flex flex-col items-center gap-0.5 ${
              tab === "home" ? "text-[#16a34a]" : "text-[#64746b]"
            }`}
          >
            <Home className="size-5" />
            <span>Home</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("orders")}
            className={`flex flex-col items-center gap-0.5 ${
              tab === "orders" ? "text-[#16a34a]" : "text-[#64746b]"
            }`}
          >
            <ShoppingBag className="size-5" />
            <span>Orders</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("cart")}
            className={`relative flex flex-col items-center gap-0.5 ${
              tab === "cart" ? "text-[#16a34a]" : "text-[#64746b]"
            }`}
          >
            <span className="relative">
              <ShoppingCart className="size-5" />
              {cartCount > 0 ? (
                <span className="absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[9px] font-bold text-white">
                  {cartCount}
                </span>
              ) : null}
            </span>
            <span>Cart</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("account")}
            className={`flex flex-col items-center gap-0.5 ${
              tab === "account" ? "text-[#16a34a]" : "text-[#64746b]"
            }`}
          >
            <UserRound className="size-5" />
            <span>Account</span>
          </button>
        </div>
      </nav>
    </div>
  );
}

function getTrackerInfo(
  status: string,
  fulfillment: "pickup" | "delivery",
  shopName: string,
): {
  title: string;
  sub: string;
  eta: string;
  step: number;
  isLate: boolean;
  isCancelled: boolean;
} {
  const s = status.toLowerCase();
  if (s === "cancelled") {
    return {
      title: "Order Cancelled",
      sub: `Cancelled by ${shopName}`,
      eta: "Cancelled",
      step: 0,
      isLate: false,
      isCancelled: true,
    };
  }
  if (s === "delivered" || s === "billed") {
    return {
      title: fulfillment === "pickup" ? "Order Picked Up" : "Order Delivered!",
      sub: `Thanks for shopping with ${shopName}`,
      eta: "Delivered",
      step: 4,
      isLate: false,
      isCancelled: false,
    };
  }
  if (s === "late") {
    return {
      title: "Running a little late",
      sub: `${shopName} is rushing your order`,
      eta: "Delayed",
      step: 3,
      isLate: true,
      isCancelled: false,
    };
  }
  if (s === "out_for_delivery") {
    return {
      title: "Out for Delivery",
      sub: `Rider is on the way from ${shopName}`,
      eta: "~5-8 mins",
      step: 4,
      isLate: false,
      isCancelled: false,
    };
  }
  if (s === "ready") {
    return {
      title: "Items Ready!",
      sub:
        fulfillment === "pickup"
          ? `Packed & ready for pickup at ${shopName}`
          : "Packed & waiting for rider pickup",
      eta: fulfillment === "pickup" ? "Ready Now" : "~8-10 mins",
      step: 3,
      isLate: false,
      isCancelled: false,
    };
  }
  if (s === "packing") {
    return {
      title: "Packing your groceries",
      sub: `${shopName} is hand-picking your items`,
      eta: "~10-12 mins",
      step: 2,
      isLate: false,
      isCancelled: false,
    };
  }
  if (s === "accepted") {
    return {
      title: "Order Confirmed",
      sub: `${shopName} accepted your order`,
      eta: "~12-15 mins",
      step: 2,
      isLate: false,
      isCancelled: false,
    };
  }
  return {
    title: "Order Placed",
    sub: `Waiting for ${shopName} to confirm`,
    eta: "~15-20 mins",
    step: 1,
    isLate: false,
    isCancelled: false,
  };
}
