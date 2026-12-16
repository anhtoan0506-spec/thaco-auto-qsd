// Vercel Serverless Function (Node.js) — Read Annual Plan (Kế hoạch 2026/2027) from Google Sheet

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
    const want = norm(targetTab);
    const re = /name:\s*"([^"]+)",\s*pageUrl:[^}]+gid:\s*"(\d+)"/g;
    let m;
    while ((m = re.exec(html)) !== null) {
      // Unescape unicode escapes like \u00c0 if any
      let tabTitle = m[1];
      try { tabTitle = JSON.parse(`"${tabTitle}"`); } catch {}
      if (norm(tabTitle) === want) {
        return m[2];
      }
    }
  } catch {
    // Fallback to gviz if htmlview lookup fails
  }
  return null;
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
    return jsonRes({ ok: false, error: 'Link Google Sheet không hợp lệ.' }, 400);
  }
  const ssId = match[1];

  const targetTab = String(payload?.tabName || '').trim() || 'TOÀN QUỐC';
  if (targetTab.length > 100 || /[\x00-\x1F'";|&$<>]/.test(targetTab)) {
    return jsonRes({ ok: false, error: 'Tên tab Google Sheet chứa ký tự không hợp lệ.' }, 400);
  }

  let targetRange = String(payload?.range || '').trim().toUpperCase();
  if (!targetRange) {
    targetRange = /TOÀN QUỐC|TOAN QUOC/i.test(targetTab) ? 'BW1:DE250' : 'BW1:DE120';
  } else if (!/^[A-Z]{1,3}\d{1,5}(:[A-Z]{1,3}\d{1,5})?$/.test(targetRange)) {
    return jsonRes({ ok: false, error: 'Vùng ô (range) không hợp lệ (VD: BW1:DE250).' }, 400);
  }

  try {
    // Ưu tiên /export?format=csv&gid=...&range=... vì gviz/tq tự động ẩn các dòng đang thu gọn (KIA/Peugeot/BMW)
    const gid = await resolveSheetGid(ssId, targetTab);
    const url = gid
      ? `https://docs.google.com/spreadsheets/d/${encodeURIComponent(ssId)}/export?format=csv&gid=${encodeURIComponent(gid)}&range=${encodeURIComponent(targetRange)}`
      : `https://docs.google.com/spreadsheets/d/${encodeURIComponent(ssId)}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(targetTab)}&range=${encodeURIComponent(targetRange)}`;
    const resp = await fetch(url, { redirect: 'follow' });
    const text = await resp.text();
    const finalUrl = resp.url || '';

    if (finalUrl.includes('accounts.google.com') || /ServiceLogin|<html|<!doctype html/i.test(text.slice(0, 400))) {
      return jsonRes({
        ok: false,
        error: 'Google Sheet Kế hoạch đang ở chế độ Riêng tư. Hãy mở file Sheet → Chia sẻ (Share) → chọn "Bất kỳ ai có đường liên kết (Người xem)" rồi kéo lại.'
      }, 403);
    }
    if (!resp.ok) {
      return jsonRes({ ok: false, error: `Không đọc được '${targetTab}'!${targetRange} (HTTP ${resp.status}).` }, 502);
    }

    return jsonRes({
      ok: true,
      tabName: targetTab,
      range: targetRange,
      rows: parseCsvMatrix(text)
    });
  } catch (err) {
    return jsonRes({
      ok: false,
      error: `Lỗi khi đọc Kế hoạch từ Google Sheet: ${err?.message || 'Lỗi mạng'}`
    }, 502);
  }
}
