// Shared Postgres connection (Neon serverless + standard node-postgres pg), schema initializer, PBKDF2-SHA256 auth & HttpOnly session helpers
import { neon } from '@neondatabase/serverless';
import pg from 'pg';
import crypto from 'node:crypto';

const { Pool } = pg;

export const SESSION_COOKIE = 'thaco_qsd_sid';
const IDLE_TIMEOUT_MS = 24 * 60 * 60 * 1000; // 24 giờ không thao tác
const MAX_SESSION_MS = 7 * 24 * 60 * 60 * 1000; // Duy trì phiên tối đa 7 ngày (đăng xuất thủ công sẽ hủy ngay)

let cachedSql = null;
let schemaReadyPromise = null;

function createPgSql(connStr) {
  let hostName = '';
  try { hostName = new URL(connStr).hostname || ''; } catch {}
  const isInternalHost = !hostName || hostName === 'localhost' || hostName === '127.0.0.1' || !hostName.includes('.');
  const forceSsl = /sslmode=(require|verify-full|verify-ca)/i.test(connStr);
  const disableSsl = /sslmode=disable/i.test(connStr);
  const useSsl = !disableSsl && (forceSsl || !isInternalHost);
  const pool = new Pool({
    connectionString: connStr,
    ssl: useSsl ? { rejectUnauthorized: false } : false,
    max: 10
  });
  return async function sqlTag(strings, ...values) {
    let text = '';
    for (let i = 0; i < strings.length; i++) {
      text += strings[i];
      if (i < values.length) text += `$${i + 1}`;
    }
    const res = await pool.query(text, values);
    return res.rows;
  };
}

export function getSql() {
  if (!cachedSql) {
    const connStr = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    if (!connStr) {
      throw new Error('Chưa cấu hình biến môi trường DATABASE_URL (PostgreSQL).');
    }
    // Use Neon HTTP driver on *.neon.tech unless FORCE_PG=true; otherwise use standard node-postgres Pool (e.g. Nhân Hòa PostgreSQL)
    if (connStr.includes('neon.tech') && process.env.FORCE_PG !== 'true') {
      cachedSql = neon(connStr);
    } else {
      cachedSql = createPgSql(connStr);
    }
  }
  return cachedSql;
}

export function hashPasswordServer(password, saltHex) {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(String(password), Buffer.from(salt, 'hex'), 100000, 32, 'sha256').toString('hex');
  return { hash, salt, algo: 'PBKDF2-SHA256' };
}

export function verifyPasswordServer(plainPassword, storedHash, storedSalt) {
  if (!storedHash || !storedSalt) return false;
  const derived = hashPasswordServer(plainPassword, storedSalt).hash;
  const a = Buffer.from(derived, 'hex');
  const b = Buffer.from(String(storedHash), 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function getAdminEncKey() {
  const secret = process.env.ADMIN_ENC_SECRET || process.env.SESSION_SECRET || process.env.DATABASE_URL || 'thaco-usedcar-enc-fallback-2026';
  return crypto.createHash('sha256').update(String(secret)).digest();
}

export function encryptPasswordAdmin(plainPassword) {
  if (!plainPassword) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getAdminEncKey(), iv);
  const enc = Buffer.concat([cipher.update(String(plainPassword), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
}

export function decryptPasswordAdmin(encStr) {
  try {
    const parts = String(encStr || '').split(':');
    if (parts.length !== 3) return null;
    const iv = Buffer.from(parts[0], 'hex');
    const tag = Buffer.from(parts[1], 'hex');
    const data = Buffer.from(parts[2], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', getAdminEncKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

export async function ensureSchema() {
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      const sql = getSql();
      await sql`
        CREATE TABLE IF NOT EXISTS app_users (
          id TEXT PRIMARY KEY,
          email TEXT UNIQUE NOT NULL,
          password_hash TEXT NOT NULL,
          password_salt TEXT NOT NULL,
          hash_algo TEXT NOT NULL DEFAULT 'PBKDF2-SHA256',
          full_name TEXT NOT NULL,
          role TEXT NOT NULL,
          company_id TEXT NOT NULL,
          company_name TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'pending',
          password_enc TEXT NOT NULL DEFAULT '',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`ALTER TABLE app_users ADD COLUMN IF NOT EXISTS password_enc TEXT NOT NULL DEFAULT ''`;
      await sql`
        CREATE TABLE IF NOT EXISTS app_sessions (
          token TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          last_activity_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          expires_at TIMESTAMPTZ NOT NULL
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS app_kv (
          key TEXT PRIMARY KEY,
          value JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS app_leads (
          id TEXT PRIMARY KEY,
          company_id TEXT NOT NULL,
          updated_at TEXT NOT NULL DEFAULT '',
          data JSONB NOT NULL
        )
      `;
      await sql`CREATE INDEX IF NOT EXISTS idx_app_leads_company ON app_leads (company_id)`;
      await sql`
        CREATE TABLE IF NOT EXISTS valuation_state (
          id TEXT PRIMARY KEY,
          payload JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS valuation_history (
          id TEXT PRIMARY KEY,
          company_id TEXT NOT NULL DEFAULT '',
          created_by TEXT NOT NULL DEFAULT '',
          payload JSONB NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`CREATE INDEX IF NOT EXISTS idx_valuation_history_created ON valuation_history (created_at DESC)`;

      // Seed tài khoản Admin mặc định nếu bảng app_users đang trống
      const existingAdmins = await sql`SELECT id FROM app_users WHERE role = 'ADMIN' LIMIT 1`;
      if (existingAdmins.length === 0) {
        const hashed = hashPasswordServer('Thaco@26');
        await sql`
          INSERT INTO app_users (id, email, password_hash, password_salt, hash_algo, full_name, role, company_id, company_name, status)
          VALUES ('USR-ADMIN', 'admin@thaco.com.vn', ${hashed.hash}, ${hashed.salt}, ${hashed.algo}, 'TÀI KHOẢN ADMIN', 'ADMIN', 'ADMIN', 'TẬP ĐOÀN THACO AUTO', 'approved')
          ON CONFLICT (email) DO NOTHING
        `;
      }
    })().catch((err) => {
      schemaReadyPromise = null;
      throw err;
    });
  }
  return schemaReadyPromise;
}

export function jsonRes(obj, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders
    }
  });
}

export function isSameOrigin(request) {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  const fwdHost = request.headers.get('x-forwarded-host');
  const host = request.headers.get('host');
  const candidates = [fwdHost, host]
    .filter(Boolean)
    .flatMap((v) => String(v).split(',').map((s) => s.trim().toLowerCase()));
  if (!candidates.length) return false;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    return candidates.includes(originHost);
  } catch {
    return false;
  }
}

export function parseCookie(request, name) {
  const raw = request.headers.get('cookie') || '';
  const parts = raw.split(';');
  for (const p of parts) {
    const idx = p.indexOf('=');
    if (idx === -1) continue;
    const k = p.slice(0, idx).trim();
    if (k === name) return decodeURIComponent(p.slice(idx + 1).trim());
  }
  return '';
}

export function buildSessionCookie(token, maxAgeSec) {
  const base = `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=Lax`;
  if (maxAgeSec <= 0) return `${base}; Max-Age=0`;
  return `${base}; Max-Age=${maxAgeSec}`;
}

export function toPublicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    companyId: row.company_id,
    companyName: row.company_name,
    status: row.status,
    createdAt: row.created_at
  };
}

export async function createSession(userId) {
  const sql = getSql();
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + MAX_SESSION_MS).toISOString();
  await sql`
    INSERT INTO app_sessions (token, user_id, created_at, last_activity_at, expires_at)
    VALUES (${token}, ${userId}, NOW(), NOW(), ${expiresAt})
  `;
  return token;
}

export async function getSessionUser(request) {
  await ensureSchema();
  const token = parseCookie(request, SESSION_COOKIE);
  if (!token) return null;
  const sql = getSql();
  const rows = await sql`
    SELECT s.token, s.last_activity_at, s.expires_at,
           u.id, u.email, u.full_name, u.role, u.company_id, u.company_name, u.status, u.created_at
    FROM app_sessions s
    JOIN app_users u ON u.id = s.user_id
    WHERE s.token = ${token}
    LIMIT 1
  `;
  if (!rows.length) return null;
  const r = rows[0];
  const nowMs = Date.now();
  const lastAct = new Date(r.last_activity_at).getTime();
  const expMs = new Date(r.expires_at).getTime();
  if (r.status !== 'approved' || nowMs > expMs || (nowMs - lastAct > IDLE_TIMEOUT_MS)) {
    await sql`DELETE FROM app_sessions WHERE token = ${token}`;
    return null;
  }
  // Gia hạn thời gian hoạt động gần nhất
  if (nowMs - lastAct > 60000) {
    await sql`UPDATE app_sessions SET last_activity_at = NOW() WHERE token = ${token}`;
  }
  return toPublicUser(r);
}

export async function recordServerAudit(action, detail, actorEmail) {
  try {
    const sql = getSql();
    const existing = await sql`SELECT value FROM app_kv WHERE key = 'auditLogs' LIMIT 1`;
    const logs = Array.isArray(existing[0]?.value) ? existing[0].value : [];
    logs.unshift({
      id: 'AUD-' + String(Date.now()).slice(-6) + Math.floor(Math.random() * 90 + 10),
      time: new Date().toISOString(),
      action,
      actor: actorEmail || 'system',
      detail: String(detail || '')
    });
    if (logs.length > 200) logs.length = 200;
    await sql`
      INSERT INTO app_kv (key, value, updated_at)
      VALUES ('auditLogs', ${JSON.stringify(logs)}::jsonb, NOW())
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
    `;
  } catch (err) {
    console.warn('Audit log write warning:', err);
  }
}
