// PostgreSQL API for Integrated Car Valuation Module (/valuation/)
import {
  getSql,
  ensureSchema,
  jsonRes,
  isSameOrigin,
  getSessionUser,
  recordServerAudit
} from './_db.js';

export async function GET(request) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return jsonRes({ ok: false, error: 'Chưa đăng nhập.' }, 401);
    }

    await ensureSchema();
    const sql = getSql();
    const url = new URL(request.url);
    const action = url.searchParams.get('action') || 'loadAllState';

    if (action === 'loadAllState') {
      const rows = await sql`
        SELECT id, payload FROM valuation_state
        WHERE id IN ('models', 'users', 'settings')
      `;
      const state = {};
      rows.forEach((r) => {
        state[r.id] = r.payload;
      });
      return jsonRes({ ok: true, state });
    }

    if (action === 'listImageKeys') {
      const rows = await sql`
        SELECT id FROM valuation_state
        WHERE id LIKE 'img_%'
        ORDER BY id ASC
        LIMIT 2000
      `;
      return jsonRes({ ok: true, keys: rows.map((r) => r.id.slice(4)) });
    }

    if (action === 'loadImagesForModel') {
      const modelId = String(url.searchParams.get('modelId') || '').trim();
      if (!modelId) return jsonRes({ ok: true, images: {} });
      const prefix = `img_${modelId}|%`;
      const rows = await sql`
        SELECT id, payload FROM valuation_state
        WHERE id LIKE ${prefix}
      `;
      const images = {};
      rows.forEach((r) => {
        if (r.payload && r.payload.src) {
          images[r.id.slice(4)] = r.payload.src;
        }
      });
      return jsonRes({ ok: true, images });
    }

    if (action === 'loadHistory') {
      const isAdmin = user.role === 'ADMIN';
      const rows = isAdmin
        ? await sql`SELECT id, payload FROM valuation_history ORDER BY created_at DESC LIMIT 300`
        : await sql`
            SELECT id, payload FROM valuation_history
            WHERE company_id = ${user.companyId || ''} OR company_id = ''
            ORDER BY created_at DESC LIMIT 300
          `;
      return jsonRes({
        ok: true,
        history: rows.map((r) => ({ ...(r.payload || {}), id: r.id }))
      });
    }

    return jsonRes({ ok: false, error: 'Action không hợp lệ.' }, 400);
  } catch (err) {
    return jsonRes({ ok: false, error: err.message }, 500);
  }
}

export async function POST(request) {
  if (!isSameOrigin(request)) {
    return jsonRes({ ok: false, error: 'Từ chối yêu cầu khác nguồn.' }, 403);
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
      return jsonRes({ ok: false, error: 'Phiên đăng nhập đã hết hạn.' }, 401);
    }

    await ensureSchema();
    const sql = getSql();
    const action = String(body?.action || '').trim();
    const isAdmin = user.role === 'ADMIN';

    if (action === 'saveStateKey') {
      if (!isAdmin) return jsonRes({ ok: false, error: 'Chỉ Admin mới được cập nhật cấu hình định giá.' }, 403);
      const id = String(body.id || '').trim();
      if (!['models', 'users', 'settings'].includes(id)) {
        return jsonRes({ ok: false, error: 'State key không hợp lệ.' }, 400);
      }
      await sql`
        INSERT INTO valuation_state (id, payload, updated_at)
        VALUES (${id}, ${JSON.stringify(body.payload ?? {})}::jsonb, NOW())
        ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()
      `;
      await recordServerAudit('VALUATION_SAVE_STATE', `Cập nhật valuation_state[${id}]`, user.email);
      return jsonRes({ ok: true });
    }

    if (action === 'saveCarImage') {
      if (!isAdmin) return jsonRes({ ok: false, error: 'Chỉ Admin mới được tải ảnh xe.' }, 403);
      const key = String(body.key || '').trim();
      const src = String(body.src || '');
      if (!key || !src) return jsonRes({ ok: false, error: 'Thiếu key hoặc dữ liệu ảnh.' }, 400);
      const id = 'img_' + key;
      await sql`
        INSERT INTO valuation_state (id, payload, updated_at)
        VALUES (${id}, ${JSON.stringify({ src })}::jsonb, NOW())
        ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()
      `;
      return jsonRes({ ok: true });
    }

    if (action === 'deleteCarImage') {
      if (!isAdmin) return jsonRes({ ok: false, error: 'Chỉ Admin mới được xóa ảnh xe.' }, 403);
      const key = String(body.key || '').trim();
      if (!key) return jsonRes({ ok: false, error: 'Thiếu key ảnh.' }, 400);
      await sql`DELETE FROM valuation_state WHERE id = ${'img_' + key}`;
      return jsonRes({ ok: true });
    }

    if (action === 'addHistoryItem') {
      const item = body.item;
      if (!item || !item.id) return jsonRes({ ok: false, error: 'Thiếu dữ liệu lịch sử định giá.' }, 400);
      await sql`
        INSERT INTO valuation_history (id, company_id, created_by, payload, created_at)
        VALUES (${String(item.id)}, ${user.companyId || ''}, ${user.email || ''}, ${JSON.stringify(item)}::jsonb, NOW())
        ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload
      `;
      return jsonRes({ ok: true });
    }

    if (action === 'deleteHistoryItem') {
      const id = String(body.id || '').trim();
      if (!id) return jsonRes({ ok: false, error: 'Thiếu ID bản ghi.' }, 400);
      if (isAdmin) {
        await sql`DELETE FROM valuation_history WHERE id = ${id}`;
      } else {
        await sql`
          DELETE FROM valuation_history
          WHERE id = ${id} AND (company_id = ${user.companyId || ''} OR created_by = ${user.email || ''})
        `;
      }
      return jsonRes({ ok: true });
    }

    if (action === 'clearHistory') {
      if (isAdmin) {
        await sql`DELETE FROM valuation_history`;
      } else {
        await sql`
          DELETE FROM valuation_history
          WHERE company_id = ${user.companyId || ''} OR created_by = ${user.email || ''}
        `;
      }
      return jsonRes({ ok: true });
    }

    return jsonRes({ ok: false, error: 'Action không hợp lệ.' }, 400);
  } catch (err) {
    return jsonRes({ ok: false, error: err.message }, 500);
  }
}
