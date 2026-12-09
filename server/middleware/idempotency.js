import { pool } from "../db.js";

const TTL_MS = 48 * 60 * 60 * 1000; // 48h
const memCache = new Map();

export async function idempotencyMiddleware(req, res, next) {
  const clientKey = req.headers["idempotency-key"];
  if (typeof clientKey !== "string" || clientKey.length < 8 || clientKey.length > 100) {
    return res.status(400).json({ error: "A valid Idempotency-Key is required" });
  }
  const key = `${req.authUser.user_id}:${clientKey}`;
  req.idempotencyKey = key;

  // 1. In-memory fast path
  const cached = memCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return res.status(200).json(cached.body);
  }

  // 2. Database fast path (column is idem_key — NOT "key", which is reserved)
  try {
    const [rows] = await pool.query(
      `SELECT response_json FROM idempotency_keys
       WHERE idem_key = ? AND created_at > (NOW() - INTERVAL 48 HOUR)`,
      [key]
    );
    if (rows.length) {
      const body =
        typeof rows[0].response_json === "string"
          ? JSON.parse(rows[0].response_json)
          : rows[0].response_json;
      memCache.set(key, { body, expiresAt: Date.now() + TTL_MS });
      return res.status(200).json(body);
    }
  } catch (err) {
    console.error("[idempotency] DB lookup failed:", err.message);
    return res.status(503).json({ error: "Order retry protection is temporarily unavailable" });
  }

  // 3. Persist on successful response
  const originalJson = res.json.bind(res);
  res.json = (body) => {
    if (res.statusCode >= 200 && res.statusCode < 300) {
      memCache.set(key, { body, expiresAt: Date.now() + TTL_MS });
      pool
        .query(
          `INSERT IGNORE INTO idempotency_keys (idem_key, response_json)
           VALUES (?, ?)`,
          [key, JSON.stringify(body)]
        )
        .catch((e) =>
          console.error("[idempotency] persist failed:", e.message)
        );
    }
    return originalJson(body);
  };
  next();
}