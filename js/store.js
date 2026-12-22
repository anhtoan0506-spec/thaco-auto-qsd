// Clean V2 State Store (Isolated Companies + 1 Master Google Sheet)
(function () {
  const STORAGE_KEY = 'thaco_used_car_v2_clean';
  const STORAGE_META_KEY = 'thaco_used_car_v2_meta';
  const IDB_NAME = 'thaco_used_car_db_v2';
  const IDB_STORE = 'kv';
  const IDB_STATE_KEY = 'state_v2';
  const IS_CLOUD_MODE = window.location.protocol === 'https:' && !['localhost', '127.0.0.1'].includes(window.location.hostname);
  const CLOUD_USER_CACHE_KEY = 'thaco_qsd_cloud_user_v2';
  let cloudCurrentUser = (() => {
    if (!IS_CLOUD_MODE) return null;
    try {
      const raw = localStorage.getItem(CLOUD_USER_CACHE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  })();

  function setCloudUser(u) {
    cloudCurrentUser = u || null;
    try {
      if (u) localStorage.setItem(CLOUD_USER_CACHE_KEY, JSON.stringify(u));
      else localStorage.removeItem(CLOUD_USER_CACHE_KEY);
    } catch {}
  }

  async function cloudApi(path, bodyObj) {
    const opts = {
      method: bodyObj ? 'POST' : 'GET',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' }
    };
    if (bodyObj) opts.body = JSON.stringify(bodyObj);
    const resp = await fetch(path, opts);
    const text = await resp.text();
    let data = null;
    try { data = JSON.parse(text); } catch {
      throw new Error(`Máy chủ không phản hồi JSON hợp lệ (HTTP ${resp.status}).`);
    }
    if (!resp.ok || data.ok === false) {
      throw new Error(data.error || `Lỗi máy chủ (HTTP ${resp.status}).`);
    }
    return data;
  }

  function syncCloudMeta(keys) {
    if (!IS_CLOUD_MODE || !cloudCurrentUser) return Promise.resolve();
    const meta = {};
    (keys || []).forEach((k) => { meta[k] = state[k]; });
    return cloudApi('/api/db-sync', { action: 'save_meta', meta }).catch((err) => {
      console.warn('Cloud meta sync warning:', err.message);
    });
  }

  async function syncCloudLeadsUpsert(leadsList) {
    if (!IS_CLOUD_MODE || !cloudCurrentUser || !Array.isArray(leadsList) || !leadsList.length) return;
    const CHUNK = 400;
    for (let i = 0; i < leadsList.length; i += CHUNK) {
      const slice = leadsList.slice(i, i + CHUNK);
      await cloudApi('/api/db-sync', { action: 'upsert_leads', leads: slice }).catch((err) => {
        console.warn('Cloud leads upsert warning:', err.message);
      });
    }
  }

  function openStateDb() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbGetState() {
    try {
      const db = await openStateDb();
      if (!db) return null;
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(IDB_STATE_KEY);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    } catch (err) {
      console.warn('IndexedDB read warning:', err);
      return null;
    }
  }

  async function idbSaveState(snapshot) {
    try {
      const db = await openStateDb();
      if (!db) return;
      await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(snapshot, IDB_STATE_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch (err) {
      console.warn('IndexedDB write warning:', err);
    }
  }

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  const SESSION_KEY = 'thaco_used_car_session_v2';
  const LOGIN_GUARD_KEY = 'thaco_qsd_login_guard_v1';
  const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 phút không thao tác tự đăng xuất
  const MAX_SESSION_MS = 8 * 60 * 60 * 1000; // Tối đa 8 giờ / phiên
  const MAX_LOGIN_ATTEMPTS = 5;
  const LOCKOUT_MS = 5 * 60 * 1000; // Khóa 5 phút sau 5 lần sai liên tiếp

  function toHex(buf) {
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  function fromHex(hex) {
    const clean = String(hex || '').trim();
    const out = new Uint8Array(clean.length / 2);
    for (let i = 0; i < out.length; i++) {
      out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
    }
    return out;
  }

  function generateSaltHex() {
    const arr = new Uint8Array(16);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(arr);
    } else {
      for (let i = 0; i < 16; i++) arr[i] = Math.floor(Math.random() * 256);
    }
    return toHex(arr);
  }

  function timingSafeEqual(a, b) {
    const sa = String(a || '');
    const sb = String(b || '');
    if (sa.length !== sb.length) return false;
    let diff = 0;
    for (let i = 0; i < sa.length; i++) {
      diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
    }
    return diff === 0;
  }

  async function hashPasswordPBKDF2(password, saltHex) {
    const enc = new TextEncoder();
    const salt = saltHex || generateSaltHex();
    if (window.crypto && window.crypto.subtle) {
      const keyMat = await window.crypto.subtle.importKey(
        'raw',
        enc.encode(String(password)),
        { name: 'PBKDF2' },
        false,
        ['deriveBits']
      );
      const bits = await window.crypto.subtle.deriveBits(
        { name: 'PBKDF2', salt: fromHex(salt), iterations: 100000, hash: 'SHA-256' },
        keyMat,
        256
      );
      return { hash: toHex(bits), salt, algo: 'PBKDF2-SHA256' };
    }
    // Fallback salted FNV-1a (chỉ dùng nếu trình duyệt không hỗ trợ Web Crypto)
    let h = 2166136261;
    const input = `${salt}:${password}`;
    for (let i = 0; i < input.length; i++) {
      h ^= input.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return { hash: (h >>> 0).toString(16).padStart(8, '0'), salt, algo: 'FALLBACK-FNV' };
  }

  async function verifyUserPassword(user, plainPassword) {
    if (!user) return false;
    if (user.passwordHash && user.passwordSalt) {
      const derived = await hashPasswordPBKDF2(plainPassword, user.passwordSalt);
      return timingSafeEqual(derived.hash, user.passwordHash);
    }
    if (typeof user.password === 'string') {
      return timingSafeEqual(user.password, plainPassword);
    }
    return false;
  }

  function validateStrongPassword(password) {
    const p = String(password || '');
    if (/\s/.test(p)) throw new Error('Mật khẩu không được chứa khoảng trắng.');
    if (p.length < 8) throw new Error('Mật khẩu phải có ít nhất 8 ký tự và không chứa khoảng trắng.');
    if (!(/[A-Z]/.test(p) && /[a-z]/.test(p) && /\d/.test(p))) {
      throw new Error('Mật khẩu mạnh phải có ít nhất 1 chữ HOA, 1 chữ thường và 1 chữ số (VD: Thaco@26).');
    }
    return p;
  }

  function readLoginGuard() {
    try { return JSON.parse(localStorage.getItem(LOGIN_GUARD_KEY) || '{}') || {}; }
    catch { return {}; }
  }

  function writeLoginGuard(map) {
    try { localStorage.setItem(LOGIN_GUARD_KEY, JSON.stringify(map || {})); } catch {}
  }

  function checkLoginRateLimit(email) {
    const map = readLoginGuard();
    const rec = map[email];
    if (rec && rec.lockedUntil && Date.now() < rec.lockedUntil) {
      const mins = Math.ceil((rec.lockedUntil - Date.now()) / 60000);
      throw new Error(`Tài khoản tạm bị khóa do nhập sai nhiều lần. Vui lòng thử lại sau ${mins} phút.`);
    }
  }

  function recordLoginFailure(email) {
    const map = readLoginGuard();
    const rec = map[email] || { count: 0, lockedUntil: 0 };
    rec.count = (rec.lockedUntil && Date.now() >= rec.lockedUntil) ? 1 : (rec.count + 1);
    if (rec.count >= MAX_LOGIN_ATTEMPTS) {
      rec.lockedUntil = Date.now() + LOCKOUT_MS;
    }
    map[email] = rec;
    writeLoginGuard(map);
    return rec;
  }

  function clearLoginFailure(email) {
    const map = readLoginGuard();
    if (map[email]) {
      delete map[email];
      writeLoginGuard(map);
    }
  }

  const SHOWROOM_ALIASES = {
    'SR NGUYỄN OANH': 'SR GÒ VẤP',
    'SR PHAN HUY ÍCH': 'SR GÒ VẤP',
    'SR THUẬN AN': 'SR BÌNH DƯƠNG',
    'SR TDM': 'SR THỦ DẦU MỘT'
  };

  const REGION_META = {
    REGION_NORTH: { id: 'REGION_NORTH', name: 'MIỀN BẮC (10 CÔNG TY)', region: 'PHÍA BẮC' },
    REGION_SOUTH: { id: 'REGION_SOUTH', name: 'MIỀN NAM (11 CÔNG TY)', region: 'PHÍA NAM' }
  };

  function isLeadOwnedByUser(lead, user) {
    if (!lead || !user) return false;
    if (lead.createdByUserId && lead.createdByUserId === user.id) return true;
    if (lead.createdByEmail && lead.createdByEmail.toLowerCase() === String(user.email || '').toLowerCase()) return true;
    const tvbhNorm = String(lead.tvbh || '').normalize('NFC').trim().toUpperCase().replace(/\s+/g, ' ');
    const nameNorm = String(user.fullName || '').normalize('NFC').trim().toUpperCase().replace(/\s+/g, ' ');
    return Boolean(tvbhNorm && nameNorm && tvbhNorm === nameNorm);
  }

  function getRegionCompanies(companies, user) {
    if (!user || user.role !== 'REGION_ADMIN') return [];
    const meta = REGION_META[user.companyId];
    if (!meta) return [];
    return (companies || []).filter((c) => c.region === meta.region);
  }

  function normalizeShowroomName(rawShowroom) {
    const clean = String(rawShowroom || '').normalize('NFC').trim().replace(/\s+/g, ' ');
    if (!clean) return '';
    const key = clean.toUpperCase();
    return SHOWROOM_ALIASES[key] || clean;
  }

  function buildLeadDedupKey(obj) {
    return `${obj.companyId || ''}|${obj.firstContactDate || ''}|${obj.customerName || ''}|${obj.showroom || ''}|${obj.tvbh || ''}|${obj.sellUsed?.model || ''}|${obj.sellUsed?.vin || ''}|${obj.sellUsed?.plate || ''}|${obj.buyUsed?.model || ''}|${obj.buyUsed?.vin || ''}`.toUpperCase();
  }

  function deterministicImportId(companyId, dedupKey) {
    let h1 = 2166136261;
    let h2 = 0;
    for (let i = 0; i < dedupKey.length; i++) {
      const ch = dedupKey.charCodeAt(i);
      h1 ^= ch;
      h1 = Math.imul(h1, 16777619);
      h2 = (Math.imul(h2, 31) + ch) >>> 0;
    }
    const cNum = String(companyId || 'CO-00').replace('CO-', 'C');
    return `${cNum}-${(h1 >>> 0).toString(36).toUpperCase()}-${(h2 >>> 0).toString(36).toUpperCase()}`;
  }

  function resolveBrandAndGroup(masterData, rawBrand, rawModel) {
    const mKey = String(rawModel || '').trim().toUpperCase();
    const bKey = String(rawBrand || '').trim().toUpperCase();
    const models = (masterData && masterData.models) || [];
    const found = models.find((m) => m.model.toUpperCase() === mKey);
    if (found) {
      return {
        brand: found.brand.toUpperCase(),
        reportGroup: found.reportGroup
      };
    }
    return {
      brand: bKey,
      reportGroup: String(rawModel || '').trim()
    };
  }

  function defaultAdminUser() {
    return {
      id: 'USR-ADMIN',
      email: 'admin@thaco.com.vn',
      password: 'Thaco@26',
      fullName: 'TÀI KHOẢN ADMIN',
      role: 'ADMIN', // ADMIN | COMPANY_MAIN | COMPANY_SUB
      companyId: 'ADMIN',
      companyName: 'KHỐI BÁN LẺ',
      status: 'approved', // pending | approved | rejected | locked
      createdAt: new Date().toISOString()
    };
  }

  function validateCredentials(email, password) {
    const e = String(email || '').trim().toLowerCase();
    const p = String(password || '');
    if (!e) throw new Error('Vui lòng nhập tài khoản email.');
    if (/\s/.test(e)) throw new Error('Tài khoản email không được chứa khoảng trắng.');
    if (!/^[a-z0-9._%+-]+@thaco\.com\.vn$/i.test(e)) {
      throw new Error('Tài khoản phải đúng định dạng email đuôi @thaco.com.vn (VD: nguyenvana@thaco.com.vn).');
    }
    if (/\s/.test(p)) throw new Error('Mật khẩu không được chứa khoảng trắng.');
    if (p.length < 8) throw new Error('Mật khẩu phải có ít nhất 8 ký tự và không chứa khoảng trắng.');
    return { email: e, password: p };
  }

  function migrateCompaniesIfNeeded(parsed) {
    const freshCompanies = deepClone(window.MASTER_DATA_V2.companies);
    const hasNorthSouth = Array.isArray(parsed.companies) &&
      parsed.companies.some((c) => c.region === 'PHÍA BẮC') &&
      parsed.companies.some((c) => c.region === 'PHÍA NAM');

    if (!hasNorthSouth) {
      // Preserve custom showrooms if company name matches, and remap existing leads by companyName
      const oldByName = new Map();
      (parsed.companies || []).forEach((c) => oldByName.set(String(c.name || '').trim().toUpperCase(), c));

      const newByName = new Map();
      freshCompanies.forEach((nc) => {
        const key = nc.name.trim().toUpperCase();
        const old = oldByName.get(key);
        if (old && Array.isArray(old.showrooms) && old.showrooms.length > 0) {
          nc.showrooms = old.showrooms;
        }
        newByName.set(key, nc);
      });

      (parsed.leads || []).forEach((l) => {
        const key = String(l.companyName || '').trim().toUpperCase();
        const matched = newByName.get(key);
        if (matched) {
          l.companyId = matched.id;
          l.companyName = matched.name;
        }
      });

      parsed.companies = freshCompanies;
    }

    if (!parsed.targets) parsed.targets = {};
    if (!parsed.annualPlans) parsed.annualPlans = {};
    if (!Array.isArray(parsed.pendingDeletes)) parsed.pendingDeletes = [];
    if (!Array.isArray(parsed.users) || parsed.users.length === 0) {
      parsed.users = [defaultAdminUser()];
    } else if (!parsed.users.some((u) => u.role === 'ADMIN')) {
      parsed.users.unshift(defaultAdminUser());
    } else {
      parsed.users.forEach((u) => {
        if (u.role === 'ADMIN' && u.fullName === 'Quản Trị Chính Tập Đoàn') {
          u.fullName = 'TÀI KHOẢN ADMIN';
        }
      });
    }

    const targetMasterVer = window.MASTER_DATA_V2.meta.masterVersion || 4;
    if (parsed.masterVersion !== targetMasterVer) {
      // Preserve saved sourceSheetUrl per company while refreshing showrooms & DANH MUC
      const oldUrls = new Map();
      (parsed.companies || []).forEach((c) => {
        if (c.sourceSheetUrl) oldUrls.set(c.id, c.sourceSheetUrl);
      });
      freshCompanies.forEach((fc) => {
        if (oldUrls.has(fc.id)) fc.sourceSheetUrl = oldUrls.get(fc.id);
      });
      parsed.companies = freshCompanies;
      parsed.masterData = deepClone(window.MASTER_DATA_V2.masterData);
      if (parsed.config && !parsed.config.masterSheetUrl && window.MASTER_DATA_V2.meta.masterSheetUrl) {
        parsed.config.masterSheetUrl = window.MASTER_DATA_V2.meta.masterSheetUrl;
      }
      parsed.masterVersion = targetMasterVer;
    }

    const fixPriceMillion = (v, isCarPrice) => {
      let n = Number(v) || 0;
      if (!Number.isFinite(n) || n <= 0) return 0;
      if (n >= 1000000) n = n / 1000000;
      else if (n >= 100000) n = n / 1000;
      else if (isCarPrice && n > 0 && n < 20) n = n * 1000;
      return Math.round(n * 10) / 10;
    };

    // Auto-normalize showroom aliases, brand/reportGroup & price scale on all stored leads
    (parsed.leads || []).forEach((l) => {
      let changed = false;
      if (l.showroom) {
        const normSrVal = normalizeShowroomName(l.showroom);
        if (normSrVal !== l.showroom) {
          l.showroom = normSrVal;
          changed = true;
        }
      }
      if (l.sellUsed) {
        if (l.sellUsed.model) {
          const res = resolveBrandAndGroup(parsed.masterData, l.sellUsed.brand, l.sellUsed.model);
          if (l.sellUsed.brand !== res.brand) changed = true;
          l.sellUsed.brand = res.brand;
          l.sellUsed.reportGroup = res.reportGroup;
        }
        ['expectedPrice', 'marketPrice', 'buyPrice'].forEach((pf) => {
          const oldV = Number(l.sellUsed[pf] || 0);
          const newV = fixPriceMillion(oldV, true);
          if (oldV > 0 && newV !== oldV) {
            l.sellUsed[pf] = newV;
            changed = true;
          }
        });
        const oldRf = Number(l.sellUsed.refurbishCost || 0);
        const newRf = fixPriceMillion(oldRf, false);
        if (oldRf > 0 && newRf !== oldRf) {
          l.sellUsed.refurbishCost = newRf;
          changed = true;
        }
      }
      if (l.buyUsed) {
        if (l.buyUsed.model) {
          const res = resolveBrandAndGroup(parsed.masterData, l.buyUsed.brand, l.buyUsed.model);
          if (l.buyUsed.brand !== res.brand) changed = true;
          l.buyUsed.brand = res.brand;
          l.buyUsed.reportGroup = res.reportGroup;
        }
        ['invoicePrice', 'costPrice'].forEach((pf) => {
          const oldV = Number(l.buyUsed[pf] || 0);
          const newV = fixPriceMillion(oldV, true);
          if (oldV > 0 && newV !== oldV) {
            l.buyUsed[pf] = newV;
            changed = true;
          }
        });
      }
      if (changed) {
        l.syncStatus = 'pending';
      }
    });

    // Sửa lỗi dữ liệu cũ bị mất dấu phẩy thập phân khi import trước đây (VD: "618,5" -> 6185, "380,5" -> 3805, "540,5" -> 5405)
    const buyPriceByVin = new Map();
    (parsed.leads || []).forEach((l) => {
      const vin = String(l.sellUsed?.vin || '').trim().toUpperCase();
      const bp = Number(l.sellUsed?.buyPrice || 0);
      if (vin && bp > 0) buyPriceByVin.set(vin, bp);
    });
    (parsed.leads || []).forEach((l) => {
      if (!l.buyUsed) return;
      const ip = Number(l.buyUsed.invoicePrice || 0);
      if (ip < 2000) return;
      const vin = String(l.buyUsed.vin || '').trim().toUpperCase();
      const bp = (vin && buyPriceByVin.get(vin)) || Number(l.buyUsed.costPrice || l.sellUsed?.buyPrice || 0);
      if (bp > 0) {
        const ratio = ip / bp;
        if (ratio >= 7 && ratio <= 14) {
          l.buyUsed.invoicePrice = Math.round((ip / 10) * 10) / 10;
          l.syncStatus = 'pending';
        }
      }
    });

    if (!Array.isArray(parsed.internalInventory) || !parsed.internalInventory.length) {
      parsed.internalInventory = Array.isArray(window.INTERNAL_INVENTORY_SEED) ? deepClone(window.INTERNAL_INVENTORY_SEED) : [];
    }
    if (parsed.config && !parsed.config.internalInventoryUrl) {
      parsed.config.internalInventoryUrl = 'https://docs.google.com/spreadsheets/d/1bw7JmHYj3V5AfygYFKXchlDoo7Ba4RU62drxy4Dl9Yc/';
    }
    return parsed;
  }

  function loadInitialState() {
    let parsed = null;
    try {
      const saved = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(STORAGE_META_KEY);
      if (saved) {
        const obj = JSON.parse(saved);
        if (obj && obj.version === 2 && Array.isArray(obj.companies)) {
          if (!Array.isArray(obj.leads)) obj.leads = [];
          parsed = obj;
        }
      }
    } catch (err) {
      console.warn('localStorage parse warning:', err);
    }

    if (parsed) {
      return migrateCompaniesIfNeeded(parsed);
    }

    const base = deepClone(window.MASTER_DATA_V2);
    return {
      version: 2,
      config: {
        masterSheetUrl: base.meta.masterSheetUrl || '',
        masterAppsScriptUrl: base.meta.masterAppsScriptUrl || '',
        internalInventoryUrl: 'https://docs.google.com/spreadsheets/d/1bw7JmHYj3V5AfygYFKXchlDoo7Ba4RU62drxy4Dl9Yc/',
        apiSecretKey: '',
        autoPushOnSave: true
      },
      companies: base.companies,
      masterData: base.masterData,
      targets: {}, // key: `${year}-${month}:${scopeKey}`
      annualPlans: {}, // key: `${year}:${scopeKey}` -> { buy: [12], sell: [12] }
      showroomPlans: {}, // key: `${year}:${companyId}:${showroom}:${brand}:${model}` -> { buy: [12], sell: [12] }
      internalInventory: Array.isArray(window.INTERNAL_INVENTORY_SEED) ? deepClone(window.INTERNAL_INVENTORY_SEED) : [],
      users: [defaultAdminUser()],
      leads: [],
      pendingDeletes: [],
      syncLogs: [],
      auditLogs: []
    };
  }

  let state = loadInitialState();
  if (!Array.isArray(state.auditLogs)) state.auditLogs = [];
  if (state.config && state.config.apiSecretKey === undefined) state.config.apiSecretKey = '';
  const listeners = new Set();
  let idbHydrated = false;
  let userMutatedBeforeHydrate = false;

  function recordAudit(action, detail, actorEmail) {
    if (!Array.isArray(state.auditLogs)) state.auditLogs = [];
    state.auditLogs.unshift({
      id: 'AUD-' + String(Date.now()).slice(-6) + Math.floor(Math.random() * 90 + 10),
      time: new Date().toISOString(),
      action,
      actor: actorEmail || 'system',
      detail: String(detail || '')
    });
    if (state.auditLogs.length > 200) state.auditLogs.length = 200;
  }

  function persistLocalMeta(curState) {
    try {
      const metaOnly = { ...curState, leads: [] };
      localStorage.setItem(STORAGE_META_KEY, JSON.stringify(metaOnly));
    } catch (err) {
      console.warn('Meta persist warning:', err);
    }
    try {
      const fullStr = JSON.stringify(curState);
      if (fullStr.length < 4000000) {
        localStorage.setItem(STORAGE_KEY, fullStr);
      } else {
        // Vượt ngưỡng 4MB của localStorage -> xóa bản cũ để tránh lưu nửa vời, dữ liệu đầy đủ đã nằm an toàn trong IndexedDB
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      try { localStorage.removeItem(STORAGE_KEY); } catch {}
    }
  }

  // Tự động mã hóa toàn bộ mật khẩu dạng văn bản thuần (plaintext) sang PBKDF2-SHA256 (không làm mất tài khoản hiện có)
  async function migratePlaintextPasswords() {
    let migratedAny = false;
    for (const u of (state.users || [])) {
      if (typeof u.password === 'string' && u.password.length > 0 && !u.passwordHash) {
        const res = await hashPasswordPBKDF2(u.password);
        u.passwordHash = res.hash;
        u.passwordSalt = res.salt;
        u.hashAlgo = res.algo;
        delete u.password;
        migratedAny = true;
      } else if (u.passwordHash && u.password !== undefined) {
        delete u.password;
        migratedAny = true;
      }
    }
    if (migratedAny) {
      recordAudit('SECURITY_UPGRADE', 'Tự động mã hóa mật khẩu tài khoản sang PBKDF2-SHA256 (100.000 vòng lặp)', 'system');
      saveStateInternal(false);
    }
  }

  async function hydrateFromIndexedDB() {
    const idbState = await idbGetState();
    if (!userMutatedBeforeHydrate && idbState && idbState.version === 2 && Array.isArray(idbState.companies)) {
      const idbSavedAt = Number(idbState._savedAt || 0);
      const localSavedAt = Number(state._savedAt || 0);
      const idbLeads = Array.isArray(idbState.leads) ? idbState.leads : [];
      const localLeads = Array.isArray(state.leads) ? state.leads : [];

      if (localSavedAt > idbSavedAt) {
        // localStorage meta mới hơn (VD vừa đổi mật khẩu / tạo user / lưu cấu hình) -> giữ nguyên users/config/plans mới, chỉ nạp leads từ IndexedDB
        if (idbLeads.length > localLeads.length) {
          state.leads = idbLeads;
          state = migrateCompaniesIfNeeded(state);
        }
        await idbSaveState(state);
      } else if (idbLeads.length > localLeads.length || idbSavedAt >= localSavedAt) {
        state = migrateCompaniesIfNeeded(idbState);
      }
      if (!Array.isArray(state.auditLogs)) state.auditLogs = [];
      if (state.config && state.config.apiSecretKey === undefined) state.config.apiSecretKey = '';
    } else if (!idbState && (state.leads.length > 0 || Object.keys(state.annualPlans || {}).length > 0)) {
      state._savedAt = Date.now();
      await idbSaveState(state);
    }
    idbHydrated = true;
    await migratePlaintextPasswords();
    if (!IS_CLOUD_MODE && ['localhost', '127.0.0.1'].includes(window.location.hostname)) {
      const qs = new URLSearchParams(window.location.search);
      if (qs.get('reset_admin') === '1') {
        const adm = (state.users || []).find((u) => u.id === 'USR-ADMIN' || String(u.email || '').toLowerCase() === 'admin@thaco.com.vn');
        if (adm) {
          const derived = await hashPasswordPBKDF2('Thaco@26');
          adm.passwordHash = derived.hash;
          adm.passwordSalt = derived.salt;
          adm.hashAlgo = derived.algo;
          adm.status = 'approved';
          delete adm.password;
          clearLoginFailure('admin@thaco.com.vn');
          recordAudit('ADMIN_PASSWORD_RESET', 'Đặt lại mật khẩu Admin (local) về mặc định', adm.email);
          await saveStateInternal(true);
        }
        try { window.history.replaceState({}, '', window.location.pathname); } catch {}
      }
    }
    listeners.forEach((fn) => fn(state));
  }
  async function fetchAllCloudLeadsPaginated(totalLeads) {
    const total = Number(totalLeads || 0);
    if (total <= 0) return [];
    const PAGE_SIZE = 1500;
    const reqs = [];
    for (let offset = 0; offset < total; offset += PAGE_SIZE) {
      reqs.push(cloudApi(`/api/db-sync?mode=leads&offset=${offset}&limit=${PAGE_SIZE}`));
    }
    const pages = await Promise.all(reqs);
    const out = [];
    pages.forEach((p) => {
      if (Array.isArray(p.leads)) out.push(...p.leads);
    });
    return out;
  }

  async function hydrateFromCloud(opts) {
    if (!IS_CLOUD_MODE) return;
    const backgroundLeads = Boolean(opts && opts.backgroundLeads);
    try {
      const res = await cloudApi('/api/db-sync?mode=meta');
      if (!res.authenticated || !res.user) {
        setCloudUser(null);
        listeners.forEach((fn) => fn(state));
        return;
      }
      setCloudUser(res.user);
      const totalLeads = Number(res.totalLeads || 0);
      const cloudPlans = res.annualPlans && typeof res.annualPlans === 'object' ? res.annualPlans : {};
      const cloudHasData = totalLeads > 0 || Object.keys(cloudPlans).length > 0;

      // Nếu Cloud DB vừa mới khởi tạo (0 hồ sơ) nhưng trình duyệt của Admin đã có sẵn dữ liệu trong IndexedDB -> tự động đẩy lên Cloud DB 1 lần!
      if (res.user.role === 'ADMIN' && !cloudHasData) {
        const localIdb = await idbGetState();
        const seedSource = (localIdb && (localIdb.leads || []).length > 0) ? localIdb : state;
        if ((seedSource.leads || []).length > 0 || Object.keys(seedSource.annualPlans || {}).length > 0) {
          state = migrateCompaniesIfNeeded(seedSource);
          state.users = Array.isArray(res.users) && res.users.length ? res.users : state.users;
          listeners.forEach((fn) => fn(state));
          syncCloudMeta(['config', 'companies', 'targets', 'annualPlans', 'showroomPlans', 'syncLogs']);
          syncCloudLeadsUpsert(state.leads);
          saveStateInternal(false);
          return;
        }
      }

      if (res.config) state.config = { ...state.config, ...res.config };
      if (Array.isArray(res.companies) && res.companies.length) state.companies = res.companies;
      state.targets = res.targets || {};
      state.annualPlans = cloudPlans;
      state.showroomPlans = res.showroomPlans || {};
      state.syncLogs = Array.isArray(res.syncLogs) ? res.syncLogs : [];
      state.auditLogs = Array.isArray(res.auditLogs) ? res.auditLogs : [];
      if (Array.isArray(res.users) && res.users.length) state.users = res.users;

      // Nạp sẵn cache IndexedDB tức thì để mở giao diện ngay không phải chờ tải toàn bộ leads
      const localIdb = await idbGetState();
      if (localIdb && Array.isArray(localIdb.leads) && localIdb.leads.length > 0 && state.leads.length === 0) {
        state.leads = res.user.role === 'ADMIN'
          ? localIdb.leads
          : localIdb.leads.filter((l) => l.companyId === res.user.companyId);
      }
      listeners.forEach((fn) => fn(state));

      const syncLeadsPromise = fetchAllCloudLeadsPaginated(totalLeads).then(async (cloudLeads) => {
        state.leads = cloudLeads;
        state = migrateCompaniesIfNeeded(state);
        idbHydrated = true;
        await idbSaveState(state);
        listeners.forEach((fn) => fn(state));
      });

      if (backgroundLeads) {
        syncLeadsPromise.catch((err) => console.warn('Background cloud leads sync note:', err.message));
        return;
      }
      await syncLeadsPromise;
    } catch (err) {
      console.warn('Cloud hydrate warning:', err.message);
    }
  }

  const passwordMigrationPromise = IS_CLOUD_MODE
    ? hydrateFromCloud().catch((err) => { idbHydrated = true; console.warn('Cloud init note:', err); })
    : hydrateFromIndexedDB().catch((err) => { idbHydrated = true; console.warn('IndexedDB hydrate note:', err); });

  function saveStateInternal(isUserAction) {
    if (isUserAction && !idbHydrated) userMutatedBeforeHydrate = true;
    state._savedAt = Date.now();
    persistLocalMeta(state);
    const idbPromise = (idbHydrated || isUserAction) ? idbSaveState(state) : Promise.resolve();
    listeners.forEach((fn) => fn(state));
    return idbPromise;
  }

  function saveState() {
    return saveStateInternal(true);
  }

  function resolveReportGroup(modelName) {
    if (!modelName) return '';
    const key = modelName.trim().toUpperCase();
    const found = state.masterData.models.find((m) => m.model.toUpperCase() === key);
    return found ? found.reportGroup : modelName.trim();
  }

  function todayLocalIso() {
    const d = new Date();
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }

  function nextLeadId(companyId) {
    const code = String(companyId || 'CO-00').replace('CO-', '');
    const ts = String(Date.now()).slice(-5);
    const seq = String(state.leads.length + 1).padStart(3, '0');
    return `C${code}-${seq}${ts}`;
  }

  window.AppStore = {
    getState() {
      return state;
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    resolveReportGroup,
    isLeadOwnedByUser,
    REGION_META,
    getRegionCompaniesForUser(user) {
      return getRegionCompanies(state.companies, user);
    },

    updateMasterConfig(patch) {
      state.config = { ...state.config, ...patch };
      saveState();
      syncCloudMeta(['config']);
    },

    updateCompanyShowrooms(companyId, showroomsList) {
      const idx = state.companies.findIndex((c) => c.id === companyId);
      if (idx === -1) return;
      state.companies[idx].showrooms = showroomsList.filter(Boolean);
      saveState();
      syncCloudMeta(['companies']);
    },

    updateCompanySourceUrl(companyId, sourceSheetUrl) {
      const idx = state.companies.findIndex((c) => c.id === companyId);
      if (idx === -1) return;
      state.companies[idx].sourceSheetUrl = String(sourceSheetUrl || '').trim();
      saveState();
      syncCloudMeta(['companies']);
    },

    mergeImportedCompanyLeads(companyId, incomingLeads, yearScope = 'ALL') {
      const company = state.companies.find((c) => c.id === companyId);
      if (!company) return { added: 0, updated: 0, removed: 0 };

      const isImportedLead = (l) => l && (l.importSource === 'GSHEET_IMPORT' || /^C\d+-[0-9A-Z]+-[0-9A-Z]+$/.test(String(l.id || '')));
      const getLeadYear = (l) => {
        if (l.importYear) return String(l.importYear);
        const d = l.firstContactDate || l.sellUsed?.buyDate || l.buyUsed?.contractDate || l.buyUsed?.invoiceDate || '';
        const m = String(d).match(/^(\d{4})/);
        return m ? m[1] : '2026';
      };
      const matchesYearScope = (l) => {
        if (!yearScope || yearScope === 'ALL') return true;
        const y = getLeadYear(l);
        if (yearScope === '2025') return y === '2025';
        if (yearScope === '2026') return y === '2026';
        if (yearScope === '2027') return y === '2027';
        if (yearScope === '2025_2026') return y === '2025' || y === '2026';
        if (yearScope === '2026_2027') return y === '2026' || y === '2027';
        return true;
      };

      const existingByKey = new Map();
      state.leads.forEach((l, idx) => {
        if (l.companyId === companyId) {
          existingByKey.set(buildLeadDedupKey({ ...l, companyId }), idx);
        }
      });

      let added = 0;
      let updated = 0;
      const matchedIds = new Set();

      incomingLeads.forEach((item) => {
        const sellNorm = resolveBrandAndGroup(state.masterData, item.sellUsed?.brand, item.sellUsed?.model);
        const buyNorm = resolveBrandAndGroup(state.masterData, item.buyUsed?.brand, item.buyUsed?.model);
        const normalized = {
          ...item,
          showroom: normalizeShowroomName(item.showroom),
          companyId: company.id,
          companyName: company.name,
          importSource: 'GSHEET_IMPORT',
          sellUsed: {
            ...(item.sellUsed || {}),
            brand: sellNorm.brand,
            reportGroup: sellNorm.reportGroup
          },
          buyUsed: {
            ...(item.buyUsed || {}),
            brand: buyNorm.brand,
            reportGroup: buyNorm.reportGroup
          },
          updatedAt: new Date().toISOString(),
          syncStatus: 'pending'
        };
        const key = buildLeadDedupKey(normalized);
        if (existingByKey.has(key)) {
          const idx = existingByKey.get(key);
          const keepId = state.leads[idx].id;
          state.leads[idx] = { ...state.leads[idx], ...normalized, id: keepId };
          matchedIds.add(keepId);
          updated++;
        } else {
          normalized.id = deterministicImportId(company.id, key);
          const newIdx = state.leads.length;
          state.leads.push(normalized);
          existingByKey.set(key, newIdx);
          matchedIds.add(normalized.id);
          added++;
        }
      });

      // Hướng 2: Xóa sạch các hồ sơ import cũ của công ty (trong phạm vi năm đang import) không còn khớp trong file mới; giữ nguyên hồ sơ nhập tay
      const removedIds = [];
      state.leads = state.leads.filter((l) => {
        if (l.companyId !== companyId) return true;
        if (!isImportedLead(l)) return true; // Giữ nguyên hồ sơ nhập tay trên app
        if (!matchesYearScope(l)) return true; // Giữ nguyên các năm khác ngoài phạm vi import
        if (matchedIds.has(l.id)) return true;
        removedIds.push(l.id);
        return false;
      });

      saveState();
      if (IS_CLOUD_MODE && cloudCurrentUser && removedIds.length) {
        cloudApi('/api/db-sync', { action: 'delete_leads', ids: removedIds }).catch((err) => {
          console.warn('Cloud delete stale imported leads warning:', err.message);
        });
      }
      syncCloudLeadsUpsert(state.leads.filter((l) => l.companyId === companyId));
      return { added, updated, removed: removedIds.length };
    },

    setTargetOrForecast(year, month, scopeKey, patch) {
      if (!state.targets) state.targets = {};
      const key = `${year}-${month}:${scopeKey}`;
      state.targets[key] = { ...(state.targets[key] || {}), ...patch };
      saveState();
      syncCloudMeta(['targets']);
    },

    getTargetOrForecast(year, month, scopeKey) {
      const key = `${year}-${month}:${scopeKey}`;
      return (state.targets && state.targets[key]) || {};
    },

    setModelShowroomForecast(year, month, companyId, showroom, brand, model, forecastBuy, forecastSell) {
      if (!state.targets) state.targets = {};
      const key = `${year}-${month}:${companyId}:SR:${showroom}:${brand}:${model}`;
      state.targets[key] = {
        ...(state.targets[key] || {}),
        forecastBuy: Math.max(0, Number(forecastBuy) || 0),
        forecastSell: Math.max(0, Number(forecastSell) || 0)
      };
      saveState();
      syncCloudMeta(['targets']);
    },

    getModelShowroomForecast(year, month, companyId, showroom, brand, model) {
      const key = `${year}-${month}:${companyId}:SR:${showroom}:${brand}:${model}`;
      return (state.targets && state.targets[key]) || { forecastBuy: 0, forecastSell: 0 };
    },

    setAnnualPlanCell(year, scopeKey, kind, monthIdx, value) {
      if (!state.annualPlans) state.annualPlans = {};
      const key = `${year}:${scopeKey}`;
      if (!state.annualPlans[key]) {
        state.annualPlans[key] = { buy: Array(12).fill(0), sell: Array(12).fill(0) };
      }
      state.annualPlans[key][kind][monthIdx] = Number(value) || 0;
      saveState();
      syncCloudMeta(['annualPlans']);
    },

    setAnnualPlanBatch(year, planMap, replaceCompanyId = null) {
      if (!state.annualPlans) state.annualPlans = {};
      if (replaceCompanyId) {
        const prefix = `${year}:${replaceCompanyId}:`;
        Object.keys(state.annualPlans).forEach((k) => {
          if (k.startsWith(prefix)) delete state.annualPlans[k];
        });
      }
      Object.entries(planMap || {}).forEach(([scopeKey, val]) => {
        const key = `${year}:${scopeKey}`;
        state.annualPlans[key] = {
          buy: Array.from({ length: 12 }, (_, i) => Number(val.buy?.[i]) || 0),
          sell: Array.from({ length: 12 }, (_, i) => Number(val.sell?.[i]) || 0)
        };
      });
      saveState();
      syncCloudMeta(['annualPlans']);
    },

    setShowroomPlanBatch(year, srPlanMap, replaceCompanyId = null) {
      if (!state.showroomPlans) state.showroomPlans = {};
      if (replaceCompanyId) {
        const prefix = `${year}:${replaceCompanyId}:`;
        Object.keys(state.showroomPlans).forEach((k) => {
          if (k.startsWith(prefix)) delete state.showroomPlans[k];
        });
      }
      Object.entries(srPlanMap || {}).forEach(([srModelKey, val]) => {
        const key = `${year}:${srModelKey}`;
        state.showroomPlans[key] = {
          buy: Array.from({ length: 12 }, (_, i) => Number(val.buy?.[i]) || 0),
          sell: Array.from({ length: 12 }, (_, i) => Number(val.sell?.[i]) || 0)
        };
      });
      saveState();
      syncCloudMeta(['showroomPlans']);
    },

    getAnnualPlan(year, scopeKey) {
      const key = `${year}:${scopeKey}`;
      return (state.annualPlans && state.annualPlans[key]) || { buy: Array(12).fill(0), sell: Array(12).fill(0) };
    },

    getShowroomPlan(year, companyId, showroom, brand, model) {
      const key = `${year}:${companyId}:${showroom}:${brand}:${model}`;
      return (state.showroomPlans && state.showroomPlans[key]) || { buy: Array(12).fill(0), sell: Array(12).fill(0) };
    },

    // Save monthly Buy/Sell targets for a single Showroom & automatically roll up to Company annualPlans (Kế hoạch <year>)
    saveShowroomMonthTargets(year, companyId, showroom, monthIdx, items) {
      if (!state.showroomPlans) state.showroomPlans = {};
      if (!state.annualPlans) state.annualPlans = {};
      const co = state.companies.find((c) => c.id === companyId);
      if (!co) throw new Error('Công ty không hợp lệ.');

      // 1. Update showroomPlans for the edited (showroom, monthIdx)
      (items || []).forEach(({ brand, model, buy, sell }) => {
        const srKey = `${year}:${companyId}:${showroom}:${brand}:${model}`;
        if (!state.showroomPlans[srKey]) {
          state.showroomPlans[srKey] = { buy: Array(12).fill(0), sell: Array(12).fill(0) };
        }
        state.showroomPlans[srKey].buy[monthIdx] = Math.max(0, Number(buy) || 0);
        state.showroomPlans[srKey].sell[monthIdx] = Math.max(0, Number(sell) || 0);
      });

      // 2. Roll up ALL showrooms of this company for (year, monthIdx) into state.annualPlans
      const brandModels = {
        KIA: ['Morning', 'Soluto', 'K3/Cerato', 'K5/Optima', 'Sonet', 'Seltos', 'CARENS', 'SPORTAGE', 'Sorento', 'Carnival', 'SEDONA', 'Xe Kia Khác'],
        MAZDA: ['Mazda 2', 'Mazda 3', 'Mazda 6', 'CX-3', 'CX-30', 'CX-5', 'CX-8', 'Xe Mazda Khác'],
        PEUGEOT: ['Peugeot 2008', 'Peugeot 3008', 'Peugeot 5008', 'Peugeot 408', 'TRAVELLER', 'Xe Peugeot khác'],
        BMW: ['3 Series', '4 Series', '5 SERIES', '7 SERIES', 'X3', 'X4', 'X5', 'X6', 'X7', 'Xe khác'],
        MINI: ['MINI']
      };
      const showrooms = Array.isArray(co.showrooms) && co.showrooms.length ? co.showrooms : [showroom];
      const ensurePlan = (scopeKey) => {
        const k = `${year}:${scopeKey}`;
        if (!state.annualPlans[k]) state.annualPlans[k] = { buy: Array(12).fill(0), sell: Array(12).fill(0) };
        return state.annualPlans[k];
      };

      let coTotalBuy = 0;
      let coTotalSell = 0;
      Object.entries(brandModels).forEach(([brand, models]) => {
        let brandBuy = 0;
        let brandSell = 0;
        models.forEach((model) => {
          let mBuy = 0;
          let mSell = 0;
          showrooms.forEach((sr) => {
            const sp = state.showroomPlans[`${year}:${companyId}:${sr}:${brand}:${model}`];
            if (sp) {
              mBuy += Number(sp.buy?.[monthIdx] || 0);
              mSell += Number(sp.sell?.[monthIdx] || 0);
            }
          });
          const mp = ensurePlan(`${companyId}:${brand}:${model}`);
          mp.buy[monthIdx] = mBuy;
          mp.sell[monthIdx] = mSell;
          brandBuy += mBuy;
          brandSell += mSell;
        });
        const bp = ensurePlan(`${companyId}:${brand}`);
        bp.buy[monthIdx] = brandBuy;
        bp.sell[monthIdx] = brandSell;
        coTotalBuy += brandBuy;
        coTotalSell += brandSell;
      });

      const cp = ensurePlan(`${companyId}:ALL`);
      cp.buy[monthIdx] = coTotalBuy;
      cp.sell[monthIdx] = coTotalSell;

      saveState();
      syncCloudMeta(['showroomPlans', 'annualPlans']);
      return { coTotalBuy, coTotalSell };
    },

    getCompanyShowroomsTargetSummary(year, companyId, monthIdx) {
      const co = state.companies.find((c) => c.id === companyId);
      if (!co) return { rows: [], total: { monthBuy: 0, monthSell: 0, yearBuy: 0, yearSell: 0 } };
      const prefix = `${year}:${companyId}:`;
      const srMap = new Map();
      (co.showrooms || []).forEach((sr) => {
        srMap.set(sr, { showroom: sr, monthBuy: 0, monthSell: 0, yearBuy: 0, yearSell: 0 });
      });

      Object.entries(state.showroomPlans || {}).forEach(([k, val]) => {
        if (!k.startsWith(prefix)) return;
        const rest = k.slice(prefix.length);
        const parts = rest.split(':');
        const sr = parts[0];
        if (!srMap.has(sr)) srMap.set(sr, { showroom: sr, monthBuy: 0, monthSell: 0, yearBuy: 0, yearSell: 0 });
        const item = srMap.get(sr);
        item.monthBuy += Number(val.buy?.[monthIdx] || 0);
        item.monthSell += Number(val.sell?.[monthIdx] || 0);
        for (let m = 0; m < 12; m++) {
          item.yearBuy += Number(val.buy?.[m] || 0);
          item.yearSell += Number(val.sell?.[m] || 0);
        }
      });

      const rows = Array.from(srMap.values());
      const total = rows.reduce((acc, r) => ({
        monthBuy: acc.monthBuy + r.monthBuy,
        monthSell: acc.monthSell + r.monthSell,
        yearBuy: acc.yearBuy + r.yearBuy,
        yearSell: acc.yearSell + r.yearSell
      }), { monthBuy: 0, monthSell: 0, yearBuy: 0, yearSell: 0 });
      return { rows, total };
    },

    addLead(payload) {
      const actor = this.getCurrentUser();
      const company = state.companies.find((c) => c.id === payload.companyId);
      if (!company) throw new Error('Công ty không hợp lệ.');

      // Enforce showroom ownership
      if (company.showrooms.length > 0 && payload.showroom && !company.showrooms.includes(payload.showroom)) {
        throw new Error(`Showroom "${payload.showroom}" không thuộc quyền quản lý của ${company.name}.`);
      }

      const lead = {
        ...payload,
        id: nextLeadId(company.id),
        companyId: company.id,
        companyName: company.name,
        lastContactDate: payload.lastContactDate || payload.firstContactDate || todayLocalIso(),
        createdByUserId: actor?.id || '',
        createdByEmail: actor?.email || '',
        sellUsed: {
          ...(payload.sellUsed || {}),
          reportGroup: resolveReportGroup(payload.sellUsed?.model)
        },
        buyUsed: {
          ...(payload.buyUsed || {}),
          reportGroup: resolveReportGroup(payload.buyUsed?.model)
        },
        buyNew: {
          ...(payload.buyNew || {})
        },
        updatedAt: new Date().toISOString(),
        syncStatus: 'pending'
      };
      state.leads.unshift(lead);
      saveState();
      syncCloudLeadsUpsert([lead]);
      return lead;
    },

    updateLead(id, patch) {
      const actor = this.getCurrentUser();
      const idx = state.leads.findIndex((l) => l.id === id);
      if (idx === -1) return null;
      const current = state.leads[idx];
      if (actor) {
        if (actor.role === 'COMPANY_SUB' && !isLeadOwnedByUser(current, actor)) {
          throw new Error('Tài khoản TVBH chỉ được quyền chỉnh sửa khách hàng do chính mình nhập.');
        }
        if ((actor.role === 'COMPANY_MAIN' || actor.role === 'COMPANY_ADMIN' || actor.role === 'COMPANY_SUB') && current.companyId !== actor.companyId) {
          throw new Error('Không được phép chỉnh sửa khách hàng thuộc Công ty khác.');
        }
        if (actor.role === 'REGION_ADMIN') {
          const allowedIds = new Set(getRegionCompanies(state.companies, actor).map((c) => c.id));
          if (!allowedIds.has(current.companyId)) {
            throw new Error('Không được phép chỉnh sửa khách hàng ngoài Miền quản lý.');
          }
        }
      }
      const updated = {
        ...current,
        ...patch,
        lastContactDate: todayLocalIso(),
        createdByUserId: current.createdByUserId || actor?.id || '',
        createdByEmail: current.createdByEmail || actor?.email || '',
        sellUsed: {
          ...current.sellUsed,
          ...(patch.sellUsed || {}),
          reportGroup: resolveReportGroup((patch.sellUsed && patch.sellUsed.model !== undefined) ? patch.sellUsed.model : current.sellUsed.model)
        },
        buyUsed: {
          ...current.buyUsed,
          ...(patch.buyUsed || {}),
          reportGroup: resolveReportGroup((patch.buyUsed && patch.buyUsed.model !== undefined) ? patch.buyUsed.model : current.buyUsed.model)
        },
        buyNew: {
          ...current.buyNew,
          ...(patch.buyNew || {})
        },
        updatedAt: new Date().toISOString(),
        syncStatus: 'pending'
      };
      state.leads[idx] = updated;
      saveState();
      syncCloudLeadsUpsert([updated]);
      return updated;
    },

    deleteLead(id) {
      const actor = this.getCurrentUser();
      if (actor && actor.role === 'COMPANY_SUB') {
        throw new Error('Tài khoản phụ (TVBH) không có quyền xóa hồ sơ khách hàng.');
      }
      const target = state.leads.find((l) => l.id === id);
      if (actor && actor.role === 'REGION_ADMIN' && target) {
        const allowedIds = new Set(getRegionCompanies(state.companies, actor).map((c) => c.id));
        if (!allowedIds.has(target.companyId)) {
          throw new Error('Không được phép xóa hồ sơ ngoài Miền quản lý.');
        }
      } else if (actor && actor.role !== 'ADMIN' && actor.role !== 'REGION_ADMIN' && target && target.companyId !== actor.companyId) {
        throw new Error('Không được phép xóa hồ sơ thuộc Công ty khác.');
      }
      state.leads = state.leads.filter((l) => l.id !== id);
      if (!Array.isArray(state.pendingDeletes)) state.pendingDeletes = [];
      if (id && !state.pendingDeletes.includes(id)) {
        state.pendingDeletes.push(id);
      }
      recordAudit('LEAD_DELETED', `Xóa hồ sơ ${id}${target ? ` (${target.companyName})` : ''}`, actor?.email);
      saveState();
      if (IS_CLOUD_MODE && cloudCurrentUser) {
        cloudApi('/api/db-sync', { action: 'delete_leads', ids: [id] }).catch((err) => console.warn('Cloud delete warning:', err.message));
      }
    },

    clearPendingDeletes(ids) {
      const set = new Set(ids);
      state.pendingDeletes = (state.pendingDeletes || []).filter((x) => !set.has(x));
      saveState();
    },

    markLeadsSynced(ids) {
      const set = new Set(ids);
      state.leads.forEach((l) => {
        if (set.has(l.id)) l.syncStatus = 'synced';
      });
      saveState();
    },

    mergePulledLeads(incomingLeads) {
      const deletedSet = new Set(state.pendingDeletes || []);
      const byId = new Map();
      const byKey = new Map();
      // Deduplicate existing local leads first if any duplicates exist
      const cleanLocal = [];
      state.leads.forEach((l) => {
        if (!l.id || deletedSet.has(l.id)) return;
        const k = buildLeadDedupKey(l);
        if (byId.has(l.id) || byKey.has(k)) return;
        const idx = cleanLocal.length;
        cleanLocal.push(l);
        byId.set(l.id, idx);
        byKey.set(k, idx);
      });
      state.leads = cleanLocal;

      let added = 0;
      let updated = 0;

      incomingLeads.forEach((item) => {
        if (!item.id || deletedSet.has(item.id)) return;
        const sellNorm = resolveBrandAndGroup(state.masterData, item.sellUsed?.brand, item.sellUsed?.model);
        const buyNorm = resolveBrandAndGroup(state.masterData, item.buyUsed?.brand, item.buyUsed?.model);
        const normalized = {
          ...item,
          showroom: normalizeShowroomName(item.showroom),
          sellUsed: {
            ...(item.sellUsed || {}),
            brand: sellNorm.brand,
            reportGroup: sellNorm.reportGroup
          },
          buyUsed: {
            ...(item.buyUsed || {}),
            brand: buyNorm.brand,
            reportGroup: buyNorm.reportGroup
          },
          syncStatus: 'synced'
        };
        const dKey = buildLeadDedupKey(normalized);
        if (byId.has(item.id)) {
          state.leads[byId.get(item.id)] = normalized;
          updated++;
        } else if (byKey.has(dKey)) {
          const idx = byKey.get(dKey);
          const existing = state.leads[idx];
          if ((normalized.updatedAt || '') >= (existing.updatedAt || '')) {
            state.leads[idx] = normalized;
            byId.set(normalized.id, idx);
            updated++;
          }
        } else {
          const newIdx = state.leads.length;
          state.leads.push(normalized);
          byId.set(item.id, newIdx);
          byKey.set(dKey, newIdx);
          added++;
        }
      });
      saveState();
      syncCloudLeadsUpsert(state.leads);
      return { added, updated };
    },

    addSyncLog(entry) {
      state.syncLogs.unshift({
        id: 'LOG-' + String(Date.now()).slice(-6),
        time: new Date().toISOString(),
        ...entry
      });
      if (state.syncLogs.length > 50) state.syncLogs.length = 50;
      saveState();
      syncCloudMeta(['syncLogs']);
    },

    clearAllData() {
      const actor = this.getCurrentUser();
      if (!actor || actor.role !== 'ADMIN') {
        throw new Error('Chỉ Tài khoản Admin mới có quyền xóa toàn bộ dữ liệu.');
      }
      state.leads = [];
      state.syncLogs = [];
      recordAudit('DATA_CLEARED', 'Xóa toàn bộ dữ liệu cục bộ', actor.email);
      saveState();
      if (IS_CLOUD_MODE && cloudCurrentUser) {
        cloudApi('/api/db-sync', { action: 'clear_all_leads' }).catch((err) => console.warn('Cloud clear warning:', err.message));
      }
    },

    importInternalInventory(items, sheetUrl) {
      if (!Array.isArray(state.internalInventory)) state.internalInventory = [];
      if (sheetUrl && state.config) state.config.internalInventoryUrl = String(sheetUrl).trim();
      const byVin = new Map();
      const byFallback = new Map();
      state.internalInventory.forEach((c, idx) => {
        const v = String(c.vinOrPlate || '').trim().toUpperCase();
        if (v) byVin.set(`${c.companyId}|${v}`, idx);
        const fk = `${c.companyId}|${c.brand}|${c.model}|${c.version}|${c.year}|${c.color}|${c.odo}`.toUpperCase();
        byFallback.set(fk, idx);
      });

      let added = 0, updated = 0;
      (items || []).forEach((it) => {
        const v = String(it.vinOrPlate || '').trim().toUpperCase();
        const fk = `${it.companyId}|${it.brand}|${it.model}|${it.version}|${it.year}|${it.color}|${it.odo}`.toUpperCase();
        const matchIdx = (v && byVin.has(`${it.companyId}|${v}`))
          ? byVin.get(`${it.companyId}|${v}`)
          : (byFallback.has(fk) ? byFallback.get(fk) : -1);
        if (matchIdx !== -1) {
          const cur = state.internalInventory[matchIdx];
          state.internalInventory[matchIdx] = {
            ...cur,
            ...it,
            id: cur.id,
            updatedAt: new Date().toISOString()
          };
          updated++;
        } else {
          const newId = it.id || `INT-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
          const rec = { ...it, id: newId, updatedAt: new Date().toISOString() };
          const idx = state.internalInventory.length;
          state.internalInventory.push(rec);
          if (v) byVin.set(`${rec.companyId}|${v}`, idx);
          byFallback.set(fk, idx);
          added++;
        }
      });
      saveState();
      syncCloudMeta(['internalInventory', 'config']);
      return { added, updated, total: state.internalInventory.length };
    },

    addInternalCar(payload) {
      if (!Array.isArray(state.internalInventory)) state.internalInventory = [];
      const co = state.companies.find((c) => c.id === payload.companyId);
      const rec = {
        ...payload,
        id: `INT-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
        companyName: co ? co.name : (payload.companyName || ''),
        sourceType: 'XE QSD NỘI BỘ',
        customerStatus: 'Chưa có khách',
        updatedAt: new Date().toISOString()
      };
      state.internalInventory.unshift(rec);
      saveState();
      syncCloudMeta(['internalInventory']);
      return rec;
    },

    updateInternalCar(id, patch) {
      if (!Array.isArray(state.internalInventory)) return null;
      const idx = state.internalInventory.findIndex((c) => c.id === id);
      if (idx === -1) return null;
      const co = patch.companyId ? state.companies.find((c) => c.id === patch.companyId) : null;
      state.internalInventory[idx] = {
        ...state.internalInventory[idx],
        ...patch,
        ...(co ? { companyName: co.name } : {}),
        updatedAt: new Date().toISOString()
      };
      saveState();
      syncCloudMeta(['internalInventory']);
      return state.internalInventory[idx];
    },

    deleteInternalCar(id) {
      if (!Array.isArray(state.internalInventory)) return;
      state.internalInventory = state.internalInventory.filter((c) => c.id !== id);
      saveState();
      syncCloudMeta(['internalInventory']);
    },

    // ---------- AUTHENTICATION & USER APPROVAL MANAGEMENT ----------
    validateCredentials,
    validateStrongPassword,

    getCurrentUser() {
      if (IS_CLOUD_MODE) {
        return cloudCurrentUser;
      }
      try {
        const raw = localStorage.getItem(SESSION_KEY);
        if (!raw) return null;
        const sess = JSON.parse(raw);
        if (!sess || !sess.userId) return null;
        const nowMs = Date.now();
        // Tự động nâng cấp phiên cũ chưa có timestamp để không đá văng người đang đăng nhập
        if (!sess.issuedAt || !sess.lastActivityAt) {
          sess.issuedAt = nowMs;
          sess.lastActivityAt = nowMs;
          localStorage.setItem(SESSION_KEY, JSON.stringify(sess));
        } else if ((nowMs - sess.lastActivityAt > IDLE_TIMEOUT_MS) || (nowMs - sess.issuedAt > MAX_SESSION_MS)) {
          const expiredUser = (state.users || []).find((u) => u.id === sess.userId);
          localStorage.removeItem(SESSION_KEY);
          recordAudit('SESSION_EXPIRED', 'Phiên đăng nhập tự động hết hạn để bảo vệ an toàn dữ liệu', expiredUser?.email);
          saveState();
          return null;
        }
        const user = (state.users || []).find((u) => u.id === sess.userId && u.status === 'approved');
        return user || null;
      } catch {
        return null;
      }
    },

    touchSession() {
      try {
        const raw = localStorage.getItem(SESSION_KEY);
        if (!raw) return;
        const sess = JSON.parse(raw);
        if (!sess || !sess.userId) return;
        sess.lastActivityAt = Date.now();
        localStorage.setItem(SESSION_KEY, JSON.stringify(sess));
      } catch {}
    },

    async login(email, password, selectedCompanyId) {
      if (IS_CLOUD_MODE) {
        const { email: normEmail, password: normPwd } = validateCredentials(email, password);
        checkLoginRateLimit(normEmail);
        try {
          const res = await cloudApi('/api/auth', {
            action: 'login',
            email: normEmail,
            password: normPwd,
            selectedCompanyId
          });
          clearLoginFailure(normEmail);
          setCloudUser(res.user);
          await hydrateFromCloud({ backgroundLeads: true });
          return res.user;
        } catch (err) {
          if (err.message.includes('không chính xác')) {
            recordLoginFailure(normEmail);
          }
          throw err;
        }
      }
      await passwordMigrationPromise;
      const { email: normEmail, password: normPwd } = validateCredentials(email, password);
      checkLoginRateLimit(normEmail);
      const user = (state.users || []).find((u) => u.email.toLowerCase() === normEmail);
      const okPwd = user ? await verifyUserPassword(user, normPwd) : false;
      if (!user || !okPwd) {
        const rec = recordLoginFailure(normEmail);
        recordAudit('LOGIN_FAIL', `Đăng nhập thất bại lần ${rec.count}/${MAX_LOGIN_ATTEMPTS}`, normEmail);
        saveState();
        if (rec.count >= MAX_LOGIN_ATTEMPTS) {
          throw new Error('Nhập sai quá 5 lần. Tài khoản tạm bị khóa 5 phút để chống dò mật khẩu.');
        }
        throw new Error(`Email hoặc mật khẩu không chính xác (còn ${MAX_LOGIN_ATTEMPTS - rec.count} lần thử).`);
      }
      if (user.status === 'pending') {
        throw new Error('Tài khoản của bạn đang chờ Quản trị chính phê duyệt. Vui lòng quay lại sau khi được cấp quyền.');
      }
      if (user.status === 'rejected') {
        throw new Error('Yêu cầu đăng ký tài khoản đã bị từ chối. Vui lòng liên hệ Quản trị chính.');
      }
      if (user.status === 'locked') {
        throw new Error('Tài khoản đang bị tạm khóa. Vui lòng liên hệ Quản trị chính.');
      }
      if (user.role !== 'ADMIN') {
        if (!selectedCompanyId || selectedCompanyId === 'ADMIN') {
          throw new Error('Vui lòng chọn đúng Công ty tỉnh thành của tài khoản bạn.');
        }
        if (user.companyId !== selectedCompanyId) {
          throw new Error(`Tài khoản này thuộc ${user.companyName}, không được phép đăng nhập vào công ty khác.`);
        }
      }
      clearLoginFailure(normEmail);
      const nowMs = Date.now();
      localStorage.setItem(SESSION_KEY, JSON.stringify({ userId: user.id, issuedAt: nowMs, lastActivityAt: nowMs }));
      recordAudit('LOGIN_SUCCESS', `Đăng nhập thành công (${user.role} · ${user.companyName})`, user.email);
      saveState();
      return user;
    },

    logout() {
      if (IS_CLOUD_MODE) {
        setCloudUser(null);
        cloudApi('/api/auth', { action: 'logout' }).catch(() => {});
        listeners.forEach((fn) => fn(state));
        return;
      }
      const actor = this.getCurrentUser();
      localStorage.removeItem(SESSION_KEY);
      if (actor) {
        recordAudit('LOGOUT', 'Đăng xuất khỏi hệ thống', actor.email);
        saveState();
      } else {
        listeners.forEach((fn) => fn(state));
      }
    },

    async changeOwnPassword(currentPassword, newPassword) {
      if (IS_CLOUD_MODE) {
        const strongNew = validateStrongPassword(newPassword);
        if (currentPassword === strongNew) throw new Error('Mật khẩu mới phải khác mật khẩu hiện tại.');
        await cloudApi('/api/auth', { action: 'change_password', currentPassword, newPassword: strongNew });
        return;
      }
      await passwordMigrationPromise;
      const actor = this.getCurrentUser();
      if (!actor) throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
      const okOld = await verifyUserPassword(actor, currentPassword);
      if (!okOld) throw new Error('Mật khẩu hiện tại không chính xác.');
      const strongNew = validateStrongPassword(newPassword);
      if (currentPassword === strongNew) throw new Error('Mật khẩu mới phải khác mật khẩu hiện tại.');
      const hashed = await hashPasswordPBKDF2(strongNew);
      const idx = (state.users || []).findIndex((u) => u.id === actor.id);
      if (idx === -1) throw new Error('Không tìm thấy tài khoản.');
      state.users[idx] = {
        ...state.users[idx],
        passwordHash: hashed.hash,
        passwordSalt: hashed.salt,
        hashAlgo: hashed.algo
      };
      delete state.users[idx].password;
      recordAudit('PASSWORD_CHANGED', 'Người dùng tự đổi mật khẩu thành công', actor.email);
      await saveState();
    },

    async registerAccount({ email, password, fullName, companyId, requestedRole }) {
      const resolveUnit = (cid) => {
        if (REGION_META[cid]) return { id: cid, name: REGION_META[cid].name };
        return state.companies.find((c) => c.id === cid) || null;
      };
      if (IS_CLOUD_MODE) {
        const { email: normEmail, password: normPwd } = validateCredentials(email, password);
        validateStrongPassword(normPwd);
        const unit = resolveUnit(companyId);
        if (!unit) throw new Error('Vui lòng chọn Miền hoặc Công ty tỉnh thành.');
        const res = await cloudApi('/api/auth', {
          action: 'register',
          email: normEmail,
          password: normPwd,
          fullName: String(fullName || '').trim(),
          companyId: unit.id,
          companyName: unit.name,
          requestedRole
        });
        return res.user;
      }
      await passwordMigrationPromise;
      const { email: normEmail, password: normPwd } = validateCredentials(email, password);
      validateStrongPassword(normPwd);
      const name = String(fullName || '').trim();
      if (!name) throw new Error('Vui lòng nhập họ và tên người dùng.');
      const unit = resolveUnit(companyId);
      if (!unit) throw new Error('Vui lòng chọn Miền hoặc 1 trong 21 Công ty tỉnh thành.');

      const exists = (state.users || []).find((u) => u.email.toLowerCase() === normEmail);
      if (exists) {
        if (exists.status === 'pending') {
          throw new Error('Email này đã đăng ký và đang chờ Quản trị chính phê duyệt.');
        }
        throw new Error('Email @thaco.com.vn này đã tồn tại trong hệ thống.');
      }

      const allowedRoles = ['COMPANY_MAIN', 'COMPANY_SUB', 'COMPANY_ADMIN', 'REGION_ADMIN'];
      const role = allowedRoles.includes(requestedRole) ? requestedRole : 'COMPANY_SUB';
      const hashed = await hashPasswordPBKDF2(normPwd);
      const newUser = {
        id: 'USR-' + String(Date.now()).slice(-6),
        email: normEmail,
        passwordHash: hashed.hash,
        passwordSalt: hashed.salt,
        hashAlgo: hashed.algo,
        fullName: name,
        role,
        companyId: unit.id,
        companyName: unit.name,
        status: 'pending',
        createdAt: new Date().toISOString()
      };
      state.users.push(newUser);
      recordAudit('USER_REGISTERED', `Đăng ký tài khoản mới chờ duyệt (${role} · ${unit.name})`, normEmail);
      saveState();
      return newUser;
    },

    async createApprovedUserByAdmin({ email, password, fullName, companyId, role }) {
      const resolveUnit = (cid, r) => {
        if (r === 'ADMIN' || cid === 'ADMIN') return { id: 'ADMIN', name: 'KHỐI BÁN LẺ' };
        if (REGION_META[cid]) return { id: cid, name: REGION_META[cid].name };
        return state.companies.find((c) => c.id === cid) || null;
      };
      const normRoleIn = role === 'COMPANY_MAIN' ? 'COMPANY_ADMIN' : role;
      if (IS_CLOUD_MODE) {
        const { email: normEmail, password: normPwd } = validateCredentials(email, password);
        validateStrongPassword(normPwd);
        const unit = resolveUnit(companyId, normRoleIn);
        if (!unit) throw new Error('Vui lòng chọn Đơn vị (Khối Bán Lẻ / Miền / Công ty).');
        const res = await cloudApi('/api/auth', {
          action: 'admin_create_user',
          email: normEmail,
          password: normPwd,
          fullName: String(fullName || '').trim(),
          companyId: unit.id,
          companyName: unit.name,
          role: normRoleIn
        });
        state.users.push(res.user);
        listeners.forEach((fn) => fn(state));
        return res.user;
      }
      await passwordMigrationPromise;
      const actor = this.getCurrentUser();
      if (!actor || actor.role !== 'ADMIN') {
        throw new Error('Chỉ Tài khoản Admin mới có quyền tạo tài khoản.');
      }
      const { email: normEmail, password: normPwd } = validateCredentials(email, password);
      validateStrongPassword(normPwd);
      const name = String(fullName || '').trim();
      if (!name) throw new Error('Vui lòng nhập họ tên.');
      if ((state.users || []).some((u) => u.email.toLowerCase() === normEmail)) {
        throw new Error('Email này đã tồn tại trong hệ thống.');
      }
      const unit = resolveUnit(companyId, normRoleIn);
      if (!unit) throw new Error('Vui lòng chọn Đơn vị (Khối Bán Lẻ / Miền / Công ty).');
      const allowedRoles = ['ADMIN', 'REGION_ADMIN', 'COMPANY_ADMIN', 'COMPANY_SUB'];
      const normRole = allowedRoles.includes(normRoleIn) ? normRoleIn : 'COMPANY_SUB';
      const hashed = await hashPasswordPBKDF2(normPwd);
      const u = {
        id: 'USR-' + String(Date.now()).slice(-6),
        email: normEmail,
        passwordHash: hashed.hash,
        passwordSalt: hashed.salt,
        hashAlgo: hashed.algo,
        fullName: name,
        role: normRole,
        companyId: unit.id,
        companyName: unit.name,
        status: 'approved',
        createdAt: new Date().toISOString()
      };
      state.users.push(u);
      recordAudit('USER_CREATED', `Admin cấp tài khoản ${normEmail} (${normRole} · ${unit.name})`, actor.email);
      saveState();
      return u;
    },

    async updateUserByAdmin(userId, patch) {
      if (IS_CLOUD_MODE) {
        const res = await cloudApi('/api/auth', { action: 'admin_update_user', userId, patch });
        const idx = (state.users || []).findIndex((u) => u.id === userId);
        if (idx !== -1 && res.user) state.users[idx] = res.user;
        listeners.forEach((fn) => fn(state));
        return;
      }
      await passwordMigrationPromise;
      const actor = this.getCurrentUser();
      if (!actor || actor.role !== 'ADMIN') {
        throw new Error('Chỉ Tài khoản Admin mới có quyền chỉnh sửa tài khoản.');
      }
      const idx = (state.users || []).findIndex((u) => u.id === userId);
      if (idx === -1) return;
      const nextPatch = { ...patch };
      if (nextPatch.password !== undefined) {
        validateStrongPassword(nextPatch.password);
        const hashed = await hashPasswordPBKDF2(nextPatch.password);
        nextPatch.passwordHash = hashed.hash;
        nextPatch.passwordSalt = hashed.salt;
        nextPatch.hashAlgo = hashed.algo;
        delete nextPatch.password;
      }
      state.users[idx] = { ...state.users[idx], ...nextPatch };
      delete state.users[idx].password;
      recordAudit('USER_UPDATED', `Admin cập nhật tài khoản ${state.users[idx].email}`, actor.email);
      await saveState();
    },

    deleteUserByAdmin(userId) {
      if (IS_CLOUD_MODE) {
        cloudApi('/api/auth', { action: 'admin_delete_user', userId }).then(() => {
          state.users = (state.users || []).filter((u) => u.id !== userId || u.id === 'USR-ADMIN');
          listeners.forEach((fn) => fn(state));
        }).catch((err) => console.warn('Cloud delete user warning:', err.message));
        return;
      }
      const actor = this.getCurrentUser();
      if (!actor || actor.role !== 'ADMIN') {
        throw new Error('Chỉ Tài khoản Admin mới có quyền xóa tài khoản.');
      }
      if (userId === 'USR-ADMIN' || userId === actor.id) return;
      const target = (state.users || []).find((u) => u.id === userId);
      state.users = (state.users || []).filter((u) => u.id !== userId);
      if (target) {
        recordAudit('USER_DELETED', `Admin xóa tài khoản ${target.email}`, actor.email);
      }
      saveState();
    },

    async viewUserPasswordByAdmin(userId) {
      if (IS_CLOUD_MODE) {
        return cloudApi('/api/auth', { action: 'admin_view_password', userId });
      }
      const actor = this.getCurrentUser();
      if (!actor || actor.role !== 'ADMIN') {
        throw new Error('Chỉ Tài khoản Admin mới có quyền xem mật khẩu.');
      }
      const u = (state.users || []).find((x) => x.id === userId);
      return {
        ok: true,
        email: u ? u.email : '',
        fullName: u ? u.fullName : '',
        hasPassword: false,
        password: null
      };
    }
  };
})();
