import { useEffect } from "react";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { usePendingInventoryUpdates, usePendingOutbox } from "../db/localDB";

export default function OfflineBanner() {
  const online = useOnlineStatus();
  const pending = usePendingOutbox();
  const pendingInventory = usePendingInventoryUpdates();

  // Request a sync whenever connectivity returns.
  useEffect(() => {
    if (!online) return;
    navigator.serviceWorker?.ready.then((reg) => {
      reg.active?.postMessage({ type: "REQUEST_SYNC" });
      reg.sync?.register("handatala-sync-orders").catch(() => {});
    });
  }, [online]);

  // Listen for SW sync completion (for console logging / future toast).
  useEffect(() => {
    const handler = (event) => {
      if (event.data?.type === "SYNC_DONE") {
        console.log("[Sync] complete:", event.data.result);
      }
    };
    navigator.serviceWorker?.addEventListener("message", handler);
    return () =>
      navigator.serviceWorker?.removeEventListener("message", handler);
  }, []);

  const permanentCount = pending.filter(
    (p) => p.status === "failed" && p.permanent
  ).length;
  const transientCount = pending.filter(
    (p) => p.status === "pending" || (p.status === "failed" && !p.permanent)
  ).length;
  const inventoryPermanentCount = pendingInventory.filter(
    (update) => update.status === "failed" && update.permanent
  ).length;
  const inventoryTransientCount = pendingInventory.length - inventoryPermanentCount;
  const totalPermanentCount = permanentCount + inventoryPermanentCount;
  const totalTransientCount = transientCount + inventoryTransientCount;

  if (online && totalPermanentCount === 0 && totalTransientCount === 0) return null;

  return (
    <div
      className={`fixed top-0 left-0 right-0 z-50 text-white text-center text-xs py-1 px-3 ${
        !online
          ? "bg-[#b37400]"
          : totalPermanentCount > 0
          ? "bg-[#b13434]"
          : "bg-[#075b24]"
      }`}
    >
      {!online && "You're offline — orders and stock changes will be saved locally. "}
      {online && transientCount > 0 && `${transientCount} order(s) syncing… `}
      {online && inventoryTransientCount > 0 &&
        `${inventoryTransientCount} stock update(s) syncing… `}
      {permanentCount > 0 &&
        `${permanentCount} order(s) failed and need attention. `}
      {inventoryPermanentCount > 0 &&
        `${inventoryPermanentCount} stock update(s) failed and need attention.`}
    </div>
  );
}