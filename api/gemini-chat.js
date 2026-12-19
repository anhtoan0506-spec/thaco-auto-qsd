// Node.js / Serverless Endpoint — App-Grounded Gemini Chatbot Proxy
// Requires authenticated session cookie and strictly answers ONLY from live app data context.
import { isSameOrigin, getSessionUser, jsonRes } from './_db.js';

export async function POST(request) {
  if (!isSameOrigin(request)) {
    return jsonRes({ ok: false, error: 'Từ chối yêu cầu khác nguồn (Origin không hợp lệ).' }, 403);
  }

  try {
    const user = await getSessionUser(request);
    if (!user) {
      return jsonRes({ ok: false, error: 'Vui lòng đăng nhập để sử dụng Trợ lý Số liệu.' }, 401);
    }
  } catch (err) {
    return jsonRes({ ok: false, error: `Lỗi xác thực phiên: ${err?.message || 'Unknown'}` }, 500);
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return jsonRes({ ok: false, error: 'Chưa cấu hình biến môi trường GEMINI_API_KEY trên máy chủ Nhân Hòa.' }, 500);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonRes({ ok: false, error: 'Dữ liệu JSON gửi lên không hợp lệ.' }, 400);
  }

  const question = String(body?.question || '').trim().slice(0, 1500);
  const contextText = String(body?.contextText || '').trim().slice(0, 60000);
  const history = Array.isArray(body?.history) ? body.history.slice(-6) : [];
  if (!question) {
    return jsonRes({ ok: false, error: 'Vui lòng nhập câu hỏi.' }, 400);
  }

  const systemText = [
    'Bạn là Trợ lý Phân tích Số liệu nội bộ của hệ thống Quản trị Xe Du lịch Đã Qua Sử Dụng THACO AUTO.',
    'QUY TẮC TUYỆT ĐỐI:',
    '1. CHỈ được trả lời dựa trên khối DỮ LIỆU APP được cung cấp dưới đây.',
    '2. KHÔNG được dùng kiến thức bên ngoài, KHÔNG tìm kiếm nguồn ngoài, KHÔNG tự suy đoán hoặc bịa thêm con số không có trong dữ liệu.',
    '3. Nếu câu hỏi không có thông tin trong DỮ LIỆU APP, hãy trả lời rõ ràng: "Thông tin này hiện không có trong dữ liệu của hệ thống."',
    '4. Trả lời bằng tiếng Việt ngắn gọn, rõ ràng, chính xác từng con số, đơn vị (xe, tr = triệu đồng) và tên công ty/dòng xe.'
  ].join('\n');

  const contents = [];
  history.forEach((h) => {
    if (!h || !h.text) return;
    contents.push({
      role: h.role === 'model' ? 'model' : 'user',
      parts: [{ text: String(h.text).slice(0, 1500) }]
    });
  });
  contents.push({
    role: 'user',
    parts: [{ text: `=== DỮ LIỆU APP HIỆN TẠI ===\n${contextText}\n\n=== CÂU HỎI CỦA NGƯỜI DÙNG ===\n${question}` }]
  });

  try {
    const resp = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemText }] },
        contents,
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 1024
        }
      })
    });

    const data = await resp.json();
    if (!resp.ok) {
      return jsonRes({ ok: false, error: data?.error?.message || `Lỗi Gemini API (HTTP ${resp.status})` }, resp.status);
    }
    const answer = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || 'Không có phản hồi từ Gemini.';
    return jsonRes({ ok: true, answer });
  } catch (err) {
    return jsonRes({ ok: false, error: `Lỗi kết nối Gemini: ${err?.message || 'Lỗi mạng'}` }, 502);
  }
}
