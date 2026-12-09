import { db } from "../db/localDB";
import { uid } from "../lib/helpers";

export async function placeOrder(orderData) {
  const idempotencyKey = "ord_" + uid();
  const order = {
    ...orderData,
    idempotencyKey,
    createdAt: Date.now(),
    localStatus: "pending",
  };

  await db.outbox.add({
    idempotencyKey,
    status: "pending",
    createdAt: Date.now(),
    retryCount: 0,
    permanent: false,
    lastError: null,
    orderData: order,
  });

  if (navigator.onLine) {
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify(order),
      });

      if (res.ok) {
        const body = await res.json();
        await db.outbox.update(idempotencyKey, { status: "synced" });
        
        // Save the tracking ID to cache
        await db.ordersCache.put({
          id: body.trackingId,
          user: order.user,
          status: body.status || "Preparing",
          createdAt: order.createdAt,
          total: order.total,
        });
        
        return { 
          queued: false, 
          idempotencyKey, 
          order, 
          serverOrderId: body.orderId, 
          trackingId: body.trackingId,
          status: body.status,
        };
      }

      if (res.status === 401 || res.status === 403) {
        const errorData = await res.json().catch(() => ({}));
        await db.outbox.update(idempotencyKey, {
          status: "failed",
          permanent: false,
          lastError: errorData.error || "Sign in again to submit this order.",
        });
        return { queued: false, idempotencyKey, order, failed: true };
      }

      if (res.status >= 400 && res.status < 500) {
        const errorData = await res.json().catch(() => ({}));
        await db.outbox.update(idempotencyKey, {
          status: "failed",
          permanent: true,
          lastError: errorData.error || `HTTP ${res.status}`,
        });
        return { queued: false, idempotencyKey, order, failed: true };
      }
    } catch {
      // Keep pending for network errors
    }
  }

  return { queued: true, idempotencyKey, order };
}