import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { pool } from "../db.js";

const scrypt = promisify(scryptCallback);
const COOKIE_NAME = "handatala_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

function readCookie(req, name) {
  const cookies = req.headers.cookie || "";
  const entry = cookies.split(";").map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  return entry ? entry.slice(name.length + 1) : null;
}

export async function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const key = await scrypt(password, salt, 64);
  return `scrypt$${salt}$${key.toString("hex")}`;
}

export async function verifyPassword(password, storedHash) {
  if (!storedHash) return false;
  const [scheme, salt, digest] = storedHash.split("$");
  if (scheme !== "scrypt" || !salt || !digest) {
    const stored = Buffer.from(storedHash);
    const candidate = Buffer.from(password);
    return stored.length === candidate.length && timingSafeEqual(stored, candidate);
  }
  const expected = Buffer.from(digest, "hex");
  const actual = await scrypt(password, salt, expected.length);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function setSessionCookie(res, token) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader(
    "Set-Cookie",
    `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL_SECONDS}${secure}`
  );
}

export function clearSessionCookie(res) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader(
    "Set-Cookie",
    `${COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`
  );
}

export async function createSession(userId, res) {
  const token = randomBytes(32).toString("hex");
  await pool.query("DELETE FROM auth_sessions WHERE expires_at <= UTC_TIMESTAMP()");
  await pool.query(
    `INSERT INTO auth_sessions (token_hash, user_id, expires_at)
     VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 7 DAY))`,
    [hashToken(token), userId]
  );
  setSessionCookie(res, token);
}

export async function loadSession(req, res, next) {
  const token = readCookie(req, COOKIE_NAME);
  if (!token || !/^[a-f0-9]{64}$/i.test(token)) {
    req.authUser = null;
    return next();
  }

  try {
    const [rows] = await pool.query(
      `SELECT u.user_id, u.name, u.email, u.role, u.stall_id, st.name AS stall_name
       FROM auth_sessions s
       JOIN users u ON u.user_id = s.user_id
       LEFT JOIN stalls st ON st.stall_id = u.stall_id
       WHERE s.token_hash = ? AND s.expires_at > UTC_TIMESTAMP()
       LIMIT 1`,
      [hashToken(token)]
    );
    req.authUser = rows[0] || null;
    return next();
  } catch (err) {
    return next(err);
  }
}

export async function destroySession(req, res) {
  const token = readCookie(req, COOKIE_NAME);
  if (token && /^[a-f0-9]{64}$/i.test(token)) {
    await pool.query("DELETE FROM auth_sessions WHERE token_hash = ?", [hashToken(token)]);
  }
  clearSessionCookie(res);
}

export function requireAuth(req, res, next) {
  if (!req.authUser) {
    return res.status(401).json({ error: "Authentication required" });
  }
  return next();
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.authUser) {
      return res.status(401).json({ error: "Authentication required" });
    }
    if (!roles.includes(req.authUser.role)) {
      return res.status(403).json({ error: "You are not authorized to perform this action" });
    }
    return next();
  };
}

export async function ensureAuthSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS auth_sessions (
      session_id BIGINT AUTO_INCREMENT PRIMARY KEY,
      token_hash CHAR(64) NOT NULL UNIQUE,
      user_id INT NOT NULL,
      expires_at DATETIME NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_auth_sessions_expiry (expires_at),
      CONSTRAINT fk_auth_sessions_user
        FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
    ) ENGINE=InnoDB
  `);
  const [legacyUsers] = await pool.query(
    "SELECT user_id, password_hash FROM users WHERE password_hash NOT LIKE 'scrypt$%'"
  );
  for (const user of legacyUsers) {
    await pool.query("UPDATE users SET password_hash = ? WHERE user_id = ?", [
      await hashPassword(user.password_hash),
      user.user_id,
    ]);
  }
}
