import { useState } from "react";
import OrderCard from "./OrderCard";

const STATUSES = ["Preparing", "Ready for pickup", "Completed", "Cancelled"];

export default function KanbanQueuePage({ orders = [], setOrders, notify, refreshMenu }) {
  const [dragId, setDragId] = useState(null);
  const [overStatus, setOverStatus] = useState(null);
  const [collapsed, setCollapsed] = useState({
    Completed: false,
    Cancelled: true, // Start collapsed to save space
  });

  const updateStatus = async (trackingId, status) => {
    const snapshot = [...orders];
    setOrders(orders.map((o) => (o.tracking_id === trackingId ? { ...o, status } : o)));

    try {
      const res = await fetch(`/api/orders/${trackingId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `HTTP ${res.status}`);
      }
      notify(`Order ${trackingId} moved to "${status}".`);
    } catch (err) {
      console.error("Status update failed:", err);
      setOrders(snapshot); 
      notify(`Error: ${err.message}`);
    }
  };

  const cancelOrder = async (trackingId, reason) => {
    const snapshot = [...orders];
    setOrders(orders.map((o) => (o.tracking_id === trackingId ? { ...o, status: "Cancelled", cancel_reason: reason } : o)));

    try {
      const res = await fetch(`/api/orders/${trackingId}/cancel`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });

      if (!res.ok) throw new Error("Failed to cancel");
      notify(`Order ${trackingId} cancelled.`);
      
      // Update the stock in real-time on the admin side
      if (refreshMenu) refreshMenu();
    } catch (err) {
      setOrders(snapshot); 
      notify(`Error: ${err.message}`);
    }
  };

  const handleDrop = (e, status) => {
    e.preventDefault();
    const id = e.dataTransfer.getData("text/plain") || dragId;
    setOverStatus(null);
    setDragId(null);
    
    if (!id) return;
    const order = orders.find((o) => o.tracking_id === id || o.id === id);
    if (!order || order.status === status) return;

    if (status === "Cancelled") {
      const reason = window.prompt(
        "Enter cancellation reason (e.g., Out of stock):",
        "Out of stock"
      );
      if (reason !== null) {
        cancelOrder(order.tracking_id || order.id, reason);
      }
      return;
    }
    
    updateStatus(order.tracking_id || order.id, status);
  };

  const dotColor = {
    Preparing: "bg-[#f0a52a]",
    "Ready for pickup": "bg-green",
    Completed: "bg-[#6b7f8a]",
    Cancelled: "bg-[#b13434]",
  };

  return (
    <>
      <div className="flex items-center justify-between gap-3 mb-[21px]">
        <div>
          <h1 className="text-2xl md:text-[27px] font-bold tracking-[-.8px] mb-[6px]">
            Order queue
          </h1>
          <p className="text-muted text-xs">
            Drag orders between columns or use the status menu to update preparation.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-[14px] items-start">
        {STATUSES.map((status) => {
          const list = orders.filter((o) => o.status === status);
          const isCollapsed = (status === "Completed" || status === "Cancelled") && collapsed[status];
          
          return (
            <div
              key={status}
              className={`bg-[#f3f8f4] border border-line rounded-xl flex flex-col min-w-0 ${
                isCollapsed ? "!min-h-0" : "min-h-[140px] md:min-h-[220px]"
              }`}
            >
              <div className="relative px-[14px] pt-[13px] pb-[11px] border-b border-line flex justify-center items-center gap-2 bg-white rounded-t-xl">
                <div className="flex items-center justify-center gap-2 min-w-0">
                  <span className={`w-[9px] h-[9px] rounded-full shrink-0 ${dotColor[status]}`} />
                  <h2 className="text-xs font-bold text-center m-0">{status}</h2>
                  <span className="bg-[#e7f1e9] text-green-dark text-[10px] font-extrabold rounded-[20px] px-2 py-[2px] min-w-[22px] text-center shrink-0">
                    {list.length}
                  </span>
                </div>
                {(status === "Completed" || status === "Cancelled") && (
                  <button
                    onClick={() => setCollapsed({ ...collapsed, [status]: !collapsed[status] })}
                    className={`absolute right-[14px] border border-line bg-white rounded-md w-6 h-6 text-[11px] text-muted grid place-items-center transition-transform ${
                      isCollapsed ? "-rotate-90" : ""
                    }`}
                  >
                    ▾
                  </button>
                )}
              </div>
              {!isCollapsed && (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setOverStatus(status);
                  }}
                  onDragLeave={() => setOverStatus(null)}
                  onDrop={(e) => handleDrop(e, status)}
                  className={`p-[10px] flex flex-col gap-[10px] flex-1 min-h-[80px] md:min-h-[120px] rounded-b-xl transition ${
                    overStatus === status
                      ? "bg-[#e3f3e7] outline outline-2 outline-dashed outline-green -outline-offset-[6px]"
                      : ""
                  }`}
                >
                  {list.length ? (
                    list.map((o) => (
                      <OrderCard
                        key={o.tracking_id || o.id}
                        order={o}
                        onDragStart={() => setDragId(o.tracking_id || o.id)}
                        onDragEnd={() => setDragId(null)}
                        onStatusChange={(s) => updateStatus(o.tracking_id || o.id, s)}
                        onCancel={cancelOrder}
                        isDragging={dragId === (o.tracking_id || o.id)}
                      />
                    ))
                  ) : (
                    <div className="text-center text-muted text-[10px] py-[22px] px-[10px] border border-dashed border-[#d6e4da] rounded-[9px] bg-[#fbfdfb]">
                      <span className="block text-[22px] mb-[6px] opacity-60">
                        {status === "Completed" ? "✓" : status === "Cancelled" ? "✕" : "▢"}
                      </span>
                      No orders {status === "Cancelled" ? "cancelled" : status === "Completed" ? "completed yet" : "here"}.
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}