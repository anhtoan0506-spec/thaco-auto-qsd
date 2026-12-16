// Vercel Serverless Function (Node.js) — Same-origin proxy for Google Apps Script
// Eliminates browser CORS issues and keeps API_SECRET_KEY securely on the server.

const ALLOWED_PREFIX = 'https://script.google.com/macros/s/';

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
    const parsed = new URL(origin);
    return parsed.host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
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

  const rawUrl = String(payload?.url || '').trim();
  const method = String(payload?.method || 'GET').toUpperCase();
  if (!rawUrl.startsWith(ALLOWED_PREFIX) || !rawUrl.includes('/exec')) {
    return jsonRes({
      ok: false,
      error: 'Chỉ cho phép proxy tới URL Google Apps Script hợp lệ (https://script.google.com/macros/s/.../exec).'
    }, 400);
  }

  // Tự động gắn API_SECRET_KEY từ Vercel Environment Variables (ưu tiên bảo mật phía server)
  const serverApiKey = String(process.env.API_SECRET_KEY || '').trim();
  let targetUrl = rawUrl;
  let bodyObj = payload?.body && typeof payload.body === 'object' ? { ...payload.body } : payload?.body;

  if (serverApiKey) {
    if (method === 'GET') {
      if (!targetUrl.includes('apiKey=')) {
        targetUrl += (targetUrl.includes('?') ? '&' : '?') + 'apiKey=' + encodeURIComponent(serverApiKey);
      }
    } else if (bodyObj && typeof bodyObj === 'object' && !bodyObj.apiKey) {
      bodyObj.apiKey = serverApiKey;
    }
  }

  try {
    const fetchOpts = {
      method: method === 'POST' ? 'POST' : 'GET',
      redirect: 'follow'
    };
    if (fetchOpts.method === 'POST') {
      fetchOpts.headers = { 'Content-Type': 'text/plain; charset=utf-8' };
      fetchOpts.body = typeof bodyObj === 'string' ? bodyObj : JSON.stringify(bodyObj || {});
    }

    const upstream = await fetch(targetUrl, fetchOpts);
    const respText = await upstream.text();
    const finalUrl = upstream.url || '';

    if (finalUrl.includes('accounts.google.com') || respText.includes('ServiceLogin')) {
      return jsonRes({
        ok: false,
        error: 'Google yêu cầu đăng nhập (chưa mở quyền Anyone). Hãy vào Apps Script -> Deploy -> Manage deployments -> chọn Who has access: Anyone -> New version -> Deploy.'
      }, 403);
    }

    return new Response(respText, {
      status: upstream.status,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
      }
    });
  } catch (err) {
    return jsonRes({
      ok: false,
      error: `Không thể kết nối Google Apps Script: ${err?.message || 'Lỗi mạng'}`
    }, 502);
  }
}
