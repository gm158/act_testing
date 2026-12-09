import { useState } from "react";
import { money, statusClass } from "../../lib/helpers";
import { usePermanentlyFailed } from "../../db/localDB";
import { retryFailedOrder } from "../../lib/syncQueue";

const FILTERS = ["All", "Pending payment", "Preparing", "Ready for pickup", "Completed", "Cancelled"];

export default function OrdersPage({ orders, currentUser, notify }) {
  const [filter, setFilter] = useState("All");
  const [receipt, setReceipt] = useState(null);
  const [receiptLoading, setReceiptLoading] = useState(null);
  const permanent = usePermanentlyFailed();

  const ownPermanent = permanent.filter(
    (p) => p.orderData?.user === currentUser.email
  );

  const list = orders.filter(
    (o) =>
      o.user === currentUser.email &&
      (filter === "All" || o.status === filter)
  );

  const openReceipt = async (trackingId) => {
    setReceiptLoading(trackingId);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(trackingId)}/receipt`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not load receipt.");
      setReceipt(data.receipt);
    } catch (err) {
      notify(err.message || "Could not load receipt.");
    } finally {
      setReceiptLoading(null);
    }
  };

  const resumePayment = async (trackingId) => {
    try {
      const res = await fetch("/api/payments/xendit/invoice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trackingId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.invoiceUrl) {
        throw new Error(data.error || "Could not open Xendit payment.");
      }
      window.location.href = data.invoiceUrl;
    } catch (err) {
      notify(err.message || "Could not open Xendit payment.");
    }
  };

  return (
    <>
      <div className="mb-5">
        <span className="eyebrow">YOUR FOOD JOURNEY</span>
        <h1 className="text-2xl md:text-[27px] font-bold tracking-[-.8px] my-[7px]">
          My orders
        </h1>
        <p className="text-muted text-xs">
          Keep track of your orders and pickup status.
        </p>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-5">
        {FILTERS.map((f) => (
          <button
            key={f}
            className={`chip ${filter === f ? "selected" : ""}`}
            onClick={() => setFilter(f)}
          >
            {f}
          </button>
        ))}
      </div>

      {ownPermanent.length > 0 && filter === "All" && (
        <div className="mb-4 space-y-2">
          {ownPermanent.map((row) => (
            <article
              key={row.idempotencyKey}
              className="bg-white border border-[#f0dada] rounded-[13px]
                px-4 py-3 grid grid-cols-[1fr_auto] gap-3 items-center"
            >
              <div>
                <div className="font-extrabold text-[#b13434] text-[13px]">
                  Order could not be sent
                </div>
                <div className="text-[11px] text-muted mt-1">
                  {row.lastError || "Server rejected this order."}
                </div>
              </div>
              <div className="flex flex-col gap-2 items-end">
                <strong className="text-xs font-extrabold">
                  {money(row.orderData.total)}
                </strong>
                <button
                  onClick={async () => {
                    await retryFailedOrder(row.idempotencyKey);
                    notify("Retrying your order…");
                  }}
                  className="text-[11px] font-bold text-green bg-transparent border-0"
                >
                  Retry
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <div className="grid gap-[13px]">
        {list.length ? (
          list.map((o) => {
            const uniqueStalls = [...new Set(o.items?.map((i) => i.stall).filter(Boolean))];

            return (
              <article
                key={o.id}
                className="bg-white border border-line rounded-[13px]
                  px-[13px] md:px-[19px] py-[13px] md:py-[17px]
                  flex flex-col gap-[10px]"
              >
                {o.status === "Ready for pickup" && uniqueStalls.length > 0 && (
                  <div className="bg-[#e3f5e7] border border-[#c2e6cb] text-[#16823a] 
                    px-4 py-3 rounded-lg mb-1 flex flex-col gap-1">
                    <div className="font-extrabold text-sm flex items-center gap-2">
                      <span>🔔</span> Ready for Pickup!
                    </div>
                    <div className="text-xs font-medium">
                      Please proceed to: <strong className="text-sm bg-white px-2 py-0.5 rounded shadow-sm ml-1">{uniqueStalls.join(" & ")}</strong>
                    </div>
                  </div>
                )}

                {o.status === "Cancelled" && (
                  <div className="bg-[#fdf2f2] border border-[#f0dada] text-[#b13434] 
                    px-4 py-3 rounded-lg mb-1 flex flex-col gap-1">
                    <div className="font-extrabold text-sm flex items-center gap-2">
                      <span>⚠️</span> Order Cancelled
                    </div>
                    <div className="text-xs font-medium">
                      Reason: {o.cancel_reason || "Cancelled by Admin"}
                    </div>
                  </div>
                )}

                <div className="flex flex-col md:flex-row justify-between gap-[10px]">
                  <div>
                    <div className="font-extrabold text-green-dark text-[13px]">
                      #{o.id}
                    </div>
                    <div className="text-[11px] text-muted my-[5px]">
                      Placed {new Date(o.created_at || o.createdAt).toLocaleString()} · {o.payment}
                      {o._queued && " · syncing"}
                      {o.payment === "GCash (Xendit)" && ` · payment ${String(o.payment_status || "Pending").toLowerCase()}`}
                    </div>
                    <div className="text-[11px] leading-[1.7] text-[#546158]">
                      {o.items.map((i) => `${i.qty}× ${i.name}`).join(" / ")}
                    </div>
                  </div>
                  <div className="flex md:flex-col md:items-end justify-between items-center gap-[14px]">
                    <span className={`status-pill ${o.status === "Cancelled" ? "bg-[#fdf2f2] text-[#b13434]" : statusClass(o.status)}`}>
                      {o.status}
                    </span>
                    <strong className="text-xs font-extrabold">
                      {money(o.total)}
                    </strong>
                    {o.status !== "Cancelled" &&
                      (o.payment !== "GCash (Xendit)" || o.payment_status === "Paid") && (
                      <button
                        onClick={() => openReceipt(o.id)}
                        disabled={receiptLoading === o.id}
                        className="border border-[#dce9df] bg-white text-green-dark
                          rounded-md px-2 py-1 text-[10px] font-bold disabled:opacity-50"
                      >
                        {receiptLoading === o.id ? "Loading…" : "Receipt"}
                      </button>
                    )}
                    {o.payment === "GCash (Xendit)" &&
                      o.payment_status === "Pending" &&
                      o.status !== "Cancelled" && (
                        <button
                          onClick={() => resumePayment(o.id)}
                          className="btn btn-green !py-1 !px-2 !text-[10px]"
                        >
                          Pay now
                        </button>
                      )}
                  </div>
                </div>
              </article>
            );
          })
        ) : (
          <div className="empty-state">
            <span>🧾</span>No orders to show yet.
          </div>
        )}
      </div>
      {receipt && (
        <div
          className="fixed inset-0 z-[110] bg-[#071d0f88] grid place-items-center p-4"
          onClick={(event) => event.target === event.currentTarget && setReceipt(null)}
        >
          <section className="bg-white rounded-xl p-5 w-full max-w-[480px] max-h-[90vh] overflow-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="eyebrow">HANDATALA RECEIPT</span>
                <h2 className="text-lg font-bold mt-1">Order #{receipt.tracking_id}</h2>
              </div>
              <button onClick={() => setReceipt(null)} className="btn btn-outline">Close</button>
            </div>
            <div className="text-xs text-muted my-4">
              <div>{receipt.customer_name} · {new Date(receipt.created_at).toLocaleString()}</div>
              <div>Payment: {receipt.payment_method} · {receipt.payment_status}</div>
              {receipt.gateway_reference && <div>Payment reference: {receipt.gateway_reference}</div>}
            </div>
            <div className="border-y border-line py-3 grid gap-2">
              {receipt.items.map((item, index) => (
                <div key={`${item.name}-${index}`} className="flex justify-between gap-3 text-xs">
                  <span>{item.quantity} × {item.name}</span>
                  <strong>{money(Number(item.subtotal))}</strong>
                </div>
              ))}
            </div>
            {receipt.notes && <p className="text-xs text-muted mt-3">Notes: {receipt.notes}</p>}
            <div className="flex justify-between mt-4 font-extrabold">
              <span>Total</span>
              <span>{money(Number(receipt.total_amount))}</span>
            </div>
            <button onClick={() => window.print()} className="btn btn-green w-full mt-4">
              Print receipt
            </button>
          </section>
        </div>
      )}
    </>
  );
}