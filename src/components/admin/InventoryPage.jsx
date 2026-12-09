import { useEffect, useMemo, useState } from "react";
import { foodFallback, money } from "../../lib/helpers";
import { usePendingInventoryUpdates } from "../../db/localDB";
import {
  discardFailedInventoryUpdate,
  queueInventoryStockUpdate,
  retryFailedInventoryUpdate,
} from "../../lib/syncQueue";

export default function InventoryPage({
  menu, setMenu, onOpenModal, notify, refreshMenu, readOnly = false,
}) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const [stall, setStall] = useState("all");
  const pendingInventoryUpdates = usePendingInventoryUpdates();

  useEffect(() => {
    if (!refreshMenu) return;
    const interval = setInterval(() => {
      const editingStock = document.activeElement?.dataset?.stockInput === "true";
      if (navigator.onLine && !editingStock) refreshMenu();
    }, 5000);
    return () => clearInterval(interval);
  }, [refreshMenu]);

  const stalls = useMemo(() => [...new Set(menu.map((m) => m.stall).filter(Boolean))], [menu]);
  const visibleItemIds = useMemo(() => new Set(menu.map((item) => item.id)), [menu]);
  const visiblePendingInventoryUpdates = pendingInventoryUpdates.filter(
    (update) => visibleItemIds.has(update.itemId)
  );

  const list = menu.filter(
    (m) =>
      String(m.name || "").toLowerCase().includes(q.toLowerCase()) &&
      (cat === "all" || m.category === cat) &&
      (stall === "all" || m.stall === stall)
  );
  const stockSyncByItem = useMemo(() => {
    const updates = new Map();
    for (const update of visiblePendingInventoryUpdates) {
      const current = updates.get(update.itemId);
      if (!current || current.createdAt < update.createdAt) {
        updates.set(update.itemId, update);
      }
    }
    return updates;
  }, [visiblePendingInventoryUpdates]);

  const updateStock = (id, value) => {
    const n = Math.max(0, Number(value) || 0);
    setMenu(menu.map((m) => (m.id === id ? { ...m, stock: n } : m)));
  };

  const removeItem = async (id) => {
    if (!window.confirm("Delete this menu item?")) return;
    try {
      const res = await fetch(`/api/menu/${encodeURIComponent(id)}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return notify(data.error || "Could not delete menu item.");
      setMenu(menu.filter((m) => m.id !== id));
      notify("Menu item deleted.");
    } catch (err) {
      console.error("[inventory] delete failed:", err);
      notify("Could not delete menu item. Check your connection.");
    }
  };

  const saveStock = async (id, value) => {
    if (readOnly) return;
    const stock = Number(value);
    if (!Number.isInteger(stock) || stock < 0 || stock > 1000000) {
      notify("Enter a valid stock quantity.");
      if (refreshMenu) await refreshMenu();
      return;
    }
    try {
      await queueInventoryStockUpdate(id, stock);
      notify(
        navigator.onLine
          ? "Stock update queued for synchronization."
          : "Stock saved offline; it will sync when online."
      );
    } catch (err) {
      console.error("[inventory] could not save stock update locally:", err);
      notify("Could not save this stock update locally.");
      if (refreshMenu) await refreshMenu();
    }
  };

  const retryStockUpdate = async (idempotencyKey) => {
    try {
      await retryFailedInventoryUpdate(idempotencyKey);
    } catch (err) {
      console.error("[inventory] could not retry stock update:", err);
      notify("Could not retry this stock update.");
    }
  };

  const dismissStockUpdate = async (idempotencyKey) => {
    try {
      await discardFailedInventoryUpdate(idempotencyKey);
      if (refreshMenu) await refreshMenu();
    } catch (err) {
      console.error("[inventory] could not dismiss stock update:", err);
      notify("Could not dismiss this failed stock update.");
    }
  };

  return (
    <>
      <div className="flex items-center justify-between gap-3 mb-[21px]">
        <div>
          <h1 className="text-2xl md:text-[27px] font-bold tracking-[-.8px] mb-[6px]">
            Inventory
          </h1>
          <p className="text-muted text-xs">
            {readOnly
              ? "View menu and current stock availability."
              : "Manage your menu items, pricing, and stock availability."}
          </p>
        </div>
        {!readOnly && (
          <button 
            onClick={() => onOpenModal("add")}
            className="btn btn-green !py-[10px] md:!py-3 !text-[10px] md:!text-sm"
          >
            ＋ Add menu item
          </button>
        )}
      </div>

      {visiblePendingInventoryUpdates.length > 0 && (
        <div className="mb-4 rounded-lg border border-[#e7d8a8] bg-[#fff9e8] px-3 py-2 text-xs">
          <strong>
            {visiblePendingInventoryUpdates.length} stock update(s) awaiting synchronization or attention.
          </strong>
          {visiblePendingInventoryUpdates.some((update) => update.status === "failed") && (
            <ul className="mt-1 list-disc pl-5 text-[#8a3d32]">
              {visiblePendingInventoryUpdates
                .filter((update) => update.status === "failed")
                .map((update) => (
                  <li key={update.idempotencyKey} className="flex flex-wrap items-center gap-2">
                    {update.itemId}: {update.lastError || "Synchronization failed"}
                    {!readOnly && (
                      <>
                        <button
                          onClick={() => retryStockUpdate(update.idempotencyKey)}
                          className="border-0 bg-transparent font-bold text-green underline"
                        >
                          Retry
                        </button>
                        {update.permanent && (
                          <button
                            onClick={() => dismissStockUpdate(update.idempotencyKey)}
                            className="border-0 bg-transparent font-bold text-[#b13434] underline"
                          >
                            Dismiss
                          </button>
                        )}
                      </>
                    )}
                  </li>
                ))}
            </ul>
          )}
        </div>
      )}

      <div className="flex flex-col md:flex-row flex-wrap gap-[10px] mb-[15px]">
        <div className="search-box md:max-w-[360px] h-10">
          <span>⌕</span>
          <input 
            type="search" 
            placeholder="Search menu items..."
            value={q} 
            onChange={(e) => setQ(e.target.value)} 
          />
        </div>
        <select 
          value={cat} 
          onChange={(e) => setCat(e.target.value)}
          className="border border-line rounded-[10px] px-[13px] h-[39px] md:h-10
            bg-white text-[#536057] flex-1 md:flex-none md:min-w-[135px]"
        >
          <option value="all">All categories</option>
          <option>Meals</option>
          <option>Snacks</option>
          <option>Drinks</option>
          <option>Desserts</option>
        </select>
        <select 
          value={stall} 
          onChange={(e) => setStall(e.target.value)}
          className="border border-line rounded-[10px] px-[13px] h-[39px] md:h-10
            bg-white text-[#536057] flex-1 md:flex-none md:min-w-[135px]"
        >
          <option value="all">All stalls</option>
          {stalls.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>

      <div className="bg-white border border-line rounded-[11px] overflow-x-auto">
        <table className="w-full border-collapse min-w-[700px]">
          <thead>
            <tr className="bg-[#f7faf7] text-[#7a887e] text-[9px] tracking-[.5px]">
              {["MENU ITEM", "CATEGORY", "STALL", "PRICE", "STOCK", ...(readOnly ? [] : ["ACTIONS"])].map((h) => (
                <th key={h} className="text-left px-[15px] py-[13px] font-bold">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.map((m) => (
              <tr key={m.id} className="border-t border-[#edf2ee] text-[10px]">
                <td className="px-[15px] py-3">
                  <div className="flex items-center gap-[10px] min-w-[160px]">
                    <img 
                      src={m.image || foodFallback}
                      onError={(e) => (e.currentTarget.src = foodFallback)}
                      className="w-[43px] h-10 rounded-[7px] object-cover" 
                    />
                    <div>
                      <strong className="text-[10px]">{m.name}</strong>
                      <small className="block text-muted text-[9px] mt-[3px]">
                        {m.id}
                      </small>
                      {stockSyncByItem.has(m.id) && (
                        <small className={`block text-[9px] mt-1 ${
                          stockSyncByItem.get(m.id).status === "failed"
                            ? "text-[#b13434]"
                            : "text-[#8a6800]"
                        }`}>
                          {stockSyncByItem.get(m.id).status === "failed"
                            ? "Stock sync needs attention"
                            : "Stock sync pending"}
                        </small>
                      )}
                    </div>
                  </div>
                </td>
                <td className="px-[15px] py-3">{m.category}</td>
                <td className="px-[15px] py-3">{m.stall}</td>
                <td className="px-[15px] py-3">{money(m.price)}</td>
                <td className="px-[15px] py-3">
                  {readOnly ? (
                    <span>{m.stock}</span>
                  ) : (
                    <div className="flex items-center gap-2">
                      <input 
                        type="number" 
                        min={0} 
                        value={m.stock}
                        data-stock-input="true"
                        onChange={(e) => updateStock(m.id, e.target.value)}
                        onBlur={(e) => saveStock(m.id, e.target.value)}
                        className="w-[60px] border border-line rounded-md p-[7px] text-[10px]" 
                      />
                      {m.stock <= 5 && (
                        <span className="text-[9px] font-bold text-[#b13434] bg-[#fdf2f2] px-1.5 py-0.5 rounded">
                          Low
                        </span>
                      )}
                    </div>
                  )}
                </td>
                {!readOnly && (
                  <td className="px-[15px] py-3">
                    <div className="flex gap-[6px]">
                      <button 
                        onClick={() => onOpenModal(m)}
                        className="border border-[#dce9df] bg-white text-green
                          rounded-md px-2 py-[6px] text-[9px] hover:bg-[#f4faf5]"
                      >
                        Edit
                      </button>
                      <button 
                        onClick={() => removeItem(m.id)}
                        className="border border-[#f0dada] bg-white text-[#bc5555]
                          rounded-md px-2 py-[6px] text-[9px] hover:bg-[#fdf2f2]"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {!list.length && (
          <div className="empty-state !border-0 !rounded-none">No items found.</div>
        )}
      </div>
    </>
  );
}