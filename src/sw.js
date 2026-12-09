import { precacheAndRoute } from "workbox-precaching";
import { syncPendingInventoryUpdates, syncPendingOrders } from "./lib/syncQueue";

// Precache the app shell so it loads when offline
precacheAndRoute(self.__WB_MANIFEST || []);

// ---------------------------------------------------------
// Custom Sync Event Handler
// Flush persisted orders and stock updates when connectivity returns.
// ---------------------------------------------------------
self.addEventListener("sync", (event) => {
  if (event.tag === "handatala-sync-orders") {
    event.waitUntil(
      (async () => {
        try {
          const [result, inventoryResult] = await Promise.all([
            syncPendingOrders(),
            syncPendingInventoryUpdates(),
          ]);
          
          // Notify open windows/tabs so they can refresh if needed
          const clients = await self.clients.matchAll({ type: "window" });
          clients.forEach((client) => {
            client.postMessage({
              type: "SYNC_DONE",
              result,
              inventoryResult,
            });
          });

          // If some failed due to network issues (not 4xx), schedule a retry
          if (result.retried > 0 || inventoryResult.retried > 0) {
            await self.registration.sync.register("handatala-sync-orders");
          }
        } catch (err) {
          console.error("[SW] Sync failed:", err);
        }
      })()
    );
  }
});

// ---------------------------------------------------------
// Fallback Message Listener
// The React app can manually trigger a sync by posting a message
// (Used by OfflineBanner / useAppData when window comes online)
// ---------------------------------------------------------
self.addEventListener("message", (event) => {
  if (event.data?.type === "REQUEST_SYNC") {
    event.waitUntil((async () => {
      try {
        if (!self.registration.sync) throw new Error("Background Sync is unavailable");
        await self.registration.sync.register("handatala-sync-orders");
      } catch {
        // Fallback for browsers (like Safari) that don't support sync
        await Promise.all([syncPendingOrders(), syncPendingInventoryUpdates()]);
      }
    })());
  }
});