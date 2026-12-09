import { useMemo, useState } from "react";
import { foodFallback, money, now } from "../../lib/helpers";
import { placeOrder } from "../../hooks/useOfflineOrder";

export default function CartPage({
  menu, cart, setCart, currentUser, orders, setOrders, notify, setTab, refreshMenu, // <--- ADD refreshMenu
}) {
  const [notes, setNotes] = useState("");
  const [payment, setPayment] = useState("Cash");
  const [placing, setPlacing] = useState(false);

  const entries = useMemo(
    () =>
      Object.entries(cart).filter(
        ([id, q]) => q > 0 && menu.some((m) => m.id === id)
      ),
    [cart, menu]
  );

  const subtotal = entries.reduce(
    (s, [id, q]) => s + menu.find((m) => m.id === id).price * q,
    0
  );

  const changeQty = (id, delta) => {
    const m = menu.find((x) => x.id === id);
    const next = Math.max(0, Math.min(m.stock, (cart[id] || 0) + delta));
    const copy = { ...cart };
    if (!next) delete copy[id];
    else copy[id] = next;
    setCart(copy);
  };

  const removeItem = (id) => {
    const copy = { ...cart };
    delete copy[id];
    setCart(copy);
  };

  const checkout = async () => {
    if (!entries.length || placing) return;

    if (payment === "GCash (Xendit)" && !navigator.onLine) {
      return notify("GCash (Xendit) requires an internet connection.");
    }

    setPlacing(true);

    for (const [id, q] of entries) {
      const m = menu.find((x) => x.id === id);
      if (!m || m.stock < q) {
        setPlacing(false);
        return notify("Stock changed. Please review your cart.");
      }
    }

    const items = entries.map(([id, q]) => {
      const m = menu.find((x) => x.id === id);
      const numericId = parseInt(id.replace(/\D/g, ""), 10) || id;
      return { id: numericId, name: m.name, qty: q, price: m.price, stall: m.stall };
    });
    const total = items.reduce((s, i) => s + i.qty * i.price, 0);

    try {
      const result = await placeOrder({
        user: currentUser.email,
        customer: currentUser.name,
        items,
        total,
        notes,
        payment,
        status: payment === "GCash (Xendit)" ? "Pending payment" : "Preparing",
        createdAt: now(),
        timestamp: Date.now(),
      });

      if (result.failed) {
        notify("Order failed. Please try again.");
        return;
      }

      const displayId = result.trackingId ? result.trackingId : "LOCAL-" + result.idempotencyKey;

      setOrders([
        {
          id: displayId,
          user: currentUser.email,
          customer: currentUser.name,
          items,
          total,
          notes,
          payment,
          status: result.status || (payment === "GCash (Xendit)" ? "Pending payment" : "Preparing"),
          createdAt: now(),
          timestamp: Date.now(),
          _queued: result.queued,
        },
        ...orders,
      ]);

      setCart({});
      setNotes("");
      if (refreshMenu) refreshMenu();

      if (result.queued) {
        notify("Offline — order saved locally.");
        setTab("orders");
        return;
      }

      if (payment === "GCash (Xendit)" && result.trackingId) {
        notify("Order created. Redirecting to Xendit...");
        const payRes = await fetch("/api/payments/xendit/invoice", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ trackingId: result.trackingId }),
        });
        const payData = await payRes.json().catch(() => ({}));
        if (!payRes.ok || !payData.invoiceUrl) {
          notify(payData.error || "Order created, but payment link could not be generated.");
          setTab("orders");
          return;
        }
        window.location.href = payData.invoiceUrl;
        return;
      }

      notify(`Order placed! Tracking #: ${displayId}`);
      setTab("orders");
    } finally {
      setPlacing(false);
    }
  };

  return (
    <>
      <div className="mb-5">
        <span className="eyebrow">ALMOST THERE</span>
        <h1 className="text-2xl md:text-[27px] font-bold tracking-[-.8px] my-[7px]">
          Your cart
        </h1>
        <p className="text-muted text-xs">Review your items before placing your order.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[1.4fr_.8fr] gap-5 items-start">
        <div className="grid gap-[10px] md:order-none order-2">
          {entries.length ? (
            entries.map(([id, q]) => {
              const m = menu.find((x) => x.id === id);
              return (
                <article key={id} className="bg-white border border-line rounded-xl p-3 grid grid-cols-[76px_1fr_auto] gap-[13px] items-center">
                  <img src={m.image || foodFallback} onError={(e) => (e.currentTarget.src = foodFallback)} className="w-[76px] h-[70px] object-cover rounded-lg" />
                  <div>
                    <h3 className="text-xs font-bold mb-[5px]">{m.name}</h3>
                    <small className="text-muted text-[10px]">{m.stall} · {money(m.price)} each</small>
                    <div className="flex items-center gap-2 mt-[9px]">
                      <button onClick={() => changeQty(id, -1)} className="border border-[#d9e9dd] bg-[#f4faf5] text-green w-6 h-6 rounded-md font-extrabold">−</button>
                      <strong>{q}</strong>
                      <button onClick={() => changeQty(id, 1)} className="border border-[#d9e9dd] bg-[#f4faf5] text-green w-6 h-6 rounded-md font-extrabold">+</button>
                    </div>
                  </div>
                  <div className="text-xs font-extrabold whitespace-nowrap">
                    {money(m.price * q)}
                    <button onClick={() => removeItem(id)} className="border-0 bg-transparent text-[#bb6565] ml-[5px]">✕</button>
                  </div>
                </article>
              );
            })
          ) : (
            <div className="empty-state">
              <span>🛒</span>Your cart is empty.<br />Browse the menu and add something delicious.
            </div>
          )}
        </div>

        <aside className="bg-white border border-line rounded-[13px] p-[19px] md:order-none order-1">
          <h2 className="text-[17px] font-bold mb-[15px]">Order summary</h2>
          <div className="flex justify-between py-[9px] border-b border-[#edf2ee] text-xs text-[#68756c]"><span>Subtotal</span><strong>{money(subtotal)}</strong></div>
          <div className="flex justify-between py-[9px] border-b border-[#edf2ee] text-xs text-[#68756c]"><span>Service fee</span><strong>{money(0)}</strong></div>
          <div className="flex justify-between py-[9px] border-b border-[#edf2ee] font-extrabold text-ink text-sm mb-[17px]"><span>Total</span><strong>{money(subtotal)}</strong></div>

          <label className="block text-[11px] font-bold mt-[13px] mb-[7px]">Additional notes</label>
          <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. No onions, less ice..." className="w-full border border-line rounded-lg p-[10px] bg-[#fbfdfb] text-[#45534a]" />

          <label className="block text-[11px] font-bold mt-[13px] mb-[7px]">Payment method</label>
          <select value={payment} onChange={(e) => setPayment(e.target.value)} className="w-full h-[39px] border border-line rounded-lg px-[13px] bg-[#fbfdfb] text-[#45534a]">
            <option value="Cash">Cash</option>
            <option value="GCash (Xendit)">GCash (Xendit)</option>
            <option value="Pay at stall">Pay at stall</option>
          </select>

          <button onClick={checkout} disabled={!entries.length || placing} className="btn btn-green w-full mt-4 disabled:opacity-50">
            {placing ? "Placing…" : "Proceed to checkout"} <span>→</span>
          </button>
          <p className="text-[10px] text-muted text-center mt-[10px] mb-0">
            Please confirm your order before proceeding.
          </p>
        </aside>
      </div>
    </>
  );
}