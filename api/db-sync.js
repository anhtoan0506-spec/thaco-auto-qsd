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

export async function GET(request) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return jsonRes({ ok: true, authenticated: false, user: null });
    }

    const sql = getSql();
    const isAdmin = user.role === 'ADMIN';
    const url = new URL(request.url);
    const mode = url.searchParams.get('mode') || 'meta';

    // Chế độ phân trang leads (mỗi trang tối đa 1.500 hồ sơ ~1.2MB -> luôn dưới giới hạn 4.5MB của Vercel!)
    if (mode === 'leads') {
      const limit = Math.max(1, Math.min(1500, Number(url.searchParams.get('limit')) || 1500));
      const offset = Math.max(0, Number(url.searchParams.get('offset')) || 0);
      const leadRows = isAdmin
        ? await sql`SELECT data FROM app_leads ORDER BY id ASC LIMIT ${limit} OFFSET ${offset}`
        : await sql`SELECT data FROM app_leads WHERE company_id = ${user.companyId} ORDER BY id ASC LIMIT ${limit} OFFSET ${offset}`;
      return jsonRes({
        ok: true,
        authenticated: true,
        offset,
        limit,
        leads: leadRows.map((r) => r.data)
      });
    }

    // Chế độ meta (mặc định): trả về user + cấu hình + kế hoạch + tổng số hồ sơ (~120KB, phản hồi < 200ms)
    const [kvRows, countRows, userRows] = await Promise.all([
      sql`SELECT key, value FROM app_kv`,
      isAdmin
        ? sql`SELECT COUNT(*)::int AS cnt FROM app_leads`
        : sql`SELECT COUNT(*)::int AS cnt FROM app_leads WHERE company_id = ${user.companyId}`,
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

      // Lọc cách ly công ty ở tầng server nếu không phải Admin
      const validLeads = leads.filter((l) => {
        if (!l || !l.id) return false;
        if (!isAdmin && l.companyId !== user.companyId) return false;
        return true;
      });
      if (!validLeads.length) return jsonRes({ ok: true, count: 0 });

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
