// Vercel Serverless Function — Centralized Authentication & User Management (Neon Postgres)
import {
  getSql,
  ensureSchema,
  hashPasswordServer,
  verifyPasswordServer,
  encryptPasswordAdmin,
  decryptPasswordAdmin,
  jsonRes,
  isSameOrigin,
  parseCookie,
  SESSION_COOKIE,
  buildSessionCookie,
  createSession,
  getSessionUser,
  toPublicUser,
  recordServerAudit
} from './_db.js';

function validateEmailAndPwd(email, password) {
  const e = String(email || '').trim().toLowerCase();
  const p = String(password || '');
  if (!e) throw new Error('Vui lòng nhập tài khoản email.');
  if (/\s/.test(e)) throw new Error('Tài khoản email không được chứa khoảng trắng.');
  if (!/^[a-z0-9._%+-]+@thaco\.com\.vn$/i.test(e)) {
    throw new Error('Tài khoản phải đúng định dạng email đuôi @thaco.com.vn.');
  }
  if (/\s/.test(p) || p.length < 8) {
    throw new Error('Mật khẩu phải có ít nhất 8 ký tự và không chứa khoảng trắng.');
  }
  return { email: e, password: p };
}

function validateStrongPwd(password) {
  const p = String(password || '');
  if (/\s/.test(p) || p.length < 8) {
    throw new Error('Mật khẩu phải có ít nhất 8 ký tự và không chứa khoảng trắng.');
  }
  if (!(/[A-Z]/.test(p) && /[a-z]/.test(p) && /\d/.test(p))) {
    throw new Error('Mật khẩu mạnh phải có ít nhất 1 chữ HOA, 1 chữ thường và 1 chữ số (VD: Thaco@26).');
  }
  return p;
}

export async function GET(request) {
  try {
    const user = await getSessionUser(request);
    return jsonRes({ ok: true, user });
  } catch (err) {
    return jsonRes({ ok: false, error: err.message }, 500);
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

  const action = String(body?.action || '').trim();
  try {
    await ensureSchema();
    const sql = getSql();

    if (action === 'login') {
      const { email, password } = validateEmailAndPwd(body.email, body.password);
      const selectedCompanyId = String(body.selectedCompanyId || '').trim();

      const rows = await sql`SELECT * FROM app_users WHERE LOWER(email) = ${email} LIMIT 1`;
      const u = rows[0];
      const okPwd = u ? verifyPasswordServer(password, u.password_hash, u.password_salt) : false;
      if (!u || !okPwd) {
        await recordServerAudit('LOGIN_FAIL', 'Đăng nhập thất bại (Cloud DB)', email);
        return jsonRes({ ok: false, error: 'Email hoặc mật khẩu không chính xác.' }, 401);
      }
      if (u.status === 'pending') {
        return jsonRes({ ok: false, error: 'Tài khoản của bạn đang chờ Quản trị chính phê duyệt.' }, 403);
      }
      if (u.status === 'rejected') {
        return jsonRes({ ok: false, error: 'Yêu cầu đăng ký tài khoản đã bị từ chối.' }, 403);
      }
      if (u.status === 'locked') {
        return jsonRes({ ok: false, error: 'Tài khoản đang bị tạm khóa. Vui lòng liên hệ Quản trị chính.' }, 403);
      }
      if (u.role !== 'ADMIN') {
        if (!selectedCompanyId || selectedCompanyId === 'ADMIN') {
          return jsonRes({ ok: false, error: 'Vui lòng chọn đúng Miền hoặc Công ty tỉnh thành của tài khoản bạn.' }, 400);
        }
        if (u.company_id !== selectedCompanyId) {
          return jsonRes({ ok: false, error: `Tài khoản này thuộc ${u.company_name}, không được phép đăng nhập vào đơn vị khác.` }, 403);
        }
      }

      const token = await createSession(u.id);
      await recordServerAudit('LOGIN_SUCCESS', `Đăng nhập thành công (${u.role} · ${u.company_name})`, u.email);
      return jsonRes(
        { ok: true, user: toPublicUser(u) },
        200,
        { 'Set-Cookie': buildSessionCookie(token, 7 * 24 * 3600) }
      );
    }

    if (action === 'logout') {
      const token = parseCookie(request, SESSION_COOKIE);
      const actor = await getSessionUser(request);
      if (token) {
        await sql`DELETE FROM app_sessions WHERE token = ${token}`;
      }
      if (actor) {
        await recordServerAudit('LOGOUT', 'Đăng xuất khỏi hệ thống', actor.email);
      }
      return jsonRes(
        { ok: true },
        200,
        { 'Set-Cookie': buildSessionCookie('', 0) }
      );
    }

    if (action === 'register') {
      const { email, password } = validateEmailAndPwd(body.email, body.password);
      validateStrongPwd(password);
      const fullName = String(body.fullName || '').trim();
      const companyId = String(body.companyId || '').trim();
      const companyName = String(body.companyName || '').trim() || companyId;
      if (!fullName) return jsonRes({ ok: false, error: 'Vui lòng nhập họ và tên người dùng.' }, 400);
      if (!companyId || companyId === 'ADMIN') return jsonRes({ ok: false, error: 'Vui lòng chọn 1 trong 21 Công ty tỉnh thành.' }, 400);

      const exists = await sql`SELECT status FROM app_users WHERE LOWER(email) = ${email} LIMIT 1`;
      if (exists.length) {
        return jsonRes({
          ok: false,
          error: exists[0].status === 'pending'
            ? 'Email này đã đăng ký và đang chờ Quản trị chính phê duyệt.'
            : 'Email @thaco.com.vn này đã tồn tại trong hệ thống.'
        }, 409);
      }

      const allowedRoles = ['COMPANY_MAIN', 'COMPANY_SUB', 'COMPANY_ADMIN', 'REGION_ADMIN'];
      const role = allowedRoles.includes(body.requestedRole) ? body.requestedRole : 'COMPANY_SUB';
      const hashed = hashPasswordServer(password);
      const encPwd = encryptPasswordAdmin(password);
      const id = 'USR-' + String(Date.now()).slice(-6);
      const inserted = await sql`
        INSERT INTO app_users (id, email, password_hash, password_salt, hash_algo, password_enc, full_name, role, company_id, company_name, status)
        VALUES (${id}, ${email}, ${hashed.hash}, ${hashed.salt}, ${hashed.algo}, ${encPwd}, ${fullName}, ${role}, ${companyId}, ${companyName}, 'pending')
        RETURNING *
      `;
      await recordServerAudit('USER_REGISTERED', `Đăng ký tài khoản mới chờ duyệt (${role} · ${companyName})`, email);
      return jsonRes({ ok: true, user: toPublicUser(inserted[0]) });
    }

    // Các thao tác dưới đây yêu cầu đã đăng nhập
    const actor = await getSessionUser(request);
    if (!actor) {
      return jsonRes({ ok: false, error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' }, 401);
    }

    if (action === 'change_password') {
      const currentPassword = String(body.currentPassword || '');
      const newPassword = validateStrongPwd(body.newPassword);
      if (currentPassword === newPassword) {
        return jsonRes({ ok: false, error: 'Mật khẩu mới phải khác mật khẩu hiện tại.' }, 400);
      }
      const rows = await sql`SELECT * FROM app_users WHERE id = ${actor.id} LIMIT 1`;
      if (!rows.length || !verifyPasswordServer(currentPassword, rows[0].password_hash, rows[0].password_salt)) {
        return jsonRes({ ok: false, error: 'Mật khẩu hiện tại không chính xác.' }, 400);
      }
      const hashed = hashPasswordServer(newPassword);
      const encPwd = encryptPasswordAdmin(newPassword);
      await sql`
        UPDATE app_users
        SET password_hash = ${hashed.hash}, password_salt = ${hashed.salt}, hash_algo = ${hashed.algo}, password_enc = ${encPwd}
        WHERE id = ${actor.id}
      `;
      await recordServerAudit('PASSWORD_CHANGED', 'Người dùng tự đổi mật khẩu trên Cloud DB (PBKDF2-SHA256)', actor.email);
      return jsonRes({ ok: true });
    }

    // Các thao tác quản trị tài khoản: CHỈ ADMIN
    if (actor.role !== 'ADMIN') {
      return jsonRes({ ok: false, error: 'Chỉ Tài khoản Admin mới có quyền thực hiện thao tác này.' }, 403);
    }

    if (action === 'admin_create_user') {
      const { email, password } = validateEmailAndPwd(body.email, body.password);
      validateStrongPwd(password);
      const fullName = String(body.fullName || '').trim();
      if (!fullName) return jsonRes({ ok: false, error: 'Vui lòng nhập họ tên.' }, 400);
      const exists = await sql`SELECT id FROM app_users WHERE LOWER(email) = ${email} LIMIT 1`;
      if (exists.length) return jsonRes({ ok: false, error: 'Email này đã tồn tại trong hệ thống.' }, 409);

      const allowedRoles = ['ADMIN', 'REGION_ADMIN', 'COMPANY_ADMIN', 'COMPANY_MAIN', 'COMPANY_SUB'];
      let normRole = allowedRoles.includes(body.role) ? body.role : 'COMPANY_SUB';
      if (normRole === 'COMPANY_MAIN') normRole = 'COMPANY_ADMIN';
      const companyId = normRole === 'ADMIN' ? 'ADMIN' : String(body.companyId || '').trim();
      const companyName = normRole === 'ADMIN' ? 'KHỐI BÁN LẺ' : (String(body.companyName || '').trim() || companyId);
      const hashed = hashPasswordServer(password);
      const encPwd = encryptPasswordAdmin(password);
      const id = 'USR-' + String(Date.now()).slice(-6);
      const inserted = await sql`
        INSERT INTO app_users (id, email, password_hash, password_salt, hash_algo, password_enc, full_name, role, company_id, company_name, status)
        VALUES (${id}, ${email}, ${hashed.hash}, ${hashed.salt}, ${hashed.algo}, ${encPwd}, ${fullName}, ${normRole}, ${companyId}, ${companyName}, 'approved')
        RETURNING *
      `;
      await recordServerAudit('USER_CREATED', `Admin cấp tài khoản ${email} (${normRole} · ${companyName})`, actor.email);
      return jsonRes({ ok: true, user: toPublicUser(inserted[0]) });
    }

    if (action === 'admin_update_user') {
      const userId = String(body.userId || '').trim();
      const patch = body.patch || {};
      const existing = await sql`SELECT * FROM app_users WHERE id = ${userId} LIMIT 1`;
      if (!existing.length) return jsonRes({ ok: false, error: 'Không tìm thấy tài khoản.' }, 404);
      const u = existing[0];

      const nextStatus = patch.status || u.status;
      let nextRole = patch.role || u.role;
      if (nextRole === 'COMPANY_MAIN') nextRole = 'COMPANY_ADMIN';
      const nextCoId = nextRole === 'ADMIN' ? 'ADMIN' : u.company_id;
      const nextCoName = nextRole === 'ADMIN' ? 'KHỐI BÁN LẺ' : u.company_name;
      let nextHash = u.password_hash;
      let nextSalt = u.password_salt;
      let nextAlgo = u.hash_algo;
      let nextEnc = u.password_enc || '';

      if (patch.password !== undefined) {
        validateStrongPwd(patch.password);
        const hashed = hashPasswordServer(patch.password);
        nextHash = hashed.hash;
        nextSalt = hashed.salt;
        nextAlgo = hashed.algo;
        nextEnc = encryptPasswordAdmin(patch.password);
      }

      const updated = await sql`
        UPDATE app_users
        SET status = ${nextStatus}, role = ${nextRole},
            company_id = ${nextCoId}, company_name = ${nextCoName},
            password_hash = ${nextHash}, password_salt = ${nextSalt}, hash_algo = ${nextAlgo}, password_enc = ${nextEnc}
        WHERE id = ${userId}
        RETURNING *
      `;
      if (nextStatus === 'locked' || nextStatus === 'rejected') {
        await sql`DELETE FROM app_sessions WHERE user_id = ${userId}`;
      }
      await recordServerAudit('USER_UPDATED', `Admin cập nhật tài khoản ${u.email}`, actor.email);
      return jsonRes({ ok: true, user: toPublicUser(updated[0]) });
    }

    if (action === 'admin_delete_user') {
      const userId = String(body.userId || '').trim();
      if (userId === 'USR-ADMIN' || userId === actor.id) {
        return jsonRes({ ok: false, error: 'Không thể xóa tài khoản Admin gốc hoặc tài khoản đang đăng nhập.' }, 400);
      }
      const existing = await sql`SELECT email, role FROM app_users WHERE id = ${userId} LIMIT 1`;
      if (!existing.length) return jsonRes({ ok: true });
      await sql`DELETE FROM app_users WHERE id = ${userId}`;
      await recordServerAudit('USER_DELETED', `Admin xóa tài khoản ${existing[0].email}`, actor.email);
      return jsonRes({ ok: true });
    }

    if (action === 'admin_view_password') {
      const userId = String(body.userId || '').trim();
      const rows = await sql`SELECT id, email, full_name, password_enc FROM app_users WHERE id = ${userId} LIMIT 1`;
      if (!rows.length) return jsonRes({ ok: false, error: 'Không tìm thấy tài khoản.' }, 404);
      const u = rows[0];
      const plain = decryptPasswordAdmin(u.password_enc);
      await recordServerAudit('ADMIN_VIEW_PASSWORD', `Admin xem mật khẩu tài khoản ${u.email}`, actor.email);
      return jsonRes({
        ok: true,
        email: u.email,
        fullName: u.full_name,
        hasPassword: Boolean(plain),
        password: plain || null
      });
    }

    return jsonRes({ ok: false, error: 'Thao tác auth không hợp lệ.' }, 400);
  } catch (err) {
    return jsonRes({ ok: false, error: err.message || 'Lỗi máy chủ xác thực.' }, 400);
  }
}
