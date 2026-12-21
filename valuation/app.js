(() => {
  const STORAGE_DATA_KEY = 'thaco_qsd_custom_data_v1';
  const STORAGE_HISTORY_KEY = 'thaco_qsd_history_v1';
  const STORAGE_SETTINGS_KEY = 'thaco_qsd_settings_v1';
  const STORAGE_ADMIN_PASS_KEY = 'thaco_qsd_admin_pass_v1';
  const SESSION_USER_KEY = 'thaco_qsd_user_auth_v1';

  const state = {
    data: loadAppData(),
    history: loadHistory(),
    settings: null,
    selectedBrand: 'ALL',
    selectedModelId: null,
    lastResult: null,
  };
  state.data.internalHistory = [];
  state.settings = loadSettings();
  const loadedImageModels = new Set();

  const $ = (id) => document.getElementById(id);
  const fmtVND = (n) => {
    if (n === null || n === undefined || Number.isNaN(n)) return '0 đ';
    return Math.round(n).toLocaleString('vi-VN') + ' đ';
  };
  const fmtNum = (n) => {
    if (n === null || n === undefined || Number.isNaN(n)) return '-';
    return Math.round(n).toLocaleString('vi-VN');
  };
  const roundThousand = (val) => Math.round(val / 1000) * 1000;
  function fmtBuyRangeText(item) {
    if (!item) return '0 đ';
    if (item.buyPriceMin !== undefined && item.buyPriceMax !== undefined && item.buyPriceMin < item.buyPriceMax) {
      return `${fmtNum(item.buyPriceMin)} – ${fmtVND(item.buyPriceMax)}`;
    }
    return fmtVND(item.buyPrice);
  }

  function loadAppData() {
    try {
      const saved = localStorage.getItem(STORAGE_DATA_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && Array.isArray(parsed.models) && parsed.models.length > 0) {
          return parsed;
        }
      }
    } catch (e) {
      console.warn('Không đọc được dữ liệu từ localStorage:', e);
    }
    return structuredClone(window.DEFAULT_THACO_DATA);
  }

  function loadSettings() {
    const defaultMargins = { KIA: 1.05, MAZDA: 1.05, PEUGEOT: 1.05, BMW: 1.05, MINI: 1.05, 'JEEP / RAM': 1.05, OTHER: 1.05 };
    const defaults = { marginRatio: 1.05, brandMargins: defaultMargins, capitalRate: 6, odoRate: 1000, bmwBuyBandPct: 3, bmwGrossMarginPct: 5 };
    try {
      const fromData = (state && state.data && state.data.settings) ? state.data.settings : {};
      const saved = localStorage.getItem(STORAGE_SETTINGS_KEY);
      const parsed = saved ? JSON.parse(saved) : {};
      const merged = { ...defaults, ...fromData, ...parsed };
      merged.brandMargins = { ...defaultMargins, ...(fromData.brandMargins || {}), ...(parsed.brandMargins || {}) };
      return merged;
    } catch {
      return defaults;
    }
  }

  function getBrandMarginRatio(brand) {
    const b = (brand || '').toUpperCase();
    const bm = state.settings.brandMargins || {};
    if (bm[b] && Number(bm[b]) >= 1) return Number(bm[b]);
    if (bm.OTHER && Number(bm.OTHER) >= 1) return Number(bm.OTHER);
    return Math.max(1, Number(state.settings.marginRatio) || 1.05);
  }

  function loadHistory() {
    try {
      const saved = localStorage.getItem(STORAGE_HISTORY_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  }

  function saveHistory() {
    localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(state.history));
    $('historyBadge').textContent = state.history.length;
  }

  // User Authentication Gate
  function getAllowedUsers() {
    if (Array.isArray(state.data.allowedUsers) && state.data.allowedUsers.length > 0) {
      return state.data.allowedUsers;
    }
    return [{ username: 'thaco', password: '123456', fullName: 'Nhân viên THACO AUTO', active: true }];
  }

  function checkUserAuth() {
    let sessionUser = null;
    try {
      const raw = sessionStorage.getItem(SESSION_USER_KEY);
      if (raw) sessionUser = JSON.parse(raw);
    } catch {}

    const isEmbedded = window.self !== window.top;
    const loggedIn = isEmbedded || Boolean(sessionUser && sessionUser.username);
    $('userLoginSection').classList.toggle('hidden', loggedIn);
    $('appHeader').classList.toggle('hidden', !loggedIn);
    $('appMain').classList.toggle('hidden', !loggedIn);

    if (loggedIn) {
      $('loggedUserLabel').textContent = (sessionUser && (sessionUser.fullName || sessionUser.username)) || 'Đang đồng bộ tài khoản...';
      const isAdmin = Boolean(sessionUser && sessionUser.role === 'admin');
      $('navAdminLink').classList.toggle('hidden', !isAdmin);
    } else {
      $('navAdminLink').classList.add('hidden');
    }
  }

  $('userLoginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const u = $('userLoginName').value.trim().toLowerCase();
    const p = $('userLoginPass').value;
    const errBox = $('userLoginError');
    await cloudSyncPromise;

    const adminPass = localStorage.getItem(STORAGE_ADMIN_PASS_KEY) || 'thaco2026';
    if (u === 'admin' && p === adminPass) {
      sessionStorage.setItem(SESSION_USER_KEY, JSON.stringify({ username: 'admin', fullName: 'Quản trị viên THACO', role: 'admin' }));
      errBox.classList.add('hidden');
      $('userLoginPass').value = '';
      checkUserAuth();
      return;
    }

    const found = getAllowedUsers().find((acc) => (acc.username || '').toLowerCase() === u && acc.password === p);
    if (!found) {
      errBox.textContent = 'Tên đăng nhập hoặc mật khẩu không đúng!';
      errBox.classList.remove('hidden');
      return;
    }
    if (found.active === false) {
      errBox.textContent = 'Tài khoản này đang bị khóa quyền truy cập. Vui lòng liên hệ Quản trị viên.';
      errBox.classList.remove('hidden');
      return;
    }

    const role = found.role === 'admin' ? 'admin' : 'user';
    sessionStorage.setItem(SESSION_USER_KEY, JSON.stringify({ username: found.username, fullName: found.fullName || found.username, role }));
    errBox.classList.add('hidden');
    $('userLoginPass').value = '';
    checkUserAuth();
  });

  $('btnUserLogout').addEventListener('click', () => {
    sessionStorage.removeItem(SESSION_USER_KEY);
    sessionStorage.removeItem('thaco_qsd_admin_auth_v1');
    checkUserAuth();
  });

  // Navigation Tabs (User tabs only)
  document.querySelectorAll('.nav-tab[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.nav-tab[data-tab]').forEach((b) => {
        b.classList.remove('active');
        b.setAttribute('aria-selected', 'false');
      });
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');
      $('tab-' + btn.dataset.tab).classList.add('active');
    });
  });

  // Brand Pills
  $('brandPills').addEventListener('click', (e) => {
    const pill = e.target.closest('.pill');
    if (!pill) return;
    document.querySelectorAll('#brandPills .pill').forEach((p) => p.classList.remove('active'));
    pill.classList.add('active');
    state.selectedBrand = pill.dataset.brand;
    expandModelList();
    renderModelList();
  });

  // Quick ODO chips
  document.querySelectorAll('.chip[data-odo]').forEach((chip) => {
    chip.addEventListener('click', () => {
      $('odoInput').value = chip.dataset.odo;
      hideValuationResult();
    });
  });

  function expandModelList() {
    const sel = $('modelSelect');
    sel.size = 6;
    sel.classList.remove('collapsed');
  }

  function collapseModelList() {
    const sel = $('modelSelect');
    sel.size = 1;
    sel.classList.add('collapsed');
  }

  function hideValuationResult() {
    $('resultColumn').classList.add('hidden');
    $('resultPlaceholder').classList.remove('hidden');
    $('formInputAlert').classList.add('hidden');
    state.lastResult = null;
  }

  // Form listeners (4 core inputs)
  ['modelSearch', 'vinSelect', 'colorSelect', 'odoInput'].forEach((id) => {
    $(id).addEventListener('input', () => {
      if (id === 'modelSearch') {
        expandModelList();
        renderModelList();
      } else {
        hideValuationResult();
      }
    });
    $(id).addEventListener('change', () => {
      if (id !== 'modelSearch') hideValuationResult();
    });
  });

  $('modelSearch').addEventListener('focus', () => {
    if ($('modelSearch').value.trim() === '') {
      expandModelList();
    }
  });

  const handleModelPick = () => {
    const val = Number($('modelSelect').value);
    if (!val) return;
    state.selectedModelId = val;
    const picked = state.data.models.find((m) => m.id === val);
    if (picked) {
      $('modelSearch').value = picked.name;
      syncVinOptionsForModel(picked);
    }
    collapseModelList();
    hideValuationResult();
  };

  $('modelSelect').addEventListener('change', handleModelPick);
  $('modelSelect').addEventListener('click', () => {
    if (!$('modelSelect').classList.contains('collapsed')) {
      handleModelPick();
    }
  });

  $('btnCalculateValuation').addEventListener('click', () => {
    const alertBox = $('formInputAlert');
    const model = state.data.models.find((m) => m.id === state.selectedModelId);
    const vin = $('vinSelect').value;
    const color = $('colorSelect').value;
    const odoRaw = $('odoInput').value.trim();

    if (!model) {
      alertBox.textContent = 'Vui lòng chọn Phiên bản xe trước khi định giá.';
      alertBox.classList.remove('hidden');
      return;
    }
    if (!vin) {
      alertBox.textContent = 'Phiên bản này chưa có Năm sản xuất áp dụng.';
      alertBox.classList.remove('hidden');
      return;
    }
    if (!color) {
      alertBox.textContent = 'Vui lòng chọn Màu sắc xe.';
      alertBox.classList.remove('hidden');
      return;
    }
    if (odoRaw === '' || Number(odoRaw) < 0 || Number.isNaN(Number(odoRaw))) {
      alertBox.textContent = 'Vui lòng nhập số Kilomet (ODO) hợp lệ.';
      alertBox.classList.remove('hidden');
      return;
    }

    alertBox.classList.add('hidden');
    $('resultPlaceholder').classList.add('hidden');
    $('resultColumn').classList.remove('hidden');
    calculateValuation();
  });

  $('btnResetForm').addEventListener('click', () => {
    $('modelSearch').value = '';
    $('odoInput').value = '10000';
    expandModelList();
    renderModelList();
    hideValuationResult();
  });

  function getFilteredModels() {
    const q = $('modelSearch').value.trim().toLowerCase();
    return state.data.models.filter((m) => {
      if (m.brand === 'JEEP / RAM') return false;
      const matchBrand = state.selectedBrand === 'ALL' || m.brand === state.selectedBrand;
      const matchQuery = !q || m.name.toLowerCase().includes(q) || m.brand.toLowerCase().includes(q);
      return matchBrand && matchQuery;
    });
  }

  function renderModelList() {
    const select = $('modelSelect');
    const filtered = getFilteredModels();
    $('modelCountLabel').textContent = filtered.length;
    select.innerHTML = '';

    if (filtered.length === 0) {
      const opt = document.createElement('option');
      opt.textContent = '-- Không tìm thấy dòng xe phù hợp --';
      opt.disabled = true;
      select.appendChild(opt);
      state.selectedModelId = null;
      hideValuationResult();
      return;
    }

    let foundSelected = false;
    filtered.forEach((m) => {
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = `[${m.brand}] ${m.name}`;
      if (m.id === state.selectedModelId) {
        opt.selected = true;
        foundSelected = true;
      }
      select.appendChild(opt);
    });

    if (!foundSelected) {
      select.selectedIndex = 0;
      state.selectedModelId = Number(select.value);
    }
    const currentModel = state.data.models.find((m) => m.id === state.selectedModelId);
    if (currentModel) syncVinOptionsForModel(currentModel);
    hideValuationResult();
  }

  function getColorsForModel(model) {
    const b = (model.brand || '').toUpperCase();
    const n = (model.name || '').toLowerCase();

    if (b === 'KIA') {
      if (n.includes('morning')) {
        return [
          'Trắng (Clear / Glacial White)',
          'Đỏ (Runway / Shiny Red)',
          'Vàng (Honey Bee)',
          'Xanh Biển (Alice Blue)',
          'Xanh Lá (Lime Light)',
          'Xám (Steel Grey)',
          'Bạc (Silky Silver)',
          'Đen (Aurora Black Pearl)',
        ];
      }
      if (n.includes('soluto')) {
        return [
          'Trắng (Clear White)',
          'Đỏ (Runway Red)',
          'Đen (Aurora Black Pearl)',
          'Xanh Biển (Mineral Blue)',
          'Bạc (Silky Silver)',
          'Xám (Steel Grey)',
        ];
      }
      if (n.includes('sonet') || n.includes('seltos')) {
        return [
          'Trắng (Snow White Pearl)',
          'Đen (Aurora Black Pearl)',
          'Đỏ (Runway Red)',
          'Vàng (Starbright Yellow)',
          'Cam (Punch Orange)',
          'Xám (Steel Grey)',
          'Xanh Rêu (Jungle Wood Green)',
          'Xanh Biển (Mineral Blue)',
        ];
      }
      if (n.includes('k3') || n.includes('cerato') || n.includes('k5') || n.includes('carens')) {
        return [
          'Trắng (Glacial White Pearl)',
          'Đen (Fusion Black)',
          'Đỏ (Runway Red)',
          'Xanh Biển (Mineral Blue)',
          'Xanh Đen (Deep Chroma Blue)',
          'Xám (Steel Grey)',
          'Vàng Cát (Beige Gold)',
        ];
      }
      // Sportage, Sorento, Carnival
      return [
        'Trắng (Glacial White Pearl)',
        'Đen (Fusion Black)',
        'Xám (Steel Grey)',
        'Xanh Biển (Mineral / Astra Blue)',
        'Xanh Đen (Deep Chroma Blue)',
        'Xanh Rêu (Jungle Wood Green)',
        'Đỏ (Runway / Sunset Red)',
        'Nâu (Essence Brown)',
        'Bạc (Silky Silver)',
      ];
    }

    if (b === 'MAZDA') {
      const baseMazda = [
        'Trắng (Snowflake White Pearl)',
        'Đỏ Pha Lê (Soul Red Crystal)',
        'Xanh Đen (Deep Crystal Blue)',
        'Xám (Machine Grey)',
        'Đen (Jet Black)',
        'Nâu (Titanium Flash)',
        'Bạc (Sonic Silver)',
        'Vàng Ánh Kim (Platinum Quartz)',
      ];
      if (n.includes('mazda2') || n.includes('mazda3') || n.includes('cx-3 ') || n.includes('cx3')) {
        baseMazda.push('Xanh Biển (Eternal Blue)');
      }
      return baseMazda;
    }

    if (b === 'PEUGEOT') {
      if (n.includes('2008')) {
        return [
          'Trắng (Okenite White)',
          'Xám (Selenium Grey)',
          'Cam (Sensation Orange)',
          'Đỏ (Elixir Red)',
          'Đen (Nera Black)',
          'Xanh Biển (Obsession Blue)',
        ];
      }
      if (n.includes('408')) {
        return [
          'Xanh Biển (Obsession Blue)',
          'Trắng (Pearl White)',
          'Đen (Nera Black)',
          'Xám (Selenium Grey)',
          'Đỏ (Elixir Red)',
        ];
      }
      if (n.includes('traveller')) {
        return [
          'Trắng (Pearl White)',
          'Đen (Nera Black)',
          'Xám (Platinum Grey)',
          'Bạc (Aluminium Silver)',
        ];
      }
      // 3008, 5008
      return [
        'Trắng (Pearl White)',
        'Đen (Nera Black)',
        'Xám (Platinum / Selenium Grey)',
        'Xanh Biển (Obsession / Emerald Blue)',
        'Cam (Metallic Copper)',
        'Đỏ (Sensation Red)',
      ];
    }

    if (b === 'BMW') {
      if (n.includes('320i') || n.includes('330i') || n.includes('430') || n.includes('z4')) {
        return [
          'Trắng (Alpine / Mineral White)',
          'Đen (Black Sapphire)',
          'Xám (Skyscraper / Brooklyn Grey)',
          'Xanh Biển (Portimao Blue)',
          'Đỏ (Melbourne Red)',
        ];
      }
      return [
        'Trắng (Mineral White)',
        'Đen (Black Sapphire)',
        'Xám (Sophisto / Brooklyn / Oxide Grey)',
        'Bạc (Space Silver)',
        'Xanh Biển (Phytonic / Arctic Race Blue)',
        'Đỏ (Aventurine Red)',
      ];
    }

    if (b === 'MINI') {
      return [
        'Trắng (Nanuq / Pepper White)',
        'Đen (Midnight Black)',
        'Xám (Moonwalk Grey)',
        'Xanh Rêu (British Racing Green)',
        'Xanh Biển (Island Blue)',
        'Đỏ (Chili Red)',
        'Vàng (Zesty Yellow)',
      ];
    }

    return ['Trắng', 'Đen', 'Xanh Đen', 'Đỏ', 'Vàng', 'Xanh Biển', 'Xám', 'Bạc', 'Nâu', 'Cam', 'Khác'];
  }

  function getBaseColorGroup(color) {
    const c = (color || '').trim().toLowerCase();
    if (!c || c.startsWith('trắng')) return 'Trắng';
    if (c.startsWith('xanh đen')) return 'Xanh Đen';
    if (c.startsWith('đen')) return 'Đen';
    if (c.startsWith('đỏ')) return 'Đỏ';
    if (c.startsWith('vàng')) return 'Vàng';
    if (c.startsWith('xanh biển')) return 'Xanh Biển';
    if (c.startsWith('xanh')) return 'Xanh';
    if (c.startsWith('xám')) return 'Xám';
    if (c.startsWith('bạc')) return 'Bạc';
    if (c.startsWith('nâu')) return 'Nâu';
    if (c.startsWith('cam')) return 'Cam';
    return 'Khác';
  }

  function getColorAdjustment(brand, color) {
    const group = getBaseColorGroup(color);
    const label = (color || group).trim();
    if (brand === 'BMW' || brand === 'MINI') {
      if (!color || group === 'Trắng' || group === 'Đen') return { amount: 0, desc: `${label} (Tiêu chuẩn - 0 đ)` };
      if (group === 'Đỏ') return { amount: -100000000, desc: `${label} (-100.000.000 đ)` };
      return { amount: -20000000, desc: `${label} (-20.000.000 đ)` };
    }
    if (brand === 'MAZDA') {
      if (!color || group === 'Trắng' || group === 'Xanh Đen' || group === 'Đỏ') {
        return { amount: 0, desc: `${label} (Màu phổ thông - 0 đ)` };
      }
      return { amount: -10000000, desc: `${label} (-10.000.000 đ)` };
    }
    if (!color || group === 'Trắng') return { amount: 0, desc: `${label} (Tiêu chuẩn - 0 đ)` };
    return { amount: -10000000, desc: `${label} (-10.000.000 đ)` };
  }

  function showValidationAlert(msg, type = 'danger') {
    const box = $('validationAlert');
    if (!msg) {
      box.classList.add('hidden');
      box.textContent = '';
      return;
    }
    box.className = `alert alert-${type}`;
    box.textContent = msg;
  }

  let lastSyncedVinModelId = null;

  function syncColorOptionsForModel(model) {
    const colorSelect = $('colorSelect');
    const prevGroup = getBaseColorGroup(colorSelect.value);
    const colors = getColorsForModel(model);

    colorSelect.innerHTML = '';
    colors.forEach((c) => {
      const opt = document.createElement('option');
      opt.value = c;
      opt.textContent = c;
      colorSelect.appendChild(opt);
    });

    const matchSameGroup = colors.find((c) => getBaseColorGroup(c) === prevGroup);
    colorSelect.value = matchSameGroup || colors[0];
  }

  function syncVinOptionsForModel(model) {
    if (!model || lastSyncedVinModelId === model.id) return;
    lastSyncedVinModelId = model.id;
    syncColorOptionsForModel(model);

    const vinSelect = $('vinSelect');
    const prevVin = vinSelect.value;
    const allVins = ['26', '25', '24', '23', '22', '21'];
    const isE4 = model.name.trim().endsWith('E4');

    const validVins = allVins.filter((v) => {
      if (isE4 && Number(v) >= 25) return false;
      const rate = model.tlt ? model.tlt[v] : null;
      return rate !== null && rate !== undefined;
    });

    vinSelect.innerHTML = '';
    if (validVins.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = '-- Không có năm áp dụng --';
      vinSelect.appendChild(opt);
      return;
    }

    validVins.forEach((v) => {
      const opt = document.createElement('option');
      opt.value = v;
      opt.textContent = `20${v} (Vin ${v})`;
      vinSelect.appendChild(opt);
    });

    if (validVins.includes(prevVin)) {
      vinSelect.value = prevVin;
    } else if (validVins.includes('25')) {
      vinSelect.value = '25';
    } else {
      vinSelect.value = validVins[0];
    }
  }

  function calculateValuation() {
    const model = state.data.models.find((m) => m.id === state.selectedModelId);
    if (model) syncVinOptionsForModel(model);
    const vin = $('vinSelect').value;
    const color = $('colorSelect').value;
    const odo = Math.max(0, Number($('odoInput').value) || 0);
    const marginRatio = model ? getBrandMarginRatio(model.brand) : 1.05;
    const capitalRate = Math.max(0, Number(state.settings.capitalRate) || 6);
    const odoRate = Math.max(0, Number(state.settings.odoRate) || 1000);

    if (!model) {
      $('selectedBrandBadge').textContent = '-';
      setZeroOutputs();
      renderMarketTable(null);
      renderInternalTable(null);
      return;
    }

    $('selectedBrandBadge').textContent = model.brand;
    $('bdModel').textContent = model.name;
    $('bdVin').textContent = '20' + vin;
    $('bdOdoKm').textContent = fmtNum(odo);
    $('bdColor').textContent = color;
    updateCarPreview(model, vin, color, odo);

    const trimmedName = model.name.trim();
    if (trimmedName.endsWith('E4') && Number(vin) >= 25) {
      showValidationAlert('Cảnh báo: Phiên bản tiêu chuẩn khí thải E4 không áp dụng cho đời xe Vin 20' + vin + ' ("Sai đời xe").');
      setZeroOutputs();
      renderMarketTable(model);
      renderInternalTable(model);
      return;
    }

    const priceVin = model.prices ? model.prices[vin] : null;
    const refPrice = model.refPrice;
    let basePrice = 0;
    let priceSource = '';

    if (priceVin && priceVin > 0 && refPrice && priceVin < refPrice) {
      basePrice = priceVin;
      priceSource = `Giá năm 20${vin}`;
    } else if (refPrice && refPrice > 0) {
      basePrice = refPrice;
      priceSource = 'Giá tham chiếu TC';
    } else if (priceVin && priceVin > 0) {
      basePrice = priceVin;
      priceSource = `Giá năm 20${vin}`;
    }

    if (!basePrice) {
      showValidationAlert('KHÔNG CÓ GIÁ THAM KHẢO');
      setZeroOutputs();
      renderMarketTable(model);
      renderInternalTable(model);
      return;
    }

    const tltRate = model.tlt ? model.tlt[vin] : null;
    if (tltRate === null || tltRate === undefined) {
      showValidationAlert('KHÔNG CÓ GIÁ THAM KHẢO', 'warning');
      setZeroOutputs();
      renderMarketTable(model);
      renderInternalTable(model);
      return;
    }

    showValidationAlert(null);

    const tltDeduction = basePrice * tltRate;
    const afterTlt = basePrice * (1 - tltRate);
    const odoDeduction = odo * odoRate;
    const colorInfo = getColorAdjustment(model.brand, color);
    const formulaValue = Math.max(0, afterTlt - odoDeduction + colorInfo.amount);
    const isBmw = (model.brand || '').toUpperCase() === 'BMW';

    let buyPriceMin = 0;
    let buyPriceMax = 0;
    let buyPrice = 0;
    let sellPrice = 0;
    let roomMin = 0;
    let roomMax = 0;
    let room = 0;
    let hasBuyRange = false;
    let buyBandPct = 0;
    let grossMarginPct = 0;

    if (isBmw) {
      const rawBand = Number(state.settings.bmwBuyBandPct);
      buyBandPct = Number.isFinite(rawBand) ? Math.max(0, Math.min(50, rawBand)) : 3;
      const rawGross = Number(state.settings.bmwGrossMarginPct);
      grossMarginPct = Number.isFinite(rawGross) ? Math.max(0, Math.min(100, rawGross)) : 5;

      buyPriceMax = roundThousand(formulaValue);
      buyPriceMin = roundThousand(buyPriceMax * (1 - buyBandPct / 100));
      buyPrice = buyPriceMax;
      hasBuyRange = buyBandPct > 0 && buyPriceMin < buyPriceMax;
      sellPrice = roundThousand(buyPriceMax * (1 + grossMarginPct / 100));
      roomMin = roundThousand(sellPrice - buyPriceMax - (buyPriceMax * (capitalRate / 100)) / 12);
      roomMax = roundThousand(sellPrice - buyPriceMin - (buyPriceMin * (capitalRate / 100)) / 12);
      room = roomMin;
    } else {
      sellPrice = formulaValue;
      buyPrice = roundThousand(sellPrice / marginRatio);
      buyPriceMin = buyPrice;
      buyPriceMax = buyPrice;
      room = roundThousand(sellPrice - buyPrice - (buyPrice * (capitalRate / 100)) / 12);
      roomMin = room;
      roomMax = room;
    }

    const resBuyEl = $('resBuyPrice');
    if (hasBuyRange) {
      resBuyEl.classList.add('kpi-value-range');
      resBuyEl.innerHTML = '<span>' + escapeHtml(fmtVND(buyPriceMin)) + '</span><span>→ ' + escapeHtml(fmtVND(buyPriceMax)) + '</span>';
      $('resBuySub').textContent = `Khoảng mua (-${buyBandPct}% đến giá công thức)`;
    } else {
      resBuyEl.classList.remove('kpi-value-range');
      resBuyEl.textContent = fmtVND(buyPrice);
      $('resBuySub').textContent = isBmw ? 'Theo công thức trượt giá, ODO & màu' : 'Làm tròn hàng nghìn';
    }

    $('resSellPrice').textContent = fmtVND(sellPrice);
    $('resSellSub').textContent = isBmw ? `Giá mua trần + ${grossMarginPct}% biên lợi nhuận` : 'Sau trượt giá, ODO & màu';
    $('resRoom').textContent = fmtVND(room);
    $('resRoomSub').textContent = (isBmw && hasBuyRange)
      ? `Tối đa ${fmtVND(roomMax)} (đã trừ vốn 1T)`
      : 'Đã trừ chi phí vốn 1 tháng';

    $('bdPriceSource').textContent = priceSource;
    $('bdBasePrice').textContent = fmtVND(basePrice);
    $('bdTltPct').textContent = (tltRate * 100).toFixed(1).replace(/\.0$/, '') + '%';
    $('bdTltAmount').textContent = '-' + fmtVND(tltDeduction);
    $('bdOdoAmount').textContent = '-' + fmtVND(odoDeduction);
    $('bdColorAmount').textContent = colorInfo.amount === 0 ? '0 đ' : fmtVND(colorInfo.amount);
    $('bdColorAmount').className = 'text-right ' + (colorInfo.amount < 0 ? 'text-danger' : '');

    state.lastResult = {
      model,
      vin,
      color,
      odo,
      marginRatio,
      capitalRate,
      priceSource,
      basePrice,
      tltRate,
      tltDeduction,
      odoDeduction,
      colorInfo,
      isBmw,
      hasBuyRange,
      buyBandPct,
      grossMarginPct,
      buyPriceMin,
      buyPriceMax,
      sellPrice,
      buyPrice,
      roomMin,
      roomMax,
      room,
    };

    renderMarketTable(model);
    renderInternalTable(model);
  }

  function getCarImageSlug(model) {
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

  function updateCarPreview(model, vin, color, odo) {
    const card = $('carPreviewCard');
    if (!model) {
      card.classList.add('hidden');
      return;
    }
    card.classList.remove('hidden');
    $('previewBrandTag').textContent = model.brand;
    $('previewModelTitle').textContent = model.name;
    $('previewSpecs').textContent = `Đời 20${vin} • Màu ${color} • ODO ${fmtNum(odo)} km`;

    if (window.ThacoCloud && !loadedImageModels.has(model.id)) {
      loadedImageModels.add(model.id);
      window.ThacoCloud.loadImagesForModel(model.id)
        .then((imgs) => {
          if (imgs && Object.keys(imgs).length > 0) {
            state.data.customImages = { ...(state.data.customImages || {}), ...imgs };
            if (state.selectedModelId === model.id) {
              updateCarPreview(model, vin, color, odo);
            }
          }
        })
        .catch((err) => console.warn('Load car image error:', err));
    }

    const img = $('carPreviewImg');
    const customMap = state.data.customImages || {};
    const colorGroup = getBaseColorGroup(color);
    const customByColor = customMap[`${model.id}|${color}`] || customMap[`${model.id}|${colorGroup}`];
    const customDefault = customMap[`${model.id}|ALL`];
    const slug = getCarImageSlug(model);
    const fallbackSvg = 'data:image/svg+xml;utf8,' + encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="252" viewBox="0 0 420 252"><rect width="420" height="252" fill="#e8f0fe"/><text x="50%" y="46%" dominant-baseline="middle" text-anchor="middle" font-family="Segoe UI,sans-serif" font-size="20" font-weight="700" fill="#0f3d7a">${model.brand}</text><text x="50%" y="58%" dominant-baseline="middle" text-anchor="middle" font-family="Segoe UI,sans-serif" font-size="13" fill="#475569">${model.name.slice(0, 32)}</text></svg>`
    );

    img.onerror = () => {
      img.onerror = null;
      img.src = fallbackSvg;
    };
    img.src = customByColor || customDefault || (slug ? `assets/cars/${slug}.jpg` : fallbackSvg);
    img.alt = model.name;
  }

  function setZeroOutputs() {
    $('resBuyPrice').classList.remove('kpi-value-range');
    $('resBuyPrice').textContent = '0 đ';
    $('resBuySub').textContent = 'Làm tròn hàng nghìn';
    $('resSellPrice').textContent = '0 đ';
    $('resSellSub').textContent = 'Sau trượt giá, ODO & màu';
    $('resRoom').textContent = '0 đ';
    $('resRoomSub').textContent = 'Đã trừ chi phí vốn 1 tháng';
    $('bdPriceSource').textContent = '-';
    $('bdBasePrice').textContent = '0 đ';
    $('bdTltPct').textContent = 'N/A';
    $('bdTltAmount').textContent = '0 đ';
    $('bdOdoAmount').textContent = '0 đ';
    $('bdColorAmount').textContent = '0 đ';
    state.lastResult = null;
  }

  // Reference sub-tabs
  document.querySelectorAll('.subtab[data-subtab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.subtab[data-subtab]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const target = btn.dataset.subtab;
      $('subtab-market').classList.toggle('hidden', target !== 'market');
      $('subtab-internal').classList.toggle('hidden', target !== 'internal');
    });
  });

  function extractModelKey(name) {
    const tokens = (name || '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s.-]/gu, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 2 && !['kia', 'mazda', 'peugeot', 'bmw', 'bwm', 'new', 'all', 'the'].includes(t));
    return tokens[0] || '';
  }

  function renderMarketTable(model) {
    const tbody = $('marketTableBody');
    if (!model || !state.data.market || state.data.market.length === 0) {
      $('marketCountBadge').textContent = '0';
      tbody.innerHTML = '<tr><td colspan="6" class="empty-cell">Không có dữ liệu thị trường tham khảo</td></tr>';
      return;
    }

    const key = extractModelKey(model.name);
    const matches = state.data.market
      .filter((item) => {
        if (item.brand !== model.brand && !(model.brand === 'JEEP / RAM')) return false;
        if (!key) return true;
        return item.model.toLowerCase().includes(key);
      })
      .slice(0, 30);

    $('marketCountBadge').textContent = matches.length;
    if (matches.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="empty-cell">Chưa có tin rao khớp với dòng xe này</td></tr>';
      return;
    }

    tbody.innerHTML = matches
      .map(
        (m) => `
      <tr>
        <td><span class="brand-badge">${escapeHtml(m.source)}</span></td>
        <td>${escapeHtml(m.model)}</td>
        <td>${m.vin ? '20' + escapeHtml(String(m.vin).replace(/[\[\]]/g, '')) : '-'}</td>
        <td>${m.odo ? fmtNum(m.odo) + ' km' : '-'}</td>
        <td>${escapeHtml(m.color || '-')}</td>
        <td class="text-right font-medium">${fmtVND(m.price)}</td>
      </tr>`
      )
      .join('');
  }

  function renderInternalTable(model) {
    const tbody = $('internalTableBody');
    const list = state.data.internalHistory || [];
    if (!model || list.length === 0) {
      $('internalCountBadge').textContent = '0';
      tbody.innerHTML = '<tr><td colspan="5" class="empty-cell">Không có dữ liệu giao dịch nội bộ</td></tr>';
      return;
    }

    const key = extractModelKey(model.name);
    const targetYear = String($('vinSelect')?.value || '').trim();
    const fullTargetYear = targetYear.length === 2 ? '20' + targetYear : targetYear;
    const targetColorRaw = String($('colorSelect')?.value || '').toLowerCase();
    const targetOdo = Math.max(0, Number($('odoInput')?.value) || 0);

    const normText = (s) => String(s || '').toLowerCase().normalize('NFC');
    const getBaseColor = (c) => {
      const s = normText(c);
      const colors = ['trắng', 'đen', 'đỏ', 'xám', 'bạc', 'xanh', 'nâu', 'vàng', 'cam', 'tím'];
      return colors.find((col) => s.includes(col)) || s.split('(')[0].trim();
    };
    const targetBaseColor = getBaseColor(targetColorRaw);

    const getVersionTokens = (name) => {
      const cleaned = normText(name)
        .replace(/\b(kia|mazda|peugeot|bmw|mini|jeep|ram|new|all\s*new)\b/g, ' ')
        .replace(key ? new RegExp(key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi') : /$^/, ' ')
        .replace(/[()\[\]\-\/]/g, ' ');
      return cleaned.split(/\s+/).filter((t) => t.length >= 2);
    };
    const targetTokens = getVersionTokens(model.name);

    const scoreItem = (item) => {
      let score = 0;
      const hay = normText((item.line || '') + ' ' + (item.variant || ''));
      if (targetTokens.length > 0) {
        let hit = 0;
        targetTokens.forEach((tk) => {
          if (hay.includes(tk)) hit++;
        });
        if (hit === targetTokens.length) score += 1000;
        else if (hit > 0) score += hit * 200;
      }
      const itemYear = String(item.year || '').trim();
      if (fullTargetYear && itemYear === fullTargetYear) {
        score += 300;
      } else if (fullTargetYear && /^\d{4}$/.test(itemYear)) {
        const diffY = Math.abs(Number(itemYear) - Number(fullTargetYear));
        if (diffY === 1) score += 150;
        else if (diffY === 2) score += 60;
      }
      if (targetBaseColor && item.color && getBaseColor(item.color) === targetBaseColor) {
        score += 120;
      }
      if (targetOdo > 0 && item.odo > 0) {
        score += Math.max(0, 50 - Math.abs(Number(item.odo) - targetOdo) / 2000);
      }
      return score;
    };

    const matches = list
      .filter((item) => {
        if (item.brand !== model.brand) return false;
        if (!key) return true;
        const hay = (item.line + ' ' + item.variant).toLowerCase();
        return hay.includes(key);
      })
      .map((item, idx) => ({ item, idx, score: scoreItem(item) }))
      .sort((a, b) => (b.score - a.score) || (a.idx - b.idx))
      .slice(0, 40)
      .map((x) => ({ ...x.item, _matchScore: x.score }));

    $('internalCountBadge').textContent = matches.length;
    if (matches.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" class="empty-cell">Chưa có giao dịch nội bộ khớp với dòng xe này</td></tr>';
      return;
    }

    tbody.innerHTML = matches
      .map(
        (h) => `
      <tr>
        <td>
          <strong>${escapeHtml(h.company || '-')}</strong><br/>
          <span class="muted">${escapeHtml(h.showroom || '-')}</span>
        </td>
        <td>
          ${escapeHtml(h.variant || h.line)}<br/>
          <span class="muted">${escapeHtml(h.type || '-')}</span>
        </td>
        <td>
          ${escapeHtml(h.year || '-')} / ${escapeHtml(h.color || '-')}<br/>
          <span class="muted">${h.odo ? fmtNum(h.odo) + ' km' : '-'}</span>
        </td>
        <td class="text-right font-medium text-danger">${h.buyPrice ? fmtVND(h.buyPrice) : '-'}</td>
        <td>${escapeHtml(h.time || '-')}</td>
      </tr>`
      )
      .join('');
  }

  // Save History
  $('btnSaveHistory').addEventListener('click', () => {
    if (!state.lastResult) {
      alert('Vui lòng chọn dòng xe và đời xe hợp lệ trước khi lưu!');
      return;
    }
    const r = state.lastResult;
    const entry = {
      id: Date.now().toString(36),
      createdAt: new Date().toLocaleString('vi-VN'),
      custName: 'Khách lẻ',
      custPhone: '',
      plateVin: '',
      appraiserName: 'THACO AUTO',
      note: '',
      brand: r.model.brand,
      modelId: r.model.id,
      modelName: r.model.name,
      vin: r.vin,
      color: r.color,
      odo: r.odo,
      basePrice: r.basePrice,
      priceSource: r.priceSource,
      tltRate: r.tltRate,
      tltDeduction: r.tltDeduction,
      odoDeduction: r.odoDeduction,
      colorAdj: r.colorInfo.amount,
      colorDesc: r.colorInfo.desc,
      sellPrice: r.sellPrice,
      buyPrice: r.buyPrice,
      buyPriceMin: r.buyPriceMin,
      buyPriceMax: r.buyPriceMax,
      buyBandPct: r.buyBandPct,
      grossMarginPct: r.grossMarginPct,
      room: r.room,
      roomMin: r.roomMin,
      roomMax: r.roomMax,
    };
    state.history.unshift(entry);
    saveHistory();
    renderHistoryTable();
    if (window.ThacoCloud) {
      window.ThacoCloud.addHistoryItem(entry).catch((err) => console.warn('Cloud history error:', err));
    }
    alert('Đã lưu kết quả định giá vào lịch sử!');
  });

  // Copy Quick Quote (Zalo)
  $('btnCopyQuote').addEventListener('click', async () => {
    if (!state.lastResult) {
      alert('Vui lòng chọn dòng xe và đời xe hợp lệ trước khi copy báo giá!');
      return;
    }
    const r = state.lastResult;
    const roomStr = r.hasBuyRange ? `${fmtNum(r.roomMin)} – ${fmtVND(r.roomMax)}` : fmtVND(r.room);
    const lines = [
      `🚗 BÁO GIÁ ĐỊNH GIÁ XE QSD - THACO AUTO`,
      `• Dòng xe: ${r.model.name} (${r.model.brand})`,
      `• Đời xe: 20${r.vin} | Màu: ${r.color} | ODO: ${fmtNum(r.odo)} km`,
      `👉 Giá mua vào đề xuất: ${fmtBuyRangeText(r)}`,
      `• Giá bán dự kiến: ${fmtVND(r.sellPrice)} (Room: ${roomStr})`,
    ];

    const text = lines.join('\n');
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    const btn = $('btnCopyQuote');
    const orig = btn.textContent;
    btn.textContent = 'Đã copy báo giá!';
    setTimeout(() => { btn.textContent = orig; }, 2000);
  });

  // Print / Export PDF
  $('btnPrintPdf').addEventListener('click', () => {
    if (!state.lastResult) {
      alert('Vui lòng chọn dòng xe và đời xe hợp lệ trước khi in phiếu!');
      return;
    }
    const r = state.lastResult;
    populatePrintSheet({
      createdAt: new Date().toLocaleString('vi-VN'),
      code: 'DG-' + new Date().toISOString().slice(2, 10).replace(/-/g, ''),
      custName: 'Khách hàng',
      custPhone: '-',
      plateVin: '-',
      appraiserName: 'THACO AUTO',
      note: '',
      brand: r.model.brand,
      modelName: r.model.name,
      vin: r.vin,
      odo: r.odo,
      color: r.color,
      priceSource: r.priceSource,
      basePrice: r.basePrice,
      tltRate: r.tltRate,
      tltDeduction: r.tltDeduction,
      odoDeduction: r.odoDeduction,
      colorDesc: r.colorInfo.desc,
      colorAdj: r.colorInfo.amount,
      sellPrice: r.sellPrice,
      buyPrice: r.buyPrice,
      buyPriceMin: r.buyPriceMin,
      buyPriceMax: r.buyPriceMax,
      room: r.room,
      roomMin: r.roomMin,
      roomMax: r.roomMax,
    });
    window.print();
  });

  function populatePrintSheet(item) {
    $('printShowroom').textContent = 'Đơn vị thực hiện: ' + (item.appraiserName || 'THACO AUTO');
    $('printDate').textContent = item.createdAt;
    $('printCode').textContent = item.code || item.id || '-';
    $('printCustName').textContent = item.custName || '-';
    $('printCustPhone').textContent = item.custPhone || '-';
    $('printBrand').textContent = item.brand;
    $('printPlateVin').textContent = item.plateVin || '-';
    $('printModel').textContent = item.modelName;
    $('printVin').textContent = '20' + item.vin;
    $('printOdo').textContent = fmtNum(item.odo) + ' km';
    $('printColor').textContent = item.color;

    $('printPriceSource').textContent = item.priceSource;
    $('printBasePrice').textContent = fmtNum(item.basePrice);
    $('printTltDesc').textContent = `Tỷ lệ trượt giá ${(item.tltRate * 100).toFixed(1).replace(/\.0$/, '')}%`;
    $('printTltAmount').textContent = '-' + fmtNum(item.tltDeduction);
    $('printOdoDesc').textContent = `${fmtNum(item.odo)} km × ${fmtNum(state.settings.odoRate)} đ/km`;
    $('printOdoAmount').textContent = '-' + fmtNum(item.odoDeduction);
    $('printColorDesc').textContent = item.colorDesc || item.color;
    $('printColorAmount').textContent = item.colorAdj === 0 ? '0' : fmtNum(item.colorAdj);

    $('printSellPrice').textContent = fmtNum(item.sellPrice);
    if (item.buyPriceMin !== undefined && item.buyPriceMax !== undefined && item.buyPriceMin < item.buyPriceMax) {
      $('printBuyPrice').textContent = `${fmtNum(item.buyPriceMin)} – ${fmtNum(item.buyPriceMax)}`;
    } else {
      $('printBuyPrice').textContent = fmtNum(item.buyPrice);
    }
    if (item.roomMin !== undefined && item.roomMax !== undefined && item.roomMin < item.roomMax) {
      $('printRoom').textContent = `${fmtNum(item.roomMin)} – ${fmtNum(item.roomMax)}`;
    } else {
      $('printRoom').textContent = fmtNum(item.room);
    }
    $('printNote').textContent = item.note || 'Không có ghi chú thêm.';
  }

  // Export single Excel
  $('btnExportSingleExcel').addEventListener('click', () => {
    if (!state.lastResult) {
      alert('Vui lòng chọn dòng xe hợp lệ để xuất Excel!');
      return;
    }
    if (typeof XLSX === 'undefined') {
      alert('Chưa tải được thư viện xuất Excel.');
      return;
    }
    const r = state.lastResult;
    const rows = [
      ['PHIẾU ĐỊNH GIÁ SƠ BỘ XE QUA SỬ DỤNG - THACO AUTO'],
      ['Ngày lập', new Date().toLocaleString('vi-VN')],
      ['Đơn vị thực hiện', 'THACO AUTO'],
      [],
      ['Thương hiệu', r.model.brand],
      ['Dòng xe / Phiên bản', r.model.name],
      ['Đời xe (VIN)', '20' + r.vin],
      ['Số ODO (km)', r.odo],
      ['Màu xe', r.color],
      [],
      ['Hạng mục', 'Giá trị (VNĐ)'],
      ['Giá xe mới gốc (' + r.priceSource + ')', r.basePrice],
      ['Khấu hao trượt giá (' + (r.tltRate * 100).toFixed(1) + '%)', -r.tltDeduction],
      ['Khấu hao ODO', -r.odoDeduction],
      ['Điều chỉnh màu sắc', r.colorInfo.amount],
      ...(r.hasBuyRange
        ? [
            ['GIÁ BÁN DỰ KIẾN (+' + r.grossMarginPct + '%)', r.sellPrice],
            ['GIÁ MUA ĐỀ XUẤT - CẬN DƯỚI (-' + r.buyBandPct + '%)', r.buyPriceMin],
            ['GIÁ MUA ĐỀ XUẤT - TRẦN CÔNG THỨC', r.buyPriceMax],
            ['ROOM DỰ KIẾN (MUA TRẦN → CẬN DƯỚI)', fmtNum(r.roomMin) + ' - ' + fmtNum(r.roomMax)],
          ]
        : [
            ['GIÁ BÁN DỰ KIẾN', r.sellPrice],
            ['GIÁ MUA VÀO ĐỀ XUẤT', r.buyPrice],
            ['ROOM DỰ KIẾN', r.room],
          ]),
    ];
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = [{ wch: 34 }, { wch: 28 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Phieu_Dinh_Gia');
    const safeModel = r.model.name.replace(/[^a-zA-Z0-9]/g, '_').slice(0, 24);
    XLSX.writeFile(wb, `Phieu_Dinh_Gia_${safeModel}.xlsx`);
  });

  // History Tab
  $('historySearch').addEventListener('input', renderHistoryTable);

  function renderHistoryTable() {
    const q = $('historySearch').value.trim().toLowerCase();
    const filtered = state.history.filter(
      (h) =>
        !q ||
        h.custName.toLowerCase().includes(q) ||
        (h.plateVin || '').toLowerCase().includes(q) ||
        h.modelName.toLowerCase().includes(q)
    );
    const tbody = $('historyTableBody');
    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" class="empty-cell">Chưa có bản ghi định giá nào phù hợp.</td></tr>';
      return;
    }
    tbody.innerHTML = filtered
      .map(
        (h) => `
      <tr>
        <td>${escapeHtml(h.createdAt)}</td>
        <td>
          <strong>${escapeHtml(h.custName)}</strong><br/>
          <span class="muted">${escapeHtml(h.plateVin || h.custPhone || '-')}</span>
        </td>
        <td>
          <span class="brand-badge">${escapeHtml(h.brand)}</span>
          ${escapeHtml(h.modelName)}
        </td>
        <td>20${escapeHtml(h.vin)} / ${escapeHtml(h.color)}<br/><span class="muted">${fmtNum(h.odo)} km</span></td>
        <td class="text-right font-medium text-danger">${fmtBuyRangeText(h)}</td>
        <td class="text-right font-medium">${fmtVND(h.sellPrice)}</td>
        <td class="text-right text-success font-medium">${(h.roomMin !== undefined && h.roomMax !== undefined && h.roomMin < h.roomMax) ? `${fmtNum(h.roomMin)} – ${fmtVND(h.roomMax)}` : fmtVND(h.room)}</td>
        <td class="text-center">
          <button type="button" class="btn btn-outline btn-sm" data-print-id="${escapeHtml(h.id)}">In PDF</button>
          <button type="button" class="btn btn-danger-outline btn-sm" data-delete-id="${escapeHtml(h.id)}">Xóa</button>
        </td>
      </tr>`
      )
      .join('');
  }

  $('btnExportHistoryExcel').addEventListener('click', () => {
    if (state.history.length === 0) {
      alert('Chưa có lịch sử để xuất Excel!');
      return;
    }
    const header = [
      'Thời gian', 'Khách hàng', 'SĐT', 'Biển số / VIN', 'Showroom / CV',
      'Thương hiệu', 'Dòng xe', 'Đời (Vin)', 'Màu', 'ODO (km)',
      'Giá xe mới gốc', 'Tỷ lệ trượt (%)', 'Giá bán dự kiến', 'Giá mua đề xuất', 'Room', 'Ghi chú',
    ];
    const dataRows = state.history.map((h) => [
      h.createdAt, h.custName, h.custPhone, h.plateVin, h.appraiserName,
      h.brand, h.modelName, '20' + h.vin, h.color, h.odo,
      h.basePrice, Number((h.tltRate * 100).toFixed(1)), h.sellPrice,
      (h.buyPriceMin !== undefined && h.buyPriceMax !== undefined && h.buyPriceMin < h.buyPriceMax) ? `${fmtNum(h.buyPriceMin)} - ${fmtNum(h.buyPriceMax)}` : h.buyPrice,
      h.room, h.note,
    ]);
    const ws = XLSX.utils.aoa_to_sheet([header, ...dataRows]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Lich_Su_Dinh_Gia');
    XLSX.writeFile(wb, `Lich_Su_Dinh_Gia_THACO_${new Date().toISOString().slice(0, 10)}.xlsx`);
  });

  $('btnClearHistory').addEventListener('click', () => {
    if (state.history.length === 0) return;
    if (confirm('Bạn có chắc muốn xóa toàn bộ lịch sử định giá?')) {
      state.history = [];
      saveHistory();
      renderHistoryTable();
      if (window.ThacoCloud) {
        window.ThacoCloud.clearHistory().catch((err) => console.warn('Cloud clear history error:', err));
      }
    }
  });

  // Sell-Car Lead Modal (Netlify Forms + Local fallback)
  const leadDialog = $('sellLeadDialog');
  const closeLeadDialog = () => leadDialog.close();

  $('btnOpenSellLead').addEventListener('click', () => {
    const model = state.data.models.find((m) => m.id === state.selectedModelId);
    const vin = $('vinSelect').value;
    const color = $('colorSelect').value;
    const odo = Math.max(0, Number($('odoInput').value) || 0);

    $('leadCarModel').value = model ? `[${model.brand}] ${model.name}` : '-';
    $('leadCarSpecs').value = `Đời 20${vin} | Màu ${color} | ODO ${fmtNum(odo)} km`;
    $('leadSuggestedPrice').value = state.lastResult ? fmtBuyRangeText(state.lastResult) : 'Chưa có giá tham khảo';
    $('sellLeadStatus').classList.add('hidden');
    leadDialog.showModal();
  });

  $('btnCloseSellLead').addEventListener('click', closeLeadDialog);
  $('btnCancelSellLead').addEventListener('click', closeLeadDialog);

  $('sellLeadForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const statusBox = $('sellLeadStatus');
    const submitBtn = $('btnSubmitSellLead');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Đang gửi...';

    const formData = new FormData(form);
    const isLocal = location.protocol === 'file:' || location.hostname === '127.0.0.1' || location.hostname === 'localhost';

    try {
      if (!isLocal) {
        const res = await fetch('/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams(formData).toString(),
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        statusBox.className = 'alert alert-success';
        statusBox.textContent = 'Đã gửi thông tin liên hệ bán xe thành công! Bộ phận thu mua THACO AUTO sẽ liên hệ lại sớm nhất.';
      } else {
        const leads = JSON.parse(localStorage.getItem('thaco_qsd_leads_v1') || '[]');
        leads.unshift({
          createdAt: new Date().toLocaleString('vi-VN'),
          ...Object.fromEntries(formData.entries()),
        });
        localStorage.setItem('thaco_qsd_leads_v1', JSON.stringify(leads));
        statusBox.className = 'alert alert-success';
        statusBox.textContent = 'Đã ghi nhận thông tin bán xe (chế độ chạy cục bộ). Khi deploy lên Netlify và bật Form Notification, thông tin sẽ tự động gửi về Email Quản trị viên.';
      }
      form.reset();
    } catch (err) {
      statusBox.className = 'alert alert-danger';
      statusBox.textContent = 'Không gửi được thông tin lúc này (' + err.message + '). Vui lòng thử lại.';
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Gửi thông tin bán xe';
    }
  });

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  window.thacoApp = {
    printHistoryItem(id) {
      const item = state.history.find((h) => h.id === id);
      if (!item) return;
      populatePrintSheet(item);
      window.print();
    },
    deleteHistoryItem(id) {
      state.history = state.history.filter((h) => h.id !== id);
      saveHistory();
      renderHistoryTable();
      if (window.ThacoCloud) {
        window.ThacoCloud.deleteHistoryItem(id).catch((err) => console.warn('Cloud delete error:', err));
      }
    },
  };

  async function syncFromCloud() {
    if (!window.ThacoCloud) return;
    try {
      const [cloudMap, cloudHist, internalRefs] = await Promise.all([
        window.ThacoCloud.loadAllState(),
        window.ThacoCloud.loadHistory().catch(() => null),
        typeof window.ThacoCloud.loadInternalRefs === 'function'
          ? window.ThacoCloud.loadInternalRefs().catch(() => null)
          : Promise.resolve(null),
      ]);
      if (cloudMap) {
        if (cloudMap.models && Array.isArray(cloudMap.models.models)) {
          state.data.models = cloudMap.models.models;
          state.data.meta = cloudMap.models.meta || state.data.meta;
        }
        if (cloudMap.users && Array.isArray(cloudMap.users.allowedUsers)) {
          state.data.allowedUsers = cloudMap.users.allowedUsers;
        }
        if (cloudMap.settings) {
          state.data.settings = cloudMap.settings;
          state.settings = { ...state.settings, ...cloudMap.settings };
          localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(state.settings));
          if (cloudMap.settings.adminPass) {
            localStorage.setItem(STORAGE_ADMIN_PASS_KEY, cloudMap.settings.adminPass);
          }
        }
        try {
          localStorage.setItem(STORAGE_DATA_KEY, JSON.stringify({ ...state.data, customImages: {} }));
        } catch (err) {
          console.warn('localStorage write warning:', err);
        }
        renderModelList();
      }
      if (Array.isArray(internalRefs)) {
        state.data.internalHistory = internalRefs;
        if (state.lastResult && state.lastResult.model) {
          renderInternalTable(state.lastResult.model);
        }
      }
      if (Array.isArray(cloudHist)) {
        state.history = cloudHist;
        saveHistory();
        renderHistoryTable();
      }
    } catch (e) {
      console.warn('Đang dùng dữ liệu cục bộ (không kết nối được Cloud):', e);
    }
  }

  const cloudSyncPromise = syncFromCloud();
  if (window.self !== window.top && $('btnUserLogout')) {
    $('btnUserLogout').classList.add('hidden');
  }
  const applyParentAuthUser = (authUser) => {
    if (!authUser || (!authUser.email && !authUser.username)) return;
    sessionStorage.setItem(SESSION_USER_KEY, JSON.stringify({
      username: authUser.email || authUser.username,
      fullName: authUser.fullName || authUser.email || authUser.username,
      role: (authUser.role === 'ADMIN' || authUser.role === 'admin') ? 'admin' : 'user',
      companyId: authUser.companyId,
      companyName: authUser.companyName
    }));
    checkUserAuth();
  };
  window.addEventListener('message', (event) => {
    if (event.origin !== window.location.origin) return;
    if (event.data && event.data.type === 'VALUATION_AUTH_USER') {
      applyParentAuthUser(event.data.user);
    }
  });
  if (window.self !== window.top && window.parent) {
    window.parent.postMessage({ type: 'VALUATION_READY' }, window.location.origin);
  }
  if (window.ThacoCloud && typeof window.ThacoCloud.getCurrentAuthUser === 'function') {
    window.ThacoCloud.getCurrentAuthUser().then((authUser) => {
      if (authUser && authUser.email) applyParentAuthUser(authUser);
    }).catch(() => {});
  }
  $('historyTableBody').addEventListener('click', (e) => {
    const printBtn = e.target.closest('[data-print-id]');
    if (printBtn) {
      window.thacoApp.printHistoryItem(printBtn.dataset.printId);
      return;
    }
    const delBtn = e.target.closest('[data-delete-id]');
    if (delBtn) {
      window.thacoApp.deleteHistoryItem(delBtn.dataset.deleteId);
    }
  });
  if ($('btnTransferToSellLead')) {
    $('btnTransferToSellLead').addEventListener('click', () => {
      const r = state.lastResult;
      const model = r ? r.model : state.data.models.find((m) => m.id === state.selectedModelId);
      if (!model) {
        alert('Vui lòng chọn dòng xe và tính định giá trước khi chuyển sang Khách hàng.');
        return;
      }
      const vin = String($('vinSelect').value || '').trim();
      const yearNum = vin.length === 2 ? Number('20' + vin) : Number(vin) || '';
      const odo = Math.max(0, Number($('odoInput').value) || 0);
      const color = String($('colorSelect').value || '').trim();
      const buyVnd = r ? Number(r.buyPrice || 0) : 0;
      const sellVnd = r ? Number(r.sellPrice || 0) : 0;
      const roundMil = (v) => (v > 0 ? Math.round((v / 1e6) * 10) / 10 : '');
      const payload = {
        brand: model.brand || '',
        model: model.name || '',
        year: yearNum ? String(yearNum) : '',
        color,
        odo: odo || '',
        buyPriceMil: roundMil(buyVnd),
        marketPriceMil: roundMil(sellVnd),
        note: r
          ? `Định giá nhanh: Đề xuất mua ${fmtBuyRangeText(r)} | Giá bán dự kiến ${fmtVND(sellVnd)} | Room ${fmtVND(r.room || 0)}`
          : ''
      };
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'VALUATION_TO_SELL_LEAD', payload }, window.location.origin);
      } else {
        alert('Vui lòng mở tính năng này bên trong ứng dụng Quản Trị Xe QSD để tạo phiếu Khách hàng.');
      }
    });
  }
  checkUserAuth();
  saveHistory();
  renderModelList();
  renderHistoryTable();
})();
