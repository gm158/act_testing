import { Router } from "express";
import { timingSafeEqual } from "node:crypto";
import { pool } from "../db.js";
import { requireRole } from "../middleware/auth.js";

const router = Router();

const XENDIT_API = "https://api.xendit.co";

function getXenditAuthHeader() {
  const secret = process.env.XENDIT_SECRET_KEY;
  if (!secret || secret.includes("replace_me")) {
    throw new Error("XENDIT_SECRET_KEY is not configured");
  }
  const token = Buffer.from(`${secret}:`).toString("base64");
  return `Basic ${token}`;
}

async function createXenditInvoice({
  externalId,
  amount,
  payerEmail,
  description,
  successRedirectUrl,
  failureRedirectUrl,
}) {
  const res = await fetch(`${XENDIT_API}/v2/invoices`, {
    method: "POST",
    headers: {
      Authorization: getXenditAuthHeader(),
      "Content-Type": "application/json",
      "Idempotency-key": `handatala-${externalId}`,
    },
    body: JSON.stringify({
      external_id: externalId,
      amount,
      currency: "PHP",
      payment_methods: ["GCASH"],
      payer_email: payerEmail,
      description,
      success_redirect_url: successRedirectUrl,
      failure_redirect_url: failureRedirectUrl,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = data.message || data.error_code || `Xendit error ${res.status}`;
    throw new Error(message);
  }
  return data;
}

router.post("/xendit/invoice", requireRole("customer"), async (req, res) => {
  const trackingId = typeof req.body?.trackingId === "string" ? req.body.trackingId : "";
  if (!trackingId || trackingId.length > 50) {
    return res.status(400).json({ error: "trackingId is required" });
  }

  try {
    const [rows] = await pool.query(
      `SELECT o.order_id, o.tracking_id, o.total_amount, o.payment_status, o.order_status,
              o.payment_method, p.gateway_reference, u.email
       FROM orders o
       JOIN users u ON o.user_id = u.user_id
       JOIN payments p ON p.order_id = o.order_id
       WHERE o.tracking_id = ? AND o.user_id = ?`,
      [trackingId, req.authUser.user_id]
    );

    if (!rows.length) {
      return res.status(404).json({ error: "Order not found" });
    }

    const order = rows[0];
    if (order.payment_status === "Paid") {
      return res.status(409).json({ error: "Order is already paid" });
    }
    if (order.payment_method !== "GCash (Xendit)") {
      return res.status(409).json({ error: "This order is not configured for Xendit payment" });
    }
    if (order.payment_status === "Failed") {
      return res.status(409).json({ error: "This payment has expired; place a new order" });
    }
    if (order.order_status === "Cancelled") {
      return res.status(409).json({ error: "Cancelled orders cannot be paid" });
    }

    if (order.gateway_reference) {
      const invoiceResponse = await fetch(
        `${XENDIT_API}/v2/invoices/${encodeURIComponent(order.gateway_reference)}`,
        { headers: { Authorization: getXenditAuthHeader() } }
      );
      const invoiceData = await invoiceResponse.json().catch(() => ({}));
      if (invoiceResponse.ok && invoiceData.invoice_url) {
        return res.json({
          trackingId: order.tracking_id,
          invoiceId: invoiceData.id,
          invoiceUrl: invoiceData.invoice_url,
          status: invoiceData.status,
        });
      }
    }

    const appBase = process.env.PUBLIC_BASE_URL || "http://localhost:5173";
    const invoice = await createXenditInvoice({
      externalId: order.tracking_id,
      amount: Number(order.total_amount),
      payerEmail: order.email,
      description: `HandaTala order ${order.tracking_id}`,
      successRedirectUrl: `${appBase}/?payment=success&trackingId=${encodeURIComponent(order.tracking_id)}`,
      failureRedirectUrl: `${appBase}/?payment=failed&trackingId=${encodeURIComponent(order.tracking_id)}`,
    });

    await pool.query(
      `UPDATE payments SET gateway_reference = ?, status = 'Pending'
       WHERE order_id = ? AND status = 'Pending'`,
      [invoice.id, order.order_id]
    );

    return res.json({
      trackingId: order.tracking_id,
      invoiceId: invoice.id,
      invoiceUrl: invoice.invoice_url,
      status: invoice.status,
    });
  } catch (err) {
    console.error("[payments] create invoice failed:", err);
    return res.status(502).json({ error: "Could not create or retrieve the Xendit invoice" });
  }
});

router.post("/xendit/webhook", async (req, res) => {
  const callbackToken = req.headers["x-callback-token"];
  const expectedToken = process.env.XENDIT_WEBHOOK_TOKEN;

  if (!expectedToken) {
    console.error("[payments] webhook token not configured");
    return res.status(500).json({ error: "Webhook token not configured" });
  }
  const provided = Buffer.from(typeof callbackToken === "string" ? callbackToken : "");
  const expected = Buffer.from(expectedToken);
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
    return res.status(401).json({ error: "Invalid callback token" });
  }

  const event = req.body || {};
  const externalId = event.external_id;
  const status = event.status;
  const invoiceId = event.id;

  if (!externalId || !status) {
    return res.status(400).json({ error: "Invalid webhook payload" });
  }

  try {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [orders] = await conn.query(
        `SELECT o.order_id, o.payment_status, o.order_status, o.total_amount,
                p.gateway_reference
         FROM orders o
         JOIN payments p ON p.order_id = o.order_id
         WHERE o.tracking_id = ? AND o.payment_method = 'GCash (Xendit)'
         FOR UPDATE`,
        [externalId]
      );
      if (!orders.length) {
        await conn.rollback();
        return res.status(404).json({ error: "Order not found" });
      }

      const order = orders[0];
      if (order.gateway_reference && invoiceId !== order.gateway_reference) {
        await conn.rollback();
        return res.status(409).json({ error: "Invoice reference does not match the order" });
      }
      if (event.currency && event.currency !== "PHP") {
        await conn.rollback();
        return res.status(400).json({ error: "Unexpected payment currency" });
      }
      if (event.amount != null && Number(event.amount) !== Number(order.total_amount)) {
        await conn.rollback();
        return res.status(400).json({ error: "Payment amount does not match the order" });
      }

      if (order.order_status === "Cancelled" || order.payment_status !== "Pending") {
        await conn.commit();
        return res.json({ ok: true, ignored: "order_not_pending" });
      }

      if (status === "PAID" || status === "SETTLED") {
        await conn.query(
          `UPDATE orders SET payment_status = 'Paid' WHERE order_id = ?`,
          [order.order_id]
        );
        await conn.query(
          `UPDATE payments SET status = 'Success', gateway_reference = COALESCE(?, gateway_reference)
           WHERE order_id = ?`,
          [invoiceId || null, order.order_id]
        );
      } else if (status === "EXPIRED" || status === "FAILED") {
        const [items] = await conn.query(
          "SELECT item_id, quantity FROM order_items WHERE order_id = ?",
          [order.order_id]
        );
        for (const item of items) {
          await conn.query(
            "UPDATE inventory SET quantity = quantity + ? WHERE item_id = ?",
            [item.quantity, item.item_id]
          );
          await conn.query(
            `UPDATE menu_items m
             JOIN inventory i ON i.item_id = m.item_id
             SET m.stock_quantity = i.quantity
             WHERE m.item_id = ?`,
            [item.item_id]
          );
        }
        await conn.query(
          `UPDATE orders
           SET payment_status = 'Failed', order_status = 'Cancelled',
               cancel_reason = 'Xendit payment expired or failed'
           WHERE order_id = ?`,
          [order.order_id]
        );
        await conn.query(
          `UPDATE stall_order_statuses
           SET order_status = 'Cancelled',
               cancel_reason = 'Xendit payment expired or failed'
           WHERE order_id = ?`,
          [order.order_id]
        );
        await conn.query(
          `UPDATE payments SET status = 'Failed', gateway_reference = COALESCE(?, gateway_reference)
           WHERE order_id = ?`,
          [invoiceId || null, order.order_id]
        );
      }

      await conn.commit();
      return res.json({ ok: true });
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  } catch (err) {
    console.error("[payments] webhook failed:", err);
    return res.status(500).json({ error: "Webhook processing failed" });
  }
});

export default router;
