// Vercel Serverless Function — Centralized Data Sync (Neon Postgres)
// Enforces company-level isolation for leads and role-based access control for config/plans/targets.
import {
  getSql,
  ensureSchema,
  jsonRes,
  isSameOrigin,
  getSessionUser,
  toPublicUser,
  recordServerAudit
} from './_db.js';

const KV_KEYS = ['config', 'companies', 'targets', 'annualPlans', 'showroomPlans', 'syncLogs', 'auditLogs'];
const REGION_COMPANY_IDS = {
  REGION_NORTH: ['CO-01', 'CO-02', 'CO-03', 'CO-04', 'CO-05', 'CO-06', 'CO-07', 'CO-08', 'CO-09', 'CO-10'],
  REGION_SOUTH: ['CO-11', 'CO-12', 'CO-13', 'CO-14', 'CO-15', 'CO-16', 'CO-17', 'CO-18', 'CO-19', 'CO-20', 'CO-21']
};

function getRegionIdsForUser(user) {
  if (!user || user.role !== 'REGION_ADMIN') return null;
  return REGION_COMPANY_IDS[user.companyId] || [];
}

export async function GET(request) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return jsonRes({ ok: true, authenticated: false, user: null });
    }

    const sql = getSql();
    const isAdmin = user.role === 'ADMIN';
    const isRegion = user.role === 'REGION_ADMIN';
    const isSub = user.role === 'COMPANY_SUB';
    const regionIds = getRegionIdsForUser(user);
    const url = new URL(request.url);
    const mode = url.searchParams.get('mode') || 'meta';

    // Chế độ phân trang leads (mỗi trang tối đa 1.500 hồ sơ ~1.2MB -> luôn dưới giới hạn 4.5MB của Vercel!)
    if (mode === 'leads') {
      const limit = Math.max(1, Math.min(1500, Number(url.searchParams.get('limit')) || 1500));
      const offset = Math.max(0, Number(url.searchParams.get('offset')) || 0);
      let leadRows;
      if (isAdmin) {
        leadRows = await sql`SELECT data FROM app_leads ORDER BY id ASC LIMIT ${limit} OFFSET ${offset}`;
      } else if (isRegion) {
        leadRows = await sql`SELECT data FROM app_leads WHERE company_id = ANY(${regionIds}::text[]) ORDER BY id ASC LIMIT ${limit} OFFSET ${offset}`;
      } else if (isSub) {
        leadRows = await sql`
          SELECT data FROM app_leads
          WHERE company_id = ${user.companyId}
            AND (
              data->>'createdByUserId' = ${user.id}
              OR LOWER(COALESCE(data->>'createdByEmail', '')) = LOWER(${user.email})
              OR LOWER(TRIM(COALESCE(data->>'tvbh', ''))) = LOWER(TRIM(${user.fullName}))
            )
          ORDER BY id ASC LIMIT ${limit} OFFSET ${offset}
        `;
      } else {
        leadRows = await sql`SELECT data FROM app_leads WHERE company_id = ${user.companyId} ORDER BY id ASC LIMIT ${limit} OFFSET ${offset}`;
      }
      return jsonRes({
        ok: true,
        authenticated: true,
        offset,
        limit,
        leads: leadRows.map((r) => r.data)
      });
    }

    // Xuất toàn bộ Database ra file .sql chuẩn PostgreSQL (chỉ ADMIN mới được phép)
    if (mode === 'export-sql') {
      if (!isAdmin) {
        return jsonRes({ ok: false, error: 'Chỉ Tài khoản Admin mới có quyền xuất sao lưu toàn bộ Database.' }, 403);
      }
      const [allUsers, allKv, allLeads] = await Promise.all([
        sql`SELECT id, email, password_hash, password_salt, hash_algo, full_name, role, company_id, company_name, status, created_at FROM app_users ORDER BY created_at ASC`,
        sql`SELECT key, value, updated_at FROM app_kv ORDER BY key ASC`,
        sql`SELECT id, company_id, updated_at, data FROM app_leads ORDER BY id ASC`
      ]);
      const q = (v) => `'${String(v ?? '').replace(/'/g, "''")}'`;
      const lines = [
        '-- THACO AUTO QSD Full Database Backup (PostgreSQL)',
        `-- Exported at: ${new Date().toISOString()}`,
        'BEGIN;',
        'SET standard_conforming_strings = on;',
        'DELETE FROM app_sessions;'
      ];
      allUsers.forEach((u) => {
        lines.push(
          `INSERT INTO app_users (id, email, password_hash, password_salt, hash_algo, full_name, role, company_id, company_name, status, created_at) VALUES (${q(u.id)}, ${q(u.email)}, ${q(u.password_hash)}, ${q(u.password_salt)}, ${q(u.hash_algo || 'PBKDF2-SHA256')}, ${q(u.full_name)}, ${q(u.role)}, ${q(u.company_id)}, ${q(u.company_name)}, ${q(u.status || 'approved')}, ${q(u.created_at ? new Date(u.created_at).toISOString() : new Date().toISOString())}::timestamptz) ON CONFLICT (email) DO UPDATE SET id = EXCLUDED.id, password_hash = EXCLUDED.password_hash, password_salt = EXCLUDED.password_salt, hash_algo = EXCLUDED.hash_algo, full_name = EXCLUDED.full_name, role = EXCLUDED.role, company_id = EXCLUDED.company_id, company_name = EXCLUDED.company_name, status = EXCLUDED.status;`
        );
      });
      allKv.forEach((k) => {
        lines.push(
          `INSERT INTO app_kv (key, value, updated_at) VALUES (${q(k.key)}, ${q(JSON.stringify(k.value))}::jsonb, NOW()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW();`
        );
      });
      allLeads.forEach((l) => {
        lines.push(
          `INSERT INTO app_leads (id, company_id, updated_at, data) VALUES (${q(l.id)}, ${q(l.company_id)}, ${q(l.updated_at || '')}, ${q(JSON.stringify(l.data))}::jsonb) ON CONFLICT (id) DO UPDATE SET company_id = EXCLUDED.company_id, updated_at = EXCLUDED.updated_at, data = EXCLUDED.data;`
        );
      });
      lines.push('COMMIT;');
      await recordServerAudit('EXPORT_SQL_BACKUP', `Xuất sao lưu SQL toàn hệ thống (${allUsers.length} users, ${allLeads.length} leads)`, user.email);
      return new Response(lines.join('\n'), {
        status: 200,
        headers: {
          'Content-Type': 'application/sql; charset=utf-8',
          'Content-Disposition': 'attachment; filename="thaco-auto-qsd-backup.sql"',
          'Cache-Control': 'no-store'
        }
      });
    }

    // Chế độ meta (mặc định): trả về user + cấu hình + kế hoạch + tổng số hồ sơ (~120KB, phản hồi < 200ms)
    const countQuery = isAdmin
      ? sql`SELECT COUNT(*)::int AS cnt FROM app_leads`
      : isRegion
        ? sql`SELECT COUNT(*)::int AS cnt FROM app_leads WHERE company_id = ANY(${regionIds}::text[])`
        : isSub
          ? sql`
              SELECT COUNT(*)::int AS cnt FROM app_leads
              WHERE company_id = ${user.companyId}
                AND (
                  data->>'createdByUserId' = ${user.id}
                  OR LOWER(COALESCE(data->>'createdByEmail', '')) = LOWER(${user.email})
                  OR LOWER(TRIM(COALESCE(data->>'tvbh', ''))) = LOWER(TRIM(${user.fullName}))
                )
            `
          : sql`SELECT COUNT(*)::int AS cnt FROM app_leads WHERE company_id = ${user.companyId}`;

    const [kvRows, countRows, userRows] = await Promise.all([
      sql`SELECT key, value FROM app_kv`,
      countQuery,
      isAdmin
        ? sql`SELECT id, email, full_name, role, company_id, company_name, status, created_at FROM app_users ORDER BY created_at ASC`
        : Promise.resolve([])
    ]);

    const kv = {};
    kvRows.forEach((r) => { kv[r.key] = r.value; });

    // Ẩn apiSecretKey với tài khoản không phải Admin
    if (!isAdmin && kv.config && typeof kv.config === 'object') {
      kv.config = { ...kv.config, apiSecretKey: '' };
    }

    return jsonRes({
      ok: true,
      authenticated: true,
      user,
      config: kv.config || null,
      companies: kv.companies || null,
      targets: kv.targets || {},
      annualPlans: kv.annualPlans || {},
      showroomPlans: kv.showroomPlans || {},
      syncLogs: kv.syncLogs || [],
      auditLogs: isAdmin ? (kv.auditLogs || []) : [],
      users: isAdmin ? userRows.map(toPublicUser) : [user],
      totalLeads: Number(countRows[0]?.cnt || 0)
    });
  } catch (err) {
    return jsonRes({ ok: false, error: err.message || 'Lỗi tải dữ liệu từ Neon Postgres.' }, 500);
  }
}

export async function POST(request) {
  if (!isSameOrigin(request)) {
    return jsonRes({ ok: false, error: 'Từ chối yêu cầu khác nguồn (Origin không hợp lệ).' }, 403);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonRes({ ok: false, error: 'Dữ liệu JSON không hợp lệ.' }, 400);
  }

  try {
    const user = await getSessionUser(request);
    if (!user) {
      return jsonRes({ ok: false, error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' }, 401);
    }

    await ensureSchema();
    const sql = getSql();
    const isAdmin = user.role === 'ADMIN';
    const isRegion = user.role === 'REGION_ADMIN';
    const isSub = user.role === 'COMPANY_SUB';
    const regionIds = getRegionIdsForUser(user);
    const action = String(body?.action || '').trim();

    if (action === 'save_meta') {
      const updates = body.meta || {};
      for (const key of KV_KEYS) {
        if (updates[key] === undefined) continue;
        if ((key === 'config' || key === 'companies' || key === 'auditLogs') && !isAdmin) continue;
        await sql`
          INSERT INTO app_kv (key, value, updated_at)
          VALUES (${key}, ${JSON.stringify(updates[key])}::jsonb, NOW())
          ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
        `;
      }
      return jsonRes({ ok: true });
    }

    if (action === 'upsert_leads') {
      const leads = Array.isArray(body.leads) ? body.leads : [];
      if (!leads.length) return jsonRes({ ok: true, count: 0 });

      // Lọc cách ly công ty / miền / TVBH ở tầng server
      let validLeads = leads.filter((l) => {
        if (!l || !l.id) return false;
        if (isAdmin) return true;
        if (isRegion) return regionIds.includes(l.companyId);
        return l.companyId === user.companyId;
      });
      if (!validLeads.length) return jsonRes({ ok: true, count: 0 });

      // Nếu là TVBH (COMPANY_SUB): chỉ cho phép thêm mới hoặc sửa đúng hồ sơ do chính mình sở hữu
      if (isSub) {
        const ids = validLeads.map((l) => String(l.id));
        const existingRows = await sql`SELECT id, data FROM app_leads WHERE id = ANY(${ids}::text[])`;
        const existMap = new Map(existingRows.map((r) => [r.id, r.data]));
        const uEmail = String(user.email || '').toLowerCase();
        const uName = String(user.fullName || '').trim().toLowerCase();
        validLeads = validLeads.filter((l) => {
          const ex = existMap.get(String(l.id));
          if (!ex) return true; // Hồ sơ mới
          const ownerId = ex.createdByUserId === user.id;
          const ownerEmail = String(ex.createdByEmail || '').toLowerCase() === uEmail;
          const ownerTvbh = uName && String(ex.tvbh || '').trim().toLowerCase() === uName;
          return ownerId || ownerEmail || ownerTvbh;
        }).map((l) => ({
          ...l,
          createdByUserId: l.createdByUserId || user.id,
          createdByEmail: l.createdByEmail || user.email
        }));
        if (!validLeads.length) {
          return jsonRes({ ok: false, error: 'Tài khoản TVBH chỉ được phép chỉnh sửa khách hàng do chính mình nhập.' }, 403);
        }
      }

      // Bulk upsert bằng jsonb_to_recordset (nhanh gấp 50 lần so với lặp từng dòng)
      const records = validLeads.map((l) => ({
        id: String(l.id),
        company_id: String(l.companyId || ''),
        updated_at: String(l.updatedAt || ''),
        data: l
      }));

      await sql`
        INSERT INTO app_leads (id, company_id, updated_at, data)
        SELECT x.id, x.company_id, x.updated_at, x.data
        FROM jsonb_to_recordset(${JSON.stringify(records)}::jsonb)
          AS x(id TEXT, company_id TEXT, updated_at TEXT, data JSONB)
        ON CONFLICT (id) DO UPDATE SET
          company_id = EXCLUDED.company_id,
          updated_at = EXCLUDED.updated_at,
          data = EXCLUDED.data
      `;

      return jsonRes({ ok: true, count: validLeads.length });
    }

    if (action === 'delete_leads') {
      if (user.role === 'COMPANY_SUB') {
        return jsonRes({ ok: false, error: 'Tài khoản phụ (TVBH) không có quyền xóa hồ sơ.' }, 403);
      }
      const ids = Array.isArray(body.ids) ? body.ids.map((x) => String(x || '').trim()).filter(Boolean) : [];
      if (!ids.length) return jsonRes({ ok: true, deleted: 0 });

      if (isAdmin) {
        await sql`DELETE FROM app_leads WHERE id = ANY(${ids}::text[])`;
      } else if (isRegion) {
        await sql`DELETE FROM app_leads WHERE id = ANY(${ids}::text[]) AND company_id = ANY(${regionIds}::text[])`;
      } else {
        await sql`DELETE FROM app_leads WHERE id = ANY(${ids}::text[]) AND company_id = ${user.companyId}`;
      }
      await recordServerAudit('LEAD_DELETED', `Xóa ${ids.length} hồ sơ trên Cloud DB (${ids.slice(0, 3).join(', ')})`, user.email);
      return jsonRes({ ok: true, deleted: ids.length });
    }

    if (action === 'clear_all_leads') {
      if (!isAdmin) {
        return jsonRes({ ok: false, error: 'Chỉ Tài khoản Admin mới có quyền xóa toàn bộ dữ liệu.' }, 403);
      }
      await sql`DELETE FROM app_leads`;
      await recordServerAudit('DATA_CLEARED', 'Admin xóa toàn bộ hồ sơ trên Cloud DB', user.email);
      return jsonRes({ ok: true });
    }

    return jsonRes({ ok: false, error: 'Thao tác đồng bộ không hợp lệ.' }, 400);
  } catch (err) {
    return jsonRes({ ok: false, error: err.message || 'Lỗi lưu dữ liệu lên Neon Postgres.' }, 500);
  }
}
