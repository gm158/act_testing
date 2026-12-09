import Dexie from "dexie";
import { useLiveQuery } from "dexie-react-hooks";

export const db = new Dexie("HandaTalaLocal");

db.version(1).stores({
  outbox: "idempotencyKey, status, createdAt, retryCount, permanent, orderData",
  menuCache: "id, category, name, price, stock, image, stall, active",
  ordersCache: "id, user, status, createdAt, total",
});

db.version(2).stores({
  outbox: "idempotencyKey, status, createdAt, retryCount, permanent, orderData",
  menuCache: "id, category, name, price, stock, image, stall, active",
  ordersCache: "id, user, status, createdAt, total",
  inventoryOutbox: "idempotencyKey, itemId, status, createdAt, retryCount, permanent",
});

export function usePendingOutbox() {
  return useLiveQuery(() => db.outbox.where("status").anyOf("pending", "failed").toArray(), [], []) || [];
}

export function usePendingInventoryUpdates() {
  return useLiveQuery(
    () => db.inventoryOutbox.where("status").anyOf("pending", "failed").toArray(),
    [],
    []
  ) || [];
}

export function usePermanentlyFailed() {
  return useLiveQuery(async () => {
    const rows = await db.outbox.where("status").equals("failed").toArray();
    return rows.filter((r) => r.permanent === true);
  }, [], []) || [];
}

export async function cacheMenu(items, { merge = false } = {}) {
  return db.transaction("rw", db.menuCache, db.inventoryOutbox, async () => {
    const pending = await db.inventoryOutbox
      .where("status")
      .anyOf("pending", "failed")
      .toArray();
    const pendingStock = new Map();
    for (const update of pending.sort((a, b) => a.createdAt - b.createdAt)) {
      if (!update.permanent) pendingStock.set(update.itemId, update.stock);
    }
    const updatedItems = items.map((item) => {
      const stock = pendingStock.get(item.id);
      return { ...item, stock: stock === undefined ? item.stock : stock, active: 1 };
    });
    if (!merge) {
      await db.menuCache.clear();
      await db.menuCache.bulkAdd(updatedItems);
      return updatedItems;
    }

    const existingItems = await db.menuCache.toArray();
    const itemsById = new Map(existingItems.map((item) => [item.id, item]));
    for (const item of updatedItems) itemsById.set(item.id, item);
    const cachedItems = [...itemsById.values()];
    await db.menuCache.bulkPut(cachedItems);
    return cachedItems;
  });
}

export async function getCachedMenu() {
  return db.menuCache.toArray();
}