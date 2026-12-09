import { Router } from "express";
import { randomBytes, randomUUID } from "node:crypto";
import { pool } from "../db.js";
import { getCustomerOrderStatus } from "../orderStatus.js";
import { idempotencyMiddleware } from "../middleware/idempotency.js";
import { canDemoteMasterAdmin, parseManagedAccountUpdate } from "../accountAccess.js";
import { aggregateStallOrderStatuses, canAccessOrderStall } from "../orderAccess.js";
import {
  clearSessionCookie,
  createSession,
  destroySession,
  hashPassword,
  requireAuth,
  requireRole,
  verifyPassword,
} from "../middleware/auth.js";

const router = Router();

async function updateOverallOrderStatus(conn, orderId) {
  const [rows] = await conn.query(
    "SELECT order_status FROM stall_order_statuses WHERE order_id = ? FOR UPDATE",
    [orderId]
  );
  const status = aggregateStallOrderStatuses(rows.map((row) => row.order_status));
  if (status) {
    await conn.query("UPDATE orders SET order_status = ? WHERE order_id = ?", [
      status,
      orderId,
    ]);
  }
  return status;
}

/* =========================================
   POST /api/orders/users/register
   ========================================= */
router.post("/users/register", async (req, res) => {
  const body = req.body || {};
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!name || name.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      password.length < 10 || password.length > 200) {
    return res.status(400).json({ error: "Enter a valid name, email, and password (at least 10 characters)." });
  }

  try {
    const [existing] = await pool.query("SELECT user_id FROM users WHERE email = ?", [email]);
    if (existing.length > 0) {
      return res.status(409).json({ error: "An account with this email already exists" });
    }

    const [result] = await pool.query(
      "INSERT INTO users (name, email, role, password_hash) VALUES (?, ?, 'customer', ?)",
      [name, email, await hashPassword(password)]
    );
    const user = { user_id: result.insertId, name, email, role: "customer" };
    await createSession(user.user_id, res);
    return res.status(201).json({ message: "User created", user });
  } catch (err) {
    console.error("[users] register failed:", err);
    return res.status(err.code === "ER_DUP_ENTRY" ? 409 : 500).json({
      error: err.code === "ER_DUP_ENTRY" ? "An account with this email already exists" : "Could not create account",
    });
  }
});

/* =========================================
   POST /api/orders/users/login
   ========================================= */
router.post("/users/login", async (req, res) => {
  const body = req.body || {};
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || !password || password.length > 200) {
    return res.status(400).json({ error: "Email and password are required" });
  }

  try {
    const [rows] = await pool.query(
      `SELECT u.user_id, u.name, u.email, u.role, u.stall_id,
              s.name AS stall_name, u.password_hash
       FROM users u
       LEFT JOIN stalls s ON s.stall_id = u.stall_id
       WHERE u.email = ?`,
      [email]
    );
    if (!rows.length || !(await verifyPassword(password, rows[0].password_hash))) {
      return res.status(401).json({ error: "Incorrect email or password" });
    }

    const user = rows[0];
    if (!user.password_hash.startsWith("scrypt$")) {
      await pool.query("UPDATE users SET password_hash = ? WHERE user_id = ?", [
        await hashPassword(password),
        user.user_id,
      ]);
    }
    await createSession(user.user_id, res);
    return res.json({
      user: {
        user_id: user.user_id,
        name: user.name,
        email: user.email,
        role: user.role,
        stall_id: user.stall_id,
        stall_name: user.stall_name,
      },
    });
  } catch (err) {
    console.error("[users] login failed:", err);
    return res.status(500).json({ error: "Could not sign in" });
  }
});

router.get("/users/me", requireAuth, (req, res) => {
  res.json({ user: req.authUser });
});

router.post("/users/logout", async (req, res) => {
  try {
    await destroySession(req, res);
    return res.json({ ok: true });
  } catch (err) {
    console.error("[users] logout failed:", err);
    clearSessionCookie(res);
    return res.status(500).json({ error: "Could not sign out" });
  }
});

router.post("/users/password", requireAuth, async (req, res) => {
  const body = req.body || {};
  const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
  const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
  if (!currentPassword || currentPassword.length > 200 ||
      newPassword.length < 10 || newPassword.length > 200) {
    return res.status(400).json({ error: "Enter your current password and a new password of at least 10 characters." });
  }
  try {
    const [rows] = await pool.query(
      "SELECT password_hash FROM users WHERE user_id = ?",
      [req.authUser.user_id]
    );
    if (!rows.length || !(await verifyPassword(currentPassword, rows[0].password_hash))) {
      return res.status(401).json({ error: "Current password is incorrect" });
    }
    await pool.query("UPDATE users SET password_hash = ? WHERE user_id = ?", [
      await hashPassword(newPassword),
      req.authUser.user_id,
    ]);
    await pool.query("DELETE FROM auth_sessions WHERE user_id = ?", [req.authUser.user_id]);
    await createSession(req.authUser.user_id, res);
    return res.json({ ok: true });
  } catch (err) {
    console.error("[users] password change failed:", err);
    return res.status(500).json({ error: "Could not change password" });
  }
});

router.get("/users/admins", requireRole("admin", "stall_admin"), async (req, res) => {
  try {
    const stallAdmin = req.authUser.role === "stall_admin";
    const [users] = await pool.query(
      `SELECT u.user_id, u.name, u.email, u.role, u.stall_id, s.name AS stall_name
       FROM users u
       LEFT JOIN stalls s ON s.stall_id = u.stall_id
       WHERE ${stallAdmin
         ? "u.role = 'staff' AND u.stall_id = ?"
         : "u.role IN ('admin', 'staff', 'stall_admin')"}
       ORDER BY u.name`,
      stallAdmin ? [req.authUser.stall_id] : []
    );
    return res.json({ users });
  } catch (err) {
    console.error("[users] admin list failed:", err);
    return res.status(500).json({ error: "Could not load administrators" });
  }
});

router.post("/users/admins", requireRole("admin", "stall_admin"), async (req, res) => {
  const body = req.body || {};
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const masterAdmin = req.authUser.role === "admin";
  const role = ["staff", "admin", "stall_admin"].includes(body.role) ? body.role : null;
  if (!masterAdmin && role !== "staff") {
    return res.status(403).json({ error: "Stall admins can only create kitchen staff." });
  }
  const stallId = masterAdmin
    ? ["staff", "stall_admin"].includes(role) ? Number(body.stallId) : null
    : Number(req.authUser.stall_id);
  if (!name || name.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      password.length < 10 || password.length > 200 || !role ||
      (["staff", "stall_admin"].includes(role) &&
        (!Number.isInteger(stallId) || stallId <= 0))) {
    return res.status(400).json({
      error: "Enter a valid name, email, role, password (at least 10 characters), and stall assignment.",
    });
  }

  try {
    let stall = null;
    if (["staff", "stall_admin"].includes(role)) {
      const [stalls] = await pool.query(
        "SELECT stall_id, name FROM stalls WHERE stall_id = ?",
        [stallId]
      );
      if (!stalls.length) return res.status(400).json({ error: "Selected stall does not exist." });
      stall = stalls[0];
    }

    const [result] = await pool.query(
      "INSERT INTO users (name, email, role, stall_id, password_hash) VALUES (?, ?, ?, ?, ?)",
      [name, email, role, stall?.stall_id || null, await hashPassword(password)]
    );
    return res.status(201).json({
      user: {
        user_id: result.insertId,
        name,
        email,
        role,
        stall_id: stall?.stall_id || null,
        stall_name: stall?.name || null,
      },
    });
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ error: "An account with this email already exists" });
    }
    console.error("[users] admin create failed:", err);
    return res.status(500).json({ error: "Could not create administrator" });
  }
});

router.patch("/users/admins/:userId", requireRole("admin"), async (req, res) => {
  const userId = Number(req.params.userId);
  const accountUpdate = parseManagedAccountUpdate(req.body || {});
  if (!Number.isInteger(userId) || userId <= 0 || !accountUpdate) {
    return res.status(400).json({ error: "Choose a valid role and stall assignment." });
  }
  const { role, stallId } = accountUpdate;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [masterAdmins] = await conn.query(
      "SELECT user_id FROM users WHERE role = 'admin' FOR UPDATE"
    );
    const [actors] = await conn.query(
      "SELECT role FROM users WHERE user_id = ? FOR UPDATE",
      [req.authUser.user_id]
    );
    if (!actors.length || actors[0].role !== "admin") {
      await conn.rollback();
      return res.status(403).json({ error: "Master admin access is required." });
    }
    const [users] = await conn.query(
      "SELECT user_id, role FROM users WHERE user_id = ? FOR UPDATE",
      [userId]
    );
    if (!users.length || !["admin", "stall_admin", "staff"].includes(users[0].role)) {
      await conn.rollback();
      return res.status(404).json({ error: "Managed account not found." });
    }
    if (users[0].role === "admin" && role !== "admin" &&
        !canDemoteMasterAdmin(masterAdmins.length)) {
      await conn.rollback();
      return res.status(409).json({
        error: "At least one master admin must remain. Create another master admin before changing this account's role.",
      });
    }
    let stall = null;
    if (role !== "admin") {
      const [stalls] = await conn.query(
        "SELECT stall_id, name FROM stalls WHERE stall_id = ?",
        [stallId]
      );
      if (!stalls.length) {
        await conn.rollback();
        return res.status(400).json({ error: "Selected stall does not exist." });
      }
      stall = stalls[0];
    }
    await conn.query(
      "UPDATE users SET role = ?, stall_id = ? WHERE user_id = ?",
      [role, stall?.stall_id || null, userId]
    );
    const [updatedUsers] = await conn.query(
      `SELECT u.user_id, u.name, u.email, u.role, u.stall_id, s.name AS stall_name
       FROM users u
       LEFT JOIN stalls s ON s.stall_id = u.stall_id
       WHERE u.user_id = ?`,
      [userId]
    );
    await conn.commit();
    return res.json({ user: updatedUsers[0] });
  } catch (err) {
    await conn.rollback();
    console.error("[users] account update failed:", err);
    return res.status(500).json({ error: "Could not update account." });
  } finally {
    conn.release();
  }
});

/* =========================================
   GET /api/orders/menu
   ========================================= */
router.get("/menu", async (req, res) => {
  const stallScoped = ["staff", "stall_admin"].includes(req.authUser?.role);
  if (stallScoped && !req.authUser.stall_id) {
    return res.status(403).json({ error: "This account is not assigned to a stall." });
  }
  try {
    const [rows] = await pool.query(`
      SELECT 
        m.item_id as id, 
        m.name, 
        c.name as category, 
        m.price, 
        m.stall_id,
        i.quantity as stock, 
        m.description,
        m.image_url as image,
        m.stall
      FROM menu_items m
      JOIN categories c ON m.category_id = c.category_id
      JOIN inventory i ON m.item_id = i.item_id
      WHERE m.active = TRUE
      ${stallScoped ? "AND m.stall_id = ?" : ""}
    `, stallScoped ? [req.authUser.stall_id] : []);
    
    const formattedMenu = rows.map(r => ({ ...r, id: "m" + r.id }));
    res.json({ menu: formattedMenu, scoped: stallScoped });
  } catch (err) {
    console.error("[menu] fetch failed:", err);
    res.status(500).json({ error: "Database error" });
  }
});

/* =========================================
   GET /api/orders/track/:email
   ========================================= */
router.get("/track/:email", requireAuth, async (req, res) => {
  const { email } = req.params;
  if (req.authUser.role !== "customer" || email.toLowerCase() !== req.authUser.email.toLowerCase()) {
    return res.status(403).json({ error: "You may only view your own orders" });
  }
  try {
    const [orders] = await pool.query(`
      SELECT o.order_id as internal_id, o.tracking_id as id, o.total_amount as total,
             o.order_status, o.created_at, u.name as customer, u.email as user,
             o.payment_method as payment, o.payment_status, o.notes, o.cancel_reason
      FROM orders o
      JOIN users u ON o.user_id = u.user_id
      WHERE u.email = ?
      ORDER BY o.created_at DESC
      LIMIT 20
    `, [email]);

    const orderIds = orders.map((order) => order.internal_id);
    const itemsByOrder = new Map();
    if (orderIds.length) {
      const placeholders = orderIds.map(() => "?").join(", ");
      const [items] = await pool.query(`
        SELECT oi.order_id, m.name, oi.quantity as qty, oi.unit_price as price,
               s.name AS stall
        FROM order_items oi
        JOIN menu_items m ON oi.item_id = m.item_id
        JOIN stalls s ON s.stall_id = oi.stall_id
        WHERE oi.order_id IN (${placeholders})
      `, orderIds);
      for (const item of items) {
        const orderItems = itemsByOrder.get(item.order_id) || [];
        orderItems.push(item);
        itemsByOrder.set(item.order_id, orderItems);
      }
    }
    for (const order of orders) {
      order.status = getCustomerOrderStatus({
        paymentMethod: order.payment,
        paymentStatus: order.payment_status,
        orderStatus: order.order_status,
      });
      order.items = itemsByOrder.get(order.internal_id) || [];
      delete order.internal_id;
      delete order.order_status;
    }

    return res.json({ orders });
  } catch (err) {
    console.error("[orders] track failed:", err);
    return res.status(500).json({ error: "Could not load your orders" });
  }
});

/* =========================================
   GET /api/orders
   ========================================= */
router.get("/", requireRole("admin", "staff", "stall_admin"), async (req, res) => {
  const masterAdmin = req.authUser.role === "admin";
  if (!canAccessOrderStall(req.authUser, req.authUser.stall_id)) {
    return res.status(403).json({ error: "This account is not assigned to a stall." });
  }
  try {
    const [orders] = masterAdmin
      ? await pool.query(`
        SELECT o.order_id as id, o.tracking_id, o.total_amount, o.order_status, o.created_at, 
               u.name as customer_name, o.cancel_reason, o.payment_status, o.payment_method
        FROM orders o
        JOIN users u ON o.user_id = u.user_id
        WHERE o.payment_method <> 'GCash (Xendit)' OR o.payment_status = 'Paid'
        ORDER BY o.created_at DESC
        LIMIT 100
      `)
      : await pool.query(`
        SELECT o.order_id AS id, o.tracking_id,
               (SELECT COALESCE(SUM(oi2.quantity * oi2.unit_price), 0)
                FROM order_items oi2
                WHERE oi2.order_id = o.order_id AND oi2.stall_id = sos.stall_id
               ) AS total_amount,
               sos.order_status, o.created_at, u.name AS customer_name,
               sos.cancel_reason, o.payment_status, o.payment_method, sos.stall_id
        FROM orders o
        JOIN users u ON o.user_id = u.user_id
        JOIN stall_order_statuses sos
          ON sos.order_id = o.order_id AND sos.stall_id = ?
        WHERE o.payment_method <> 'GCash (Xendit)' OR o.payment_status = 'Paid'
        ORDER BY o.created_at DESC
        LIMIT 100
      `, [req.authUser.stall_id]);

    const orderIds = orders.map((order) => order.id);
    if (orderIds.length) {
      const placeholders = orderIds.map(() => "?").join(", ");
      const [items] = await pool.query(`
        SELECT oi.order_id, m.name, s.name AS stall, oi.quantity, oi.unit_price
        FROM order_items oi
        JOIN menu_items m ON oi.item_id = m.item_id
        JOIN stalls s ON s.stall_id = oi.stall_id
        WHERE oi.order_id IN (${placeholders})
        ${masterAdmin ? "" : "AND oi.stall_id = ?"}
      `, masterAdmin ? orderIds : [...orderIds, req.authUser.stall_id]);
      const itemsByOrder = new Map();
      for (const item of items) {
        const orderItems = itemsByOrder.get(item.order_id) || [];
        orderItems.push(item);
        itemsByOrder.set(item.order_id, orderItems);
      }
      for (const order of orders) {
        order.items = itemsByOrder.get(order.id) || [];
      }
      if (masterAdmin) {
        const [stallStatuses] = await pool.query(`
          SELECT sos.order_id, s.name AS stall_name, sos.order_status, sos.cancel_reason
          FROM stall_order_statuses sos
          JOIN stalls s ON s.stall_id = sos.stall_id
          WHERE sos.order_id IN (${placeholders})
          ORDER BY s.name
        `, orderIds);
        const statusesByOrder = new Map();
        for (const stallStatus of stallStatuses) {
          const statuses = statusesByOrder.get(stallStatus.order_id) || [];
          statuses.push({
            stall_name: stallStatus.stall_name,
            status: stallStatus.order_status,
            cancel_reason: stallStatus.cancel_reason,
          });
          statusesByOrder.set(stallStatus.order_id, statuses);
        }
        for (const order of orders) {
          order.stall_statuses = statusesByOrder.get(order.id) || [];
        }
      }
    }

    for (const order of orders) {
      order.status = order.order_status; 
      order.total = order.total_amount;
      order.payment = order.payment_method;
    }

    return res.json({ orders });
  } catch (err) {
    console.error("[orders] list failed:", err);
    return res.status(500).json({ error: "Could not load orders" });
  }
});

/* =========================================
   POST /api/orders
   ========================================= */
router.post("/", requireRole("customer"), idempotencyMiddleware, async (req, res) => {
  const body = req.body;
  const key = req.idempotencyKey;

  if (!body || !Array.isArray(body.items) || body.items.length === 0 || body.items.length > 50) {
    return res.status(400).json({ error: "Order must contain items" });
  }
  const paymentMethod = ["Cash", "Pay at stall", "GCash (Xendit)"].includes(body.payment)
    ? body.payment
    : null;
  if (!paymentMethod || (paymentMethod === "GCash (Xendit)" && !req.authUser.email)) {
    return res.status(400).json({ error: "Invalid payment method" });
  }
  const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 1000) : null;

  const orderId = `ORD${randomUUID().replace(/-/g, "").toUpperCase()}`;
  const trackingId = `CS${randomBytes(5).toString("hex").toUpperCase()}`;
  
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const userId = req.authUser.user_id;

    const validatedItems = [];
    let computedTotalCents = 0;

    for (const item of body.items) {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        await conn.rollback();
        return res.status(400).json({ error: "Invalid order item" });
      }
      const rawId = String(item.id ?? "");
      const idMatch = rawId.match(/^m?(\d+)$/i);
      const dbItemId = idMatch ? Number(idMatch[1]) : NaN;
      const qty = Number(item.qty);

      if (!Number.isInteger(dbItemId) || dbItemId <= 0 ||
          !Number.isInteger(qty) || qty <= 0 || qty > 1000000) {
        await conn.rollback();
        return res.status(400).json({ error: "Invalid order item" });
      }

      const [menuRows] = await conn.query(
        `SELECT name, price, stall_id FROM menu_items WHERE item_id = ? AND active = TRUE`,
        [dbItemId]
      );
      if (!menuRows.length) {
        await conn.rollback();
        return res.status(400).json({ error: `Menu item ${rawId} not found` });
      }

      const unitPrice = Number(menuRows[0].price);
      computedTotalCents += Math.round(unitPrice * 100) * qty;
      validatedItems.push({
        dbItemId,
        qty,
        unitPrice,
        name: menuRows[0].name,
        stallId: menuRows[0].stall_id,
      });
    }
    if (!Number.isSafeInteger(computedTotalCents) || computedTotalCents > 9999999999) {
      await conn.rollback();
      return res.status(400).json({ error: "Order total is outside the supported range" });
    }
    const computedTotal = computedTotalCents / 100;

    await conn.query(
      `INSERT INTO orders 
         (order_id, tracking_id, user_id, total_amount, payment_status, order_status, payment_method, notes, idempotency_key)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [orderId, trackingId, userId, computedTotal, 'Pending', 'Preparing', paymentMethod, notes, key]
    );

    for (const item of validatedItems) {
      await conn.query(
        `INSERT INTO order_items (order_id, item_id, stall_id, quantity, unit_price)
         VALUES (?, ?, ?, ?, ?)`,
        [orderId, item.dbItemId, item.stallId, item.qty, item.unitPrice]
      );

      const [invResult] = await conn.query(
        `UPDATE inventory SET quantity = quantity - ? WHERE item_id = ? AND quantity >= ?`,
        [item.qty, item.dbItemId, item.qty]
      );

      if (invResult.affectedRows === 0) {
        throw new Error(`OUT_OF_STOCK:${item.name}`);
      }
      await conn.query(
        `UPDATE menu_items m
         JOIN inventory i ON i.item_id = m.item_id
         SET m.stock_quantity = i.quantity
         WHERE m.item_id = ?`,
        [item.dbItemId]
      );
    }

    for (const stallId of new Set(validatedItems.map((item) => item.stallId))) {
      await conn.query(
        `INSERT INTO stall_order_statuses (order_id, stall_id, order_status)
         VALUES (?, ?, 'Preparing')`,
        [orderId, stallId]
      );
    }

    await conn.query(
      `INSERT INTO payments (order_id, amount, status) VALUES (?, ?, ?)`,
      [orderId, computedTotal, 'Pending']
    );

    await conn.query(
      `INSERT INTO sync_records (local_id, entity_type, operation, sync_status) 
       VALUES (?, 'order', 'create', 'synced')`,
      [key]
    );

    await conn.commit();
    return res.status(201).json({
      orderId,
      trackingId,
      status: getCustomerOrderStatus({
        paymentMethod,
        paymentStatus: "Pending",
        orderStatus: "Preparing",
      }),
    });

  } catch (err) {
    await conn.rollback();
    
    if (err.code === "ER_DUP_ENTRY") {
      const [rows] = await pool.query(
        `SELECT order_id, tracking_id, order_status, payment_method, payment_status
         FROM orders WHERE idempotency_key = ?`,
        [key]
      );
      if (rows.length) {
        return res.status(200).json({
          orderId: rows[0].order_id,
          trackingId: rows[0].tracking_id,
          status: getCustomerOrderStatus({
            paymentMethod: rows[0].payment_method,
            paymentStatus: rows[0].payment_status,
            orderStatus: rows[0].order_status,
          }),
        });
      }
    }

    if (err.message.startsWith("OUT_OF_STOCK")) {
      return res.status(400).json({ error: err.message.split(":")[1] + " is out of stock" });
    }

    console.error("[orders] create failed:", err);
    return res.status(500).json({ error: "Could not create order" });
  } finally {
    conn.release();
  }
});

/* =========================================
   PATCH /api/orders/:trackingId/status
   ========================================= */
router.get("/:trackingId/receipt", requireRole("customer"), async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT o.order_id, o.tracking_id, o.total_amount, o.payment_status,
              o.payment_method, o.order_status, o.created_at, o.notes,
              p.gateway_reference,
              u.name AS customer_name, u.email AS customer_email
       FROM orders o
       JOIN users u ON u.user_id = o.user_id
       JOIN payments p ON p.order_id = o.order_id
       WHERE o.tracking_id = ? AND o.user_id = ?`,
      [req.params.trackingId, req.authUser.user_id]
    );
    if (!rows.length) return res.status(404).json({ error: "Receipt not found" });
    const receipt = rows[0];
    if (receipt.order_status === "Cancelled") {
      return res.status(409).json({ error: "Cancelled orders do not have a receipt" });
    }
    if (receipt.payment_method === "GCash (Xendit)" && receipt.payment_status !== "Paid") {
      return res.status(409).json({ error: "A receipt is available after payment is confirmed" });
    }
    const [items] = await pool.query(
      `SELECT m.name, s.name AS stall, oi.quantity, oi.unit_price, oi.subtotal
       FROM order_items oi
       JOIN menu_items m ON m.item_id = oi.item_id
       JOIN stalls s ON s.stall_id = oi.stall_id
       WHERE oi.order_id = ?`,
      [receipt.order_id]
    );
    delete receipt.order_id;
    return res.json({ receipt: { ...receipt, items } });
  } catch (err) {
    console.error("[orders] receipt fetch failed:", err);
    return res.status(500).json({ error: "Could not load receipt" });
  }
});

router.patch("/:trackingId/status", requireRole("admin", "staff", "stall_admin"), async (req, res) => {
  const { trackingId } = req.params;
  const { status } = req.body || {};
  const ALLOWED = ["Preparing", "Ready for pickup", "Completed"];
  const masterAdmin = req.authUser.role === "admin";
  if (!ALLOWED.includes(status)) {
    return res.status(400).json({ error: "Invalid status" });
  }
  if (!canAccessOrderStall(req.authUser, req.authUser.stall_id)) {
    return res.status(403).json({ error: "This account is not assigned to a stall." });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    if (masterAdmin) {
      const [orders] = await conn.query(
        `SELECT order_id, order_status FROM orders
         WHERE tracking_id = ?
           AND (payment_method <> 'GCash (Xendit)' OR payment_status = 'Paid')
         FOR UPDATE`,
        [trackingId]
      );
      if (!orders.length || orders[0].order_status === "Cancelled") {
        await conn.rollback();
        return res.status(404).json({ error: `Order ${trackingId} not found in database.` });
      }
      await conn.query("UPDATE orders SET order_status = ? WHERE order_id = ?", [
        status,
        orders[0].order_id,
      ]);
      await conn.query(
        `UPDATE stall_order_statuses SET order_status = ?
         WHERE order_id = ? AND order_status <> 'Cancelled'`,
        [status, orders[0].order_id]
      );
    } else {
      const [orders] = await conn.query(
        `SELECT o.order_id, sos.order_status
         FROM orders o
         JOIN stall_order_statuses sos
           ON sos.order_id = o.order_id AND sos.stall_id = ?
         WHERE o.tracking_id = ?
           AND (o.payment_method <> 'GCash (Xendit)' OR o.payment_status = 'Paid')
         FOR UPDATE`,
        [req.authUser.stall_id, trackingId]
      );
      if (!orders.length) {
        await conn.rollback();
        return res.status(404).json({ error: `Order ${trackingId} not found in your stall queue.` });
      }
      if (orders[0].order_status === "Cancelled") {
        await conn.rollback();
        return res.status(409).json({ error: "Cancelled stall orders cannot be updated." });
      }
      await conn.query(
        `UPDATE stall_order_statuses SET order_status = ?
         WHERE order_id = ? AND stall_id = ?`,
        [status, orders[0].order_id, req.authUser.stall_id]
      );
      await updateOverallOrderStatus(conn, orders[0].order_id);
    }
    await conn.commit();
    return res.json({ trackingId, status });
  } catch (err) {
    await conn.rollback();
    console.error("[orders] status update failed:", err);
    return res.status(500).json({ error: "Could not update order status" });
  } finally {
    conn.release();
  }
});

/* =========================================
   PATCH /api/orders/:trackingId/cancel
   Cancels an order and restores inventory.
   ========================================= */
router.patch("/:trackingId/cancel", requireRole("admin", "staff", "stall_admin"), async (req, res) => {
  const { trackingId } = req.params;
  const reason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 255) : "";
  const masterAdmin = req.authUser.role === "admin";
  if (!canAccessOrderStall(req.authUser, req.authUser.stall_id)) {
    return res.status(403).json({ error: "This account is not assigned to a stall." });
  }
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [orderRows] = await conn.query(
      `SELECT o.order_id, o.order_status, o.payment_status, o.payment_method,
              p.gateway_reference
       FROM orders o
       JOIN payments p ON p.order_id = o.order_id
       WHERE o.tracking_id = ? FOR UPDATE`,
      [trackingId]
    );
    if (orderRows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: `Order ${trackingId} not found` });
    }

    const order = orderRows[0];
    const internalOrderId = order.order_id;
    if (!masterAdmin) {
      const [stallOrders] = await conn.query(
        `SELECT order_status FROM stall_order_statuses
         WHERE order_id = ? AND stall_id = ? FOR UPDATE`,
        [internalOrderId, req.authUser.stall_id]
      );
      if (!stallOrders.length) {
        await conn.rollback();
        return res.status(404).json({ error: `Order ${trackingId} not found in your stall queue.` });
      }
      order.stall_order_status = stallOrders[0].order_status;
    }

    const {
      payment_status: paymentStatus,
      payment_method: paymentMethod,
      gateway_reference: gatewayReference,
    } = order;
    if (paymentMethod === "GCash (Xendit)" && paymentStatus === "Paid") {
      await conn.rollback();
      return res.status(409).json({ error: "Paid Xendit orders require a refund before cancellation" });
    }
    if (paymentMethod === "GCash (Xendit)" && gatewayReference) {
      await conn.rollback();
      return res.status(409).json({ error: "Wait for the Xendit invoice to expire before cancelling" });
    }
    const [stallOrders] = await conn.query(
      `SELECT stall_id, order_status FROM stall_order_statuses
       WHERE order_id = ? FOR UPDATE`,
      [internalOrderId]
    );
    const currentStatus = masterAdmin
      ? order.order_status
      : order.stall_order_status;
    if (!["Preparing", "Ready for pickup"].includes(currentStatus)) {
      await conn.rollback();
      return res.status(409).json({
        error: `Order cannot be cancelled from status "${currentStatus}"`,
      });
    }
    if (masterAdmin && stallOrders.some((stallOrder) => stallOrder.order_status === "Completed")) {
      await conn.rollback();
      return res.status(409).json({
        error: "Orders with a completed stall ticket cannot be cancelled as a whole.",
      });
    }

    const cancellableStalls = masterAdmin
      ? stallOrders
        .filter((stallOrder) => stallOrder.order_status !== "Cancelled")
        .map((stallOrder) => stallOrder.stall_id)
      : [req.authUser.stall_id];
    if (masterAdmin && !cancellableStalls.length) {
      await conn.rollback();
      return res.status(409).json({ error: "All stall tickets for this order are already cancelled." });
    }

    const [items] = await conn.query(
      `SELECT oi.item_id, oi.quantity
       FROM order_items oi
       WHERE oi.order_id = ?
         AND oi.stall_id IN (${cancellableStalls.map(() => "?").join(", ")})`,
      [internalOrderId, ...cancellableStalls]
    );
    for (const item of items) {
      await conn.query(
        `UPDATE inventory SET quantity = quantity + ? WHERE item_id = ?`,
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

    const actorLabel = masterAdmin
      ? "Master Admin"
      : req.authUser.role === "stall_admin" ? "Stall Admin" : "Kitchen Staff";
    const cancelReason = reason || `Cancelled by ${actorLabel}`;
    if (masterAdmin) {
      await conn.query(
        `UPDATE stall_order_statuses
         SET order_status = 'Cancelled', cancel_reason = ?
         WHERE order_id = ? AND order_status <> 'Cancelled'`,
        [cancelReason, internalOrderId]
      );
      await conn.query(
        "UPDATE orders SET order_status = 'Cancelled', cancel_reason = ? WHERE order_id = ?",
        [cancelReason, internalOrderId]
      );
    } else {
      await conn.query(
        `UPDATE stall_order_statuses
         SET order_status = 'Cancelled', cancel_reason = ?
         WHERE order_id = ? AND stall_id = ?`,
        [cancelReason, internalOrderId, req.authUser.stall_id]
      );
      const overallStatus = await updateOverallOrderStatus(conn, internalOrderId);
      if (overallStatus === "Cancelled") {
        await conn.query("UPDATE orders SET cancel_reason = ? WHERE order_id = ?", [
          cancelReason,
          internalOrderId,
        ]);
      }
    }

    await conn.commit();
    return res.json({ trackingId, status: "Cancelled", reason: cancelReason });
  } catch (err) {
    await conn.rollback();
    console.error("[orders] cancel failed:", err);
    return res.status(500).json({ error: "Could not cancel order" });
  } finally {
    conn.release();
  }
});

export default router;