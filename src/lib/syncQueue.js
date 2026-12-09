import { db } from "../db/localDB";

export async function syncPendingOrders() {
  const pending = await db.outbox.where("status").equals("pending").toArray();
  const results = { synced: 0, failed: 0, retried: 0, syncedOrders: [] };
  const syncedOrders = []; // Array to hold successful syncs

  for (const row of pending) {
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": row.idempotencyKey,
        },
        body: JSON.stringify(row.orderData),
      });

      if (res.ok) {
        const body = await res.json();
        
        // Update the local Dexie database
        await db.outbox.update(row.idempotencyKey, {
          status: "synced",
          permanent: false,
          lastError: null,
        });
        
        await db.ordersCache.put({
          id: body.trackingId,
          user: row.orderData.user,
          status: body.status || "Preparing",
          createdAt: row.orderData.createdAt,
          total: row.orderData.total,
        });

        // Save the mapping of local key -> real tracking ID
        syncedOrders.push({
          localId: row.idempotencyKey,
          trackingId: body.trackingId,
        });
        
        results.synced++;
      } else if (res.status === 401 || res.status === 403) {
        await db.outbox.update(row.idempotencyKey, {
          status: "failed",
          permanent: false,
          lastError: "Sign in again to synchronize this order.",
        });
        results.failed++;
      } else if (res.status >= 400 && res.status < 500) {
        let message = `HTTP ${res.status}`;
        try {
          const errBody = await res.json();
          if (errBody?.error) message = errBody.error;
        } catch {}
        await db.outbox.update(row.idempotencyKey, {
          status: "failed",
          permanent: true,
          lastError: message,
        });
        results.failed++;
      } else {
        await db.outbox.update(row.idempotencyKey, {
          retryCount: (row.retryCount || 0) + 1,
          lastError: `HTTP ${res.status}`,
          permanent: false,
        });
        results.retried++;
      }
    } catch (err) {
      await db.outbox.update(row.idempotencyKey, {
        retryCount: (row.retryCount || 0) + 1,
        lastError: err?.message || "Network error",
        permanent: false,
      });
      results.retried++;
    }
  }

  // Broadcast the changes to the React app so the UI can update
  results.syncedOrders = syncedOrders;
  if (typeof window !== "undefined" && syncedOrders.length > 0) {
    window.dispatchEvent(new CustomEvent("orders-synced", { detail: syncedOrders }));
  }

  return results;
}

export async function queueInventoryStockUpdate(itemId, stock) {
  const idempotencyKey = `stock_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  await db.transaction("rw", db.inventoryOutbox, db.menuCache, async () => {
    await db.inventoryOutbox.add({
      idempotencyKey,
      itemId,
      stock,
      status: "pending",
      createdAt: Date.now(),
      retryCount: 0,
      permanent: false,
      lastError: null,
    });
    const cachedItem = await db.menuCache.get(itemId);
    if (cachedItem) await db.menuCache.put({ ...cachedItem, stock });
  });
  await triggerSync();
  return idempotencyKey;
}

export async function syncPendingInventoryUpdates() {
  const pending = await db.inventoryOutbox
    .where("status")
    .equals("pending")
    .sortBy("createdAt");
  const results = { synced: 0, failed: 0, retried: 0 };

  for (const row of pending) {
    try {
      const res = await fetch(`/api/menu/${encodeURIComponent(row.itemId)}/stock`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stock: row.stock }),
      });

      if (res.ok) {
        await db.inventoryOutbox.delete(row.idempotencyKey);
        results.synced++;
      } else if (res.status === 401 || res.status === 403) {
        const errorData = await res.json().catch(() => ({}));
        await db.inventoryOutbox.update(row.idempotencyKey, {
          status: "failed",
          permanent: false,
          lastError: errorData.error || "Sign in as an administrator to synchronize stock.",
        });
        results.failed++;
      } else if (res.status >= 400 && res.status < 500) {
        const errorData = await res.json().catch(() => ({}));
        await db.inventoryOutbox.update(row.idempotencyKey, {
          status: "failed",
          permanent: true,
          lastError: errorData.error || `HTTP ${res.status}`,
        });
        results.failed++;
      } else {
        await db.inventoryOutbox.update(row.idempotencyKey, {
          retryCount: (row.retryCount || 0) + 1,
          lastError: `HTTP ${res.status}`,
          permanent: false,
        });
        results.retried++;
      }
    } catch (err) {
      await db.inventoryOutbox.update(row.idempotencyKey, {
        retryCount: (row.retryCount || 0) + 1,
        lastError: err?.message || "Network error",
        permanent: false,
      });
      results.retried++;
    }
  }

  if (typeof window !== "undefined" && results.synced > 0) {
    window.dispatchEvent(new Event("inventory-synced"));
  }
  return results;
}

export async function autoRetryFailedOnLoad() {
  const [failedOrders, failedInventory] = await Promise.all([
    db.outbox.where("status").equals("failed").toArray(),
    db.inventoryOutbox.where("status").equals("failed").toArray(),
  ]);
  const retryableOrders = failedOrders.filter((row) => !row.permanent);
  const retryableInventory = failedInventory.filter((row) => !row.permanent);

  for (const row of retryableOrders) {
    await db.outbox.update(row.idempotencyKey, {
      status: "pending",
      retryCount: 0,
      lastError: null,
    });
  }
  for (const row of retryableInventory) {
    await db.inventoryOutbox.update(row.idempotencyKey, {
      status: "pending",
      retryCount: 0,
      lastError: null,
    });
  }

  const [pendingOrders, pendingInventory] = await Promise.all([
    db.outbox.where("status").equals("pending").count(),
    db.inventoryOutbox.where("status").equals("pending").count(),
  ]);
  if (pendingOrders > 0 || pendingInventory > 0) await triggerSync();
  return {
    retried: retryableOrders.length + retryableInventory.length,
    pending: pendingOrders + pendingInventory,
  };
}

async function triggerSync() {
  const canBackgroundSync =
    "serviceWorker" in navigator && "SyncManager" in window;

  if (navigator.onLine) {
    const [orderResult, inventoryResult] = await Promise.all([
      syncPendingOrders(),
      syncPendingInventoryUpdates(),
    ]);
    if (orderResult.retried > 0 || inventoryResult.retried > 0) {
      await registerBackgroundSync(canBackgroundSync);
    }
    return;
  }

  if (canBackgroundSync) {
    try {
      const reg = await navigator.serviceWorker.ready;
      await reg.sync.register("handatala-sync-orders");
      return;
    } catch {}
  }
  try {
    await Promise.all([syncPendingOrders(), syncPendingInventoryUpdates()]);
  } catch (err) {
    console.warn("[sync] fallback flush failed:", err?.message);
  }
}

async function registerBackgroundSync(canBackgroundSync) {
  if (!canBackgroundSync) return;
  try {
    const reg = await navigator.serviceWorker.ready;
    await reg.sync.register("handatala-sync-orders");
  } catch (err) {
    console.warn("[sync] background retry could not be scheduled:", err?.message);
  }
}

export async function retryFailedOrder(idempotencyKey) {
  await db.outbox.update(idempotencyKey, {
    status: "pending",
    retryCount: 0,
    lastError: null,
    permanent: false,
  });
  await triggerSync();
}

export async function discardFailedOrder(idempotencyKey) {
  await db.outbox.delete(idempotencyKey);
}

export async function retryFailedInventoryUpdate(idempotencyKey) {
  await db.inventoryOutbox.update(idempotencyKey, {
    status: "pending",
    retryCount: 0,
    lastError: null,
    permanent: false,
  });
  await triggerSync();
}

export async function discardFailedInventoryUpdate(idempotencyKey) {
  await db.inventoryOutbox.delete(idempotencyKey);
}