import { Router } from "express";
import { pool } from "../db.js";
import { requireRole } from "../middleware/auth.js";
import { canManageMenuStall } from "../menuAccess.js";

const router = Router();

function readMenuInput(body) {
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const category = typeof body.category === "string" ? body.category.trim() : "";
  const stall = typeof body.stall === "string" ? body.stall.trim() : "";
  const price = Number(body.price);
  const stock = Number(body.stock);
  const image = typeof body.image === "string" ? body.image.trim() : "";
  if (!name || name.length > 120 || !category || category.length > 50 ||
      !stall || stall.length > 60 || !Number.isFinite(price) || price < 0 || price > 99999999.99 ||
      !Number.isInteger(stock) || stock < 0 || stock > 1000000 ||
      image.length > 2000000) {
    return null;
  }
  if (image && !image.startsWith("data:image/") && !/^https?:\/\//i.test(image)) {
    return null;
  }
  return {
    name,
    category,
    stall,
    price: price.toFixed(2),
    stock,
    image: image || null,
    description: typeof body.description === "string" ? body.description.trim().slice(0, 2000) : null,
  };
}

async function categoryId(conn, name) {
  await conn.query(
    "INSERT INTO categories (name) VALUES (?) ON DUPLICATE KEY UPDATE category_id = LAST_INSERT_ID(category_id)",
    [name]
  );
  const [rows] = await conn.query("SELECT category_id FROM categories WHERE name = ?", [name]);
  return rows[0].category_id;
}

async function ensureStallId(conn, name) {
  await conn.query(
    `INSERT INTO stalls (name) VALUES (?)
     ON DUPLICATE KEY UPDATE stall_id = LAST_INSERT_ID(stall_id)`,
    [name]
  );
  const [rows] = await conn.query("SELECT stall_id FROM stalls WHERE name = ?", [name]);
  return rows[0]?.stall_id || null;
}

router.get("/stalls", requireRole("admin"), async (_req, res) => {
  try {
    const [stalls] = await pool.query(
      "SELECT stall_id AS id, name FROM stalls ORDER BY name"
    );
    return res.json({ stalls });
  } catch (err) {
    console.error("[menu] stall list failed:", err);
    return res.status(500).json({ error: "Could not load stalls" });
  }
});

router.get("/", async (req, res) => {
  const stallScoped = ["staff", "stall_admin"].includes(req.authUser?.role);
  if (stallScoped && !req.authUser.stall_id) {
    return res.status(403).json({ error: "This account is not assigned to a stall." });
  }
  try {
    const [rows] = await pool.query(`
      SELECT m.item_id AS id, m.name, c.name AS category, m.stall, m.stall_id, m.price,
             i.quantity AS stock, m.image_url AS image, m.description
      FROM menu_items m
      JOIN categories c ON c.category_id = m.category_id
      JOIN inventory i ON i.item_id = m.item_id
      WHERE m.active = TRUE AND c.active = TRUE
      ${stallScoped ? "AND m.stall_id = ?" : ""}
      ORDER BY c.name, m.name
    `, stallScoped ? [req.authUser.stall_id] : []);
    return res.json({
      menu: rows.map((row) => ({ ...row, id: `m${row.id}` })),
      scoped: stallScoped,
    });
  } catch (err) {
    console.error("[menu] list failed:", err);
    return res.status(500).json({ error: "Could not load menu" });
  }
});

router.post("/", requireRole("admin", "stall_admin"), async (req, res) => {
  const stallAdmin = req.authUser.role === "stall_admin";
  if (stallAdmin && (!req.authUser.stall_id || !req.authUser.stall_name)) {
    return res.status(403).json({ error: "This account is not assigned to a stall." });
  }
  const body = req.body || {};
  const item = readMenuInput(
    stallAdmin ? { ...body, stall: req.authUser.stall_name } : body
  );
  if (!item) return res.status(400).json({ error: "Menu item details are invalid" });
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const category = await categoryId(conn, item.category);
    const stallId = stallAdmin
      ? req.authUser.stall_id
      : await ensureStallId(conn, item.stall);
    const stallName = stallAdmin ? req.authUser.stall_name : item.stall;
    const [result] = await conn.query(
      `INSERT INTO menu_items
       (category_id, name, description, stall, stall_id, image_url, price, stock_quantity, active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, TRUE)`,
      [category, item.name, item.description, stallName, stallId, item.image, item.price, item.stock]
    );
    await conn.query("INSERT INTO inventory (item_id, quantity) VALUES (?, ?)", [result.insertId, item.stock]);
    await conn.commit();
    return res.status(201).json({ id: `m${result.insertId}` });
  } catch (err) {
    await conn.rollback();
    console.error("[menu] create failed:", err);
    return res.status(500).json({ error: "Could not create menu item" });
  } finally {
    conn.release();
  }
});

router.put("/:id", requireRole("admin", "stall_admin"), async (req, res) => {
  const id = Number(String(req.params.id).replace(/^m/i, ""));
  const stallAdmin = req.authUser.role === "stall_admin";
  if (stallAdmin && (!req.authUser.stall_id || !req.authUser.stall_name)) {
    return res.status(403).json({ error: "This account is not assigned to a stall." });
  }
  const body = req.body || {};
  const item = readMenuInput(
    stallAdmin ? { ...body, stall: req.authUser.stall_name } : body
  );
  if (!Number.isInteger(id) || id <= 0 || !item) {
    return res.status(400).json({ error: "Menu item details are invalid" });
  }
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [found] = await conn.query(
      "SELECT item_id, stall_id FROM menu_items WHERE item_id = ? AND active = TRUE FOR UPDATE",
      [id]
    );
    if (!found.length || !canManageMenuStall(req.authUser, found[0].stall_id)) {
      await conn.rollback();
      return res.status(404).json({ error: "Menu item not found" });
    }
    const category = await categoryId(conn, item.category);
    const stallId = stallAdmin
      ? req.authUser.stall_id
      : await ensureStallId(conn, item.stall);
    const stallName = stallAdmin ? req.authUser.stall_name : item.stall;
    if (!stallAdmin && Number(found[0].stall_id) !== Number(stallId)) {
      const [orderHistory] = await conn.query(
        "SELECT order_item_id FROM order_items WHERE item_id = ? LIMIT 1",
        [id]
      );
      if (orderHistory.length) {
        await conn.rollback();
        return res.status(409).json({
          error: "Menu items with order history cannot be moved to another stall. Create a new item instead.",
        });
      }
    }
    await conn.query(
      `UPDATE menu_items
       SET category_id = ?, name = ?, description = ?, stall = ?, stall_id = ?,
           image_url = ?, price = ?, stock_quantity = ?
       WHERE item_id = ?`,
      [category, item.name, item.description, stallName, stallId, item.image, item.price, item.stock, id]
    );
    await conn.query("UPDATE inventory SET quantity = ? WHERE item_id = ?", [item.stock, id]);
    await conn.commit();
    return res.json({ id: `m${id}` });
  } catch (err) {
    await conn.rollback();
    console.error("[menu] update failed:", err);
    return res.status(500).json({ error: "Could not update menu item" });
  } finally {
    conn.release();
  }
});

router.patch("/:id/stock", requireRole("admin", "stall_admin"), async (req, res) => {
  const id = Number(String(req.params.id).replace(/^m/i, ""));
  const stock = Number(req.body?.stock);
  if (req.authUser.role === "stall_admin" && !req.authUser.stall_id) {
    return res.status(403).json({ error: "This account is not assigned to a stall." });
  }
  if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(stock) || stock < 0 || stock > 1000000) {
    return res.status(400).json({ error: "Stock value is invalid" });
  }
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [found] = await conn.query(
      "SELECT item_id, stall_id FROM menu_items WHERE item_id = ? AND active = TRUE FOR UPDATE",
      [id]
    );
    if (!found.length || !canManageMenuStall(req.authUser, found[0].stall_id)) {
      await conn.rollback();
      return res.status(404).json({ error: "Menu item not found" });
    }
    await conn.query(
      "UPDATE menu_items SET stock_quantity = ? WHERE item_id = ? AND active = TRUE",
      [stock, id]
    );
    await conn.query("UPDATE inventory SET quantity = ? WHERE item_id = ?", [stock, id]);
    await conn.commit();
    return res.json({ id: `m${id}`, stock });
  } catch (err) {
    await conn.rollback();
    console.error("[menu] stock update failed:", err);
    return res.status(500).json({ error: "Could not update stock" });
  } finally {
    conn.release();
  }
});

router.delete("/:id", requireRole("admin", "stall_admin"), async (req, res) => {
  const id = Number(String(req.params.id).replace(/^m/i, ""));
  if (req.authUser.role === "stall_admin" && !req.authUser.stall_id) {
    return res.status(403).json({ error: "This account is not assigned to a stall." });
  }
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "Menu item ID is invalid" });
  }
  try {
    const scope = req.authUser.role === "admin" ? "" : " AND stall_id = ?";
    const params = req.authUser.role === "admin"
      ? [id]
      : [id, req.authUser.stall_id];
    const [result] = await pool.query(
      `UPDATE menu_items SET active = FALSE
       WHERE item_id = ? AND active = TRUE${scope}`,
      params
    );
    if (!result.affectedRows) return res.status(404).json({ error: "Menu item not found" });
    return res.json({ id: `m${id}`, deleted: true });
  } catch (err) {
    console.error("[menu] delete failed:", err);
    return res.status(500).json({ error: "Could not remove menu item" });
  }
});

export default router;
