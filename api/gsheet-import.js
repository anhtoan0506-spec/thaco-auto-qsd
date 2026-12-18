// Vercel Serverless Function (Node.js) — Direct Google Sheet reader for 21-company Import
// Reads 'DATA KH' (B1:BC3000) and 'BÁO CÁO' (A1:P55) via Google Visualization CSV endpoint.

function jsonRes(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

function isSameOrigin(request) {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  const host = request.headers.get('host');
  if (!host) return false;
  try {
    return new URL(origin).host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}

function parseCsvMatrix(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;
  const s = String(text || '').replace(/^\uFEFF/, '');

  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inQuotes) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      if (s[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

async function resolveSheetGid(ssId, targetTab) {
  try {
    const htmlResp = await fetch(`https://docs.google.com/spreadsheets/d/${encodeURIComponent(ssId)}/htmlview`, { redirect: 'follow' });
    if (!htmlResp.ok) return null;
    const html = await htmlResp.text();
    const norm = (s) => String(s || '').normalize('NFC').trim().toUpperCase().replace(/\s+/g, ' ');
    const stripAccents = (s) => norm(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/Đ/g, 'D');
    const want = norm(targetTab);
    const wantPlain = stripAccents(targetTab);
    const re = /name:\s*"([^"]+)",\s*pageUrl:[^}]+gid:\s*"(\d+)"/g;
    let m;
    let fallbackGid = null;
    while ((m = re.exec(html)) !== null) {
      let tabTitle = m[1];
      try { tabTitle = JSON.parse(`"${tabTitle}"`); } catch {}
      if (norm(tabTitle) === want) return m[2];
      const plainTitle = stripAccents(tabTitle);
      if (!fallbackGid && (plainTitle === wantPlain || plainTitle.startsWith(wantPlain + ' '))) {
        fallbackGid = m[2];
      }
    }
    return fallbackGid;
  } catch {}
  return null;
}

async function fetchSheetCsv(ssId, sheetName, range) {
  const gid = await resolveSheetGid(ssId, sheetName);
  const url = gid
    ? `https://docs.google.com/spreadsheets/d/${encodeURIComponent(ssId)}/export?format=csv&gid=${encodeURIComponent(gid)}&range=${encodeURIComponent(range)}`
    : `https://docs.google.com/spreadsheets/d/${encodeURIComponent(ssId)}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(sheetName)}&range=${encodeURIComponent(range)}`;
  const resp = await fetch(url, { redirect: 'follow' });
  const text = await resp.text();
  const finalUrl = resp.url || '';

  if (finalUrl.includes('accounts.google.com') || /ServiceLogin|<html|<!doctype html/i.test(text.slice(0, 400))) {
    return {
      ok: false,
      status: 403,
      error: 'Google Sheet này đang ở chế độ Riêng tư. Hãy mở file Sheet → bấm Chia sẻ (Share) → chọn "Bất kỳ ai có đường liên kết (Người xem)" rồi thử Import lại.'
    };
  }
  if (!resp.ok) {
    return { ok: false, status: resp.status, error: `Không đọc được tab "${sheetName}" (HTTP ${resp.status}).` };
  }
  return { ok: true, rows: parseCsvMatrix(text) };
}

export async function POST(request) {
  if (!isSameOrigin(request)) {
    return jsonRes({ ok: false, error: 'Từ chối yêu cầu khác nguồn (Origin không hợp lệ).' }, 403);
  }

  let payload;
  try {
    payload = await request.json();
  } catch {
    return jsonRes({ ok: false, error: 'Dữ liệu JSON gửi lên không hợp lệ.' }, 400);
  }

  const sheetUrl = String(payload?.sheetUrl || '').trim();
  const match = sheetUrl.match(/\/spreadsheets\/d\/([a-zA-Z0-9\-_]+)/);
  if (!match) {
    return jsonRes({
      ok: false,
      error: 'Link Google Sheet không hợp lệ. Vui lòng dán link dạng https://docs.google.com/spreadsheets/d/...'
    }, 400);
  }
  const ssId = match[1];
  const rawMode = String(payload?.sheetMode || 'BOTH').trim().toUpperCase();
  const sheetMode = ['BOTH', 'DATA_KH', 'BAO_CAO', 'INTERNAL_INV'].includes(rawMode) ? rawMode : 'BOTH';

  try {
    if (sheetMode === 'INTERNAL_INV') {
      const invRes = await fetchSheetCsv(ssId, 'CUNG ỨNG BÁN HÀNG', 'A1:T1000');
      if (!invRes.ok) {
        return jsonRes({ ok: false, error: invRes.error }, invRes.status || 502);
      }
      return jsonRes({
        ok: true,
        spreadsheetId: ssId,
        sheetMode,
        rows: invRes.rows
      });
    }

    let dataKhRows = [];
    if (sheetMode === 'BOTH' || sheetMode === 'DATA_KH') {
      const khRes = await fetchSheetCsv(ssId, 'DATA KH', 'B1:BC3000');
      if (!khRes.ok) {
        return jsonRes({ ok: false, error: khRes.error }, khRes.status || 502);
      }
      dataKhRows = khRes.rows;
    }

    let baoCaoRows = [];
    let baoCaoPlanRows = [];
    if (sheetMode === 'BOTH' || sheetMode === 'BAO_CAO') {
      const [bcRes, planRes] = await Promise.all([
        fetchSheetCsv(ssId, 'BÁO CÁO', 'A1:P55'),
        fetchSheetCsv(ssId, 'BÁO CÁO', 'BW1:DE1200')
      ]);
      if (!planRes.ok && !bcRes.ok) {
        if (sheetMode === 'BAO_CAO') {
          return jsonRes({ ok: false, error: planRes.error || bcRes.error }, planRes.status || bcRes.status || 502);
        }
      } else {
        if (bcRes.ok) baoCaoRows = bcRes.rows;
        if (planRes.ok) baoCaoPlanRows = planRes.rows;
      }
    }

    return jsonRes({
      ok: true,
      spreadsheetId: ssId,
      sheetMode,
      dataKh: dataKhRows,
      baoCao: baoCaoRows,
      baoCaoPlan: baoCaoPlanRows
    });
  } catch (err) {
    return jsonRes({
      ok: false,
      error: `Lỗi khi đọc Google Sheet trên Vercel: ${err?.message || 'Lỗi mạng'}`
    }, 502);
  }
}
