(() => {
  const STORAGE_DATA_KEY = 'thaco_qsd_custom_data_v1';
  const STORAGE_SETTINGS_KEY = 'thaco_qsd_settings_v1';
  const STORAGE_ADMIN_PASS_KEY = 'thaco_qsd_admin_pass_v1';
  const SESSION_AUTH_KEY = 'thaco_qsd_admin_auth_v1';

  const $ = (id) => document.getElementById(id);

  let appData = loadAppData();
  let settings = loadSettings();
  let customImageKeys = [];
  let cloudImageKeysLoaded = false;
  const loadedImageModels = new Set();

  function loadAppData() {
    try {
      const saved = localStorage.getItem(STORAGE_DATA_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && Array.isArray(parsed.models) && parsed.models.length > 0) return parsed;
      }
    } catch {}
    return structuredClone(window.DEFAULT_THACO_DATA);
  }

  function persistLocalAppData() {
    try {
      localStorage.setItem(STORAGE_DATA_KEY, JSON.stringify({ ...appData, customImages: {} }));
    } catch (err) {
      console.warn('localStorage write warning:', err);
    }
  }

  function saveAppData(cloudKey) {
    appData.meta = appData.meta || {};
    appData.meta.extractedAt = new Date().toLocaleString('vi-VN') + ' (Quản trị cập nhật)';
    appData.meta.modelCount = appData.models.length;
    persistLocalAppData();
    updateMetaLabel();
    if (cloudKey && window.ThacoCloud) {
      pushCloudKey(cloudKey).catch((err) => console.warn('Cloud sync error:', err));
    }
  }

  async function pushCloudKey(key) {
    if (!window.ThacoCloud) return;
    if (key === 'models') {
      await window.ThacoCloud.saveStateKey('models', { models: appData.models, meta: appData.meta });
    } else if (key === 'users') {
      await window.ThacoCloud.saveStateKey('users', { allowedUsers: appData.allowedUsers || [] });
    } else if (key === 'settings') {
      await window.ThacoCloud.saveStateKey('settings', { ...settings, adminPass: getAdminPass(), meta: appData.meta });
    }
  }

  function loadSettings() {
    const defaultMargins = { KIA: 1.05, MAZDA: 1.05, PEUGEOT: 1.05, BMW: 1.05, MINI: 1.05, 'JEEP / RAM': 1.05, OTHER: 1.05 };
    const defaults = { marginRatio: 1.05, brandMargins: defaultMargins, capitalRate: 6, odoRate: 1000, bmwBuyBandPct: 3, bmwGrossMarginPct: 5 };
    try {
      const fromData = appData.settings || {};
      const saved = localStorage.getItem(STORAGE_SETTINGS_KEY);
      const parsed = saved ? JSON.parse(saved) : {};
      const merged = { ...defaults, ...fromData, ...parsed };
      merged.brandMargins = { ...defaultMargins, ...(fromData.brandMargins || {}), ...(parsed.brandMargins || {}) };
      return merged;
    } catch {
      return defaults;
    }
  }

  function getAdminPass() {
    return localStorage.getItem(STORAGE_ADMIN_PASS_KEY) || 'thaco2026';
  }

  function checkAuth() {
    let userIsAdmin = false;
    try {
      const u = JSON.parse(sessionStorage.getItem('thaco_qsd_user_auth_v1') || 'null');
      if (u && u.role === 'admin') userIsAdmin = true;
    } catch {}
    const ok = sessionStorage.getItem(SESSION_AUTH_KEY) === '1' || userIsAdmin;
    $('adminLoginSection').classList.toggle('hidden', ok);
    $('adminPortalSection').classList.toggle('hidden', !ok);
    $('btnAdminLogout').classList.toggle('hidden', !ok);
    if (ok) {
      initPortal();
    }
  }

  $('adminLoginForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('adminPasswordInput').value;
    if (input === getAdminPass()) {
      sessionStorage.setItem(SESSION_AUTH_KEY, '1');
      $('loginErrorMsg').classList.add('hidden');
      $('adminPasswordInput').value = '';
      if (window.ThacoCloud && typeof window.ThacoCloud.getCurrentAuthUser === 'function') {
    window.ThacoCloud.getCurrentAuthUser().then((authUser) => {
      if (authUser && authUser.role === 'ADMIN') {
        sessionStorage.setItem('thaco_qsd_user_auth_v1', JSON.stringify({
          username: authUser.email,
          fullName: authUser.fullName || authUser.email,
          role: 'admin'
        }));
        sessionStorage.setItem(SESSION_AUTH_KEY, '1');
        if (window.self !== window.top && $('btnAdminLogout')) {
          $('btnAdminLogout').classList.add('hidden');
        }
        if ($('btnSyncFromSupabase')) {
    $('btnSyncFromSupabase').addEventListener('click', async () => {
      if (!window.ThacoCloud || typeof window.ThacoCloud.importFromSupabase !== 'function') return;
      const btn = $('btnSyncFromSupabase');
      const statusEl = $('supabaseSyncStatus');
      btn.disabled = true;
      btn.textContent = 'Đang đồng bộ từ Supabase...';
      if (statusEl) {
        statusEl.className = 'alert alert-info';
        statusEl.textContent = 'Đang tải danh sách xe, cấu hình, hình ảnh và lịch sử từ Supabase về PostgreSQL...';
      }
      try {
        const res = await window.ThacoCloud.importFromSupabase();
        const imp = res.imported || {};
        if (statusEl) {
          statusEl.className = 'alert alert-success';
          statusEl.textContent = `Đồng bộ thành công về PostgreSQL: ${imp.images || 0} hình ảnh xe, ${imp.stateKeys || 0} gói cấu hình/danh mục xe, ${imp.history || 0} lịch sử định giá.`;
        }
        cloudImageKeysLoaded = false;
        loadedImageModels.clear();
        await initPortal();
      } catch (err) {
        if (statusEl) {
          statusEl.className = 'alert alert-danger';
          statusEl.textContent = 'Lỗi đồng bộ từ Supabase: ' + (err && err.message ? err.message : String(err));
        }
      } finally {
        btn.disabled = false;
        btn.textContent = 'Đồng bộ ảnh & dữ liệu từ Supabase';
      }
    });
  }

  checkAuth();
      }
    }).catch(() => {});
  }
  if ($('btnSyncFromSupabase')) {
    $('btnSyncFromSupabase').addEventListener('click', async () => {
      if (!window.ThacoCloud || typeof window.ThacoCloud.importFromSupabase !== 'function') return;
      const btn = $('btnSyncFromSupabase');
      const statusEl = $('supabaseSyncStatus');
      btn.disabled = true;
      btn.textContent = 'Đang đồng bộ từ Supabase...';
      if (statusEl) {
        statusEl.className = 'alert alert-info';
        statusEl.textContent = 'Đang tải danh sách xe, cấu hình, hình ảnh và lịch sử từ Supabase về PostgreSQL...';
      }
      try {
        const res = await window.ThacoCloud.importFromSupabase();
        const imp = res.imported || {};
        if (statusEl) {
          statusEl.className = 'alert alert-success';
          statusEl.textContent = `Đồng bộ thành công về PostgreSQL: ${imp.images || 0} hình ảnh xe, ${imp.stateKeys || 0} gói cấu hình/danh mục xe, ${imp.history || 0} lịch sử định giá.`;
        }
        cloudImageKeysLoaded = false;
        loadedImageModels.clear();
        await initPortal();
      } catch (err) {
        if (statusEl) {
          statusEl.className = 'alert alert-danger';
          statusEl.textContent = 'Lỗi đồng bộ từ Supabase: ' + (err && err.message ? err.message : String(err));
        }
      } finally {
        btn.disabled = false;
        btn.textContent = 'Đồng bộ ảnh & dữ liệu từ Supabase';
      }
    });
  }

  checkAuth();
    } else {
      $('loginErrorMsg').textContent = 'Mật khẩu quản trị không đúng!';
      $('loginErrorMsg').classList.remove('hidden');
    }
  });

  $('btnAdminLogout').addEventListener('click', () => {
    sessionStorage.removeItem(SESSION_AUTH_KEY);
    sessionStorage.removeItem('thaco_qsd_user_auth_v1');
    if (window.ThacoCloud && typeof window.ThacoCloud.getCurrentAuthUser === 'function') {
    window.ThacoCloud.getCurrentAuthUser().then((authUser) => {
      if (authUser && authUser.role === 'ADMIN') {
        sessionStorage.setItem('thaco_qsd_user_auth_v1', JSON.stringify({
          username: authUser.email,
          fullName: authUser.fullName || authUser.email,
          role: 'admin'
        }));
        sessionStorage.setItem(SESSION_AUTH_KEY, '1');
        if (window.self !== window.top && $('btnAdminLogout')) {
          $('btnAdminLogout').classList.add('hidden');
        }
        if ($('btnSyncFromSupabase')) {
    $('btnSyncFromSupabase').addEventListener('click', async () => {
      if (!window.ThacoCloud || typeof window.ThacoCloud.importFromSupabase !== 'function') return;
      const btn = $('btnSyncFromSupabase');
      const statusEl = $('supabaseSyncStatus');
      btn.disabled = true;
      btn.textContent = 'Đang đồng bộ từ Supabase...';
      if (statusEl) {
        statusEl.className = 'alert alert-info';
        statusEl.textContent = 'Đang tải danh sách xe, cấu hình, hình ảnh và lịch sử từ Supabase về PostgreSQL...';
      }
      try {
        const res = await window.ThacoCloud.importFromSupabase();
        const imp = res.imported || {};
        if (statusEl) {
          statusEl.className = 'alert alert-success';
          statusEl.textContent = `Đồng bộ thành công về PostgreSQL: ${imp.images || 0} hình ảnh xe, ${imp.stateKeys || 0} gói cấu hình/danh mục xe, ${imp.history || 0} lịch sử định giá.`;
        }
        cloudImageKeysLoaded = false;
        loadedImageModels.clear();
        await initPortal();
      } catch (err) {
        if (statusEl) {
          statusEl.className = 'alert alert-danger';
          statusEl.textContent = 'Lỗi đồng bộ từ Supabase: ' + (err && err.message ? err.message : String(err));
        }
      } finally {
        btn.disabled = false;
        btn.textContent = 'Đồng bộ ảnh & dữ liệu từ Supabase';
      }
    });
  }

  checkAuth();
      }
    }).catch(() => {});
  }
  if ($('btnSyncFromSupabase')) {
    $('btnSyncFromSupabase').addEventListener('click', async () => {
      if (!window.ThacoCloud || typeof window.ThacoCloud.importFromSupabase !== 'function') return;
      const btn = $('btnSyncFromSupabase');
      const statusEl = $('supabaseSyncStatus');
      btn.disabled = true;
      btn.textContent = 'Đang đồng bộ từ Supabase...';
      if (statusEl) {
        statusEl.className = 'alert alert-info';
        statusEl.textContent = 'Đang tải danh sách xe, cấu hình, hình ảnh và lịch sử từ Supabase về PostgreSQL...';
      }
      try {
        const res = await window.ThacoCloud.importFromSupabase();
        const imp = res.imported || {};
        if (statusEl) {
          statusEl.className = 'alert alert-success';
          statusEl.textContent = `Đồng bộ thành công về PostgreSQL: ${imp.images || 0} hình ảnh xe, ${imp.stateKeys || 0} gói cấu hình/danh mục xe, ${imp.history || 0} lịch sử định giá.`;
        }
        cloudImageKeysLoaded = false;
        loadedImageModels.clear();
        await initPortal();
      } catch (err) {
        if (statusEl) {
          statusEl.className = 'alert alert-danger';
          statusEl.textContent = 'Lỗi đồng bộ từ Supabase: ' + (err && err.message ? err.message : String(err));
        }
      } finally {
        btn.disabled = false;
        btn.textContent = 'Đồng bộ ảnh & dữ liệu từ Supabase';
      }
    });
  }

  checkAuth();
  });

  // Subtabs inside admin
  document.querySelectorAll('.subtab[data-admintab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.subtab[data-admintab]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const target = btn.dataset.admintab;
      document.querySelectorAll('.admin-panel').forEach((p) => {
        p.classList.toggle('hidden', p.id !== 'admintab-' + target);
      });
    });
  });

  async function initPortal() {
    appData.customImages = appData.customImages || {};
    if (!Array.isArray(appData.allowedUsers) || appData.allowedUsers.length === 0) {
      appData.allowedUsers = [{ username: 'thaco', password: '123456', fullName: 'Nhân viên THACO AUTO', active: true }];
    }
    renderAllAdminViews();

    if (window.ThacoCloud) {
      try {
        const [cloudMap, imgKeys] = await Promise.all([
          window.ThacoCloud.loadAllState(),
          window.ThacoCloud.listImageKeys().catch(() => null),
        ]);
        if (Array.isArray(imgKeys)) {
          customImageKeys = imgKeys;
          cloudImageKeysLoaded = true;
          loadedImageModels.clear();
        }
        if (cloudMap) {
          if (cloudMap.models && Array.isArray(cloudMap.models.models)) {
            appData.models = cloudMap.models.models;
            appData.meta = cloudMap.models.meta || appData.meta;
          }
          if (cloudMap.users && Array.isArray(cloudMap.users.allowedUsers)) {
            appData.allowedUsers = cloudMap.users.allowedUsers;
          }
          if (cloudMap.settings) {
            appData.settings = cloudMap.settings;
            settings = { ...settings, ...cloudMap.settings };
            localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
            if (cloudMap.settings.adminPass) {
              localStorage.setItem(STORAGE_ADMIN_PASS_KEY, cloudMap.settings.adminPass);
            }
          }
          persistLocalAppData();
          renderAllAdminViews();
        } else if (Array.isArray(imgKeys)) {
          renderCustomImagesTable();
          updateAdminImgPreview();
        }
      } catch (e) {
        console.warn('Không tải được dữ liệu Cloud ở Admin:', e);
      }
    }
  }

  function renderAllAdminViews() {
    updateMetaLabel();
    renderAdminTable();
    renderImgModelOptions();
    renderCustomImagesTable();
    renderUsersTable();
    const bm = settings.brandMargins || {};
    $('cfgBmwBuyBandPct').value = settings.bmwBuyBandPct ?? 3;
    $('cfgBmwGrossMarginPct').value = settings.bmwGrossMarginPct ?? 5;
    $('cfgMarginKIA').value = bm.KIA ?? settings.marginRatio ?? 1.05;
    $('cfgMarginMAZDA').value = bm.MAZDA ?? settings.marginRatio ?? 1.05;
    $('cfgMarginPEUGEOT').value = bm.PEUGEOT ?? settings.marginRatio ?? 1.05;
    $('cfgMarginMINI').value = bm.MINI ?? settings.marginRatio ?? 1.05;
    $('cfgMarginOTHER').value = bm.OTHER ?? settings.marginRatio ?? 1.05;
    $('cfgCapitalRate').value = settings.capitalRate;
    $('cfgOdoRate').value = settings.odoRate;
  }

  function updateMetaLabel() {
    const meta = appData.meta || {};
    $('adminDataMeta').textContent = `Nguồn: ${meta.sourceFile || 'Mặc định'} (${appData.models.length} dòng xe — cập nhật: ${meta.extractedAt || '-'})`;
  }

  // Price & TLT Editor
  $('adminBrandFilter').addEventListener('change', renderAdminTable);
  $('adminModelSearch').addEventListener('input', renderAdminTable);

  function renderAdminTable() {
    const brand = $('adminBrandFilter').value;
    const q = $('adminModelSearch').value.trim().toLowerCase();
    const filtered = appData.models.filter((m) => {
      const mb = brand === 'ALL' || m.brand === brand;
      const mq = !q || m.name.toLowerCase().includes(q);
      return mb && mq;
    });

    const toM = (val) => (val && val > 0 ? +(val / 1e6).toFixed(1) : '');
    const toPct = (val) => (val !== null && val !== undefined ? +(val * 100).toFixed(1) : '');

    $('adminTableBody').innerHTML = filtered
      .map(
        (m) => `
      <tr data-id="${m.id}">
        <td>
          <select class="adm-in adm-brand" data-field="brand">
            ${['KIA', 'MAZDA', 'PEUGEOT', 'JEEP / RAM', 'BMW', 'MINI', 'KHÁC']
              .map((b) => `<option value="${b}" ${m.brand === b ? 'selected' : ''}>${b}</option>`)
              .join('')}
          </select>
        </td>
        <td><input type="text" class="adm-in adm-name" data-field="name" value="${escapeHtml(m.name)}" /></td>
        <td><input type="number" class="adm-in adm-num" data-field="refPrice" step="1" value="${toM(m.refPrice)}" placeholder="tr" /></td>
        <td><input type="number" class="adm-in adm-num" data-field="p24" step="1" value="${toM(m.prices?.['24'])}" placeholder="-" /></td>
        <td><input type="number" class="adm-in adm-num" data-field="p25" step="1" value="${toM(m.prices?.['25'])}" placeholder="-" /></td>
        <td><input type="number" class="adm-in adm-num" data-field="p26" step="1" value="${toM(m.prices?.['26'])}" placeholder="-" /></td>
        <td><input type="number" class="adm-in adm-pct" data-field="t21" step="0.5" value="${toPct(m.tlt?.['21'])}" placeholder="N/A" /></td>
        <td><input type="number" class="adm-in adm-pct" data-field="t22" step="0.5" value="${toPct(m.tlt?.['22'])}" placeholder="N/A" /></td>
        <td><input type="number" class="adm-in adm-pct" data-field="t23" step="0.5" value="${toPct(m.tlt?.['23'])}" placeholder="N/A" /></td>
        <td><input type="number" class="adm-in adm-pct" data-field="t24" step="0.5" value="${toPct(m.tlt?.['24'])}" placeholder="N/A" /></td>
        <td><input type="number" class="adm-in adm-pct" data-field="t25" step="0.5" value="${toPct(m.tlt?.['25'])}" placeholder="N/A" /></td>
        <td><input type="number" class="adm-in adm-pct" data-field="t26" step="0.5" value="${toPct(m.tlt?.['26'])}" placeholder="N/A" /></td>
        <td class="text-center"><button type="button" class="btn btn-danger-outline btn-sm btn-del-row">Xóa</button></td>
      </tr>`
      )
      .join('');
  }

  // Sync edits from DOM back to appData on input change
  $('adminTableBody').addEventListener('change', (e) => {
    const tr = e.target.closest('tr[data-id]');
    if (!tr) return;
    const id = Number(tr.dataset.id);
    const model = appData.models.find((m) => m.id === id);
    if (!model) return;
    const field = e.target.dataset.field;
    const val = e.target.value.trim();

    if (field === 'brand') model.brand = val;
    else if (field === 'name') model.name = val;
    else if (field === 'refPrice') model.refPrice = val ? Math.round(Number(val) * 1e6) : null;
    else if (field.startsWith('p')) {
      const yr = field.slice(1);
      model.prices = model.prices || {};
      model.prices[yr] = val ? Math.round(Number(val) * 1e6) : null;
    } else if (field.startsWith('t')) {
      const yr = field.slice(1);
      model.tlt = model.tlt || {};
      model.tlt[yr] = val === '' ? null : Number(val) / 100;
    }
  });

  $('adminTableBody').addEventListener('click', (e) => {
    const btn = e.target.closest('.btn-del-row');
    if (!btn) return;
    const tr = btn.closest('tr[data-id]');
    const id = Number(tr.dataset.id);
    const model = appData.models.find((m) => m.id === id);
    if (!model) return;
    if (confirm(`Xóa dòng xe "${model.name}"?`)) {
      appData.models = appData.models.filter((m) => m.id !== id);
      renderAdminTable();
    }
  });

  $('btnAddModelRow').addEventListener('click', () => {
    const maxId = appData.models.reduce((mx, m) => Math.max(mx, m.id || 0), 0);
    const newModel = {
      id: maxId + 1,
      brand: $('adminBrandFilter').value !== 'ALL' ? $('adminBrandFilter').value : 'KIA',
      name: 'Phiên bản xe mới',
      prices: { '21': null, '22': null, '23': null, '24': null, '25': null, '26': 500000000 },
      refPrice: 500000000,
      tlt: { '21': 0.25, '22': 0.2, '23': 0.15, '24': 0.1, '25': 0.06, '26': 0 },
      note: '',
    };
    appData.models.unshift(newModel);
    $('adminModelSearch').value = '';
    renderAdminTable();
  });

  $('btnSavePriceChanges').addEventListener('click', () => {
    saveAppData('models');
    const box = $('adminSaveStatus');
    box.className = 'alert alert-success';
    box.textContent = 'Đã lưu & đồng bộ bảng giá lên Cloud thành công!';
    setTimeout(() => box.classList.add('hidden'), 4000);
  });

  // Import Excel
  $('adminImportExcelInput').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const statusBox = $('adminImportStatus');
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const sheetPriceName = wb.SheetNames.find((n) => n.trim().toLowerCase() === 'giá tc') || wb.SheetNames[0];
      const sheetTltName = wb.SheetNames.find((n) => n.trim().toLowerCase() === 'tlt') || wb.SheetNames[1];
      if (!sheetPriceName || !sheetTltName) {
        throw new Error('File Excel cần có 2 sheet "Giá TC" và "TLT".');
      }

      const priceRows = XLSX.utils.sheet_to_json(wb.Sheets[sheetPriceName], { header: 1, defval: '' });
      const tltRows = XLSX.utils.sheet_to_json(wb.Sheets[sheetTltName], { header: 1, defval: '' });

      const tltMap = {};
      tltRows.forEach((row, idx) => {
        if (idx < 2) return;
        const name = String(row[0] || '').replace(/[\u00A0\u200B]/g, ' ').trim();
        if (!name) return;
        const parseRate = (v) => {
          if (v === '' || v === null || v === undefined || String(v).trim().toUpperCase() === 'N/A') return null;
          const num = Number(v);
          return Number.isFinite(num) ? num : null;
        };
        tltMap[name] = {
          '26': parseRate(row[1]),
          '25': parseRate(row[2]),
          '24': parseRate(row[3]),
          '23': parseRate(row[4]),
          '22': parseRate(row[5]),
          '21': parseRate(row[6]),
        };
      });

      const parsePrice = (v) => {
        if (v === '' || v === null || v === undefined || String(v).trim().toUpperCase() === 'N/A') return null;
        const num = Number(String(v).replace(/,/g, ''));
        return Number.isFinite(num) && num > 0 ? num : null;
      };

      const inferBrand = (name) => {
        const up = name.toUpperCase();
        if (up.includes('MAZDA') || up.includes('MX5')) return 'MAZDA';
        if (up.includes('PEUGEOT')) return 'PEUGEOT';
        if (up.includes('JEEP') || up.includes('RAM')) return 'JEEP / RAM';
        if (up.includes('BMW') || up.includes('BWM')) return 'BMW';
        return 'KIA';
      };

      const newModels = [];
      priceRows.forEach((row, idx) => {
        if (idx < 3) return;
        const rawName = String(row[0] || '');
        const cleanName = rawName.replace(/[\u00A0\u200B]/g, ' ').trim();
        if (!cleanName) return;

        const prices = {
          '21': parsePrice(row[1]),
          '22': parsePrice(row[2]),
          '23': parsePrice(row[3]),
          '24': parsePrice(row[4]),
          '25': parsePrice(row[5]),
          '26': parsePrice(row[6]),
        };
        let refPrice = parsePrice(row[7]);
        if (!refPrice) {
          refPrice = prices['26'] || prices['25'] || prices['24'] || prices['23'] || prices['22'] || prices['21'] || null;
        }
        const tlt = tltMap[cleanName] || { '26': null, '25': null, '24': null, '23': null, '22': null, '21': null };
        const note = [row[8], row[9]].filter(Boolean).join(' ').trim();

        newModels.push({
          id: newModels.length + 1,
          brand: inferBrand(cleanName),
          name: rawName.trim(),
          prices,
          refPrice,
          tlt,
          note,
        });
      });

      if (newModels.length === 0) {
        throw new Error('Không đọc được dòng xe nào từ sheet Giá TC.');
      }

      appData = {
        meta: {
          sourceFile: file.name,
          extractedAt: new Date().toLocaleString('vi-VN'),
          modelCount: newModels.length,
        },
        models: newModels,
        market: appData.market || window.DEFAULT_THACO_DATA.market,
        internalHistory: appData.internalHistory || window.DEFAULT_THACO_DATA.internalHistory,
        customImages: appData.customImages || {},
        allowedUsers: appData.allowedUsers || [],
      };
      saveAppData('models');
      renderAdminTable();

      statusBox.className = 'alert alert-success';
      statusBox.textContent = `Đã import thành công ${newModels.length} dòng xe từ file "${file.name}".`;
    } catch (err) {
      statusBox.className = 'alert alert-danger';
      statusBox.textContent = 'Lỗi khi import file Excel: ' + err.message;
    } finally {
      e.target.value = '';
    }
  });

  $('btnAdminExportExcel').addEventListener('click', () => {
    if (typeof XLSX === 'undefined') return;
    const priceHeader = [
      ['BẢNG GIÁ XE MỚI TIÊU CHUẨN (GIÁ TC)'],
      ['Cập nhật từ trang Quản trị THACO AUTO'],
      ['Tên chung', '21', '22', '23', '24', '25', '26', 'Tham chiếu', 'Ghi chú'],
    ];
    const priceRows = appData.models.map((m) => [
      m.name,
      m.prices?.['21'] ?? '', m.prices?.['22'] ?? '', m.prices?.['23'] ?? '',
      m.prices?.['24'] ?? '', m.prices?.['25'] ?? '', m.prices?.['26'] ?? '',
      m.refPrice ?? '', m.note || '',
    ]);
    const tltHeader = [
      ['BẢNG TỶ LỆ TRƯỢT GIÁ (TLT)'],
      ['Phiên bản', '26', '25', '24', '23', '22', '21'],
    ];
    const tltRows = appData.models.map((m) => [
      m.name,
      m.tlt?.['26'] ?? 'N/A', m.tlt?.['25'] ?? 'N/A', m.tlt?.['24'] ?? 'N/A',
      m.tlt?.['23'] ?? 'N/A', m.tlt?.['22'] ?? 'N/A', m.tlt?.['21'] ?? 'N/A',
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([...priceHeader, ...priceRows]), 'Giá TC');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([...tltHeader, ...tltRows]), 'TLT');
    XLSX.writeFile(wb, `Bang_Gia_THACO_QSD_${new Date().toISOString().slice(0, 10)}.xlsx`);
  });

  $('btnAdminExportDataJs').addEventListener('click', () => {
    const content = 'window.DEFAULT_THACO_DATA = ' + JSON.stringify(appData) + ';';
    const blob = new Blob([content], { type: 'application/javascript;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'data.js';
    a.click();
    URL.revokeObjectURL(a.href);
  });

  $('btnAdminRestoreDefault').addEventListener('click', () => {
    if (!confirm('Khôi phục lại bảng giá và tỷ lệ trượt mặc định? (Hình ảnh tùy chỉnh và danh sách tài khoản vẫn được giữ nguyên)')) return;
    const preservedImages = appData.customImages || {};
    const preservedUsers = appData.allowedUsers || window.DEFAULT_THACO_DATA.allowedUsers || [];
    appData = structuredClone(window.DEFAULT_THACO_DATA);
    appData.customImages = preservedImages;
    appData.allowedUsers = preservedUsers;
    saveAppData('models');
    renderAdminTable();
    renderCustomImagesTable();
    renderUsersTable();
    const box = $('adminImportStatus');
    box.className = 'alert alert-success';
    box.textContent = 'Đã khôi phục bảng giá mặc định (giữ nguyên hình ảnh & tài khoản).';
  });

  // Image Manager (Per Model & Color)
  let pendingImgDataUrl = null;

  ['imgBrandFilter', 'imgModelSearch'].forEach((id) => {
    $(id).addEventListener('input', renderImgModelOptions);
    $(id).addEventListener('change', renderImgModelOptions);
  });

  ['imgModelSelect', 'imgColorSelect'].forEach((id) => {
    $(id).addEventListener('change', () => {
      pendingImgDataUrl = null;
      $('imgFileUpload').value = '';
      if (id === 'imgModelSelect') {
        const model = appData.models.find((m) => m.id === Number($('imgModelSelect').value));
        if (model) syncAdminColorOptions(model);
      }
      updateAdminImgPreview();
    });
  });

  $('imgUrlInput').addEventListener('input', () => {
    pendingImgDataUrl = null;
    const url = $('imgUrlInput').value.trim();
    if (url) {
      $('adminImgPreview').src = url;
      $('adminImgBadge').textContent = 'URL đang nhập';
    } else {
      updateAdminImgPreview();
    }
  });

  $('imgFileUpload').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const maxW = 480;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        pendingImgDataUrl = canvas.toDataURL('image/jpeg', 0.75);
        $('imgUrlInput').value = '';
        $('adminImgPreview').src = pendingImgDataUrl;
        $('adminImgBadge').textContent = 'Ảnh mới chọn (chưa lưu)';
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });

  function getColorsForModel(model) {
    const b = (model.brand || '').toUpperCase();
    const n = (model.name || '').toLowerCase();

    if (b === 'KIA') {
      if (n.includes('morning')) {
        return [
          'Trắng (Clear / Glacial White)', 'Đỏ (Runway / Shiny Red)', 'Vàng (Honey Bee)',
          'Xanh Biển (Alice Blue)', 'Xanh Lá (Lime Light)', 'Xám (Steel Grey)',
          'Bạc (Silky Silver)', 'Đen (Aurora Black Pearl)',
        ];
      }
      if (n.includes('soluto')) {
        return [
          'Trắng (Clear White)', 'Đỏ (Runway Red)', 'Đen (Aurora Black Pearl)',
          'Xanh Biển (Mineral Blue)', 'Bạc (Silky Silver)', 'Xám (Steel Grey)',
        ];
      }
      if (n.includes('sonet') || n.includes('seltos')) {
        return [
          'Trắng (Snow White Pearl)', 'Đen (Aurora Black Pearl)', 'Đỏ (Runway Red)',
          'Vàng (Starbright Yellow)', 'Cam (Punch Orange)', 'Xám (Steel Grey)',
          'Xanh Rêu (Jungle Wood Green)', 'Xanh Biển (Mineral Blue)',
        ];
      }
      if (n.includes('k3') || n.includes('cerato') || n.includes('k5') || n.includes('carens')) {
        return [
          'Trắng (Glacial White Pearl)', 'Đen (Fusion Black)', 'Đỏ (Runway Red)',
          'Xanh Biển (Mineral Blue)', 'Xanh Đen (Deep Chroma Blue)', 'Xám (Steel Grey)', 'Vàng Cát (Beige Gold)',
        ];
      }
      return [
        'Trắng (Glacial White Pearl)', 'Đen (Fusion Black)', 'Xám (Steel Grey)',
        'Xanh Biển (Mineral / Astra Blue)', 'Xanh Đen (Deep Chroma Blue)', 'Xanh Rêu (Jungle Wood Green)',
        'Đỏ (Runway / Sunset Red)', 'Nâu (Essence Brown)', 'Bạc (Silky Silver)',
      ];
    }

    if (b === 'MAZDA') {
      const baseMazda = [
        'Trắng (Snowflake White Pearl)', 'Đỏ Pha Lê (Soul Red Crystal)', 'Xanh Đen (Deep Crystal Blue)',
        'Xám (Machine Grey)', 'Đen (Jet Black)', 'Nâu (Titanium Flash)',
        'Bạc (Sonic Silver)', 'Vàng Ánh Kim (Platinum Quartz)',
      ];
      if (n.includes('mazda2') || n.includes('mazda3') || n.includes('cx-3 ') || n.includes('cx3')) {
        baseMazda.push('Xanh Biển (Eternal Blue)');
      }
      return baseMazda;
    }

    if (b === 'PEUGEOT') {
      if (n.includes('2008')) {
        return [
          'Trắng (Okenite White)', 'Xám (Selenium Grey)', 'Cam (Sensation Orange)',
          'Đỏ (Elixir Red)', 'Đen (Nera Black)', 'Xanh Biển (Obsession Blue)',
        ];
      }
      if (n.includes('408')) {
        return [
          'Xanh Biển (Obsession Blue)', 'Trắng (Pearl White)', 'Đen (Nera Black)',
          'Xám (Selenium Grey)', 'Đỏ (Elixir Red)',
        ];
      }
      if (n.includes('traveller')) {
        return ['Trắng (Pearl White)', 'Đen (Nera Black)', 'Xám (Platinum Grey)', 'Bạc (Aluminium Silver)'];
      }
      return [
        'Trắng (Pearl White)', 'Đen (Nera Black)', 'Xám (Platinum / Selenium Grey)',
        'Xanh Biển (Obsession / Emerald Blue)', 'Cam (Metallic Copper)', 'Đỏ (Sensation Red)',
      ];
    }

    if (b === 'BMW') {
      if (n.includes('320i') || n.includes('330i') || n.includes('430') || n.includes('z4')) {
        return [
          'Trắng (Alpine / Mineral White)', 'Đen (Black Sapphire)', 'Xám (Skyscraper / Brooklyn Grey)',
          'Xanh Biển (Portimao Blue)', 'Đỏ (Melbourne Red)',
        ];
      }
      return [
        'Trắng (Mineral White)', 'Đen (Black Sapphire)', 'Xám (Sophisto / Brooklyn / Oxide Grey)',
        'Bạc (Space Silver)', 'Xanh Biển (Phytonic / Arctic Race Blue)', 'Đỏ (Aventurine Red)',
      ];
    }

    if (b === 'MINI') {
      return [
        'Trắng (Nanuq / Pepper White)', 'Đen (Midnight Black)', 'Xám (Moonwalk Grey)',
        'Xanh Rêu (British Racing Green)', 'Xanh Biển (Island Blue)', 'Đỏ (Chili Red)', 'Vàng (Zesty Yellow)',
      ];
    }

    return ['Trắng', 'Đen', 'Xanh Đen', 'Đỏ', 'Vàng', 'Xanh Biển', 'Xám', 'Bạc', 'Nâu', 'Cam', 'Khác'];
  }

  function syncAdminColorOptions(model) {
    const sel = $('imgColorSelect');
    const prev = sel.value;
    const colors = getColorsForModel(model);
    sel.innerHTML = `<option value="ALL">Tất cả màu (Mặc định dòng xe)</option>` +
      colors.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    if (prev === 'ALL' || colors.includes(prev)) {
      sel.value = prev;
    } else {
      sel.value = 'ALL';
    }
  }

  function renderImgModelOptions() {
    const brand = $('imgBrandFilter').value;
    const q = $('imgModelSearch').value.trim().toLowerCase();
    const filtered = appData.models.filter((m) => {
      const mb = brand === 'ALL' || m.brand === brand;
      const mq = !q || m.name.toLowerCase().includes(q);
      return mb && mq;
    });
    const sel = $('imgModelSelect');
    const prevVal = sel.value;
    sel.innerHTML = filtered
      .map((m) => `<option value="${m.id}">[${escapeHtml(m.brand)}] ${escapeHtml(m.name)}</option>`)
      .join('');
    if (filtered.some((m) => String(m.id) === prevVal)) {
      sel.value = prevVal;
    }
    const model = appData.models.find((m) => m.id === Number(sel.value));
    if (model) syncAdminColorOptions(model);
    updateAdminImgPreview();
  }

  function updateAdminImgPreview() {
    const modelId = Number($('imgModelSelect').value);
    const color = $('imgColorSelect').value;
    const model = appData.models.find((m) => m.id === modelId);
    if (!model) return;

    if (window.ThacoCloud && !loadedImageModels.has(model.id)) {
      loadedImageModels.add(model.id);
      window.ThacoCloud.loadImagesForModel(model.id)
        .then((imgs) => {
          if (imgs && Object.keys(imgs).length > 0) {
            appData.customImages = { ...(appData.customImages || {}), ...imgs };
            if (Number($('imgModelSelect').value) === model.id) {
              updateAdminImgPreview();
            }
          }
        })
        .catch((err) => console.warn('Load model images error:', err));
    }

    const map = appData.customImages || {};
    const exactKey = `${model.id}|${color}`;
    const defaultKey = `${model.id}|ALL`;

    $('adminImgTitle').textContent = model.name;
    $('adminImgSub').textContent = color === 'ALL' ? 'Áp dụng mặc định cho mọi màu' : `Màu: ${color}`;

    if (map[exactKey]) {
      $('adminImgPreview').src = map[exactKey];
      $('adminImgBadge').textContent = 'Ảnh tùy chỉnh (khớp màu)';
      $('imgUrlInput').value = map[exactKey].startsWith('data:') ? '' : map[exactKey];
    } else if (map[defaultKey]) {
      $('adminImgPreview').src = map[defaultKey];
      $('adminImgBadge').textContent = 'Ảnh tùy chỉnh (mặc định xe)';
      $('imgUrlInput').value = '';
    } else {
      const slug = getDefaultSlug(model);
      $('adminImgPreview').src = slug ? `assets/cars/${slug}.jpg` : '';
      $('adminImgBadge').textContent = 'Đang dùng ảnh hệ thống mặc định';
      $('imgUrlInput').value = '';
    }
  }

  function getDefaultSlug(model) {
    const n = (model.name || '').toLowerCase();
    const b = (model.brand || '').toUpperCase();
    if (b === 'KIA') {
      if (n.includes('morning')) return 'kia-morning';
      if (n.includes('soluto')) return 'kia-soluto';
      if (n.includes('sonet')) return 'kia-sonet';
      if (n.includes('seltos')) return 'kia-seltos';
      if (n.includes('k3') || n.includes('cerato')) return 'kia-k3';
      if (n.includes('k5')) return 'kia-k5';
      if (n.includes('carens')) return 'kia-carens';
      if (n.includes('sportage') || n.includes('spotage')) return 'kia-sportage';
      if (n.includes('sorento')) return 'kia-sorento';
      if (n.includes('carnival')) return 'kia-carnival';
    }
    if (b === 'MAZDA') {
      if (n.includes('cx-30') || n.includes('cx30')) return 'mazda-cx30';
      if (n.includes('cx-3') || n.includes('cx3')) return 'mazda-cx3';
      if (n.includes('cx-5') || n.includes('cx5')) return 'mazda-cx5';
      if (n.includes('cx-8') || n.includes('cx8')) return 'mazda-cx8';
      if (n.includes('cx-60')) return 'mazda-cx60';
      if (n.includes('cx-90')) return 'mazda-cx90';
      if (n.includes('mx5') || n.includes('mx-5')) return 'mazda-mx5';
      if (n.includes('mazda2')) return 'mazda-2';
      if (n.includes('mazda3')) return 'mazda-3';
      if (n.includes('mazda6')) return 'mazda-6';
    }
    if (b === 'PEUGEOT') {
      if (n.includes('2008')) return 'peugeot-2008';
      if (n.includes('3008')) return 'peugeot-3008';
      if (n.includes('408')) return 'peugeot-408';
      if (n.includes('5008')) return 'peugeot-5008';
      if (n.includes('traveller')) return 'peugeot-traveller';
    }
    if (b === 'JEEP / RAM') {
      if (n.includes('wrangler')) return 'jeep-wrangler';
      if (n.includes('ram')) return 'ram-1500';
    }
    if (b === 'BMW') {
      if (n.includes('320i') || n.includes('330i')) return 'bmw-3';
      if (n.includes('430')) return 'bmw-4';
      if (n.includes('520i') || n.includes('530i')) return 'bmw-5';
      if (n.includes('730') || n.includes('735') || n.includes('740')) return 'bmw-7';
      if (n.includes('840')) return 'bmw-8';
      if (n.includes('ix3')) return 'bmw-ix3';
      if (n.includes('x1')) return 'bmw-x1';
      if (n.includes('x3')) return 'bmw-x3';
      if (n.includes('x4')) return 'bmw-x4';
      if (n.includes('x5')) return 'bmw-x5';
      if (n.includes('x6')) return 'bmw-x6';
      if (n.includes('x7')) return 'bmw-x7';
      if (n.includes('z4')) return 'bmw-z4';
      if (n.includes('i4')) return 'bmw-i4';
      if (n.includes('i7')) return 'bmw-i7';
      if (n.includes('xm')) return 'bmw-xm';
    }
    return null;
  }

  $('btnSaveCarImage').addEventListener('click', async () => {
    const modelId = Number($('imgModelSelect').value);
    const color = $('imgColorSelect').value;
    const urlVal = $('imgUrlInput').value.trim();
    const imgSrc = pendingImgDataUrl || urlVal;
    const box = $('imgSaveStatus');
    const btn = $('btnSaveCarImage');

    if (!modelId || !imgSrc) {
      box.className = 'alert alert-danger';
      box.textContent = 'Vui lòng tải ảnh lên từ máy tính hoặc dán URL ảnh trước khi lưu.';
      return;
    }

    const key = `${modelId}|${color}`;
    btn.disabled = true;
    box.className = 'alert alert-info';
    box.textContent = 'Đang lưu hình ảnh lên hệ thống...';

    try {
      if (window.ThacoCloud) {
        await window.ThacoCloud.saveCarImage(key, imgSrc);
      }
      appData.customImages = appData.customImages || {};
      appData.customImages[key] = imgSrc;
      loadedImageModels.add(modelId);
      if (!customImageKeys.includes(key)) {
        customImageKeys.push(key);
      }
      saveAppData();
      pendingImgDataUrl = null;
      $('imgFileUpload').value = '';
      updateAdminImgPreview();
      renderCustomImagesTable();

      box.className = 'alert alert-success';
      box.textContent = 'Đã lưu hình ảnh mới! Trang Định giá sẽ hiển thị ngay ảnh này.';
      setTimeout(() => box.classList.add('hidden'), 3500);
    } catch (err) {
      box.className = 'alert alert-danger';
      box.textContent = 'Lỗi lưu hình ảnh lên Cloud: ' + (err && err.message ? err.message : 'Vui lòng thử lại.');
    } finally {
      btn.disabled = false;
    }
  });

  $('btnRemoveCarImage').addEventListener('click', async () => {
    const modelId = Number($('imgModelSelect').value);
    const color = $('imgColorSelect').value;
    const key = `${modelId}|${color}`;
    const hasImage = (appData.customImages && appData.customImages[key]) || customImageKeys.includes(key);
    if (hasImage) {
      const box = $('imgSaveStatus');
      try {
        if (window.ThacoCloud) {
          await window.ThacoCloud.deleteCarImage(key);
        }
        if (appData.customImages) delete appData.customImages[key];
        customImageKeys = customImageKeys.filter((k) => k !== key);
        saveAppData();
        updateAdminImgPreview();
        renderCustomImagesTable();
        box.className = 'alert alert-success';
        box.textContent = 'Đã xóa ảnh tùy chỉnh, quay về ảnh mặc định.';
        setTimeout(() => box.classList.add('hidden'), 3000);
      } catch (err) {
        box.className = 'alert alert-danger';
        box.textContent = 'Lỗi xóa hình ảnh trên Cloud: ' + (err && err.message ? err.message : 'Vui lòng thử lại.');
      }
    }
  });

  function renderCustomImagesTable() {
    const map = appData.customImages || {};
    const keys = cloudImageKeysLoaded ? customImageKeys : Object.keys(map);
    $('customImgCount').textContent = keys.length;
    const tbody = $('customImagesTableBody');
    if (keys.length === 0) {
      tbody.innerHTML = '<tr><td colspan="4" class="empty-cell">Chưa có hình ảnh tùy chỉnh nào</td></tr>';
      return;
    }
    tbody.innerHTML = keys
      .map((k) => {
        const [idStr, col] = k.split('|');
        const m = appData.models.find((x) => String(x.id) === idStr);
        const name = m ? m.name : `ID #${idStr}`;
        const src = map[k];
        const srcLabel = src ? (src.startsWith('data:') ? 'Ảnh tải lên từ máy' : src.slice(0, 36) + '...') : 'Đã lưu trên Cloud';
        return `
        <tr>
          <td><strong>${escapeHtml(name)}</strong></td>
          <td>${col === 'ALL' ? 'Tất cả màu' : escapeHtml(col)}</td>
          <td class="muted">${escapeHtml(srcLabel)}</td>
          <td class="text-center"><button type="button" class="btn btn-danger-outline btn-sm btn-del-img" data-imgkey="${escapeHtml(k)}">Xóa</button></td>
        </tr>`;
      })
      .join('');
  }

  $('customImagesTableBody').addEventListener('click', async (e) => {
    const btn = e.target.closest('.btn-del-img');
    if (!btn) return;
    const key = btn.dataset.imgkey;
    btn.disabled = true;
    try {
      if (window.ThacoCloud) {
        await window.ThacoCloud.deleteCarImage(key);
      }
      if (appData.customImages) delete appData.customImages[key];
      customImageKeys = customImageKeys.filter((k) => k !== key);
      saveAppData();
      updateAdminImgPreview();
      renderCustomImagesTable();
    } catch (err) {
      btn.disabled = false;
      alert('Lỗi xóa hình ảnh trên Cloud: ' + (err && err.message ? err.message : 'Vui lòng thử lại.'));
    }
  });

  // User Access Management
  function renderUsersTable() {
    const list = appData.allowedUsers || [];
    $('userCountBadge').textContent = list.length;
    const tbody = $('usersTableBody');
    if (list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="empty-cell">Chưa có tài khoản nào được cấp</td></tr>';
      return;
    }
    tbody.innerHTML = list
      .map(
        (u, idx) => `
      <tr>
        <td><strong>${escapeHtml(u.username)}</strong></td>
        <td>${escapeHtml(u.fullName || '-')}</td>
        <td><code>${escapeHtml(u.password)}</code></td>
        <td class="text-center">
          <select class="adm-in adm-user-role" data-idx="${idx}">
            <option value="user" ${u.role !== 'admin' ? 'selected' : ''}>Người dùng</option>
            <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Quản trị</option>
          </select>
        </td>
        <td class="text-center">
          <span class="cmp-badge ${u.active !== false ? 'cmp-ok' : 'cmp-danger'}">${u.active !== false ? 'Đang mở' : 'Đã khóa'}</span>
        </td>
        <td class="text-center">
          <button type="button" class="btn btn-outline btn-sm btn-toggle-user" data-idx="${idx}">${u.active !== false ? 'Khóa' : 'Mở khóa'}</button>
          <button type="button" class="btn btn-danger-outline btn-sm btn-del-user" data-idx="${idx}">Xóa</button>
        </td>
      </tr>`
      )
      .join('');
  }

  $('addUserForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const username = $('newUserName').value.trim().toLowerCase();
    const fullName = $('newUserFullName').value.trim();
    const password = $('newUserPass').value;
    const role = $('newUserRole').value === 'admin' ? 'admin' : 'user';
    const box = $('userAddStatus');

    if (!username || username === 'admin') {
      box.className = 'alert alert-danger';
      box.textContent = 'Tên đăng nhập không hợp lệ (không được trùng "admin").';
      return;
    }
    appData.allowedUsers = appData.allowedUsers || [];
    if (appData.allowedUsers.some((u) => u.username.toLowerCase() === username)) {
      box.className = 'alert alert-danger';
      box.textContent = 'Tên đăng nhập này đã tồn tại!';
      return;
    }

    appData.allowedUsers.push({ username, fullName, password, role, active: true });
    saveAppData('users');
    renderUsersTable();
    $('addUserForm').reset();

    box.className = 'alert alert-success';
    box.textContent = `Đã cấp quyền cho tài khoản "${username}" (${role === 'admin' ? 'Quản trị' : 'Người dùng'}).`;
    setTimeout(() => box.classList.add('hidden'), 3500);
  });

  $('usersTableBody').addEventListener('change', (e) => {
    const roleSel = e.target.closest('.adm-user-role');
    if (!roleSel) return;
    const idx = Number(roleSel.dataset.idx);
    const u = appData.allowedUsers[idx];
    if (u) {
      u.role = roleSel.value === 'admin' ? 'admin' : 'user';
      saveAppData('users');
    }
  });

  $('usersTableBody').addEventListener('click', (e) => {
    const toggleBtn = e.target.closest('.btn-toggle-user');
    if (toggleBtn) {
      const idx = Number(toggleBtn.dataset.idx);
      const u = appData.allowedUsers[idx];
      if (u) {
        u.active = u.active === false;
        saveAppData('users');
        renderUsersTable();
      }
      return;
    }
    const delBtn = e.target.closest('.btn-del-user');
    if (delBtn) {
      const idx = Number(delBtn.dataset.idx);
      const u = appData.allowedUsers[idx];
      if (u && confirm(`Xóa quyền truy cập của tài khoản "${u.username}"?`)) {
        appData.allowedUsers.splice(idx, 1);
        saveAppData('users');
        renderUsersTable();
      }
    }
  });

  // Settings & Password
  $('btnSaveSettings').addEventListener('click', () => {
    const parseMargin = (id) => Math.max(1, Number($(id).value) || 1.05);
    const otherMargin = parseMargin('cfgMarginOTHER');
    const rawBand = Number($('cfgBmwBuyBandPct').value);
    const bmwBuyBandPct = $('cfgBmwBuyBandPct').value.trim() !== '' && Number.isFinite(rawBand)
      ? Math.max(0, Math.min(50, rawBand))
      : 3;
    const rawGross = Number($('cfgBmwGrossMarginPct').value);
    const bmwGrossMarginPct = $('cfgBmwGrossMarginPct').value.trim() !== '' && Number.isFinite(rawGross)
      ? Math.max(0, Math.min(100, rawGross))
      : 5;
    settings = {
      marginRatio: parseMargin('cfgMarginKIA'),
      brandMargins: {
        KIA: parseMargin('cfgMarginKIA'),
        MAZDA: parseMargin('cfgMarginMAZDA'),
        PEUGEOT: parseMargin('cfgMarginPEUGEOT'),
        BMW: Number((1 + bmwGrossMarginPct / 100).toFixed(4)),
        MINI: parseMargin('cfgMarginMINI'),
        'JEEP / RAM': otherMargin,
        OTHER: otherMargin,
      },
      bmwBuyBandPct,
      bmwGrossMarginPct,
      capitalRate: Math.max(0, Number($('cfgCapitalRate').value) || 6),
      odoRate: Math.max(0, Number($('cfgOdoRate').value) || 1000),
    };
    localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    appData.settings = settings;
    saveAppData('settings');
    const box = $('cfgSaveMsg');
    box.className = 'alert alert-success';
    box.textContent = 'Đã lưu cấu hình tham số theo từng thương hiệu!';
    setTimeout(() => box.classList.add('hidden'), 3500);
  });

  $('btnChangePass').addEventListener('click', () => {
    const p1 = $('cfgNewPass').value;
    const p2 = $('cfgConfirmPass').value;
    const box = $('passSaveMsg');
    if (!p1 || p1.length < 4) {
      box.className = 'alert alert-danger';
      box.textContent = 'Mật khẩu mới cần ít nhất 4 ký tự.';
      return;
    }
    if (p1 !== p2) {
      box.className = 'alert alert-danger';
      box.textContent = 'Mật khẩu xác nhận không khớp.';
      return;
    }
    localStorage.setItem(STORAGE_ADMIN_PASS_KEY, p1);
    saveAppData('settings');
    $('cfgNewPass').value = '';
    $('cfgConfirmPass').value = '';
    box.className = 'alert alert-success';
    box.textContent = 'Đã cập nhật mật khẩu quản trị mới!';
    setTimeout(() => box.classList.add('hidden'), 3500);
  });

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  if (window.ThacoCloud && typeof window.ThacoCloud.getCurrentAuthUser === 'function') {
    window.ThacoCloud.getCurrentAuthUser().then((authUser) => {
      if (authUser && authUser.role === 'ADMIN') {
        sessionStorage.setItem('thaco_qsd_user_auth_v1', JSON.stringify({
          username: authUser.email,
          fullName: authUser.fullName || authUser.email,
          role: 'admin'
        }));
        sessionStorage.setItem(SESSION_AUTH_KEY, '1');
        if (window.self !== window.top && $('btnAdminLogout')) {
          $('btnAdminLogout').classList.add('hidden');
        }
        if ($('btnSyncFromSupabase')) {
    $('btnSyncFromSupabase').addEventListener('click', async () => {
      if (!window.ThacoCloud || typeof window.ThacoCloud.importFromSupabase !== 'function') return;
      const btn = $('btnSyncFromSupabase');
      const statusEl = $('supabaseSyncStatus');
      btn.disabled = true;
      btn.textContent = 'Đang đồng bộ từ Supabase...';
      if (statusEl) {
        statusEl.className = 'alert alert-info';
        statusEl.textContent = 'Đang tải danh sách xe, cấu hình, hình ảnh và lịch sử từ Supabase về PostgreSQL...';
      }
      try {
        const res = await window.ThacoCloud.importFromSupabase();
        const imp = res.imported || {};
        if (statusEl) {
          statusEl.className = 'alert alert-success';
          statusEl.textContent = `Đồng bộ thành công về PostgreSQL: ${imp.images || 0} hình ảnh xe, ${imp.stateKeys || 0} gói cấu hình/danh mục xe, ${imp.history || 0} lịch sử định giá.`;
        }
        cloudImageKeysLoaded = false;
        loadedImageModels.clear();
        await initPortal();
      } catch (err) {
        if (statusEl) {
          statusEl.className = 'alert alert-danger';
          statusEl.textContent = 'Lỗi đồng bộ từ Supabase: ' + (err && err.message ? err.message : String(err));
        }
      } finally {
        btn.disabled = false;
        btn.textContent = 'Đồng bộ ảnh & dữ liệu từ Supabase';
      }
    });
  }

  checkAuth();
      }
    }).catch(() => {});
  }
  if ($('btnSyncFromSupabase')) {
    $('btnSyncFromSupabase').addEventListener('click', async () => {
      if (!window.ThacoCloud || typeof window.ThacoCloud.importFromSupabase !== 'function') return;
      const btn = $('btnSyncFromSupabase');
      const statusEl = $('supabaseSyncStatus');
      btn.disabled = true;
      btn.textContent = 'Đang đồng bộ từ Supabase...';
      if (statusEl) {
        statusEl.className = 'alert alert-info';
        statusEl.textContent = 'Đang tải danh sách xe, cấu hình, hình ảnh và lịch sử từ Supabase về PostgreSQL...';
      }
      try {
        const res = await window.ThacoCloud.importFromSupabase();
        const imp = res.imported || {};
        if (statusEl) {
          statusEl.className = 'alert alert-success';
          statusEl.textContent = `Đồng bộ thành công về PostgreSQL: ${imp.images || 0} hình ảnh xe, ${imp.stateKeys || 0} gói cấu hình/danh mục xe, ${imp.history || 0} lịch sử định giá.`;
        }
        cloudImageKeysLoaded = false;
        loadedImageModels.clear();
        await initPortal();
      } catch (err) {
        if (statusEl) {
          statusEl.className = 'alert alert-danger';
          statusEl.textContent = 'Lỗi đồng bộ từ Supabase: ' + (err && err.message ? err.message : String(err));
        }
      } finally {
        btn.disabled = false;
        btn.textContent = 'Đồng bộ ảnh & dữ liệu từ Supabase';
      }
    });
  }

  checkAuth();
})();
