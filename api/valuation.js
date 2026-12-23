// PostgreSQL API for Integrated Car Valuation Module (/valuation/)
import {
  getSql,
  ensureSchema,
  jsonRes,
  isSameOrigin,
  getSessionUser,
  recordServerAudit
} from './_db.js';

const INTERNAL_REFS_READ_KEY = process.env.VALUATION_INTERNAL_READ_KEY || 'thaco-qsd-internal-refs-2026';

export async function GET(request) {
  try {
    const url = new URL(request.url);
    const action = url.searchParams.get('action') || 'loadAllState';
    const providedKey = String(request.headers.get('x-valuation-key') || url.searchParams.get('key') || '').trim();
    const isReadKeyValid = action === 'loadInternalRefs' && providedKey === INTERNAL_REFS_READ_KEY;

    const user = isReadKeyValid ? null : await getSessionUser(request);
    if (!user && !isReadKeyValid) {
      return jsonRes({ ok: false, error: 'Chưa đăng nhập.' }, 401);
    }

    await ensureSchema();
    const sql = getSql();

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

    if (action === 'loadInternalRefs') {
      const [compRows, leadRows] = await Promise.all([
        sql`SELECT value FROM app_kv WHERE key = 'companies' LIMIT 1`,
        sql`
          SELECT company_id, data
          FROM app_leads
          WHERE COALESCE(NULLIF(data->'sellUsed'->>'buyPrice', '')::numeric, 0) > 0
            AND UPPER(TRIM(COALESCE(data->'sellUsed'->>'statusLast', ''))) <> 'FAIL'
          ORDER BY COALESCE(NULLIF(data->'sellUsed'->>'buyDate', ''), NULLIF(data->>'firstContactDate', ''), '') DESC
          LIMIT 1000
        `
      ]);
      const compMap = new Map();
      const compList = Array.isArray(compRows[0]?.value) ? compRows[0].value : [];
      compList.forEach((c) => {
        if (c && c.id) compMap.set(c.id, c.name || c.id);
      });
      const parseOdoKm = (raw) => {
        if (raw === null || raw === undefined) return 0;
        const s = String(raw).trim().toLowerCase().replace(/\s*km\s*/g, '').replace(/\s+/g, '');
        if (!s) return 0;
        // Handle Vietnamese/US thousand separators like "21.000", "126.000", "21,000"
        if (/^\d{1,3}(\.\d{3})+$/.test(s) || /^\d{1,3}(,\d{3})+$/.test(s)) {
          return Number(s.replace(/[.,]/g, '')) || 0;
        }
        const n = Number(s.replace(',', '.'));
        if (!Number.isFinite(n) || n <= 0) return 0;
        // Values < 1000 in used-car ODO (e.g. 21, 46, 75, 21.5) represent thousands of km
        return n < 1000 ? Math.round(n * 1000) : Math.round(n);
      };
      const refs = leadRows.map((r) => {
        const d = r.data || {};
        const s = d.sellUsed || {};
        const buyDate = String(s.buyDate || d.firstContactDate || '').trim();
        let timeLabel = '-';
        const dm = buyDate.match(/^(\d{4})-(\d{1,2})/);
        if (dm) timeLabel = `${Number(dm[2])}/${dm[1]}`;
        else if (s.buyMonth) timeLabel = `${s.buyMonth}/${new Date().getFullYear()}`;
        const priceMil = Number(s.buyPrice || 0);
        return {
          company: compMap.get(r.company_id) || d.companyName || r.company_id || '-',
          showroom: d.showroom || '-',
          brand: String(s.brand || '').trim().toUpperCase(),
          line: String(s.model || '').trim(),
          variant: String(s.version || s.model || '').trim(),
          type: String(d.transactionForm || d.customerType || '').trim(),
          year: s.year ? String(s.year) : '-',
          color: s.color ? String(s.color) : '-',
          odo: parseOdoKm(s.odo),
          buyPrice: priceMil > 0 ? Math.round(priceMil * 1000000) : 0,
          time: timeLabel
        };
      });
      return jsonRes({ ok: true, refs });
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

    if (action === 'importFromSupabase') {
      if (!isAdmin) return jsonRes({ ok: false, error: 'Chỉ Admin mới được đồng bộ dữ liệu từ Supabase.' }, 403);
      const SUPABASE_URL = 'https://nvacdzbopqtdkqxexran.supabase.co';
      const SUPABASE_KEY = 'sb_publishable_WfRMTgRvw7V8ErP5bhumtQ_6yPYAmB6';
      const sbHeaders = {
        apikey: SUPABASE_KEY,
        Authorization: 'Bearer ' + SUPABASE_KEY,
        'Content-Type': 'application/json'
      };
      const sbGet = async (p) => {
        const r = await fetch(`${SUPABASE_URL}/rest/v1/${p}`, { headers: sbHeaders });
        if (!r.ok) throw new Error(`Supabase ${r.status}: ${await r.text().catch(() => r.statusText)}`);
        return r.json();
      };

      // 1. State keys (models, users, settings)
      const coreRows = await sbGet('app_state?id=in.(models,users,settings)&select=id,payload');
      let stateKeysCount = 0;
      for (const row of (coreRows || [])) {
        await sql`
          INSERT INTO valuation_state (id, payload, updated_at)
          VALUES (${row.id}, ${JSON.stringify(row.payload ?? {})}::jsonb, NOW())
          ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()
        `;
        stateKeysCount++;
      }

      // 2. All car images (img_*) in batches of 15
      const imgKeyRows = await sbGet('app_state?id=like.img_*&select=id&limit=2000');
      const imgIds = (imgKeyRows || []).map((r) => r.id).filter(Boolean);
      let imagesCount = 0;
      for (let i = 0; i < imgIds.length; i += 15) {
        const batch = imgIds.slice(i, i + 15);
        const inList = batch.map((id) => `"${String(id).replace(/"/g, '')}"`).join(',');
        const batchRows = await sbGet(`app_state?id=in.(${encodeURIComponent(inList)})&select=id,payload`);
        for (const row of (batchRows || [])) {
          await sql`
            INSERT INTO valuation_state (id, payload, updated_at)
            VALUES (${row.id}, ${JSON.stringify(row.payload ?? {})}::jsonb, NOW())
            ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()
          `;
          imagesCount++;
        }
      }

      // 3. Valuation history
      const histRows = await sbGet('valuation_history?select=id,payload,created_at&order=created_at.desc&limit=500');
      let historyCount = 0;
      for (const row of (histRows || [])) {
        if (!row.id) continue;
        await sql`
          INSERT INTO valuation_history (id, company_id, created_by, payload, created_at)
          VALUES (${String(row.id)}, '', 'supabase-import', ${JSON.stringify(row.payload ?? {})}::jsonb, ${row.created_at || new Date().toISOString()}::timestamptz)
          ON CONFLICT (id) DO NOTHING
        `;
        historyCount++;
      }

      await recordServerAudit(
        'VALUATION_IMPORT_SUPABASE',
        `Đồng bộ từ Supabase: ${stateKeysCount} cấu hình, ${imagesCount} ảnh xe, ${historyCount} lịch sử`,
        user.email
      );
      return jsonRes({
        ok: true,
        imported: { stateKeys: stateKeysCount, images: imagesCount, history: historyCount }
      });
    }

    return jsonRes({ ok: false, error: 'Action không hợp lệ.' }, 400);
  } catch (err) {
    return jsonRes({ ok: false, error: err.message }, 500);
  }
}
