import express from "express";
import cors from "cors";
import "dotenv/config";
import { pingDB } from "./db.js";
import { ensureAuthSchema, loadSession } from "./middleware/auth.js";
import ordersRouter from "./routes/orders.js";
import menuRouter from "./routes/menu.js";
import paymentsRouter from "./routes/payments.js";

const app = express();
const configuredOrigins = (process.env.CLIENT_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
if (process.env.PUBLIC_BASE_URL) {
  try {
    configuredOrigins.push(new URL(process.env.PUBLIC_BASE_URL).origin);
  } catch {
    console.error("[config] PUBLIC_BASE_URL must be an absolute URL");
  }
}
const allowedOrigins = [
  ...configuredOrigins,
  ...(process.env.NODE_ENV === "production"
    ? []
    : ["http://localhost:5173", "http://localhost:4173", "http://127.0.0.1:5173"]),
];
app.use(cors({
  credentials: true,
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error("Origin is not allowed"));
  },
}));
app.use(express.json({ limit: "2mb" }));
app.use(loadSession);

app.use("/api/orders", ordersRouter);
app.use("/api/menu", menuRouter);
app.use("/api/payments", paymentsRouter);

app.get("/api/health", async (_, res) => {
  try {
    const ok = await pingDB();
    res.json({ ok, db: ok ? "up" : "down" });
  } catch {
    res.status(503).json({ ok: false, db: "down" });
  }
});

app.use((err, _req, res, next) => {
  if (res.headersSent) return next(err);
  console.error("[api] request failed:", err);
  return res.status(500).json({ error: "Internal server error" });
});

const PORT = process.env.PORT || 4000;
async function startServer() {
  try {
    await pingDB();
    await ensureAuthSchema();
    console.log("[db] MariaDB connection OK");
  } catch (err) {
    console.error("[db] MariaDB initialization FAILED:", err.message);
    console.error("   Check .env values, apply db/migrations, and confirm MariaDB is running.");
  }
  app.listen(PORT, () => {
  console.log(`API on :${PORT}`);
  });
}

startServer();