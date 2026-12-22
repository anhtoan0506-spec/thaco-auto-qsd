// THACO AUTO V2.1 — Executive 25-Col Report + Real-time Dashboard + Isolated Company Portals
(function () {
  const now = new Date();
  const ui = {
    adminTab: 'dashboard', // 'dashboard' | 'report' | 'profit' | 'ledger' | 'users' | 'settings'
    adminActingCompanyId: null, // When Admin switches to operate a specific provincial company
    companyTab: 'entry', // 'entry' | 'dashboard' | 'report'
    reportSubTab: 'realtime', // 'realtime' | 'plan' | 'actual'
    expandedBrands: {}, // { KIA: true, ... }
    ledgerSubTab: 'all',
    authMode: 'login', // 'login' | 'register'
    entryLimit: 100,
    reportDate: {
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      day: now.getDate()
    },
    manualDateOverride: false,
    lastAutoDateKey: `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`,
    dashboardMonth: now.getMonth() + 1, // 'ALL' | 1..12
    targetEditor: {
      year: 2027,
      companyId: 'CO-01',
      showroom: '',
      month: 1,
      collapsedBrands: new Set()
    },
    filters: {
      companyId: 'ALL',
      month: 'ALL',
      search: '',
      ledgerYear: 'ALL',
      ledgerMonth: 'ALL',
      ledgerSource: 'ALL',
      ledgerStatus: 'ALL',
      ledgerModel: 'ALL',
      ledgerSearch: '',
      profitYear: 'ALL',
      profitMonth: 'ALL',
      profitSearch: '',
      entryYear: 'ALL',
      entryMonth: 'ALL',
      entryShowroom: 'ALL',
      entryStatus: 'ALL',
      entryCustomerType: 'ALL',
      internalSearch: '',
      internalCompany: 'ALL',
      internalWebStatus: 'ALL',
      inventoryViewTab: 'internal'
    }
  };

  const SVG_ICONS = {
    dashboard: '<svg class="ico" viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/></svg>',
    report: '<svg class="ico" viewBox="0 0 24 24"><path d="M3 3v18h18"/><path d="M7 16v-4"/><path d="M12 16V8"/><path d="M17 16v-6"/></svg>',
    targets: '<svg class="ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/></svg>',
    profit: '<svg class="ico" viewBox="0 0 24 24"><path d="M12 2v20"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>',
    ledger: '<svg class="ico" viewBox="0 0 24 24"><path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h10"/></svg>',
    users: '<svg class="ico" viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/></svg>',
    settings: '<svg class="ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4"/></svg>',
    entry: '<svg class="ico" viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    internalInv: '<svg class="ico" viewBox="0 0 24 24"><path d="M3 13l2-5h14l2 5"/><rect x="2" y="13" width="20" height="6" rx="2"/><circle cx="7" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/></svg>',
    guide: '<svg class="ico" viewBox="0 0 24 24"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
    valuation: '<svg class="ico" viewBox="0 0 24 24"><path d="M12 1v22"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>'
  };

  function normalizeSearchText(s) {
    return String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtNum(n) {
    return Number(n || 0).toLocaleString('vi-VN');
  }

  function fmtCell(n) {
    const v = Number(n || 0);
    return v === 0 ? '' : v.toLocaleString('vi-VN');
  }

  function fmtMoney(n) {
    const val = Number(n || 0);
    if (!val) return '0 tr';
    return `${val.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tr`;
  }

  function statusBadge(status) {
    const s = String(status || '').trim().toUpperCase();
    if (!s) return '<span class="badge badge-slate">—</span>';
    if (s === 'BOOKING' || s === 'ĐÃ XHĐ') return `<span class="badge badge-green">${esc(s)}</span>`;
    if (s.includes('GDTD')) return `<span class="badge badge-amber">${esc(s)}</span>`;
    if (s.includes('KHQT')) return `<span class="badge badge-blue">${esc(s)}</span>`;
    if (s === 'FAIL') return `<span class="badge badge-red">FAIL</span>`;
    return `<span class="badge badge-slate">${esc(s)}</span>`;
  }

  function toast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s';
      setTimeout(() => el.remove(), 260);
    }, 3600);
  }

  function getCurrentUser() {
    return window.AppStore.getCurrentUser();
  }

  function getRegionFilterForUser(user) {
    if (!user || user.role !== 'REGION_ADMIN') return null;
    if (user.companyId === 'REGION_NORTH') return 'PHÍA BẮC';
    if (user.companyId === 'REGION_SOUTH') return 'PHÍA NAM';
    return null;
  }

  function getActiveCompany(state) {
    const user = getCurrentUser();
    if (!user) return null;
    if (user.role === 'ADMIN' || user.role === 'REGION_ADMIN') {
      if (!ui.adminActingCompanyId) return null;
      return state.companies.find((c) => c.id === ui.adminActingCompanyId) || null;
    }
    return state.companies.find((c) => c.id === user.companyId) || state.companies[0];
  }

  function isAdminActingAsCompany(user) {
    return Boolean(user && (user.role === 'ADMIN' || user.role === 'REGION_ADMIN') && ui.adminActingCompanyId);
  }

  function getScopedLeads(state) {
    const user = getCurrentUser();
    if (!user) return [];
    if ((user.role === 'ADMIN' || user.role === 'REGION_ADMIN') && ui.adminActingCompanyId) {
      return window.Analytics.filterLeads(state.leads, {
        companyId: ui.adminActingCompanyId,
        month: ui.filters.month
      });
    }
    if (user.role === 'REGION_ADMIN') {
      const regionCompanies = window.AppStore.getRegionCompaniesForUser(user);
      const allowedIds = new Set(regionCompanies.map((c) => c.id));
      const regionLeads = state.leads.filter((l) => allowedIds.has(l.companyId));
      return window.Analytics.filterLeads(regionLeads, {
        companyId: (ui.filters.companyId && ui.filters.companyId !== 'ALL' && allowedIds.has(ui.filters.companyId)) ? ui.filters.companyId : 'ALL',
        month: ui.filters.month
      });
    }
    if (user.role === 'COMPANY_SUB') {
      // STRICT TVBH ISOLATION: chỉ thấy & sửa đúng khách hàng do chính tài khoản TVBH đó nhập
      const ownLeads = state.leads.filter((l) => l.companyId === user.companyId && window.AppStore.isLeadOwnedByUser(l, user));
      return window.Analytics.filterLeads(ownLeads, {
        companyId: user.companyId,
        month: ui.filters.month
      });
    }
    if (user.role !== 'ADMIN') {
      // STRICT ISOLATION: Company Admin / Main sees all leads of their own provincial company
      return window.Analytics.filterLeads(state.leads, {
        companyId: user.companyId,
        month: ui.filters.month
      });
    }
    return window.Analytics.filterLeads(state.leads, {
      companyId: ui.filters.companyId,
      month: ui.filters.month
    });
  }

  // ---------- AUTH SCREEN ----------
  function showAuthAlert(msg, type) {
    const el = document.getElementById('auth-alert');
    if (!el) return;
    if (!msg) { el.hidden = true; return; }
    el.textContent = msg;
    el.className = `auth-alert ${type || 'error'}`;
    el.hidden = false;
  }

  function renderAuthScreen(state) {
    const loginComp = document.getElementById('login-company');
    const regComp = document.getElementById('reg-company');
    const prevLogin = loginComp.value;
    const prevReg = regComp.value;

    const regionOptsHtml = `
      <option value="REGION_NORTH">MIỀN BẮC (10 Công ty Phía Bắc)</option>
      <option value="REGION_SOUTH">MIỀN NAM (11 Công ty Phía Nam)</option>
    `;
    const compListHtml = state.companies.map((c) =>
      `<option value="${esc(c.id)}">${esc(c.code)}. ${esc(c.name)} (${esc(c.region)})</option>`
    ).join('');

    loginComp.innerHTML = `<option value="ADMIN">Khối Bán Lẻ</option>${regionOptsHtml}${compListHtml}`;
    regComp.innerHTML = `<option value="">-- Chọn Miền hoặc 1 trong 21 Công ty tỉnh thành --</option>${regionOptsHtml}${compListHtml}`;

    if (prevLogin) loginComp.value = prevLogin;
    if (prevReg) regComp.value = prevReg;

    document.getElementById('tab-login').classList.toggle('active', ui.authMode === 'login');
    document.getElementById('tab-register').classList.toggle('active', ui.authMode === 'register');
    document.getElementById('login-form').hidden = ui.authMode !== 'login';
    document.getElementById('register-form').hidden = ui.authMode !== 'register';
  }

  // ---------- CHROME (SEPARATED ADMIN & COMPANY PORTALS) ----------
  function renderChrome(state, user) {
    const sidebar = document.getElementById('sidebar');
    const portalLabel = document.getElementById('sidebar-portal-label');
    const profileCard = document.getElementById('user-profile-card');
    const nav = document.getElementById('nav-menu');
    const filtersEl = document.getElementById('topbar-filters');

    const monthOpts = ['<option value="ALL">Cả năm</option>'];
    for (let m = 1; m <= 12; m++) {
      monthOpts.push(`<option value="${m}" ${String(ui.filters.month) === String(m) ? 'selected' : ''}>Tháng ${m}</option>`);
    }

    const actingAsCompany = isAdminActingAsCompany(user);

    if ((user.role === 'ADMIN' || user.role === 'REGION_ADMIN' || user.role === 'COMPANY_ADMIN' || user.role === 'COMPANY_MAIN') && !actingAsCompany) {
      const isGlobalAdmin = user.role === 'ADMIN';
      const isRegionAdmin = user.role === 'REGION_ADMIN';
      const regionCompanies = isRegionAdmin ? window.AppStore.getRegionCompaniesForUser(user) : [];
      const regionLabel = user.companyId === 'REGION_NORTH' ? 'MIỀN BẮC (10 CÔNG TY)' : 'MIỀN NAM (11 CÔNG TY)';
      const allowedTabs = isGlobalAdmin
        ? ['dashboard', 'report', 'targets', 'profit', 'ledger', 'internalInv', 'users', 'settings', 'valuation', 'guide']
        : isRegionAdmin
          ? ['dashboard', 'report', 'profit', 'ledger', 'internalInv', 'valuation', 'guide']
          : ['dashboard', 'entry', 'report', 'targets', 'profit', 'ledger', 'internalInv', 'valuation', 'guide'];
      if (!allowedTabs.includes(ui.adminTab)) ui.adminTab = 'dashboard';

      sidebar.classList.add('portal-admin');
      sidebar.classList.remove('portal-user');
      const co = (!isGlobalAdmin && !isRegionAdmin) ? getActiveCompany(state) : null;
      if (isGlobalAdmin) {
        portalLabel.textContent = '';
        portalLabel.style.display = 'none';
      } else if (isRegionAdmin) {
        portalLabel.style.display = '';
        portalLabel.textContent = `QUẢN TRỊ ${regionLabel}`;
      } else {
        portalLabel.style.display = '';
        portalLabel.textContent = `${co ? co.name : user.companyName} · QUẢN TRỊ CTY`;
      }

      const switchableCos = isGlobalAdmin ? state.companies : (isRegionAdmin ? regionCompanies : []);
      const compSwitchOpts = ['<option value="">-- Vào giao diện Công ty --</option>']
        .concat(switchableCos.map((c) => `<option value="${esc(c.id)}">${esc(c.code)}. ${esc(c.name)}</option>`))
        .join('');
      const initials = isGlobalAdmin
        ? 'AD'
        : isRegionAdmin
          ? (user.companyId === 'REGION_NORTH' ? 'MB' : 'MN')
          : (String(user.fullName || 'QC').split(/\s+/).slice(-2).map((w) => w[0] || '').join('').toUpperCase() || 'QC');
      profileCard.innerHTML = `
        ${(isGlobalAdmin || isRegionAdmin) ? `
          <div class="sidebar-switcher">
            <label for="admin-act-company">Thao tác tại Công ty${isRegionAdmin ? ' trong Miền' : ''}</label>
            <select id="admin-act-company">${compSwitchOpts}</select>
          </div>
        ` : ''}
        <div class="sidebar-user-row">
          <div class="sidebar-avatar ${isGlobalAdmin ? '' : 'user-av'}">${esc(initials)}</div>
          <div style="min-width:0;flex:1">
            <div class="user-profile-name" style="font-size:12.5px">${esc(user.fullName)}</div>
            <div class="user-profile-email" style="font-size:11px;overflow:hidden;text-overflow:ellipsis">${esc(user.email)}</div>
          </div>
        </div>
      `;

      const pendingUsers = (state.users || []).filter((u) => u.status === 'pending').length;
      const pendingSync = state.leads.filter((l) => l.syncStatus === 'pending').length;
      const coLeadsCount = (!isGlobalAdmin && !isRegionAdmin && co) ? state.leads.filter((l) => l.companyId === co.id).length : 0;

      nav.innerHTML = `
        <div class="nav-group-label">Điều hành</div>
        <button class="nav-item ${ui.adminTab === 'dashboard' ? 'active' : ''}" data-admin-tab="dashboard">
          ${SVG_ICONS.dashboard}<span>Tổng quan</span>
        </button>
        <button class="nav-item ${ui.adminTab === 'report' ? 'active' : ''}" data-admin-tab="report">
          ${SVG_ICONS.report}<span>Báo cáo</span>
        </button>
        ${!isRegionAdmin ? `
          <button class="nav-item ${ui.adminTab === 'targets' ? 'active' : ''}" data-admin-tab="targets">
            ${SVG_ICONS.targets}<span>Chỉ tiêu${isGlobalAdmin ? '' : ' (Cty)'}</span>
          </button>
        ` : ''}

        <div class="nav-group-label">${(isGlobalAdmin || isRegionAdmin) ? 'Tài chính &amp; Chứng từ' : 'Nghiệp vụ &amp; Tài chính'}</div>
        ${(!isGlobalAdmin && !isRegionAdmin) ? `
          <button class="nav-item ${ui.adminTab === 'entry' ? 'active' : ''}" data-admin-tab="entry">
            ${SVG_ICONS.entry}<span>Nhập thông tin KH</span>
            <span class="nav-pill">${coLeadsCount}</span>
          </button>
        ` : ''}
        <button class="nav-item ${ui.adminTab === 'profit' ? 'active' : ''}" data-admin-tab="profit">
          ${SVG_ICONS.profit}<span>Lợi nhuận gộp</span>
        </button>
        <button class="nav-item ${ui.adminTab === 'ledger' ? 'active' : ''}" data-admin-tab="ledger">
          ${SVG_ICONS.ledger}<span>Bảng kê mua bán</span>
        </button>
        <button class="nav-item ${ui.adminTab === 'internalInv' ? 'active' : ''}" data-admin-tab="internalInv">
          ${SVG_ICONS.internalInv}<span>Kho xe Qua sử dụng</span>
        </button>
        ${isGlobalAdmin ? `
          <div class="nav-group-label">Hệ thống</div>
          <button class="nav-item ${ui.adminTab === 'users' ? 'active' : ''}" data-admin-tab="users">
            ${SVG_ICONS.users}<span>Quản lý Tài khoản</span>
            ${pendingUsers > 0 ? `<span class="nav-pill" style="background:var(--thaco-red)">${pendingUsers}</span>` : ''}
          </button>
          <button class="nav-item ${ui.adminTab === 'settings' ? 'active' : ''}" data-admin-tab="settings">
            ${SVG_ICONS.settings}<span>Sheet Tổng &amp; 21 Cty</span>
            ${pendingSync > 0 ? `<span class="nav-pill warn">${pendingSync}</span>` : ''}
          </button>
        ` : ''}
        <div class="nav-group-label">Công cụ &amp; Hỗ trợ</div>
        <button class="nav-item ${ui.adminTab === 'valuation' ? 'active' : ''}" data-admin-tab="valuation">
          ${SVG_ICONS.valuation}<span>Định giá nhanh Xe QSD</span>
        </button>
        <button class="nav-item ${ui.adminTab === 'guide' ? 'active' : ''}" data-admin-tab="guide">
          ${SVG_ICONS.guide}<span>Hướng dẫn sử dụng</span>
        </button>
      `;

      const filterCos = isGlobalAdmin ? state.companies : regionCompanies;
      const compOpts = [isGlobalAdmin ? '<option value="ALL">Tất cả</option>' : `<option value="ALL">Toàn ${esc(regionLabel)}</option>`];
      filterCos.forEach((c) => {
        compOpts.push(`<option value="${esc(c.id)}" ${ui.filters.companyId === c.id ? 'selected' : ''}>${esc(c.code)}. ${esc(c.name)}</option>`);
      });

      const showCompFilter = (isGlobalAdmin || isRegionAdmin) && (ui.adminTab === 'profit' || ui.adminTab === 'ledger');
      const showMonthFilter = ui.adminTab === 'profit' || ui.adminTab === 'ledger';
      filtersEl.innerHTML = `
        ${isRegionAdmin ? `<span class="badge badge-blue" style="padding:6px 10px">${esc(regionLabel)}</span>` : (!isGlobalAdmin && co ? `<span class="badge badge-blue" style="padding:6px 10px">${esc(co.name)}</span>` : '')}
        ${showCompFilter ? `<select id="top-filter-company">${compOpts.join('')}</select>` : ''}
        ${showMonthFilter ? `<select id="top-filter-month">${monthOpts.join('')}</select>` : ''}
        ${renderReportDateControls(user)}
        ${(!isGlobalAdmin && !isRegionAdmin && ui.adminTab === 'entry') ? '<button class="btn btn-primary" id="btn-new-lead">+ Nhập khách hàng</button>' : ''}
        ${isGlobalAdmin ? '<button class="btn btn-primary" id="btn-pull-master">↓ Kéo Sheet Tổng</button>' : ''}
      `;

      const coName = isRegionAdmin ? regionLabel : (co ? co.name : '');
      const titles = {
        dashboard: isGlobalAdmin
          ? ['TỔNG QUAN — Quản trị xe Du lịch Đã Qua Sử Dụng', 'Theo dõi Real-time Thực hiện, Lợi nhuận gộp & Xe tồn kho toàn quốc']
          : [`TỔNG QUAN — ${coName}`, `Theo dõi Real-time Thực hiện, Lợi nhuận gộp & Xe tồn kho của ${coName}`],
        entry: [`Nhập thông tin Khách hàng — ${coName}`, `Showroom quản lý: ${co ? co.showrooms.join(', ') : ''} · Dữ liệu cô lập theo đơn vị`],
        report: isGlobalAdmin
          ? ['BÁO CÁO TỔNG HỢP XE DU LỊCH ĐÃ QUA SỬ DỤNG - KHỐI BÁN LẺ', 'Thống kê theo Thương hiệu/Dòng xe và 21 Công ty tỉnh thành']
          : [`Báo cáo Tổng hợp — ${coName}`, `Dữ liệu cô lập hoàn toàn · Chỉ hiển thị số liệu của ${coName}`],
        targets: isGlobalAdmin
          ? ['Giao & Cập nhật Chỉ tiêu Mua - Bán theo Showroom', 'Chọn Công ty, Showroom, Tháng và nhập số lượng theo từng Dòng xe · Tự động đổ về Báo cáo Kế hoạch năm']
          : [`Nhập Chỉ tiêu Mua - Bán theo Showroom — ${coName}`, 'Chỉ được nhập và lưu chỉ tiêu cho các Showroom thuộc công ty mình quản lý'],
        profit: isGlobalAdmin
          ? ['Báo cáo Lợi nhuận gộp', 'Đối chiếu Giá bán XHĐ - Giá mua vào - Chi phí tân trang (Xe mua ngoài)']
          : [`Báo cáo Lợi nhuận gộp — ${coName}`, `Đối chiếu Giá bán XHĐ - Giá mua vào - Chi phí tân trang của ${coName}`],
        ledger: isGlobalAdmin
          ? ['Bảng kê Mua Bán xe Du Lịch đã Qua Sử Dụng', 'Chi tiết chứng từ Thu mua vào & Bán ra toàn hệ thống']
          : [`Bảng kê Mua Bán xe Du Lịch đã Qua Sử Dụng — ${coName}`, `Chi tiết chứng từ Thu mua vào & Bán ra của ${coName}`],
        internalInv: isGlobalAdmin
          ? ['Kho xe Qua sử dụng (Nội bộ & Mua ngoài)', 'Quản lý tồn kho xe QSD Nội bộ, xe Mua ngoài và tình trạng đăng Website']
          : [`Kho xe Qua sử dụng — ${coName}`, 'Danh sách xe QSD Nội bộ & xe QSD Mua ngoài tại đơn vị'],
        users: ['Quản lý & Phê duyệt Tài khoản (21 Công ty & Miền)', 'Phê duyệt yêu cầu đăng ký @thaco.com.vn · Phân quyền Tài khoản'],
        settings: ['Cấu hình 1 Google Sheet Tổng & 21 Công ty', 'Toàn bộ 21 công ty khi ấn Lưu đều đổ dữ liệu về 1 link Sheet Tổng duy nhất'],
        guide: isGlobalAdmin
          ? ['Hướng dẫn sử dụng — Tài khoản Admin (Khối Bán Lẻ)', 'Quy trình vận hành toàn hệ thống 21 Công ty & 110 Showroom']
          : [`Hướng dẫn sử dụng — ${coName}`, 'Quy trình thao tác đúng theo phân quyền tài khoản của bạn'],
        valuation: ['Định giá nhanh Xe Du Lịch Đã Qua Sử Dụng', 'Tra cứu giá tham khảo thị trường, tính giá thu mua & chuyển thẳng sang Khách hàng BÁN xe QSD']
      };
      document.getElementById('page-title').textContent = titles[ui.adminTab][0];
      document.getElementById('page-subtitle').textContent = titles[ui.adminTab][1];
    } else {
      sidebar.classList.add('portal-user');
      sidebar.classList.remove('portal-admin');
      const co = getActiveCompany(state);
      const isMain = actingAsCompany || user.role === 'COMPANY_MAIN';
      if (!isMain && ui.companyTab !== 'guide') ui.companyTab = 'entry'; // COMPANY_SUB strictly locked to data entry + guide

      const actingSwitchCos = user.role === 'REGION_ADMIN' ? window.AppStore.getRegionCompaniesForUser(user) : state.companies;
      const backPortalText = user.role === 'REGION_ADMIN' ? '← Quay lại Cổng Miền' : '← Quay lại Cổng Admin';
      portalLabel.style.display = '';
      portalLabel.textContent = actingAsCompany
        ? `${user.role === 'REGION_ADMIN' ? 'MIỀN' : 'ADMIN'} → ${co.name}`
        : (isMain ? co.name : `${co.name} · TVBH`);

      const adminSwitchBackHtml = actingAsCompany ? `
        <button type="button" class="btn btn-sm" id="btn-back-admin" style="margin-bottom:8px;width:100%;background:var(--thaco-red);color:#fff">${backPortalText}</button>
        <div class="sidebar-switcher">
          <label for="admin-act-company">Đổi Công ty đang thao tác</label>
          <select id="admin-act-company">
            ${actingSwitchCos.map((c) => `<option value="${esc(c.id)}" ${c.id === co.id ? 'selected' : ''}>${esc(c.code)}. ${esc(c.name)}</option>`).join('')}
          </select>
        </div>
      ` : '';

      const initials = String(user.fullName || 'TV').split(/\s+/).slice(-2).map((w) => w[0] || '').join('').toUpperCase() || 'TV';
      profileCard.innerHTML = `
        ${adminSwitchBackHtml}
        <div class="sidebar-user-row">
          <div class="sidebar-avatar ${actingAsCompany ? '' : 'user-av'}">${esc(initials)}</div>
          <div style="min-width:0;flex:1">
            <div class="user-profile-name" style="font-size:12.5px">${esc(user.fullName)}</div>
            <div class="user-profile-email" style="font-size:11px;overflow:hidden;text-overflow:ellipsis">${esc(user.email)}</div>
          </div>
        </div>
      `;

      const coLeadsCount = state.leads.filter((l) => l.companyId === co.id).length;
      nav.innerHTML = `
        <div class="nav-group-label">Nghiệp vụ đơn vị</div>
        <button class="nav-item ${ui.companyTab === 'entry' ? 'active' : ''}" data-company-tab="entry">
          ${SVG_ICONS.entry}<span>Nhập thông tin KH</span>
          <span class="nav-pill">${coLeadsCount}</span>
        </button>
        ${isMain ? `
          <div class="nav-group-label">Điều hành &amp; Kế hoạch</div>
          <button class="nav-item ${ui.companyTab === 'dashboard' ? 'active' : ''}" data-company-tab="dashboard">
            ${SVG_ICONS.dashboard}<span>Tổng quan</span>
          </button>
          <button class="nav-item ${ui.companyTab === 'report' ? 'active' : ''}" data-company-tab="report">
            ${SVG_ICONS.report}<span>Báo cáo</span>
          </button>
          <button class="nav-item ${ui.companyTab === 'targets' ? 'active' : ''}" data-company-tab="targets">
            ${SVG_ICONS.targets}<span>Chỉ tiêu</span>
          </button>
          <button class="nav-item ${ui.companyTab === 'profit' ? 'active' : ''}" data-company-tab="profit">
            ${SVG_ICONS.profit}<span>Lợi nhuận gộp</span>
          </button>
          <button class="nav-item ${ui.companyTab === 'internalInv' ? 'active' : ''}" data-company-tab="internalInv">
            ${SVG_ICONS.internalInv}<span>Kho xe Qua sử dụng</span>
          </button>
        ` : ''}
        <div class="nav-group-label">Công cụ &amp; Hỗ trợ</div>
        <button class="nav-item ${ui.companyTab === 'valuation' ? 'active' : ''}" data-company-tab="valuation">
          ${SVG_ICONS.valuation}<span>Định giá nhanh Xe QSD</span>
        </button>
        <button class="nav-item ${ui.companyTab === 'guide' ? 'active' : ''}" data-company-tab="guide">
          ${SVG_ICONS.guide}<span>Hướng dẫn sử dụng</span>
        </button>
      `;

      filtersEl.innerHTML = `
        <span class="badge badge-blue" style="padding:6px 10px">${esc(co.name)}</span>
        ${renderReportDateControls(user)}
        <button class="btn btn-primary" id="btn-new-lead">+ Nhập khách hàng</button>
      `;

      const cTitles = {
        entry: `Nhập thông tin Khách hàng — ${co.name}`,
        dashboard: `TỔNG QUAN — ${co.name}`,
        report: `Báo cáo Thực hiện — ${co.name}`,
        targets: `Chỉ tiêu Mua - Bán theo Showroom — ${co.name}`,
        profit: `Báo cáo Lợi nhuận gộp — ${co.name}`,
        internalInv: `Kho xe Qua sử dụng — ${co.name}`,
        guide: `Hướng dẫn sử dụng — ${co.name}`,
        valuation: `Định giá nhanh Xe QSD — ${co.name}`
      };
      document.getElementById('page-title').textContent = cTitles[ui.companyTab];
      document.getElementById('page-subtitle').textContent = isMain
        ? `Showroom quản lý: ${co.showrooms.join(', ') || 'Chưa cấu hình'} · Tài khoản chính (Xem toàn bộ đơn vị)`
        : `Showroom quản lý: ${co.showrooms.join(', ') || 'Chưa cấu hình'} · Tài khoản phụ (Chỉ nhập liệu khách hàng)`;
    }
  }

  function renderReportDateControls(user) {
    if (!user) return '';
    const acting = isAdminActingAsCompany(user);
    const isDash = ((user.role === 'ADMIN' || user.role === 'REGION_ADMIN' || user.role === 'COMPANY_ADMIN' || user.role === 'COMPANY_MAIN') && !acting && ui.adminTab === 'dashboard') ||
                   (acting && ui.companyTab === 'dashboard');
    const isRpt = ((user.role === 'ADMIN' || user.role === 'REGION_ADMIN' || user.role === 'COMPANY_ADMIN' || user.role === 'COMPANY_MAIN') && !acting && ui.adminTab === 'report') ||
                  (acting && ui.companyTab === 'report');
    if (!isDash && !isRpt) return '';

    const activeMonth = isDash ? ui.dashboardMonth : ui.reportDate.month;
    const realNow = new Date();
    const maxYear = Math.max(2027, realNow.getFullYear() + 1, ui.reportDate.year);
    const yearsArr = [];
    for (let y = maxYear; y >= 2025; y--) yearsArr.push(y);
    const yOpts = yearsArr.map((y) =>
      `<option value="${y}" ${ui.reportDate.year === y ? 'selected' : ''}>Năm ${y}</option>`
    );
    const mOpts = isDash
      ? [`<option value="ALL" ${activeMonth === 'ALL' ? 'selected' : ''}>Tất cả tháng</option>`]
      : [];
    for (let m = 1; m <= 12; m++) {
      mOpts.push(`<option value="${m}" ${Number(activeMonth) === m ? 'selected' : ''}>Tháng ${m}</option>`);
    }
    const showDay = !(isDash && activeMonth === 'ALL');
    const numM = showDay ? Number(activeMonth) : 12;
    const maxD = new Date(ui.reportDate.year, numM, 0).getDate();
    const dOpts = [];
    for (let d = 1; d <= maxD; d++) {
      dOpts.push(`<option value="${d}" ${ui.reportDate.day === d ? 'selected' : ''}>Đến ngày ${d}/${numM}</option>`);
    }
    const todayBtn = ui.manualDateOverride
      ? `<button type="button" id="btn-rpt-today" title="Quay về ngày/tháng thực tế hôm nay" style="border:none;background:transparent;color:var(--thaco-blue);font-size:12px;font-weight:700;cursor:pointer;padding:2px 6px">⟳ Hôm nay</button>`
      : '';
    return `
      <div class="topbar-date-pill">
        <select id="rpt-year" title="Năm báo cáo">${yOpts.join('')}</select>
        <select id="rpt-month" title="Tháng báo cáo">${mOpts.join('')}</select>
        ${showDay ? `<select id="rpt-day" title="Tính lũy kế đến ngày">${dOpts.join('')}</select>` : ''}
        ${todayBtn}
      </div>
    `;
  }

  function syncReportDateToRealTime(force) {
    const cur = new Date();
    const y = cur.getFullYear();
    const m = cur.getMonth() + 1;
    const d = cur.getDate();
    const todayKey = `${y}-${m}-${d}`;
    const dateChanged = todayKey !== ui.lastAutoDateKey;
    ui.lastAutoDateKey = todayKey;

    if (force || (dateChanged && !ui.manualDateOverride)) {
      ui.reportDate.year = y;
      ui.reportDate.month = m;
      ui.reportDate.day = d;
      if (force || ui.dashboardMonth !== 'ALL') {
        ui.dashboardMonth = m;
      }
      if (force) ui.manualDateOverride = false;
      render();
    }
  }

  function updateManualDateOverrideFlag() {
    const cur = new Date();
    const isToday = ui.reportDate.year === cur.getFullYear()
      && ui.reportDate.month === (cur.getMonth() + 1)
      && ui.reportDate.day === cur.getDate();
    ui.manualDateOverride = !isToday;
  }

  // ---------- SHARED 25-COLUMN REPORT TABLE RENDERER ----------
  function render25ColHeader(firstColTitle) {
    const { year, month, day } = ui.reportDate;
    const prevM = month === 1 ? 12 : month - 1;
    const prevY = month === 1 ? year - 1 : year;
    const prevLabel = month === 1 ? `TH THÁNG ${prevM}/${prevY}` : `TH THÁNG ${prevM}`;
    return `
      <thead>
        <tr>
          <th rowspan="3" class="col-sticky">${esc(firstColTitle)}</th>
          <th colspan="2" class="hg-prev">${prevLabel}</th>
          <th colspan="3" class="hg-carry">CÒN LẠI CHUYỂN SANG THÁNG ${month}/${year}</th>
          <th colspan="7" class="hg-target">CHỈ TIÊU THÁNG ${month}/${year}</th>
          <th colspan="7" class="hg-cur">LŨY KẾ THỰC HIỆN ĐẾN NGÀY ${day}/${month}/${year}</th>
          <th rowspan="2" class="hg-rem">CÒN LẠI<br>ĐẾN ${day}/${month}</th>
          <th colspan="2" rowspan="2" class="hg-fc-buy">DỰ KIẾN TH</th>
          <th rowspan="3" class="hg-nb-m">LŨY KẾ<br>THỰC HIỆN<br>XE QSD NỘI<br>BỘ THÁNG ${month}</th>
          <th rowspan="3" class="hg-nb-y">LŨY KẾ<br>THỰC HIỆN<br>XE QSD NỘI<br>BỘ NĂM ${year}</th>
        </tr>
        <tr>
          <th rowspan="2" class="hg-prev">Mua<br>KHĐ</th>
          <th rowspan="2" class="hg-prev">Bán<br>XHĐ</th>
          <th colspan="2" class="hg-carry">Bán xe QSD</th>
          <th rowspan="2" class="hg-carry">CUNG ỨNG</th>
          <th colspan="3" class="hg-target">Mua</th>
          <th colspan="4" class="hg-target">Bán</th>
          <th colspan="3" class="hg-cur">Mua</th>
          <th colspan="4" class="hg-cur">Bán</th>
        </tr>
        <tr>
          <th class="hg-carry">GDTD</th>
          <th class="hg-carry">HĐ TỒN</th>
          <th class="hg-target">KHQT</th>
          <th class="hg-target">GDTD</th>
          <th class="hg-target">KHĐ</th>
          <th class="hg-target">KHQT</th>
          <th class="hg-target">GDTD</th>
          <th class="hg-target">KHĐ</th>
          <th class="hl-gold">XHĐ</th>
          <th class="hg-cur">KHQT</th>
          <th class="hg-cur">GDTD</th>
          <th class="hg-cur">KHĐ</th>
          <th class="hg-cur">KHQT</th>
          <th class="hg-cur">GDTD</th>
          <th class="hg-cur">KHĐ</th>
          <th class="hl-gold">XHĐ</th>
          <th class="hg-rem">TỒN KHO</th>
          <th class="hg-fc-buy">Mua</th>
          <th class="hg-fc-sell">Bán</th>
        </tr>
      </thead>
    `;
  }

  function render25ColRow(r, editable) {
    const cls = r.rowType === 'grand-total'
      ? 'row-grand-total'
      : (r.rowType === 'subtotal' || r.rowType === 'region-total')
        ? 'row-subtotal'
        : r.rowType === 'company'
          ? 'row-company'
          : r.rowType === 'model' ? 'row-model' : 'row-brand';

    const canEdit = editable && r.scopeKey && (r.rowType === 'brand' || r.rowType === 'model' || r.rowType === 'company');
    const ed = (field, val, extraCls = '') => {
      if (!canEdit) return `<td class="${extraCls}">${fmtCell(val)}</td>`;
      return `<td class="editable-cell ${extraCls}" data-edit-target="${esc(r.scopeKey)}" data-field="${field}" title="Nhấp để sửa">${fmtCell(val)}</td>`;
    };

    const isTotal = r.rowType === 'subtotal' || r.rowType === 'region-total' || r.rowType === 'grand-total';
    const hlYellow = isTotal ? 'hl-yellow' : '';
    const hlGold = !isTotal ? 'hl-gold' : 'hl-yellow';

    let stickyContent = esc(r.label);
    if (r.rowType === 'brand' && Array.isArray(r.modelRows) && r.modelRows.length > 0) {
      const isOpen = Boolean(ui.expandedBrands[r.brand || r.label]);
      stickyContent = `<button type="button" class="brand-toggle-btn" data-toggle-brand="${esc(r.brand || r.label)}"><span>${isOpen ? '▾' : '▸'}</span><span>${esc(r.label)}</span></button>`;
    }

    return `
      <tr class="${cls}">
        <td class="col-sticky">${stickyContent}</td>
        <td>${fmtCell(r.prevBuyKhd)}</td>
        <td>${fmtCell(r.prevSellXhd)}</td>
        <td>${fmtCell(r.carryGdtd)}</td>
        <td>${fmtCell(r.carryHdTon)}</td>
        <td>${fmtCell(r.carryCungUng)}</td>
        ${ed('tBuyKhqt', r.tBuyKhqt)}
        ${ed('tBuyGdtd', r.tBuyGdtd)}
        ${ed('tBuyKhd', r.tBuyKhd, hlYellow)}
        ${ed('tSellKhqt', r.tSellKhqt)}
        ${ed('tSellGdtd', r.tSellGdtd)}
        ${ed('tSellKhd', r.tSellKhd)}
        ${ed('tSellXhd', r.tSellXhd, hlYellow)}
        <td>${fmtCell(r.curBuyKhqt)}</td>
        <td>${fmtCell(r.curBuyGdtd)}</td>
        <td class="${hlYellow}">${fmtCell(r.curBuyKhd)}</td>
        <td>${fmtCell(r.curSellKhqt)}</td>
        <td>${fmtCell(r.curSellGdtd)}</td>
        <td>${fmtCell(r.curSellKhd)}</td>
        <td class="${hlGold}">${fmtCell(r.curSellXhd)}</td>
        <td>${fmtCell(r.tonKho)}</td>
        ${ed('forecastBuy', r.forecastBuy)}
        ${ed('forecastSell', r.forecastSell)}
        <td>${fmtCell(r.internalMonth)}</td>
        <td>${fmtCell(r.internalYear)}</td>
      </tr>
    `;
  }

  function renderBrandRows25WithExpand(brandRows, editable) {
    let html = '';
    brandRows.forEach((br) => {
      html += render25ColRow(br, editable);
      if (ui.expandedBrands[br.brand || br.label] && Array.isArray(br.modelRows)) {
        br.modelRows.forEach((mr) => {
          html += render25ColRow(mr, editable);
        });
      }
    });
    return html;
  }

  function shortUnitLabel(name) {
    return String(name || '')
      .replace(/^THACO\s+AUTO\s+/i, '')
      .replace(/^SR\s+/i, '')
      .trim();
  }

  function renderBrandShareDonutChart(brandRows, periodLabel) {
    const palette = {
      KIA: '#2563eb',
      MAZDA: '#10b981',
      PEUGEOT: '#f59e0b',
      BMW: '#6366f1',
      MINI: '#ec4899'
    };
    const fallbackColors = ['#8b5cf6', '#14b8a6', '#f97316', '#06b6d4', '#64748b'];
    const items = (brandRows || [])
      .map((b, idx) => ({
        label: b.label,
        value: Number(b.curSellXhd || 0),
        color: palette[String(b.label || '').toUpperCase()] || fallbackColors[idx % fallbackColors.length]
      }))
      .filter((x) => x.value > 0);
    const total = items.reduce((sum, x) => sum + x.value, 0);

    if (!total) {
      return `
        <div style="display:flex;align-items:center;justify-content:center;min-height:210px;color:#64748b;font-size:13px">
          Chưa có xe xuất hóa đơn (XHĐ) trong ${esc(periodLabel)}.
        </div>
      `;
    }

    const cx = 110;
    const cy = 110;
    const r = 74;
    const circ = 2 * Math.PI * r;
    let offset = 0;

    const segments = items.map((it) => {
      const frac = it.value / total;
      const dash = frac * circ;
      const gap = Math.max(0, circ - dash);
      const pct = ((it.value / total) * 100).toFixed(1);
      const seg = `
        <circle class="donut-seg" cx="${cx}" cy="${cy}" r="${r}" fill="transparent"
          stroke="${it.color}" stroke-width="30"
          stroke-dasharray="${dash.toFixed(2)} ${gap.toFixed(2)}"
          stroke-dashoffset="${(-offset).toFixed(2)}"
          transform="rotate(-90 ${cx} ${cy})"
          data-brand="${esc(it.label)}" data-val="${it.value}" data-pct="${pct}">
          <title>${esc(it.label)}: ${it.value} xe (${pct}%)</title>
        </circle>
      `;
      offset += dash;
      return seg;
    }).join('');

    const compactBrands = items.map((it) => {
      const pct = ((it.value / total) * 100).toFixed(1);
      return `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 8px;border-radius:6px;background:#f8fafc;border:1px solid #e2e8f0;font-size:12px">
          <span style="display:inline-flex;align-items:center;gap:6px;font-weight:600;color:#1e293b">
            <span style="width:9px;height:9px;border-radius:2px;background:${it.color};display:inline-block;flex-shrink:0"></span>
            ${esc(it.label)}
          </span>
          <span style="font-variant-numeric:tabular-nums;color:#334155"><strong>${fmtNum(it.value)}</strong> <span class="muted">(${pct}%)</span></span>
        </div>
      `;
    }).join('');

    return `
      <div class="donut-wrap" id="brand-donut-wrap" style="flex-direction:column;gap:10px">
        <svg viewBox="0 0 220 220" style="width:188px;height:188px;max-width:100%" role="img" aria-label="Biểu đồ tròn số lượng xe bán ra theo thương hiệu">
          <circle cx="${cx}" cy="${cy}" r="${r}" fill="transparent" stroke="#f1f5f9" stroke-width="30" />
          ${segments}
          <text x="${cx}" y="${cy - 4}" text-anchor="middle" font-size="25" font-weight="700" fill="#0f172a">${fmtNum(total)}</text>
          <text x="${cx}" y="${cy + 16}" text-anchor="middle" font-size="11.5" font-weight="600" fill="#64748b">xe XHĐ</text>
        </svg>
        <div style="width:100%;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px">
          ${compactBrands}
        </div>
        <div class="donut-tooltip" id="brand-donut-tooltip" hidden></div>
      </div>
    `;
  }

  function computeMonthlyBuySellSeries(leads, year) {
    const months = Array.from({ length: 12 }, (_, idx) => ({
      month: idx + 1,
      label: `T${idx + 1}`,
      buyKhd: 0,
      sellXhd: 0
    }));
    const parseYm = (dateStr, monthStr) => {
      const m1 = String(dateStr || '').match(/^(\d{4})-(\d{1,2})/);
      if (m1) return { y: Number(m1[1]), m: Number(m1[2]) };
      const m2 = String(monthStr || '').match(/^(\d{4})-(\d{1,2})/);
      if (m2) return { y: Number(m2[1]), m: Number(m2[2]) };
      return null;
    };
    (leads || []).forEach((l) => {
      const formNorm = String(l.transactionForm || '').trim().toUpperCase();
      const srcNorm = String(l.buyUsed?.sourceType || '').trim().toUpperCase();
      const isInternalRow = srcNorm.includes('NỘI BỘ') || (!srcNorm && formNorm.includes('NỘI BỘ'));

      // 1. Mua vào (KHĐ): chỉ tính xe mua ngoài/ký gửi, loại trừ xe nội bộ
      const s = l.sellUsed || {};
      if (!formNorm.includes('NỘI BỘ') && String(s.statusLast || '').trim().toUpperCase() === 'BOOKING') {
        const bYm = parseYm(s.buyDate, s.buyMonth);
        if (bYm && bYm.y === year && bYm.m >= 1 && bYm.m <= 12) {
          months[bYm.m - 1].buyKhd += 1;
        }
      }

      // 2. Bán ra (XHĐ): chỉ tính xe QSD mua ngoài, loại trừ xe QSD nội bộ
      const b = l.buyUsed || {};
      if (!isInternalRow && String(b.statusLast || '').trim().toUpperCase() !== 'FAIL') {
        const sYm = parseYm(b.invoiceDate, b.invoiceMonth);
        if (sYm && sYm.y === year && sYm.m >= 1 && sYm.m <= 12) {
          months[sYm.m - 1].sellXhd += 1;
        }
      }
    });
    return months;
  }

  function renderMonthlyBuySellBarChart(monthlyRows, year) {
    if (!monthlyRows || !monthlyRows.length) {
      return '<div class="empty-state">Chưa có dữ liệu biểu đồ.</div>';
    }
    const n = monthlyRows.length;
    const padL = 44;
    const padR = 20;
    const padT = 26;
    const padB = 40;
    const plotH = 215;
    const slotW = 74;
    const svgW = padL + padR + n * slotW;
    const svgH = padT + plotH + padB;

    const rawMax = Math.max(1, ...monthlyRows.map((r) => Math.max(Number(r.buyKhd || 0), Number(r.sellXhd || 0))));
    const step = rawMax <= 10 ? 2 : rawMax <= 25 ? 5 : rawMax <= 50 ? 10 : rawMax <= 120 ? 20 : Math.ceil(rawMax / 5 / 10) * 10;
    const yMax = Math.max(step, Math.ceil(rawMax / step) * step);
    const yOf = (val) => padT + plotH - (Number(val || 0) / yMax) * plotH;

    const gridParts = [];
    for (let v = 0; v <= yMax; v += step) {
      const y = yOf(v).toFixed(1);
      gridParts.push(
        `<line x1="${padL}" y1="${y}" x2="${svgW - padR}" y2="${y}" stroke="#e2e8f0" stroke-dasharray="${v === 0 ? '0' : '3,3'}" />`,
        `<text x="${padL - 8}" y="${Number(y) + 4}" text-anchor="end" font-size="11" fill="#64748b">${v}</text>`
      );
    }

    const barW = 22;
    const gap = 5;
    const barParts = [];
    const xLabels = [];

    monthlyRows.forEach((r, idx) => {
      const cx = padL + idx * slotW + slotW / 2;
      const buyVal = Number(r.buyKhd || 0);
      const sellVal = Number(r.sellXhd || 0);
      const yBuy = yOf(buyVal);
      const ySell = yOf(sellVal);
      const hBuy = Math.max(0, padT + plotH - yBuy);
      const hSell = Math.max(0, padT + plotH - ySell);
      const xBuy = cx - barW - gap / 2;
      const xSell = cx + gap / 2;
      const tip = `Tháng ${r.month}/${year}\nMua vào (KHĐ): ${buyVal} xe\nBán ra (XHĐ): ${sellVal} xe`;

      barParts.push(`
        <g>
          <title>${esc(tip)}</title>
          <rect class="anim-bar-rect" x="${xBuy.toFixed(1)}" y="${yBuy.toFixed(1)}" width="${barW}" height="${hBuy.toFixed(1)}" rx="3" fill="#d97706" fill-opacity="0.9" style="animation-delay:${idx * 22}ms" />
          ${buyVal > 0 ? `<text x="${(xBuy + barW / 2).toFixed(1)}" y="${(yBuy - 5).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#92400e">${buyVal}</text>` : ''}
          <rect class="anim-bar-rect" x="${xSell.toFixed(1)}" y="${ySell.toFixed(1)}" width="${barW}" height="${hSell.toFixed(1)}" rx="3" fill="#0f8a5f" fill-opacity="0.9" style="animation-delay:${idx * 22 + 30}ms" />
          ${sellVal > 0 ? `<text x="${(xSell + barW / 2).toFixed(1)}" y="${(ySell - 5).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#065f46">${sellVal}</text>` : ''}
        </g>
      `);

      xLabels.push(
        `<text x="${cx.toFixed(1)}" y="${padT + plotH + 18}" text-anchor="middle" font-size="11.5" font-weight="700" fill="#334155">${esc(r.label)}</text>`
      );
    });

    return `
      <div style="overflow-x:auto;padding-bottom:4px">
        <svg viewBox="0 0 ${svgW} ${svgH}" style="width:100%;min-width:520px;height:auto;display:block" role="img" aria-label="Biểu đồ cột thực hiện mua vào và bán ra theo tháng">
          ${gridParts.join('')}
          ${barParts.join('')}
          ${xLabels.join('')}
        </svg>
      </div>
    `;
  }

  function renderMonthlyGrossProfitChart(gpRows, year) {
    const months = Array.from({ length: 12 }, (_, idx) => ({
      month: idx + 1,
      label: `T${idx + 1}`,
      gp: 0,
      rev: 0,
      count: 0,
      marginPct: 0
    }));
    (gpRows || []).forEach((r) => {
      const m = String(r.invoiceDate || '').match(/^(\d{4})-(\d{1,2})/);
      if (!m) return;
      const ry = Number(m[1]);
      const rm = Number(m[2]);
      if (ry !== year || rm < 1 || rm > 12) return;
      if (r.revenue > 0 && r.hasCostData) {
        months[rm - 1].gp += Number(r.grossProfit || 0);
        months[rm - 1].rev += Number(r.revenue || 0);
        months[rm - 1].count += 1;
      }
    });
    months.forEach((m) => {
      m.marginPct = m.rev > 0 ? (m.gp / m.rev) * 100 : 0;
    });

    const padL = 46;
    const padR = 38;
    const padT = 26;
    const padB = 34;
    const plotH = 190;
    const slotW = 54;
    const svgW = padL + padR + months.length * slotW;
    const svgH = padT + plotH + padB;

    const maxGp = Math.max(10, ...months.map((m) => Math.max(0, m.gp)));
    const gpStep = maxGp <= 50 ? 10 : maxGp <= 150 ? 30 : maxGp <= 300 ? 50 : maxGp <= 600 ? 100 : Math.ceil(maxGp / 4 / 50) * 50;
    const yGpMax = Math.max(gpStep, Math.ceil(maxGp / gpStep) * gpStep);
    const yGp = (val) => padT + plotH - (Math.max(0, Math.min(yGpMax, val)) / yGpMax) * plotH;

    const maxMargin = Math.max(2, ...months.map((m) => Math.max(0, m.marginPct)));
    const yMarginMax = Math.max(2, Math.ceil(maxMargin * 1.25));
    const yMargin = (val) => padT + plotH - (Math.max(0, Math.min(yMarginMax, val)) / yMarginMax) * plotH;

    const gridParts = [];
    for (let v = 0; v <= yGpMax; v += gpStep) {
      const y = yGp(v).toFixed(1);
      gridParts.push(
        `<line x1="${padL}" y1="${y}" x2="${svgW - padR}" y2="${y}" stroke="#e2e8f0" stroke-dasharray="${v === 0 ? '0' : '3,3'}" />`,
        `<text x="${padL - 6}" y="${Number(y) + 4}" text-anchor="end" font-size="10.5" fill="#64748b">${v}</text>`
      );
    }
    [0, Math.round(yMarginMax / 2), yMarginMax].forEach((mv) => {
      const y = yMargin(mv).toFixed(1);
      gridParts.push(
        `<text x="${svgW - padR + 6}" y="${Number(y) + 4}" text-anchor="start" font-size="10" fill="#2563eb">${mv}%</text>`
      );
    });

    const barW = 24;
    const barParts = [];
    const linePts = [];
    const dotParts = [];
    const xLabels = [];

    months.forEach((m, idx) => {
      const cx = padL + idx * slotW + slotW / 2;
      const yBar = yGp(m.gp);
      const hBar = Math.max(0, padT + plotH - yBar);
      const yLine = yMargin(m.marginPct);
      const tip = `Tháng ${m.month}/${year}\nLN gộp: ${m.gp.toFixed(1)} tr (${m.count} xe)\nDoanh thu: ${m.rev.toFixed(1)} tr\nBiên LN: ${m.marginPct.toFixed(1)}%`;

      barParts.push(`
        <g>
          <title>${esc(tip)}</title>
          <rect class="anim-bar-rect" x="${(cx - barW / 2).toFixed(1)}" y="${yBar.toFixed(1)}" width="${barW}" height="${hBar.toFixed(1)}" rx="3" fill="${m.gp >= 0 ? '#0f8a5f' : '#dc2626'}" fill-opacity="0.85" style="animation-delay:${idx * 22}ms" />
          ${m.count > 0 ? `<text x="${cx.toFixed(1)}" y="${(yBar - 4).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#065f46">${Math.round(m.gp)}</text>` : ''}
        </g>
      `);

      linePts.push(`${cx.toFixed(1)},${yLine.toFixed(1)}`);
      dotParts.push(`
        <g>
          <title>${esc(tip)}</title>
          <circle cx="${cx.toFixed(1)}" cy="${yLine.toFixed(1)}" r="3.6" fill="#2563eb" stroke="#ffffff" stroke-width="1.5" />
          ${m.rev > 0 ? `<text x="${cx.toFixed(1)}" y="${(yLine - 7).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#1d4ed8">${m.marginPct.toFixed(1)}%</text>` : ''}
        </g>
      `);

      xLabels.push(
        `<text x="${cx.toFixed(1)}" y="${padT + plotH + 17}" text-anchor="middle" font-size="11" font-weight="700" fill="#334155">${esc(m.label)}</text>`
      );
    });

    return `
      <div style="overflow-x:auto;padding-bottom:2px">
        <svg viewBox="0 0 ${svgW} ${svgH}" style="width:100%;min-width:480px;height:auto;display:block" role="img" aria-label="Biểu đồ lợi nhuận gộp và biên lợi nhuận 12 tháng">
          ${gridParts.join('')}
          ${barParts.join('')}
          <polyline fill="none" stroke="#2563eb" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${linePts.join(' ')}" />
          ${dotParts.join('')}
          ${xLabels.join('')}
        </svg>
      </div>
    `;
  }

  // ---------- EXECUTIVE DASHBOARD (ADMIN, REGION & COMPANY) ----------
  let lastOverdueCareData = { buyOverdue: [], sellOverdue: [], refIso: '' };

  function renderOverdueCareCardsHtml(leads) {
    lastOverdueCareData = window.Analytics.computeOverdueCareLeads(leads || []);
    const { buyOverdue, sellOverdue } = lastOverdueCareData;
    const buyOverdue30 = buyOverdue.filter((x) => x.days > 30);
    const sellOverdue30 = sellOverdue.filter((x) => x.days > 30);
    return `
      <section class="kpi-grid-4" style="margin-bottom:14px">
        <div class="kpi-card clickable" data-open-overdue="buy" role="button" tabindex="0" style="border-left:4px solid #dc2626;cursor:pointer">
          <div class="kpi-top">
            <div class="kpi-label" style="color:#991b1b;font-weight:700">KH MUA XE (quá 10 ngày chưa chăm sóc)</div>
            <span class="kpi-pill red">${buyOverdue.length ? 'Cần chăm sóc' : 'Ổn định'}</span>
          </div>
          <div class="kpi-value" style="color:#dc2626">${fmtNum(buyOverdue.length)} <small>khách hàng</small></div>
          <div class="kpi-meta">Tính từ ngày tiếp xúc cuối (&gt; 10 ngày) · <strong>Bấm để xem danh sách</strong></div>
        </div>

        <div class="kpi-card clickable" data-open-overdue="sell" role="button" tabindex="0" style="border-left:4px solid #d97706;cursor:pointer">
          <div class="kpi-top">
            <div class="kpi-label" style="color:#92400e;font-weight:700">KH BÁN XE (quá 10 ngày chưa chăm sóc)</div>
            <span class="kpi-pill amber">${sellOverdue.length ? 'Cần chăm sóc' : 'Ổn định'}</span>
          </div>
          <div class="kpi-value accent-amber">${fmtNum(sellOverdue.length)} <small>khách hàng</small></div>
          <div class="kpi-meta">Tính từ ngày tiếp xúc cuối (&gt; 10 ngày) · <strong>Bấm để xem danh sách</strong></div>
        </div>

        <div class="kpi-card clickable" data-open-overdue="buy30" role="button" tabindex="0" style="border-left:4px solid #991b1b;cursor:pointer">
          <div class="kpi-top">
            <div class="kpi-label" style="color:#7f1d1d;font-weight:700">KH MUA XE (quá 30 ngày chưa chăm sóc)</div>
            <span class="kpi-pill red">${buyOverdue30.length ? 'Ưu tiên cao' : 'Ổn định'}</span>
          </div>
          <div class="kpi-value" style="color:#991b1b">${fmtNum(buyOverdue30.length)} <small>khách hàng</small></div>
          <div class="kpi-meta">Tính từ ngày tiếp xúc cuối (&gt; 30 ngày) · <strong>Bấm để xem danh sách</strong></div>
        </div>

        <div class="kpi-card clickable" data-open-overdue="sell30" role="button" tabindex="0" style="border-left:4px solid #b45309;cursor:pointer">
          <div class="kpi-top">
            <div class="kpi-label" style="color:#78350f;font-weight:700">KH BÁN XE (quá 30 ngày chưa chăm sóc)</div>
            <span class="kpi-pill amber">${sellOverdue30.length ? 'Ưu tiên cao' : 'Ổn định'}</span>
          </div>
          <div class="kpi-value" style="color:#b45309">${fmtNum(sellOverdue30.length)} <small>khách hàng</small></div>
          <div class="kpi-meta">Tính từ ngày tiếp xúc cuối (&gt; 30 ngày) · <strong>Bấm để xem danh sách</strong></div>
        </div>
      </section>
    `;
  }

  function openOverdueCareModal(kind) {
    const isBuy = kind === 'buy' || kind === 'buy30';
    const minDays = (kind === 'buy30' || kind === 'sell30') ? 30 : 10;
    const baseItems = isBuy ? lastOverdueCareData.buyOverdue : lastOverdueCareData.sellOverdue;
    const items = minDays === 30 ? baseItems.filter((x) => x.days > 30) : baseItems;
    const titleEl = document.getElementById('overdue-care-title');
    const subEl = document.getElementById('overdue-care-sub');
    const tbody = document.getElementById('overdue-care-tbody');
    if (!tbody) return;

    titleEl.textContent = isBuy
      ? `KH MUA XE — Quá ${minDays} ngày chưa chăm sóc (${items.length} KH)`
      : `KH BÁN XE — Quá ${minDays} ngày chưa chăm sóc (${items.length} KH)`;
    subEl.textContent = `Tính đến ngày ${lastOverdueCareData.refIso || new Date().toISOString().slice(0, 10)} (Ngày hiện tại trừ Ngày tiếp xúc cuối > ${minDays} ngày)`;

    if (!items.length) {
      tbody.innerHTML = `<tr><td colspan="10" class="empty-state">Không có khách hàng nào quá ${minDays} ngày chưa chăm sóc.</td></tr>`;
    } else {
      tbody.innerHTML = items.map((item, idx) => {
        const l = item.lead;
        return `
          <tr class="clickable" data-overdue-edit="${esc(l.id)}">
            <td>${idx + 1}</td>
            <td><strong>${esc(l.companyName)}</strong><br><span class="muted">${esc(l.showroom || '—')}</span></td>
            <td>${esc(l.tvbh || '—')}</td>
            <td><strong>${esc(l.customerName || '—')}</strong>${l.phone ? `<br><span class="muted">${esc(l.phone)}</span>` : ''}</td>
            <td>${esc(item.carLabel)}</td>
            <td>${statusBadge(item.status)}</td>
            <td style="white-space:nowrap">${esc(l.firstContactDate || '—')}</td>
            <td style="white-space:nowrap"><strong>${esc(item.lastDate || '—')}</strong></td>
            <td class="num"><span class="badge badge-red">${item.days} ngày</span></td>
            <td><button type="button" class="btn btn-sm btn-primary" data-overdue-edit="${esc(l.id)}">Chăm sóc</button></td>
          </tr>
        `;
      }).join('');
      tbody.querySelectorAll('[data-overdue-edit]').forEach((el) => {
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          const lid = el.dataset.overdueEdit;
          document.getElementById('overdue-care-dialog').close();
          openLeadModal(lid);
        });
      });
    }
    document.getElementById('overdue-care-dialog').showModal();
  }

  let lastDashDrillCtx = null;

  function openKpiDetailModal(kind) {
    const ctx = lastDashDrillCtx;
    if (!ctx) return;
    const {
      state, dashLeads, isGroupOrRegion, isAdmin, regionFilter, activeCo,
      year, month, day, isDashAll, gpBrand, gpFull, invData, internalInvList,
      periodGp, cumGp, periodMargin, periodGpCount
    } = ctx;

    const titleEl = document.getElementById('kpi-detail-title');
    const subEl = document.getElementById('kpi-detail-sub');
    const bodyEl = document.getElementById('kpi-detail-body');
    const dlg = document.getElementById('kpi-detail-dialog');
    if (!bodyEl || !dlg) return;

    const periodText = isDashAll ? `Cả năm ${year}` : `Tháng ${month}/${year} (đến ngày ${day}/${month})`;
    const scopeText = isAdmin ? 'Toàn quốc (21 Công ty)' : (regionFilter ? regionFilter : (activeCo ? activeCo.name : 'Đơn vị'));

    if (kind === 'buy' || kind === 'sell') {
      const isBuy = kind === 'buy';
      const rows = [];
      (dashLeads || []).forEach((l) => {
        const formUpper = String(l.transactionForm || '').toUpperCase();
        if (isBuy) {
          const s = l.sellUsed || {};
          if (formUpper.includes('NỘI BỘ')) return;
          if (String(s.statusLast || '').trim().toUpperCase() !== 'BOOKING') return;
          const m = String(s.buyDate || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
          if (!m) return;
          const ry = Number(m[1]), rm = Number(m[2]), rd = Number(m[3]);
          if (ry !== year) return;
          if (!isDashAll && (rm !== month || rd > day)) return;
          rows.push({
            id: l.id,
            companyName: l.companyName || l.companyId || '',
            showroom: l.showroom || '',
            customerName: l.customerName || '—',
            phone: l.phone || '',
            carLabel: [s.brand, s.model, s.version, s.year, s.color].filter(Boolean).join(' · '),
            vin: s.vin || '',
            plate: s.plate || '',
            date: s.buyDate || '',
            price: Number(s.buyPrice || 0),
            form: l.transactionForm || ''
          });
        } else {
          const b = l.buyUsed || {};
          const srcUpper = String(b.sourceType || '').toUpperCase();
          const isInternal = srcUpper.includes('NỘI BỘ') || (!srcUpper && formUpper.includes('NỘI BỘ'));
          if (isInternal) return;
          if (String(b.statusLast || '').trim().toUpperCase() === 'FAIL') return;
          const m = String(b.invoiceDate || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
          if (!m) return;
          const ry = Number(m[1]), rm = Number(m[2]), rd = Number(m[3]);
          if (ry !== year) return;
          if (!isDashAll && (rm !== month || rd > day)) return;
          rows.push({
            id: l.id,
            companyName: l.companyName || l.companyId || '',
            showroom: l.showroom || '',
            customerName: l.customerName || '—',
            phone: l.phone || '',
            carLabel: [b.brand, b.model, b.version, b.year, b.color].filter(Boolean).join(' · '),
            vin: b.vin || '',
            plate: '',
            date: b.invoiceDate || '',
            price: Number(b.invoicePrice || 0),
            form: l.transactionForm || ''
          });
        }
      });
      rows.sort((a, b) => String(b.date).localeCompare(String(a.date)));

      titleEl.textContent = isBuy
        ? `Danh sách Khách hàng MUA VÀO (KHĐ) — ${rows.length} xe`
        : `Danh sách Khách hàng BÁN RA (XHĐ) — ${rows.length} xe`;
      subEl.textContent = `${scopeText} · ${periodText}`;

      const renderLeadRows = (list) => {
        if (!list.length) {
          return `<tr><td colspan="7" class="empty-state">Không có dữ liệu phù hợp trong kỳ đang chọn.</td></tr>`;
        }
        return list.map((r, i) => `
          <tr>
            <td>${i + 1}</td>
            <td><strong>${esc(r.companyName)}</strong><br><span class="muted">${esc(r.showroom || '—')}</span></td>
            <td><strong>${esc(r.customerName)}</strong>${r.phone ? `<br><span class="muted">${esc(r.phone)}</span>` : ''}</td>
            <td>${esc(r.carLabel || '—')}${r.form ? `<br><span class="muted" style="font-size:11px">${esc(r.form)}</span>` : ''}</td>
            <td><code>${esc(r.vin || '—')}</code>${r.plate ? `<br><span class="muted">${esc(r.plate)}</span>` : ''}</td>
            <td style="white-space:nowrap">${esc(r.date || '—')}</td>
            <td class="num"><strong>${r.price > 0 ? fmtMoney(r.price) : '—'}</strong></td>
          </tr>
        `).join('');
      };

      bodyEl.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px;flex-wrap:wrap">
          <input type="text" id="kpi-detail-search" placeholder="Tìm tên KH, SĐT, số khung, dòng xe, đơn vị..." style="min-width:280px;flex:1;max-width:440px" />
          <span class="badge ${isBuy ? 'badge-amber' : 'badge-green'}">Tổng cộng: ${fmtNum(rows.length)} xe</span>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Đơn vị / Showroom</th>
                <th>Khách hàng / SĐT</th>
                <th>Thông tin xe</th>
                <th>Số khung / Biển số</th>
                <th>${isBuy ? 'Ngày mua vào' : 'Ngày XHĐ'}</th>
                <th class="num">${isBuy ? 'Giá mua (Trđ)' : 'Giá bán XHĐ (Trđ)'}</th>
              </tr>
            </thead>
            <tbody id="kpi-detail-tbody">${renderLeadRows(rows)}</tbody>
          </table>
        </div>
      `;

      const searchInput = document.getElementById('kpi-detail-search');
      if (searchInput) {
        searchInput.addEventListener('input', () => {
          const q = normalizeSearchText(searchInput.value);
          const filtered = !q ? rows : rows.filter((r) =>
            normalizeSearchText([r.companyName, r.showroom, r.customerName, r.phone, r.carLabel, r.vin, r.plate, r.date].join(' ')).includes(q)
          );
          const tb = document.getElementById('kpi-detail-tbody');
          if (tb) tb.innerHTML = renderLeadRows(filtered);
        });
      }
      dlg.showModal();
      return;
    }

    if (kind === 'profit') {
      titleEl.textContent = 'Chi tiết LỢI NHUẬN GỘP';
      subEl.textContent = `${scopeText} · Kỳ lọc ${periodText}: ${fmtMoney(periodGp)} (${fmtNum(periodGpCount)} xe · Biên ${periodMargin.toFixed(1)}%) · Lũy kế: ${fmtMoney(cumGp)}`;

      const groupMap = new Map();
      if (isGroupOrRegion) {
        (state.companies || []).forEach((c) => {
          if (regionFilter && c.region !== regionFilter) return;
          groupMap.set(c.id, { name: c.name, soldCount: 0, revenue: 0, cost: 0, gp: 0 });
        });
        (gpFull.rows || []).forEach((r) => {
          if (!(r.revenue > 0 && r.hasCostData)) return;
          const cur = groupMap.get(r.companyId) || { name: r.companyName || r.companyId || 'Khác', soldCount: 0, revenue: 0, cost: 0, gp: 0 };
          cur.soldCount++;
          cur.revenue += r.revenue;
          cur.cost += r.totalCost;
          cur.gp += r.grossProfit;
          groupMap.set(r.companyId, cur);
        });
      } else {
        (gpFull.rows || []).forEach((r) => {
          if (!(r.revenue > 0 && r.hasCostData)) return;
          const key = r.showroom || 'Chưa phân Showroom';
          const cur = groupMap.get(key) || { name: key, soldCount: 0, revenue: 0, cost: 0, gp: 0 };
          cur.soldCount++;
          cur.revenue += r.revenue;
          cur.cost += r.totalCost;
          cur.gp += r.grossProfit;
          groupMap.set(key, cur);
        });
      }
      const unitRows = Array.from(groupMap.values()).sort((a, b) => b.gp - a.gp);
      const unitColTitle = isGroupOrRegion ? 'Công ty Tỉnh thành' : 'Showroom';

      bodyEl.innerHTML = `
        <div class="grid-2-equal" style="gap:16px;align-items:start">
          <div>
            <h3 style="margin:0 0 8px;font-size:14px">1. Lợi nhuận gộp theo Thương hiệu (Lũy kế)</h3>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr><th>Thương hiệu</th><th class="num">Xe</th><th class="num">Doanh thu</th><th class="num">Giá vốn</th><th class="num">LN gộp</th><th class="num">Biên</th></tr>
                </thead>
                <tbody>
                  ${(gpBrand.byBrand || []).map((b) => `
                    <tr>
                      <td><strong>${esc(b.brand)}</strong></td>
                      <td class="num">${fmtNum(b.soldCount)}</td>
                      <td class="num">${fmtMoney(b.revenue)}</td>
                      <td class="num">${fmtMoney(b.cost)}</td>
                      <td class="num"><strong style="color:${b.grossProfit >= 0 ? 'var(--green-600)' : 'var(--red-600)'}">${fmtMoney(b.grossProfit)}</strong></td>
                      <td class="num">${b.revenue > 0 ? b.marginPct.toFixed(1) + '%' : '—'}</td>
                    </tr>
                  `).join('')}
                  <tr class="grand-total">
                    <td>TỔNG CỘNG</td>
                    <td class="num">${fmtNum(gpBrand.summary.soldCount)}</td>
                    <td class="num">${fmtMoney(gpBrand.summary.totalRevenue)}</td>
                    <td class="num">${fmtMoney(gpBrand.summary.totalCostOfGoods + gpBrand.summary.totalRefurbish)}</td>
                    <td class="num">${fmtMoney(gpBrand.summary.totalGrossProfit)}</td>
                    <td class="num">${gpBrand.summary.avgMargin.toFixed(1)}%</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
          <div>
            <h3 style="margin:0 0 8px;font-size:14px">2. Lợi nhuận gộp theo ${esc(unitColTitle)} (Lũy kế)</h3>
            <div class="table-wrap" style="max-height:420px;overflow-y:auto">
              <table>
                <thead>
                  <tr><th>${esc(unitColTitle)}</th><th class="num">Xe</th><th class="num">Doanh thu</th><th class="num">Giá vốn</th><th class="num">LN gộp</th><th class="num">Biên</th></tr>
                </thead>
                <tbody>
                  ${unitRows.length ? unitRows.map((u) => {
                    const mg = u.revenue > 0 ? (u.gp / u.revenue) * 100 : 0;
                    return `
                      <tr>
                        <td><strong>${esc(u.name)}</strong></td>
                        <td class="num">${fmtNum(u.soldCount)}</td>
                        <td class="num">${fmtMoney(u.revenue)}</td>
                        <td class="num">${fmtMoney(u.cost)}</td>
                        <td class="num"><strong style="color:${u.gp >= 0 ? 'var(--green-600)' : 'var(--red-600)'}">${fmtMoney(u.gp)}</strong></td>
                        <td class="num">${u.revenue > 0 ? mg.toFixed(1) + '%' : '—'}</td>
                      </tr>
                    `;
                  }).join('') : `<tr><td colspan="6" class="empty-state">Chưa có dữ liệu lợi nhuận gộp.</td></tr>`}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `;
      dlg.showModal();
      return;
    }

    if (kind === 'inventory') {
      const extCars = invData.cars || [];
      const intCars = internalInvList || [];
      const totalAll = extCars.length + intCars.length;
      titleEl.textContent = `Chi tiết TỒN KHO — ${fmtNum(totalAll)} xe`;
      subEl.textContent = `${scopeText} · Mua ngoài/Ký gửi: ${fmtNum(extCars.length)} xe · Xe QSD Nội bộ: ${fmtNum(intCars.length)} xe`;

      const brandOrder = ['KIA', 'MAZDA', 'PEUGEOT', 'BMW', 'MINI'];
      const brandMap = new Map();
      const addBrandCount = (brRaw, field) => {
        const br = String(brRaw || 'KHÁC').trim().toUpperCase() || 'KHÁC';
        const cur = brandMap.get(br) || { brand: br, ext: 0, int: 0 };
        cur[field]++;
        brandMap.set(br, cur);
      };
      extCars.forEach((c) => addBrandCount(c.brand, 'ext'));
      intCars.forEach((c) => addBrandCount(c.brand, 'int'));
      const brandRows = Array.from(brandMap.values()).sort((a, b) => {
        const ia = brandOrder.indexOf(a.brand);
        const ib = brandOrder.indexOf(b.brand);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return (b.ext + b.int) - (a.ext + a.int);
      });

      const unitMap = new Map();
      if (isGroupOrRegion) {
        (state.companies || []).forEach((c) => {
          if (regionFilter && c.region !== regionFilter) return;
          unitMap.set(c.id, { name: c.name, ext: 0, int: 0 });
        });
        extCars.forEach((c) => {
          const cid = c.companyId || 'KHAC';
          const cur = unitMap.get(cid) || { name: c.companyName || cid, ext: 0, int: 0 };
          cur.ext++;
          unitMap.set(cid, cur);
        });
        intCars.forEach((c) => {
          const cid = c.companyId || 'KHAC';
          const cur = unitMap.get(cid) || { name: c.companyName || cid, ext: 0, int: 0 };
          cur.int++;
          unitMap.set(cid, cur);
        });
      } else {
        extCars.forEach((c) => {
          const sr = c.showroom || 'Chưa phân Showroom';
          const cur = unitMap.get(sr) || { name: sr, ext: 0, int: 0 };
          cur.ext++;
          unitMap.set(sr, cur);
        });
        intCars.forEach((c) => {
          const sr = c.showroom || 'Kho Công ty';
          const cur = unitMap.get(sr) || { name: sr, ext: 0, int: 0 };
          cur.int++;
          unitMap.set(sr, cur);
        });
      }
      const unitRows = Array.from(unitMap.values()).sort((a, b) => (b.ext + b.int) - (a.ext + a.int));
      const unitColLabel = isGroupOrRegion ? 'Công ty Tỉnh thành' : 'Showroom / Kho';

      bodyEl.innerHTML = `
        <div class="kpi-grid" style="grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-bottom:14px">
          <div class="kpi-card" style="padding:12px 14px">
            <div class="kpi-label">Tổng tồn kho</div>
            <div class="kpi-value accent-blue">${fmtNum(totalAll)} <small>xe</small></div>
          </div>
          <div class="kpi-card" style="padding:12px 14px">
            <div class="kpi-label">Xe QSD Mua ngoài / Ký gửi</div>
            <div class="kpi-value accent-amber">${fmtNum(extCars.length)} <small>xe</small></div>
          </div>
          <div class="kpi-card" style="padding:12px 14px">
            <div class="kpi-label">Xe QSD Nội bộ</div>
            <div class="kpi-value accent-green">${fmtNum(intCars.length)} <small>xe</small></div>
          </div>
        </div>
        <div class="grid-2-equal" style="gap:16px;align-items:start">
          <div>
            <h3 style="margin:0 0 8px;font-size:14px">1. Tồn kho theo Thương hiệu</h3>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr><th>Thương hiệu</th><th class="num">Mua ngoài/KG</th><th class="num">Xe Nội bộ</th><th class="num">Tổng tồn</th></tr>
                </thead>
                <tbody>
                  ${brandRows.map((b) => `
                    <tr>
                      <td><strong>${esc(b.brand)}</strong></td>
                      <td class="num">${fmtNum(b.ext)}</td>
                      <td class="num">${fmtNum(b.int)}</td>
                      <td class="num"><strong>${fmtNum(b.ext + b.int)}</strong></td>
                    </tr>
                  `).join('')}
                  <tr class="grand-total">
                    <td>TỔNG CỘNG</td>
                    <td class="num">${fmtNum(extCars.length)}</td>
                    <td class="num">${fmtNum(intCars.length)}</td>
                    <td class="num">${fmtNum(totalAll)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
          <div>
            <h3 style="margin:0 0 8px;font-size:14px">2. Tồn kho theo ${esc(unitColLabel)}</h3>
            <div class="table-wrap" style="max-height:400px;overflow-y:auto">
              <table>
                <thead>
                  <tr><th>${esc(unitColLabel)}</th><th class="num">Mua ngoài/KG</th><th class="num">Xe Nội bộ</th><th class="num">Tổng tồn</th></tr>
                </thead>
                <tbody>
                  ${unitRows.map((u) => `
                    <tr>
                      <td><strong>${esc(u.name)}</strong></td>
                      <td class="num">${fmtNum(u.ext)}</td>
                      <td class="num">${fmtNum(u.int)}</td>
                      <td class="num"><strong>${fmtNum(u.ext + u.int)}</strong></td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `;
      dlg.showModal();
    }
  }

  function renderDashboardView(state, isAdmin, regionFilter) {
    const year = ui.reportDate.year;
    const isDashAll = ui.dashboardMonth === 'ALL';
    const month = isDashAll ? 12 : Number(ui.dashboardMonth);
    const day = isDashAll ? 31 : ui.reportDate.day;
    const prevM = month === 1 ? 12 : month - 1;
    const refIso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    let brandRows, totalRow, northRows = [], totalNorth = null, southRows = [], totalSouth = null;
    let showroomRows = [], totalShowrooms = null, activeCo = null;
    let dashLeads = state.leads;
    const isGroupOrRegion = isAdmin || Boolean(regionFilter);

    if (isGroupOrRegion) {
      if (regionFilter) {
        const regCoIds = new Set(state.companies.filter((c) => c.region === regionFilter).map((c) => c.id));
        dashLeads = state.leads.filter((l) => regCoIds.has(l.companyId));
      }
      const grp = isDashAll
        ? window.Analytics.computeDashboardAllMonths(state, year, true, null, regionFilter || null)
        : window.Analytics.computeGroupReport(state, year, month, day, regionFilter || null);
      brandRows = grp.brandRows;
      totalRow = grp.totalBrands;
      northRows = grp.northRows;
      totalNorth = grp.totalNorth;
      southRows = grp.southRows;
      totalSouth = grp.totalSouth;
    } else {
      activeCo = getActiveCompany(state);
      dashLeads = state.leads.filter((l) => l.companyId === activeCo.id);
      const coRpt = isDashAll
        ? window.Analytics.computeDashboardAllMonths(state, year, false, activeCo.id)
        : window.Analytics.computeCompanyReport(state, activeCo.id, year, month, day);
      brandRows = coRpt.brandRows;
      totalRow = coRpt.totalRow;
      showroomRows = coRpt.showroomRows || [];
      totalShowrooms = coRpt.totalShowrooms || null;
    }

    const gpBrand = window.Analytics.computeGrossProfitByBrand(state.leads, dashLeads, state.masterData.brands);
    const gpFull = window.Analytics.computeGrossProfitReport(state.leads, dashLeads);
    const invData = window.Analytics.computeInventoryCars(state.leads, dashLeads, refIso);

    // Lợi nhuận gộp theo tháng (hoặc năm) đang chọn trên bộ lọc
    let periodGp = 0;
    let periodRev = 0;
    let periodGpCount = 0;
    gpFull.rows.forEach((r) => {
      const m = String(r.invoiceDate || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
      if (!m) return;
      const ry = Number(m[1]), rm = Number(m[2]), rd = Number(m[3]);
      if (ry !== year) return;
      if (!isDashAll && (rm !== month || rd > day)) return;
      periodGpCount++;
      if (r.revenue > 0 && r.hasCostData) {
        periodRev += r.revenue;
        periodGp += r.grossProfit;
      }
    });
    const periodMargin = periodRev > 0 ? (periodGp / periodRev) * 100 : gpBrand.summary.avgMargin;
    const cumGp = gpBrand.summary.totalGrossProfit;

    // Đếm số xe Mua/bán Ký gửi có đổi xe mới (Luồng 1. BÁN XE QSD - MUA XE MỚI hoặc hình thức ĐỔI XE MỚI, đã BOOKING & có Ngày mua)
    let tradeInPeriod = 0;
    let tradeInYear = 0;
    dashLeads.forEach((l) => {
      const cType = String(l.customerType || '').trim();
      const tForm = String(l.transactionForm || '').toUpperCase();
      if (!cType.startsWith('1.') && !tForm.includes('ĐỔI XE MỚI')) return;
      const s = l.sellUsed || {};
      if (String(s.statusLast || '').trim().toUpperCase() !== 'BOOKING') return;
      const m = String(s.buyDate || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
      if (!m) return;
      const sy = Number(m[1]), sm = Number(m[2]), sd = Number(m[3]);
      if (sy !== year) return;
      tradeInYear++;
      if (isDashAll || (sm === month && sd <= day)) tradeInPeriod++;
    });

    const invScopeCoId = isGroupOrRegion ? 'ALL' : activeCo.id;
    let internalInvList = window.Analytics.computeAvailableInternalCars(state.leads || [], state.internalInventory || [], invScopeCoId).available;
    if (regionFilter) {
      const regCoIds = new Set(state.companies.filter((c) => c.region === regionFilter).map((c) => c.id));
      internalInvList = internalInvList.filter((c) => regCoIds.has(c.companyId));
    }
    const formatBrandBreakdown = (items) => {
      const counts = new Map();
      const order = ['KIA', 'MAZDA', 'PEUGEOT', 'BMW', 'MINI'];
      (items || []).forEach((c) => {
        const br = String(c.brand || 'KHÁC').trim().toUpperCase() || 'KHÁC';
        counts.set(br, (counts.get(br) || 0) + 1);
      });
      if (!counts.size) return '0 xe';
      const sorted = Array.from(counts.entries()).sort((a, b) => {
        const ia = order.indexOf(a[0]);
        const ib = order.indexOf(b[0]);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return b[1] - a[1];
      });
      return sorted.map(([br, cnt]) => `${esc(br)}: <strong>${cnt}</strong>`).join(' · ');
    };
    const extBrandHtml = formatBrandBreakdown(invData.cars);
    const intBrandHtml = formatBrandBreakdown(internalInvList);
    const totalStockCount = invData.count + internalInvList.length;

    lastDashDrillCtx = {
      state, dashLeads, isGroupOrRegion, isAdmin, regionFilter, activeCo,
      year, month, day, isDashAll, gpBrand, gpFull, invData, internalInvList,
      periodGp, cumGp, periodMargin, periodGpCount
    };

    // Tạm thời điều chỉnh chỉ tiêu 2026 toàn quốc (T12: 55/48; Cả năm: 413/405)
    if (isAdmin && !regionFilter && year === 2026) {
      if (isDashAll) {
        totalRow.tBuyKhd = 413;
        totalRow.tSellXhd = 405;
      } else if (month === 12) {
        totalRow.tBuyKhd = 55;
        totalRow.tSellXhd = 48;
      }
    }

    const buyPct = totalRow.tBuyKhd > 0 ? Math.round((totalRow.curBuyKhd / totalRow.tBuyKhd) * 100) : 0;
    const sellPct = totalRow.tSellXhd > 0 ? Math.round((totalRow.curSellXhd / totalRow.tSellXhd) * 100) : 0;
    const maxBrandVal = Math.max(1, ...brandRows.map((b) => Math.max(b.tSellXhd, b.curSellXhd, b.prevSellXhd, 1)));

    const buyPctCapped = Math.min(100, Math.max(0, buyPct));
    const sellPctCapped = Math.min(100, Math.max(0, sellPct));
    const marginCapped = Math.min(100, Math.max(0, Math.round(gpBrand.summary.avgMargin * 4)));

    const prevLabelShort = isDashAll ? `Năm ${year - 1}` : `T${prevM}`;
    const curLabelShort = isDashAll ? `Năm ${year}` : `T${month}`;

    // 1. Tốc độ quay vòng kho (Tuổi tồn TB + số xe tồn >30 / >60 ngày)
    const avgStockDays = invData.count > 0
      ? Math.round(invData.cars.reduce((sum, c) => sum + Number(c.daysInStock || 0), 0) / invData.count)
      : 0;
    const stockOver30 = invData.cars.filter((c) => Number(c.daysInStock || 0) > 30).length;
    const stockOver60 = invData.cars.filter((c) => Number(c.daysInStock || 0) > 60).length;

    // 2. Hiệu quả Chốt Phễu & Lãi trung bình/xe
    const buyFunnelTotal = Number(totalRow.curBuyKhd || 0) + Number(totalRow.curBuyGdtd || 0) + Number(totalRow.curBuyKhqt || 0);
    const buyConvPct = buyFunnelTotal > 0 ? Math.round((Number(totalRow.curBuyKhd || 0) / buyFunnelTotal) * 100) : 0;
    const sellFunnelTotal = Number(totalRow.curSellXhd || 0) + Number(totalRow.curSellKhd || 0) + Number(totalRow.curSellGdtd || 0) + Number(totalRow.curSellKhqt || 0);
    const sellConvPct = sellFunnelTotal > 0 ? Math.round((Number(totalRow.curSellXhd || 0) / sellFunnelTotal) * 100) : 0;
    const completePnLRows = (gpFull.rows || []).filter((r) => r.revenue > 0 && r.hasCostData);
    const avgGpPerCar = completePnLRows.length > 0 ? (cumGp / completePnLRows.length) : 0;

    const brandBarsHtml = brandRows.map((b) => {
      const pPrev = Math.round((b.prevSellXhd / maxBrandVal) * 100);
      const pCur = Math.round((b.curSellXhd / maxBrandVal) * 100);
      const pTgt = Math.round((b.tSellXhd / maxBrandVal) * 100);
      return `
        <div class="hbar-row">
          <div class="hbar-head">
            <strong>${esc(b.label)}</strong>
            <span class="muted">${prevLabelShort}: ${fmtNum(b.prevSellXhd)} · ${curLabelShort}: <strong style="color:var(--text)">${fmtNum(b.curSellXhd)}</strong> / ${fmtNum(b.tSellXhd)} CT</span>
          </div>
          <div class="hbar-bars">
            <div class="hbar-track"><div class="hbar-fill" style="width:${pPrev}%;background:#94a3b8" title="${prevLabelShort}: ${b.prevSellXhd}"></div></div>
            <div class="hbar-track"><div class="hbar-fill" style="width:${pCur}%;background:#0f8a5f" title="${curLabelShort}: ${b.curSellXhd}"></div></div>
            <div class="hbar-track"><div class="hbar-fill" style="width:${pTgt}%;background:#f59e0b" title="Chỉ tiêu: ${b.tSellXhd}"></div></div>
          </div>
        </div>
      `;
    }).join('');

    return `
      <section class="kpi-grid kpi-grid-6">
        <div class="kpi-card clickable" data-kpi-drill="buy" role="button" tabindex="0" title="Bấm để xem danh sách KH mua vào">
          <div class="kpi-top">
            <div class="kpi-label">${isDashAll ? `Mua vào cả năm ${year} (KHĐ)` : `Mua vào đến ${day}/${month} (KHĐ)`}</div>
            <span class="kpi-pill amber">${buyPct}% CT</span>
          </div>
          <div class="kpi-value accent-amber">${fmtNum(totalRow.curBuyKhd)} <small>/ ${fmtNum(totalRow.tBuyKhd)} CT</small></div>
          <div class="kpi-prog-track"><div class="kpi-prog-fill" style="width:${buyPctCapped}%;background:#d97706"></div></div>
          <div class="kpi-meta">KHQT: <strong>${totalRow.curBuyKhqt}</strong> · GDTD: <strong>${totalRow.curBuyGdtd}</strong> · Đổi xe mới: <strong>${fmtNum(tradeInPeriod)}</strong>${isDashAll ? '' : ` (Năm: ${fmtNum(tradeInYear)})`}</div>
        </div>

        <div class="kpi-card clickable" data-kpi-drill="sell" role="button" tabindex="0" title="Bấm để xem danh sách KH bán ra">
          <div class="kpi-top">
            <div class="kpi-label">${isDashAll ? `Bán ra cả năm ${year} (XHĐ)` : `Bán ra đến ${day}/${month} (XHĐ)`}</div>
            <span class="kpi-pill green">${sellPct}% CT</span>
          </div>
          <div class="kpi-value accent-green">${fmtNum(totalRow.curSellXhd)} <small>/ ${fmtNum(totalRow.tSellXhd)} CT</small></div>
          <div class="kpi-prog-track"><div class="kpi-prog-fill" style="width:${sellPctCapped}%;background:#0f8a5f"></div></div>
          <div class="kpi-meta">KHĐ: <strong>${totalRow.curSellKhd}</strong> · GDTD: <strong>${totalRow.curSellGdtd}</strong></div>
        </div>

        <div class="kpi-card clickable" data-kpi-drill="profit" role="button" tabindex="0" title="Bấm để xem chi tiết lợi nhuận gộp">
          <div class="kpi-top">
            <div class="kpi-label">Lợi nhuận gộp (${isDashAll ? `Năm ${year}` : `T${month}/${year}`} / Lũy kế)</div>
            <span class="kpi-pill green">Biên ${periodMargin.toFixed(1)}%</span>
          </div>
          <div class="kpi-value accent-green">${fmtMoney(periodGp)} <small>/ ${fmtMoney(cumGp)} LK</small></div>
          <div class="kpi-prog-track"><div class="kpi-prog-fill" style="width:${marginCapped}%;background:#0f8a5f"></div></div>
          <div class="kpi-meta">${isDashAll ? `Năm ${year}` : `Tháng ${month}`}: <strong>${fmtMoney(periodGp)}</strong> (${fmtNum(periodGpCount)} xe) · TB: <strong>${fmtMoney(avgGpPerCar)}</strong>/xe</div>
        </div>

        <div class="kpi-card clickable" data-kpi-drill="inventory" role="button" tabindex="0" title="Bấm để xem chi tiết tồn kho nội bộ & mua ngoài">
          <div class="kpi-top">
            <div class="kpi-label">TỒN KHO</div>
            <span class="kpi-pill blue">${isAdmin ? 'Toàn quốc' : (regionFilter ? esc(regionFilter) : 'Đơn vị')}</span>
          </div>
          <div class="kpi-value accent-blue">${fmtNum(totalStockCount)} <small>xe</small></div>
          <div class="kpi-meta" style="line-height:1.5">
            <div>• Mua ngoài/ký gửi: <strong>${fmtNum(invData.count)}</strong> (${extBrandHtml})</div>
            <div>• Xe nội bộ: <strong>${fmtNum(internalInvList.length)}</strong> (${intBrandHtml})</div>
          </div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <div class="kpi-label">${isDashAll ? `Bán ra xe QSD Nội bộ (Năm ${year})` : `Bán ra xe QSD Nội bộ (T${month} / Năm)`}</div>
          </div>
          <div class="kpi-value" style="color:var(--green-600)">${fmtNum(totalRow.internalMonth)} <small>/ ${fmtNum(totalRow.internalYear)} xe</small></div>
          <div class="kpi-meta">Lũy kế XHĐ xe nội bộ năm ${year}</div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <div class="kpi-label">Tốc độ quay vòng kho</div>
            <span class="kpi-pill ${stockOver60 > 0 ? 'red' : stockOver30 > 0 ? 'amber' : 'green'}">${stockOver60 > 0 ? `${stockOver60} xe >60d` : stockOver30 > 0 ? `${stockOver30} xe >30d` : 'Tồn khỏe'}</span>
          </div>
          <div class="kpi-value ${avgStockDays > 45 ? 'accent-amber' : 'accent-blue'}">${fmtNum(avgStockDays)} <small>ngày TB</small></div>
          <div class="kpi-meta">Tồn &gt;30 ngày: <strong>${fmtNum(stockOver30)}</strong> · &gt;60 ngày: <strong style="color:${stockOver60 > 0 ? 'var(--red-600)' : 'inherit'}">${fmtNum(stockOver60)}</strong> · Vốn: <strong>${fmtMoney(invData.totalCapital)}</strong></div>
        </div>
      </section>

      ${renderOverdueCareCardsHtml(dashLeads)}

      <section class="grid-dash-split">
        <div class="panel">
          <div class="panel-header">
            <h2 class="panel-title">Lợi nhuận gộp — Tổng &amp; theo Thương hiệu</h2>
            <span class="badge badge-green">${fmtNum(gpBrand.summary.soldCount)} xe XHĐ · ${fmtMoney(gpBrand.summary.totalGrossProfit)}</span>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Thương hiệu</th>
                  <th class="num">Xe</th>
                  <th class="num">Doanh thu</th>
                  <th class="num">Giá vốn</th>
                  <th class="num">LN gộp</th>
                  <th class="num">Biên</th>
                </tr>
              </thead>
              <tbody>
                ${gpBrand.byBrand.map((b) => `
                  <tr>
                    <td><strong>${esc(b.brand)}</strong></td>
                    <td class="num">${fmtNum(b.soldCount)}</td>
                    <td class="num">${fmtMoney(b.revenue)}</td>
                    <td class="num">${fmtMoney(b.cost)}</td>
                    <td class="num"><strong style="color:${b.grossProfit >= 0 ? 'var(--green-600)' : 'var(--red-600)'}">${fmtMoney(b.grossProfit)}</strong></td>
                    <td class="num">${b.revenue > 0 ? b.marginPct.toFixed(1) + '%' : '—'}</td>
                  </tr>
                `).join('')}
                <tr class="grand-total">
                  <td>TỔNG CỘNG</td>
                  <td class="num">${fmtNum(gpBrand.summary.soldCount)}</td>
                  <td class="num">${fmtMoney(gpBrand.summary.totalRevenue)}</td>
                  <td class="num">${fmtMoney(gpBrand.summary.totalCostOfGoods + gpBrand.summary.totalRefurbish)}</td>
                  <td class="num">${fmtMoney(gpBrand.summary.totalGrossProfit)}</td>
                  <td class="num">${gpBrand.summary.avgMargin.toFixed(1)}%</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div class="panel">
          <div class="panel-header">
            <h2 class="panel-title">Biểu đồ Lợi nhuận gộp &amp; Biên LN (%) theo 12 tháng (${year})</h2>
            <div class="legend-row" style="margin:0">
              <span><i class="legend-dot" style="background:#0f8a5f;border-radius:2px"></i>LN gộp (Trđ)</span>
              <span><i class="legend-dot" style="background:#2563eb"></i>Biên LN (%)</span>
            </div>
          </div>
          <div class="panel-body">
            ${renderMonthlyGrossProfitChart(gpFull.rows, year)}
          </div>
        </div>
      </section>

      ${(() => {
        const unitRows = isGroupOrRegion ? [...northRows, ...southRows] : showroomRows;
        const monthlyRows = computeMonthlyBuySellSeries(dashLeads, year);
        const scopeName = isAdmin
          ? 'Khối Bán Lẻ (21 Công ty)'
          : regionFilter
            ? regionFilter
            : (activeCo ? activeCo.name : '');
        const periodDesc = isDashAll ? `Cả năm ${year}` : `Tháng ${month}/${year}`;
        const monthlyChartTitle = `Biểu đồ Thực hiện Mua vào & Bán ra theo tháng — Năm ${year}${scopeName ? ' (' + scopeName + ')' : ''}`;
        const unitTableTitle = isAdmin
          ? 'Bảng tổng hợp 21 Công ty Tỉnh thành (Phía Bắc & Phía Nam)'
          : regionFilter
            ? `Bảng tổng hợp các Công ty ${regionFilter} (${unitRows.length} Công ty)`
            : `Bảng tổng hợp theo từng Showroom (${showroomRows.length} Showroom)`;
        const unitColLabel = isGroupOrRegion ? 'Công ty' : 'Showroom';
        const rowHtml = (c) => `
          <tr>
            <td><strong>${esc(c.label)}</strong></td>
            <td class="num">${c.prevBuyKhd} / ${c.prevSellXhd}</td>
            <td class="num"><strong>${c.curBuyKhd} / ${c.curSellXhd}</strong></td>
            <td class="num">${c.tonKho}</td>
            <td class="num">${c.internalYear}</td>
          </tr>
        `;
        const subRowHtml = (r, isGrand) => `
          <tr class="${isGrand ? 'grand-total' : ''}" style="${isGrand ? '' : 'background:#eef3f8;font-weight:700'}">
            <td><strong>${esc(r.label)}</strong></td>
            <td class="num"><strong>${r.prevBuyKhd} / ${r.prevSellXhd}</strong></td>
            <td class="num"><strong>${r.curBuyKhd} / ${r.curSellXhd}</strong></td>
            <td class="num"><strong>${r.tonKho}</strong></td>
            <td class="num"><strong>${r.internalYear}</strong></td>
          </tr>
        `;
        const grandAll = isAdmin ? {
          label: 'TỔNG TOÀN QUỐC (21 CÔNG TY)',
          prevBuyKhd: Number(totalNorth?.prevBuyKhd || 0) + Number(totalSouth?.prevBuyKhd || 0),
          prevSellXhd: Number(totalNorth?.prevSellXhd || 0) + Number(totalSouth?.prevSellXhd || 0),
          curBuyKhd: Number(totalNorth?.curBuyKhd || 0) + Number(totalSouth?.curBuyKhd || 0),
          curSellXhd: Number(totalNorth?.curSellXhd || 0) + Number(totalSouth?.curSellXhd || 0),
          tonKho: Number(totalNorth?.tonKho || 0) + Number(totalSouth?.tonKho || 0),
          internalYear: Number(totalNorth?.internalYear || 0) + Number(totalSouth?.internalYear || 0)
        } : (regionFilter ? (regionFilter === 'PHÍA BẮC' ? totalNorth : totalSouth) : totalShowrooms);

        return `
          <section class="grid-dash-charts">
            <div class="panel">
              <div class="panel-header">
                <h2 class="panel-title">Số lượng xe bán ra (XHĐ) — ${esc(periodDesc)}</h2>
                <span class="badge badge-blue">${fmtNum(totalRow.curSellXhd)} xe</span>
              </div>
              <div class="panel-body">
                ${renderBrandShareDonutChart(brandRows, periodDesc)}
              </div>
            </div>

            <div class="panel">
              <div class="panel-header">
                <h2 class="panel-title">${esc(monthlyChartTitle)}</h2>
                <div class="legend-row" style="margin:0">
                  <span><i class="legend-dot" style="background:#d97706;border-radius:2px"></i>Mua vào (KHĐ)</span>
                  <span><i class="legend-dot" style="background:#0f8a5f;border-radius:2px"></i>Bán ra (XHĐ)</span>
                </div>
              </div>
              <div class="panel-body">
                ${renderMonthlyBuySellBarChart(monthlyRows, year)}
              </div>
            </div>
          </section>

          ${(() => {
            const scored = (unitRows || []).map((u) => {
              const actual = Number(u.curBuyKhd || 0) + Number(u.curSellXhd || 0);
              const target = Number(u.tBuyKhd || 0) + Number(u.tSellXhd || 0);
              const pct = target > 0 ? Math.round((actual / target) * 100) : (actual > 0 ? 100 : 0);
              return { ...u, actual, target, pct };
            });
            const top5 = [...scored]
              .sort((a, b) => (b.pct - a.pct) || (b.actual - a.actual) || (Number(b.curSellXhd || 0) - Number(a.curSellXhd || 0)))
              .slice(0, 5);
            const topKeys = new Set(top5.map((x) => x.label));
            const lagPool = scored.filter((x) => !topKeys.has(x.label));
            const bottom5 = (lagPool.length ? lagPool : [...scored])
              .sort((a, b) => {
                const aHasT = a.target > 0 ? 0 : 1;
                const bHasT = b.target > 0 ? 0 : 1;
                if (aHasT !== bHasT) return aHasT - bHasT;
                return (a.pct - b.pct) || (a.actual - b.actual) || (Number(b.tonKho || 0) - Number(a.tonKho || 0));
              })
              .slice(0, 5);
            const unitTypeLabel = isGroupOrRegion ? 'Công ty' : 'Showroom';
            const rankRow = (r, isTop) => `
              <tr>
                <td><strong>${esc(r.label)}</strong></td>
                <td class="num">${fmtNum(r.curBuyKhd || 0)} / ${fmtNum(r.curSellXhd || 0)}</td>
                <td class="num">${fmtNum(r.tBuyKhd || 0)} / ${fmtNum(r.tSellXhd || 0)}</td>
                <td class="num"><span class="badge ${isTop ? 'badge-green' : (r.pct < 30 ? 'badge-red' : 'badge-amber')}">${r.pct}% CT</span></td>
              </tr>
            `;
            return `
              <section class="grid-2-equal">
                <div class="panel">
                  <div class="panel-header">
                    <h2 class="panel-title">Top 5 ${unitTypeLabel} Dẫn đầu (${esc(periodDesc)})</h2>
                    <span class="badge badge-green">Hiệu suất cao</span>
                  </div>
                  <div class="table-wrap">
                    <table>
                      <thead><tr><th>${unitTypeLabel}</th><th class="num">TH (M/B)</th><th class="num">CT (M/B)</th><th class="num">% Đạt</th></tr></thead>
                      <tbody>${top5.length ? top5.map((r) => rankRow(r, true)).join('') : '<tr><td colspan="4" class="empty-state">Chưa có dữ liệu.</td></tr>'}</tbody>
                    </table>
                  </div>
                </div>
                <div class="panel">
                  <div class="panel-header">
                    <h2 class="panel-title">Top 5 ${unitTypeLabel} Cần đôn đốc (${esc(periodDesc)})</h2>
                    <span class="badge badge-red">Cần hỗ trợ</span>
                  </div>
                  <div class="table-wrap">
                    <table>
                      <thead><tr><th>${unitTypeLabel}</th><th class="num">TH (M/B)</th><th class="num">CT (M/B)</th><th class="num">% Đạt</th></tr></thead>
                      <tbody>${bottom5.length ? bottom5.map((r) => rankRow(r, false)).join('') : '<tr><td colspan="4" class="empty-state">Chưa có dữ liệu.</td></tr>'}</tbody>
                    </table>
                  </div>
                </div>
              </section>
            `;
          })()}
        `;
      })()}
    `;
  }

  function funnelRow(label, count, maxVal, color) {
    const pct = Math.max(count > 0 ? 5 : 0, Math.round((count / Math.max(1, maxVal)) * 100));
    return `
      <div class="funnel-row">
        <span>${esc(label)}</span>
        <div class="funnel-track"><div class="funnel-fill" style="width:${pct}%;background:${color}"></div></div>
        <strong class="num">${fmtNum(count)}</strong>
      </div>
    `;
  }

  function renderBrandComparisonSvg(brandRows, maxVal) {
    const w = 560, h = 210, padL = 34, padB = 28, padT = 16, padR = 14;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const grpW = plotW / Math.max(1, brandRows.length);
    const barW = Math.min(18, grpW * 0.22);

    let grid = '';
    for (let i = 0; i <= 4; i++) {
      const y = padT + (plotH * i) / 4;
      const v = Math.round(maxVal * (1 - i / 4));
      grid += `<line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="#e2e8f0" stroke-dasharray="3 3" />`;
      grid += `<text x="${padL - 6}" y="${y + 4}" text-anchor="end" font-size="10" fill="#64748b">${v}</text>`;
    }

    let bars = '';
    brandRows.forEach((b, idx) => {
      const cx = padL + idx * grpW + grpW / 2;
      const h1 = (b.prevSellXhd / maxVal) * plotH;
      const h2 = (b.curSellXhd / maxVal) * plotH;
      const h3 = (b.tSellXhd / maxVal) * plotH;
      bars += `<rect x="${cx - barW * 1.6}" y="${padT + plotH - h1}" width="${barW}" height="${h1}" rx="3" fill="#94a3b8"></rect>`;
      bars += `<rect x="${cx - barW * 0.5}" y="${padT + plotH - h2}" width="${barW}" height="${h2}" rx="3" fill="#0f8a5f"></rect>`;
      bars += `<rect x="${cx + barW * 0.6}" y="${padT + plotH - h3}" width="${barW}" height="${h3}" rx="3" fill="#f59e0b"></rect>`;
      bars += `<text x="${cx}" y="${h - 8}" text-anchor="middle" font-size="11" font-weight="700" fill="#0f172a">${esc(b.label)}</text>`;
    });

    return `<svg class="chart-svg" viewBox="0 0 ${w} ${h}">${grid}${bars}</svg>`;
  }

  // ---------- 12-MONTH PLAN & ACTUAL TABLES RENDERER ----------
  function renderAnnualTable(titleBanner, bannerClass, data, isGroup, isEditablePlan, tableYear) {
    const yr = tableYear || ui.reportDate.year;
    const periods = [
      { label: 'THÁNG 1', q: false, idx: 0 }, { label: 'THÁNG 2', q: false, idx: 1 }, { label: 'THÁNG 3', q: false, idx: 2 },
      { label: 'QUÝ I', q: true, months: [0, 1, 2] },
      { label: 'THÁNG 4', q: false, idx: 3 }, { label: 'THÁNG 5', q: false, idx: 4 }, { label: 'THÁNG 6', q: false, idx: 5 },
      { label: 'QUÝ II', q: true, months: [3, 4, 5] },
      { label: 'THÁNG 7', q: false, idx: 6 }, { label: 'THÁNG 8', q: false, idx: 7 }, { label: 'THÁNG 9', q: false, idx: 8 },
      { label: 'QUÝ III', q: true, months: [6, 7, 8] },
      { label: 'THÁNG 10', q: false, idx: 9 }, { label: 'THÁNG 11', q: false, idx: 10 }, { label: 'THÁNG 12', q: false, idx: 11 },
      { label: 'QUÝ IV', q: true, months: [9, 10, 11] },
      { label: `CẢ NĂM ${yr}`, q: true, isYear: true, months: [0,1,2,3,4,5,6,7,8,9,10,11] }
    ];

    const headerTop = periods.map((p) => `<th colspan="2" class="${p.q ? 'annual-th-quarter' : 'annual-th-month'}">${p.label}</th>`).join('');
    const headerSub = periods.map(() => `<th class="annual-th-sub">Mua<br>KHĐ</th><th class="annual-th-sub">Bán<br>XHĐ</th>`).join('');

    function renderAnnualRow(r) {
      const cls = r.rowType === 'grand-total'
        ? 'row-grand-total'
        : (r.rowType === 'subtotal' || r.rowType === 'region-total')
          ? 'row-subtotal'
          : r.rowType === 'company'
            ? 'row-company'
            : r.rowType === 'model' ? 'row-model' : 'row-brand';

      const canEdit = isEditablePlan && r.scopeKey && (r.rowType === 'brand' || r.rowType === 'model' || r.rowType === 'company');
      const cells = periods.map((p) => {
        if (p.q) {
          const sumB = p.months.reduce((s, m) => s + Number(r.buy[m] || 0), 0);
          const sumS = p.months.reduce((s, m) => s + Number(r.sell[m] || 0), 0);
          const cCls = p.isYear ? 'annual-y-cell' : 'annual-q-cell';
          return `<td class="${cCls}">${fmtCell(sumB)}</td><td class="${cCls}">${fmtCell(sumS)}</td>`;
        }
        const bVal = r.buy[p.idx];
        const sVal = r.sell[p.idx];
        if (canEdit) {
          return `
            <td class="editable-cell" data-plan-year="${yr}" data-plan-key="${esc(r.scopeKey)}" data-plan-kind="buy" data-plan-month="${p.idx}" title="Nhấp để nhập Kế hoạch Mua T${p.idx + 1}/${yr}">${fmtCell(bVal)}</td>
            <td class="editable-cell" data-plan-year="${yr}" data-plan-key="${esc(r.scopeKey)}" data-plan-kind="sell" data-plan-month="${p.idx}" title="Nhấp để nhập Kế hoạch Bán T${p.idx + 1}/${yr}">${fmtCell(sVal)}</td>
          `;
        }
        return `<td>${fmtCell(bVal)}</td><td>${fmtCell(sVal)}</td>`;
      }).join('');

      let stickyContent = esc(r.label);
      if (r.rowType === 'brand' && Array.isArray(r.modelRows) && r.modelRows.length > 0) {
        const isOpen = Boolean(ui.expandedBrands[r.brand || r.label]);
        stickyContent = `<button type="button" class="brand-toggle-btn" data-toggle-brand="${esc(r.brand || r.label)}"><span>${isOpen ? '▾' : '▸'}</span><span>${esc(r.label)}</span></button>`;
      }

      return `<tr class="${cls}"><td class="col-sticky">${stickyContent}</td>${cells}</tr>`;
    }

    function renderBrandBlock(brandRows) {
      let html = '';
      brandRows.forEach((br) => {
        html += renderAnnualRow(br);
        if (ui.expandedBrands[br.brand || br.label] && Array.isArray(br.modelRows)) {
          br.modelRows.forEach((mr) => { html += renderAnnualRow(mr); });
        }
      });
      return html;
    }

    if (!isGroup) {
      const hasShowrooms = Array.isArray(data.showroomRows) && data.showroomRows.length > 0;
      return `
        <div class="section-heading">
          <span>I. THỐNG KÊ THEO THƯƠNG HIỆU &amp; DÒNG XE</span>
        </div>
        <div class="exec-table-wrap" style="margin-bottom:${hasShowrooms ? '18px' : '0'}">
          <table class="exec-table">
            <thead>
              <tr><th colspan="35" class="${bannerClass}">${esc(titleBanner)} — THEO THƯƠNG HIỆU</th></tr>
              <tr><th rowspan="2" class="col-sticky">THƯƠNG HIỆU / DÒNG XE</th>${headerTop}</tr>
              <tr>${headerSub}</tr>
            </thead>
            <tbody>${renderBrandBlock(data.brandRows)}${renderAnnualRow(data.totalBrands)}</tbody>
          </table>
        </div>
        ${hasShowrooms ? `
          <div class="section-heading">
            <span>II. THỐNG KÊ THEO TỪNG SHOWROOM (${data.showroomRows.length} SHOWROOM)</span>
          </div>
          <div class="exec-table-wrap">
            <table class="exec-table">
              <thead>
                <tr><th colspan="35" class="${bannerClass}">${esc(titleBanner)} — THEO SHOWROOM</th></tr>
                <tr><th rowspan="2" class="col-sticky">SHOWROOM</th>${headerTop}</tr>
                <tr>${headerSub}</tr>
              </thead>
              <tbody>
                ${data.showroomRows.map(renderAnnualRow).join('')}
                ${renderAnnualRow(data.totalShowrooms)}
              </tbody>
            </table>
          </div>
        ` : ''}
      `;
    }

    return `
      <div class="section-heading">
        <span>THỐNG KÊ THEO THƯƠNG HIỆU / DÒNG XE &amp; 21 CÔNG TY TỈNH THÀNH</span>
      </div>
      <div class="exec-table-wrap">
        <table class="exec-table">
          <thead>
            <tr><th colspan="35" class="${bannerClass}">${esc(titleBanner)}</th></tr>
            <tr><th rowspan="2" class="col-sticky">THƯƠNG HIỆU / DÒNG XE</th>${headerTop}</tr>
            <tr>${headerSub}</tr>
          </thead>
          <tbody>
            ${renderBrandBlock(data.brandRows)}
            ${renderAnnualRow(data.totalBrands)}
            ${data.northRows.map(renderAnnualRow).join('')}
            ${renderAnnualRow(data.totalNorth)}
            ${data.southRows.map(renderAnnualRow).join('')}
            ${renderAnnualRow(data.totalSouth)}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderReportSubTabs() {
    if (ui.reportSubTab === 'actual2024') ui.reportSubTab = 'realtime';
    return `
      <div class="tabs">
        <button class="tab-btn ${ui.reportSubTab === 'realtime' ? 'active' : ''}" data-rpt-sub="realtime">1. Báo cáo Real-time</button>
        <button class="tab-btn ${ui.reportSubTab === 'plan2027' ? 'active' : ''}" data-rpt-sub="plan2027">2. Kế hoạch 2027</button>
        <button class="tab-btn ${ui.reportSubTab === 'actual2027' ? 'active' : ''}" data-rpt-sub="actual2027">3. Thực hiện 2027</button>
        <button class="tab-btn ${ui.reportSubTab === 'plan' ? 'active' : ''}" data-rpt-sub="plan">4. Kế hoạch 2026</button>
        <button class="tab-btn ${ui.reportSubTab === 'actual' ? 'active' : ''}" data-rpt-sub="actual">5. Thực hiện 2026</button>
        <button class="tab-btn ${ui.reportSubTab === 'actual2025' ? 'active' : ''}" data-rpt-sub="actual2025">6. Thực hiện 2025</button>
      </div>
    `;
  }

  function renderExpandAllBtn() {
    const anyOpen = Object.values(ui.expandedBrands).some(Boolean);
    return `<button class="btn btn-sm btn-secondary" id="btn-toggle-all-brands">${anyOpen ? '▴ Thu gọn theo Thương hiệu' : '▾ Mở rộng tất cả Dòng xe'}</button>`;
  }

  // ---------- 25-COLUMN REPORT VIEWS ----------
  function renderAdminReportView(state, user) {
    const isGlobalAdmin = !user || user.role === 'ADMIN';
    const regionFilter = getRegionFilterForUser(user);
    const regionTitle = regionFilter ? (regionFilter === 'PHÍA BẮC' ? 'MIỀN BẮC (10 CÔNG TY)' : 'MIỀN NAM (11 CÔNG TY)') : 'KHỐI BÁN LẺ';
    const { year, month, day } = ui.reportDate;
    let contentHtml = '';

    if (ui.reportSubTab === 'realtime') {
      const grp = window.Analytics.computeGroupReport(state, year, month, day, regionFilter);
      contentHtml = `
        <div class="section-heading">
          <span>THỐNG KÊ THEO THƯƠNG HIỆU / DÒNG XE &amp; ${regionFilter ? esc(regionTitle) : '21 CÔNG TY TỈNH THÀNH'} (Bấm ▸ để mở rộng dòng xe)</span>
        </div>
        <div class="exec-table-wrap">
          <table class="exec-table">
            ${render25ColHeader('THƯƠNG HIỆU / DÒNG XE')}
            <tbody>
              ${renderBrandRows25WithExpand(grp.brandRows, isGlobalAdmin)}
              ${render25ColRow(grp.totalBrands, false)}
              ${grp.northRows.length ? `${grp.northRows.map((r) => render25ColRow(r, isGlobalAdmin)).join('')}${render25ColRow(grp.totalNorth, false)}` : ''}
              ${grp.southRows.length ? `${grp.southRows.map((r) => render25ColRow(r, isGlobalAdmin)).join('')}${render25ColRow(grp.totalSouth, false)}` : ''}
            </tbody>
          </table>
        </div>
      `;
    } else if (ui.reportSubTab === 'plan2027' || ui.reportSubTab === 'plan') {
      const planYear = ui.reportSubTab === 'plan2027' ? 2027 : 2026;
      const ann = window.Analytics.computeAnnualTables(state, planYear, null, regionFilter);
      const defaultUrl = planYear === 2026
        ? 'https://docs.google.com/spreadsheets/d/1IjQTNgEOMbpwbz070WH1NQ78DcOoRLlgNw_hW1FSyNs/edit'
        : '';
      const defaultTab = planYear === 2026 ? 'TOÀN QUỐC' : '';
      const defaultRange = 'BW1:DE250';
      contentHtml = `
        ${isGlobalAdmin ? `
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px;padding:10px 12px;background:#f0f6fd;border:1px solid #bfdbfe;border-radius:8px">
            <strong style="font-size:12.5px;color:#002244">↓ Kéo Kế hoạch ${planYear} từ Google Sheet:</strong>
            <input type="url" id="plan-pull-url" value="${esc(defaultUrl)}" placeholder="Dán link Google Sheet chứa bảng KẾ HOẠCH ${planYear}..." style="flex:1;min-width:220px;padding:6px 9px;font-size:12.5px" />
            <input type="text" id="plan-pull-tab" value="${esc(defaultTab)}" placeholder="Tên tab (VD: TOÀN QUỐC)" style="width:130px;padding:6px 9px;font-size:12.5px" />
            <input type="text" id="plan-pull-range" value="${esc(defaultRange)}" placeholder="Vùng ô (VD: BW1:DE250)" style="width:110px;padding:6px 9px;font-size:12.5px" />
            <button type="button" class="btn btn-sm btn-primary" id="btn-pull-plan-year" data-plan-pull-year="${planYear}">↓ Kéo Kế hoạch ${planYear} về App</button>
            <label class="btn btn-sm btn-success" style="cursor:pointer;display:inline-flex;align-items:center;gap:4px;margin:0">
              Tải file Excel (.xlsx)
              <input type="file" id="plan-excel-upload-group" data-plan-excel-year="${planYear}" accept=".xlsx,.csv" style="display:none" />
            </label>
          </div>
        ` : ''}
        ${renderAnnualTable(`KẾ HOẠCH ${planYear} — ${regionTitle}`, 'annual-banner-plan', ann.plan, true, isGlobalAdmin, planYear)}
      `;
    } else {
      const targetY = ui.reportSubTab === 'actual2027'
        ? 2027
        : (ui.reportSubTab === 'actual2025' ? 2025 : 2026);
      const ann = window.Analytics.computeAnnualTables(state, targetY, null, regionFilter);
      contentHtml = `
        <div style="margin-bottom:10px;font-size:12.5px;color:#003a70;font-weight:600">
          ✓ Quy tắc quét tự động năm ${targetY}: Mua vào (BOOKING + Ngày ký HĐ mua) · Bán ra (Xe mua ngoài + có Ngày XHĐ).
        </div>
        ${renderAnnualTable(`THỰC HIỆN ${targetY} — ${regionTitle} (XE MUA NGOÀI & ĐÃ XHĐ)`, 'annual-banner-actual', ann.actual, true, false, targetY)}
      `;
    }

    return `
      <div class="panel">
        <div class="panel-header">
          <div>
            <h2 class="panel-title">BÁO CÁO TỔNG HỢP XE DU LỊCH ĐÃ QUA SỬ DỤNG — ${regionFilter ? esc(regionTitle) : 'KHỐI BÁN LẺ'}</h2>
            <p class="muted">Gồm Real-time 25 cột (${year}), Kế hoạch &amp; Thực hiện 2027, Kế hoạch &amp; Thực hiện 2026 và Thực hiện 2025</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            ${renderExpandAllBtn()}
            <button class="btn btn-sm btn-secondary" data-print-report="1">In / PDF</button>
            ${isGlobalAdmin ? '<button class="btn btn-sm btn-primary" id="btn-export-report-sheet">XUẤT BÁO CÁO</button>' : ''}
          </div>
        </div>
        ${renderReportSubTabs()}
        <div class="panel-body">${contentHtml}</div>
      </div>
    `;
  }

  function renderCompanyReportView(state, co) {
    const { year, month, day } = ui.reportDate;
    let contentHtml = '';

    if (ui.reportSubTab === 'realtime') {
      const rpt = window.Analytics.computeCompanyReport(state, co.id, year, month, day);
      const hasShowrooms = Array.isArray(rpt.showroomRows) && rpt.showroomRows.length > 0;
      contentHtml = `
        <div class="section-heading">
          <span>I. THỐNG KÊ THEO THƯƠNG HIỆU &amp; DÒNG XE (Bấm ▸ để mở rộng dòng xe)</span>
        </div>
        <div class="exec-table-wrap" style="margin-bottom:${hasShowrooms ? '18px' : '0'}">
          <table class="exec-table">
            ${render25ColHeader('THƯƠNG HIỆU / DÒNG XE')}
            <tbody>
              ${renderBrandRows25WithExpand(rpt.brandRows, true)}
              ${render25ColRow(rpt.totalRow, false)}
            </tbody>
          </table>
        </div>
        ${hasShowrooms ? `
          <div class="section-heading">
            <span>II. THỐNG KÊ THỰC HIỆN THEO TỪNG SHOWROOM THUỘC ${esc(co.name)} (${rpt.showroomRows.length} SHOWROOM)</span>
          </div>
          <div class="exec-table-wrap">
            <table class="exec-table">
              ${render25ColHeader('SHOWROOM')}
              <tbody>
                ${rpt.showroomRows.map((r) => render25ColRow(r, true)).join('')}
                ${render25ColRow(rpt.totalShowrooms, false)}
              </tbody>
            </table>
          </div>
        ` : ''}
      `;
    } else if (ui.reportSubTab === 'plan2027' || ui.reportSubTab === 'plan') {
      const planYear = ui.reportSubTab === 'plan2027' ? 2027 : 2026;
      const ann = window.Analytics.computeAnnualTables(state, planYear, co.id);
      const curUser = getCurrentUser();
      const isGlobalAdmin = !curUser || curUser.role === 'ADMIN';
      const defaultUrl = planYear === 2026
        ? 'https://docs.google.com/spreadsheets/d/1IjQTNgEOMbpwbz070WH1NQ78DcOoRLlgNw_hW1FSyNs/edit'
        : '';
      const defaultTab = planYear === 2026 ? co.name : '';
      contentHtml = `
        ${isGlobalAdmin ? `
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px;padding:10px 12px;background:#f0f6fd;border:1px solid #bfdbfe;border-radius:8px">
            <strong style="font-size:12.5px;color:#002244">↓ Kéo Kế hoạch ${planYear} (${esc(co.name)}):</strong>
            <input type="url" id="co-plan-pull-url" value="${esc(defaultUrl)}" placeholder="Dán link Google Sheet chứa Kế hoạch ${planYear}..." style="flex:1;min-width:210px;padding:6px 9px;font-size:12.5px" />
            <input type="text" id="co-plan-pull-tab" value="${esc(defaultTab)}" placeholder="Tên tab (VD: ${esc(co.name)})" style="width:165px;padding:6px 9px;font-size:12.5px" />
            <input type="text" id="co-plan-pull-range" value="BW1:DE120" placeholder="Vùng ô (VD: BW1:DE120)" style="width:105px;padding:6px 9px;font-size:12.5px" />
            <button type="button" class="btn btn-sm btn-primary" id="btn-pull-company-plan" data-co-plan-id="${esc(co.id)}" data-co-plan-year="${planYear}">↓ Kéo Kế hoạch ${planYear}</button>
            <label class="btn btn-sm btn-success" style="cursor:pointer;display:inline-flex;align-items:center;gap:4px;margin:0">
              Tải file Excel (.xlsx)
              <input type="file" id="plan-excel-upload-company" data-co-excel-id="${esc(co.id)}" data-co-excel-year="${planYear}" accept=".xlsx,.csv" style="display:none" />
            </label>
          </div>
        ` : ''}
        ${renderAnnualTable(`KẾ HOẠCH ${planYear} — ${co.name} (Nhấp vào ô tháng để nhập)`, 'annual-banner-plan', ann.plan, false, true, planYear)}
      `;
    } else {
      const targetY = ui.reportSubTab === 'actual2027'
        ? 2027
        : (ui.reportSubTab === 'actual2025' ? 2025 : 2026);
      const ann = window.Analytics.computeAnnualTables(state, targetY, co.id);
      contentHtml = `
        <div style="margin-bottom:10px;font-size:12.5px;color:#003a70;font-weight:600">
          ✓ Tự động quét dữ liệu năm ${targetY} của ${esc(co.name)}: Mua vào (BOOKING + Ngày ký HĐ) · Bán ra (Xe mua ngoài + có Ngày XHĐ).
        </div>
        ${renderAnnualTable(`THỰC HIỆN ${targetY} — ${co.name} (XE MUA NGOÀI & ĐÃ XHĐ)`, 'annual-banner-actual', ann.actual, false, false, targetY)}
      `;
    }

    return `
      <div class="panel">
        <div class="panel-header">
          <div>
            <h2 class="panel-title">Báo cáo Đơn vị — ${esc(co.name)} (Năm ${year})</h2>
            <p class="muted">Bấm ▸ bên cạnh Thương hiệu để mở rộng từng dòng xe, hoặc bấm nút Thu gọn để xem tổng theo Thương hiệu.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            ${renderExpandAllBtn()}
            <button class="btn btn-sm btn-secondary" data-print-report="1">In / Lưu PDF</button>
          </div>
        </div>
        ${renderReportSubTabs()}
        <div class="panel-body">${contentHtml}</div>
      </div>
    `;
  }

  // ---------- TARGETS (CHỈ TIÊU THEO SHOWROOM & DÒNG XE) VIEW ----------
  function renderTargetsView(state, user) {
    const isAdminGlobal = user.role === 'ADMIN' && !isAdminActingAsCompany(user);
    const activeCo = isAdminGlobal
      ? (state.companies.find((c) => c.id === ui.targetEditor.companyId) || state.companies[0])
      : getActiveCompany(state);
    if (!activeCo) return '<div class="panel"><div class="panel-body">Không tìm thấy công ty.</div></div>';

    ui.targetEditor.companyId = activeCo.id;
    const showrooms = Array.isArray(activeCo.showrooms) && activeCo.showrooms.length ? activeCo.showrooms : [activeCo.name];
    if (!ui.targetEditor.showroom || !showrooms.includes(ui.targetEditor.showroom)) {
      ui.targetEditor.showroom = showrooms[0];
    }

    const yr = Number(ui.targetEditor.year) || 2027;
    const mo = Number(ui.targetEditor.month) || 1;
    const mIdx = mo - 1;
    const sr = ui.targetEditor.showroom;

    const brandModels = {
      KIA: ['Morning', 'Soluto', 'K3/Cerato', 'K5/Optima', 'Sonet', 'Seltos', 'CARENS', 'SPORTAGE', 'Sorento', 'Carnival', 'SEDONA', 'Xe Kia Khác'],
      MAZDA: ['Mazda 2', 'Mazda 3', 'Mazda 6', 'CX-3', 'CX-30', 'CX-5', 'CX-8', 'Xe Mazda Khác'],
      PEUGEOT: ['Peugeot 2008', 'Peugeot 3008', 'Peugeot 5008', 'Peugeot 408', 'TRAVELLER', 'Xe Peugeot khác'],
      BMW: ['3 Series', '4 Series', '5 SERIES', '7 SERIES', 'X3', 'X4', 'X5', 'X6', 'X7', 'Xe khác'],
      MINI: ['MINI']
    };

    const yearOpts = [2027, 2026, 2025].map((y) => `<option value="${y}" ${yr === y ? 'selected' : ''}>Năm ${y}</option>`).join('');
    const monthOpts = Array.from({ length: 12 }, (_, i) =>
      `<option value="${i + 1}" ${mo === i + 1 ? 'selected' : ''}>Tháng ${i + 1}</option>`
    ).join('');
    const srOpts = showrooms.map((s) => `<option value="${esc(s)}" ${sr === s ? 'selected' : ''}>${esc(s)}</option>`).join('');
    const coOpts = state.companies.map((c) =>
      `<option value="${esc(c.id)}" ${activeCo.id === c.id ? 'selected' : ''}>${esc(c.code)}. ${esc(c.name)}</option>`
    ).join('');

    let grandMonthBuy = 0;
    let grandMonthSell = 0;
    let grandYearBuy = 0;
    let grandYearSell = 0;

    const monthHasData = Array(12).fill(false);
    const collapsedSet = ui.targetEditor.collapsedBrands instanceof Set ? ui.targetEditor.collapsedBrands : new Set();

    let rowsHtml = '';
    Object.entries(brandModels).forEach(([brand, models]) => {
      let bMonthBuy = 0;
      let bMonthSell = 0;
      let bYearBuy = 0;
      let bYearSell = 0;
      let mRowsHtml = '';
      const isCollapsed = collapsedSet.has(brand);

      models.forEach((model) => {
        const sp = window.AppStore.getShowroomPlan(yr, activeCo.id, sr, brand, model);
        for (let k = 0; k < 12; k++) {
          if (Number(sp.buy?.[k] || 0) > 0 || Number(sp.sell?.[k] || 0) > 0) monthHasData[k] = true;
        }
        const mb = Number(sp.buy?.[mIdx] || 0);
        const ms = Number(sp.sell?.[mIdx] || 0);
        const yb = (sp.buy || []).reduce((a, x) => a + Number(x || 0), 0);
        const ys = (sp.sell || []).reduce((a, x) => a + Number(x || 0), 0);

        bMonthBuy += mb; bMonthSell += ms;
        bYearBuy += yb; bYearSell += ys;

        mRowsHtml += `
          <tr data-tgt-brand-row="${esc(brand)}" ${isCollapsed ? 'hidden' : ''}>
            <td style="padding-left:24px" title="${esc(model)}">${esc(model)}</td>
            <td class="num">
              <input type="number" min="0" step="1" class="tgt-input" data-tgt-brand="${esc(brand)}" data-tgt-model="${esc(model)}" data-tgt-kind="buy" value="${mb || ''}" placeholder="0" style="width:84px;text-align:right;padding:4px 8px;border:1px solid #cbd5e1;border-radius:6px;font-weight:600" />
            </td>
            <td class="num">
              <input type="number" min="0" step="1" class="tgt-input" data-tgt-brand="${esc(brand)}" data-tgt-model="${esc(model)}" data-tgt-kind="sell" value="${ms || ''}" placeholder="0" style="width:84px;text-align:right;padding:4px 8px;border:1px solid #cbd5e1;border-radius:6px;font-weight:600" />
            </td>
            <td class="num muted">${yb ? fmtNum(yb) : '—'}</td>
            <td class="num muted">${ys ? fmtNum(ys) : '—'}</td>
          </tr>
        `;
      });

      grandMonthBuy += bMonthBuy;
      grandMonthSell += bMonthSell;
      grandYearBuy += bYearBuy;
      grandYearSell += bYearSell;

      rowsHtml += `
        <tr class="tgt-brand-row" data-tgt-toggle-brand="${esc(brand)}" title="Bấm để thu gọn / mở rộng ${esc(brand)}">
          <td style="color:var(--navy-900)"><span data-tgt-chevron="${esc(brand)}">${isCollapsed ? '▸' : '▾'}</span> ${esc(brand)} <span class="muted" style="font-weight:500;font-size:11.5px">(${models.length})</span></td>
          <td class="num" style="color:var(--navy-900)" data-tgt-brand-buy="${esc(brand)}">${fmtNum(bMonthBuy)}</td>
          <td class="num" style="color:var(--green-600)" data-tgt-brand-sell="${esc(brand)}">${fmtNum(bMonthSell)}</td>
          <td class="num">${fmtNum(bYearBuy)}</td>
          <td class="num">${fmtNum(bYearSell)}</td>
        </tr>
        ${mRowsHtml}
      `;
    });

    const prevCopyLabel = mo > 1 ? `T${mo - 1}/${yr}` : `T12/${yr - 1}`;
    const monthBarHtml = Array.from({ length: 12 }, (_, i) => {
      const mNum = i + 1;
      const isAct = mNum === mo;
      const hasD = monthHasData[i];
      return `<button type="button" class="tgt-month-pill ${isAct ? 'active' : ''}" data-tgt-month-pick="${mNum}" title="Tháng ${mNum}/${yr}${hasD ? ' (đã có chỉ tiêu)' : ' (chưa nhập)'}">T${mNum}${hasD ? '<span class="dot"></span>' : ''}</button>`;
    }).join('');

    const summary = window.AppStore.getCompanyShowroomsTargetSummary(yr, activeCo.id, mIdx);

    let adminAllCompaniesHtml = '';
    if (isAdminGlobal) {
      const allCoRows = state.companies.map((c) => {
        const s = window.AppStore.getCompanyShowroomsTargetSummary(yr, c.id, mIdx);
        return `
          <tr>
            <td><strong>${esc(c.code)}. ${esc(c.name)}</strong></td>
            <td>${esc(c.region)}</td>
            <td class="num">${s.rows.length}</td>
            <td class="num"><strong>${fmtNum(s.total.monthBuy)}</strong></td>
            <td class="num"><strong>${fmtNum(s.total.monthSell)}</strong></td>
            <td class="num">${fmtNum(s.total.yearBuy)}</td>
            <td class="num">${fmtNum(s.total.yearSell)}</td>
            <td>
              <button type="button" class="btn btn-sm btn-secondary" data-pick-tgt-company="${esc(c.id)}">Chọn giao chỉ tiêu</button>
            </td>
          </tr>
        `;
      }).join('');

      adminAllCompaniesHtml = `
        <div class="panel" style="margin-top:16px">
          <div class="panel-header">
            <div>
              <h2 class="panel-title">Tổng hợp tiến độ giao Chỉ tiêu 21 Công ty tỉnh thành — Năm ${yr}</h2>
              <p class="muted">Dữ liệu chỉ tiêu từng Showroom sau khi lưu sẽ tự động cộng dồn lên Công ty và đổ thẳng vào tab Báo cáo Kế hoạch ${yr}</p>
            </div>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Công ty tỉnh thành</th><th>Miền</th><th class="num">Số SR</th>
                  <th class="num">Mua T${mo}</th><th class="num">Bán T${mo}</th>
                  <th class="num">Tổng Mua ${yr}</th><th class="num">Tổng Bán ${yr}</th><th>Thao tác</th>
                </tr>
              </thead>
              <tbody>${allCoRows}</tbody>
            </table>
          </div>
        </div>
      `;
    }

    return `
      <div class="panel targets-panel">
        <div class="panel-header">
          <div>
            <h2 class="panel-title">Giao Chỉ tiêu Mua - Bán theo Showroom (${esc(activeCo.name)})</h2>
            <p class="muted">Bước 1: Chọn Năm, Showroom &amp; Tháng · Bước 2: Nhập số lượng xe theo từng Dòng xe · Bước 3: Bấm Lưu để tự động đổ về Báo cáo <strong>Kế hoạch ${yr}</strong></p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-secondary" id="btn-reset-showroom-targets">Xóa</button>
            <button type="button" class="btn btn-primary" id="btn-save-showroom-targets">Lưu chỉ tiêu</button>
          </div>
        </div>
        <div class="panel-body">
          <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end;padding:12px 14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;max-width:920px">
            <label style="display:flex;flex-direction:column;gap:4px">
              <span style="font-size:12px;font-weight:700;color:var(--text-muted)">Năm kế hoạch</span>
              <select id="tgt-year" style="padding:7px 10px;font-size:13px;width:116px">${yearOpts}</select>
            </label>
            ${isAdminGlobal ? `
              <label style="display:flex;flex-direction:column;gap:4px">
                <span style="font-size:12px;font-weight:700;color:var(--text-muted)">Công ty tỉnh thành</span>
                <select id="tgt-company" style="padding:7px 10px;font-size:13px;width:220px">${coOpts}</select>
              </label>
            ` : ''}
            <label style="display:flex;flex-direction:column;gap:4px;flex:1;min-width:200px">
              <span style="font-size:12px;font-weight:700;color:var(--text-muted)">Showroom cần giao chỉ tiêu (${showrooms.length} SR)</span>
              <select id="tgt-showroom" style="padding:7px 10px;font-size:13px;width:100%">${srOpts}</select>
            </label>
            <label style="display:flex;flex-direction:column;gap:4px">
              <span style="font-size:12px;font-weight:700;color:var(--text-muted)">Tháng cần nhập</span>
              <select id="tgt-month" style="padding:7px 10px;font-size:13px;width:116px">${monthOpts}</select>
            </label>
            <div style="min-width:190px;text-align:right;font-size:12.5px">
              <div class="muted" style="max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-left:auto" title="${esc(sr)}">Tổng <strong>${esc(sr)}</strong> (T${mo}/${yr})</div>
              <div style="font-size:15px;font-weight:700;color:var(--navy-900);font-variant-numeric:tabular-nums">Mua: <span id="tgt-live-buy" style="color:#d97706">${fmtNum(grandMonthBuy)}</span> · Bán: <span id="tgt-live-sell" style="color:#16a34a">${fmtNum(grandMonthSell)}</span></div>
            </div>
          </div>

          <div class="tgt-month-bar" role="tablist" aria-label="Chọn nhanh tháng nhập chỉ tiêu">
            ${monthBarHtml}
          </div>

          <div class="tgt-quick-bar">
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn btn-sm btn-secondary" id="btn-tgt-copy-prev">Sao chép từ ${esc(prevCopyLabel)}</button>
              <button type="button" class="btn btn-sm btn-secondary" id="btn-tgt-sell-eq-buy">Điền Bán = Mua</button>
              <button type="button" class="btn btn-sm btn-secondary" id="btn-tgt-toggle-all">${collapsedSet.size === Object.keys(brandModels).length ? 'Mở tất cả hãng' : 'Thu gọn tất cả hãng'}</button>
            </div>
            <span class="muted" style="font-size:12px">Mẹo: Nhấn <strong>Enter / ↑↓</strong> chuyển dòng · Dán cột từ Excel (<strong>Ctrl+V</strong>)</span>
          </div>

          <div class="targets-table-scroll">
            <table>
              <colgroup>
                <col style="width:32%" />
                <col style="width:17%" />
                <col style="width:17%" />
                <col style="width:17%" />
                <col style="width:17%" />
              </colgroup>
              <thead>
                <tr>
                  <th>Thương hiệu / Dòng xe</th>
                  <th class="num">Mua KHĐ (T${mo}/${yr})</th>
                  <th class="num">Bán XHĐ (T${mo}/${yr})</th>
                  <th class="num">Lũy kế Mua ${yr}</th>
                  <th class="num">Lũy kế Bán ${yr}</th>
                </tr>
              </thead>
              <tbody>
                ${rowsHtml}
              </tbody>
              <tfoot>
                <tr>
                  <td title="TỔNG SHOWROOM: ${esc(sr)}">TỔNG: ${esc(sr)}</td>
                  <td class="num" id="tgt-foot-buy">${fmtNum(grandMonthBuy)}</td>
                  <td class="num" id="tgt-foot-sell">${fmtNum(grandMonthSell)}</td>
                  <td class="num">${fmtNum(grandYearBuy)}</td>
                  <td class="num">${fmtNum(grandYearSell)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>

      <div class="panel" style="margin-top:16px">
        <div class="panel-header">
          <div>
            <h2 class="panel-title">Tổng hợp Chỉ tiêu các Showroom thuộc ${esc(activeCo.name)} (Năm ${yr})</h2>
            <p class="muted">Tổng các Showroom bên dưới được tự động cộng dồn và đổ về tab <strong>Báo cáo → Kế hoạch ${yr}</strong></p>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Showroom</th>
                <th class="num">Mua KHĐ (T${mo})</th>
                <th class="num">Bán XHĐ (T${mo})</th>
                <th class="num">Tổng Mua cả năm ${yr}</th>
                <th class="num">Tổng Bán cả năm ${yr}</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              ${summary.rows.map((r) => `
                <tr style="${r.showroom === sr ? 'background:#eff6ff;font-weight:700' : ''}">
                  <td>${r.showroom === sr ? '👉 ' : ''}${esc(r.showroom)}</td>
                  <td class="num">${fmtNum(r.monthBuy)}</td>
                  <td class="num">${fmtNum(r.monthSell)}</td>
                  <td class="num"><strong>${fmtNum(r.yearBuy)}</strong></td>
                  <td class="num"><strong>${fmtNum(r.yearSell)}</strong></td>
                  <td><button type="button" class="btn btn-sm btn-secondary" data-pick-showroom="${esc(r.showroom)}">Chọn nhập</button></td>
                </tr>
              `).join('')}
              <tr style="background:#f9d6c1;font-weight:800">
                <td>TỔNG ${esc(activeCo.name)} (Đổ về Kế hoạch ${yr})</td>
                <td class="num">${fmtNum(summary.total.monthBuy)}</td>
                <td class="num">${fmtNum(summary.total.monthSell)}</td>
                <td class="num">${fmtNum(summary.total.yearBuy)}</td>
                <td class="num">${fmtNum(summary.total.yearSell)}</td>
                <td></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      ${adminAllCompaniesHtml}
    `;
  }

  // ---------- COMPANY PORTAL: DATA ENTRY VIEW ----------
  function renderCompanyEntryView(state, co, scopedLeads) {
    const q = normalizeSearchText(ui.filters.search);
    const fYear = ui.filters.entryYear || 'ALL';
    const fMonth = ui.filters.entryMonth || 'ALL';
    const fSr = ui.filters.entryShowroom || 'ALL';
    const fStatus = ui.filters.entryStatus || 'ALL';
    const fType = ui.filters.entryCustomerType || 'ALL';

    const yearSet = new Set(['2027', '2026', '2025', '2024']);
    const srSet = new Set(co.showrooms || []);
    const statusSet = new Set(['BOOKING', 'KHQT', 'GDTD', 'FAIL']);
    const typeSet = new Set((state.masterData && state.masterData.customerTypes) || []);
    (scopedLeads || []).forEach((l) => {
      const dStr = String(l.firstContactDate || l.lastContactDate || '').trim();
      if (/^\d{4}/.test(dStr)) yearSet.add(dStr.slice(0, 4));
      if (l.showroom) srSet.add(l.showroom);
      if (l.sellUsed?.statusLast) statusSet.add(String(l.sellUsed.statusLast).trim());
      if (l.buyUsed?.statusLast) statusSet.add(String(l.buyUsed.statusLast).trim());
      if (l.buyNew?.statusLast) statusSet.add(String(l.buyNew.statusLast).trim());
      if (l.customerType) typeSet.add(String(l.customerType).trim());
    });

    const filtered = scopedLeads.filter((l) => {
      const dStr = String(l.firstContactDate || l.lastContactDate || '').trim();
      if (fYear !== 'ALL' && dStr.slice(0, 4) !== fYear) return false;
      if (fMonth !== 'ALL') {
        const mm = dStr.match(/^\d{4}-(\d{1,2})/);
        const mVal = mm ? String(Number(mm[1])) : (l.firstMonth ? String(Number(l.firstMonth)) : '');
        if (mVal !== fMonth) return false;
      }
      if (fSr !== 'ALL' && String(l.showroom || '') !== fSr) return false;
      if (fStatus !== 'ALL') {
        const s1 = String(l.sellUsed?.statusLast || '').trim();
        const s2 = String(l.buyUsed?.statusLast || '').trim();
        const s3 = String(l.buyNew?.statusLast || '').trim();
        if (s1 !== fStatus && s2 !== fStatus && s3 !== fStatus) return false;
      }
      if (fType !== 'ALL' && String(l.customerType || '').trim() !== fType) return false;
      if (!q) return true;
      return normalizeSearchText([l.id, l.customerName, l.phone, l.showroom, l.tvbh, l.sellUsed?.model, l.sellUsed?.vin, l.sellUsed?.plate, l.buyUsed?.model, l.buyUsed?.vin].join(' '))
        .includes(q);
    });
    const hasActiveEntryFilters = fYear !== 'ALL' || fMonth !== 'ALL' || fSr !== 'ALL' || fStatus !== 'ALL' || fType !== 'ALL';
    const yearOpts = ['<option value="ALL">Tất cả năm</option>', ...Array.from(yearSet).sort((a, b) => Number(b) - Number(a)).map((y) => `<option value="${esc(y)}" ${fYear === y ? 'selected' : ''}>Năm ${esc(y)}</option>`)];
    const monthOpts = ['<option value="ALL">Tất cả tháng</option>'];
    for (let m = 1; m <= 12; m++) {
      monthOpts.push(`<option value="${m}" ${fMonth === String(m) ? 'selected' : ''}>Tháng ${m}</option>`);
    }
    const srOpts = ['<option value="ALL">Tất cả Showroom</option>', ...Array.from(srSet).filter(Boolean).map((s) => `<option value="${esc(s)}" ${fSr === s ? 'selected' : ''}>${esc(s)}</option>`)];
    const statusOpts = ['<option value="ALL">Tất cả TT cuối</option>', ...Array.from(statusSet).filter(Boolean).map((st) => `<option value="${esc(st)}" ${fStatus === st ? 'selected' : ''}>${esc(st)}</option>`)];
    const typeOpts = ['<option value="ALL">Tất cả nhu cầu KH</option>', ...Array.from(typeSet).filter(Boolean).map((tp) => `<option value="${esc(tp)}" ${fType === tp ? 'selected' : ''}>${esc(tp)}</option>`)];

    const pendingCount = scopedLeads.filter((l) => l.syncStatus === 'pending').length;

    const curUser = getCurrentUser();
    const isSub = curUser && curUser.role === 'COMPANY_SUB';
    const limit = Number(ui.entryLimit) || 100;
    const visibleRows = filtered.slice(0, limit);
    const hasMore = filtered.length > visibleRows.length;
    return `
      ${renderOverdueCareCardsHtml(scopedLeads)}
      <div class="panel">
        <div class="panel-header" style="gap:12px;flex-wrap:wrap">
          <div style="min-width:240px">
            <h2 class="panel-title">${isSub ? `Khách hàng của bạn (${esc(curUser.fullName)})` : `Danh sách Khách hàng của ${esc(co.name)}`} (${filtered.length} hồ sơ)</h2>
            <p class="muted">${isSub
              ? `Tài khoản TVBH chỉ hiển thị và cho phép chỉnh sửa khách hàng do chính tài khoản của bạn nhập tại ${esc(co.name)}.`
              : `Hiển thị &amp; cho phép chỉnh sửa toàn bộ khách hàng thuộc quyền quản lý của ${esc(co.name)}. Khi ấn Lưu sẽ tự động đồng bộ.`}</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-left:auto">
            <select id="entry-filter-year" class="select-sm" title="Lọc theo Năm">${yearOpts.join('')}</select>
            <select id="entry-filter-month" class="select-sm" title="Lọc theo Tháng">${monthOpts.join('')}</select>
            <select id="entry-filter-showroom" class="select-sm" title="Lọc theo Showroom">${srOpts.join('')}</select>
            <select id="entry-filter-status" class="select-sm" title="Lọc theo Trạng thái tiếp xúc cuối">${statusOpts.join('')}</select>
            <select id="entry-filter-type" class="select-sm" style="max-width:220px" title="Lọc theo Nhu cầu khách hàng">${typeOpts.join('')}</select>
            ${hasActiveEntryFilters ? `<button type="button" class="btn btn-sm btn-secondary" id="btn-entry-reset-filters" title="Xóa bộ lọc">Xóa lọc</button>` : ''}
            ${pendingCount > 0 ? `<button class="btn btn-success" id="btn-push-company-pending">⬆ Đẩy ${pendingCount} hồ sơ chờ lên Sheet Tổng</button>` : ''}
            <button class="btn btn-primary" id="btn-open-new-lead-inline">+ Thêm hồ sơ KH mới</button>
          </div>
        </div>

        <div class="panel-header" style="background:var(--surface-alt)">
          <input type="text" class="search-input" id="company-lead-search" value="${esc(ui.filters.search)}" placeholder="Tìm Tên KH, SĐT, TVBH, Showroom, dòng xe, số khung..." />
          <button class="btn btn-secondary" id="btn-export-company-csv">⬇ Xuất CSV đơn vị</button>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Mã HS</th>
                <th>Ngày TX</th>
                <th>Showroom / TVBH</th>
                <th>Khách hàng</th>
                <th>Luồng nhu cầu</th>
                <th>Xe KH Bán (Thu mua)</th>
                <th>Xe KH Mua (Bán ra)</th>
                <th>Đồng bộ Sheet Tổng</th>
              </tr>
            </thead>
            <tbody>
              ${visibleRows.length ? visibleRows.map((l) => `
                <tr class="clickable" data-edit-lead="${esc(l.id)}">
                  <td><strong>${esc(l.id)}</strong></td>
                  <td style="white-space:nowrap">${esc(l.firstContactDate)}${l.lastContactDate && l.lastContactDate !== l.firstContactDate ? `<br><span class="muted" style="font-size:11px">TX cuối: ${esc(l.lastContactDate)}</span>` : ''}</td>
                  <td><strong>${esc(l.showroom)}</strong><br><span class="muted">${esc(l.tvbh)}</span></td>
                  <td><strong>${esc(l.customerName)}</strong>${l.phone ? `<br><span class="muted">${esc(l.phone)}</span>` : ''}</td>
                  <td>${esc(l.customerType)}</td>
                  <td>${l.sellUsed?.model ? `${esc(l.sellUsed.brand)} ${esc(l.sellUsed.model)}` : '—'} ${l.sellUsed?.statusLast ? statusBadge(l.sellUsed.statusLast) : ''}</td>
                  <td>${l.buyUsed?.model ? `${esc(l.buyUsed.brand)} ${esc(l.buyUsed.model)}` : '—'} ${l.buyUsed?.invoicePrice ? `<span class="badge badge-green">XHĐ ${fmtMoney(l.buyUsed.invoicePrice)}</span>` : (l.buyUsed?.statusLast ? statusBadge(l.buyUsed.statusLast) : '')}</td>
                  <td>${l.syncStatus === 'synced' ? '<span class="badge badge-green">Đã đổ Sheet Tổng</span>' : '<span class="badge badge-amber">Chờ đẩy</span>'}</td>
                </tr>
              `).join('') : `
                <tr>
                  <td colspan="8" class="empty-state">
                    Chưa có hồ sơ khách hàng nào cho <strong>${esc(co.name)}</strong>.<br />
                    Bấm <strong>"+ Nhập khách hàng"</strong> để bắt đầu nhập dữ liệu mới.
                  </td>
                </tr>
              `}
            </tbody>
          </table>
        </div>
        ${hasMore ? `
          <div style="display:flex;justify-content:center;gap:10px;padding:12px;border-top:1px solid var(--border);background:#f8fafc">
            <span class="muted" style="align-self:center;font-size:12.5px">Đang hiển thị ${visibleRows.length} / ${filtered.length} hồ sơ</span>
            <button type="button" class="btn btn-sm btn-secondary" id="btn-entry-more">Hiển thị thêm 100</button>
            <button type="button" class="btn btn-sm btn-primary" id="btn-entry-all">Xem tất cả (${filtered.length})</button>
          </div>
        ` : ''}
      </div>
    `;
  }

  // ---------- ADMIN PORTAL: GROSS PROFIT & LEDGER & SETTINGS ----------
  function getFilteredProfit(state, scopedLeads) {
    const gp = window.Analytics.computeGrossProfitReport(state.leads, scopedLeads);
    const yr = ui.filters.profitYear;
    const mo = ui.filters.profitMonth;
    const q = normalizeSearchText(ui.filters.profitSearch);

    const rows = gp.rows.filter((r) => {
      if (yr !== 'ALL' && String(r.invoiceDate || '').slice(0, 4) !== yr) return false;
      if (mo !== 'ALL') {
        const mMatch = String(r.invoiceDate || '').match(/^\d{4}-(\d{1,2})/);
        const rm = mMatch ? String(Number(mMatch[1])) : '';
        if (rm !== mo) return false;
      }
      if (q) {
        const hay = normalizeSearchText([r.id, r.customerName, r.phone, r.carName, r.vin, r.companyName, r.showroom, r.tvbh].join(' '));
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    let totalRevenue = 0, totalCostOfGoods = 0, totalRefurbish = 0, totalGrossProfit = 0;
    rows.forEach((r) => {
      if (r.revenue > 0 && r.hasCostData) {
        totalRevenue += r.revenue;
        totalCostOfGoods += r.buyPrice;
        totalRefurbish += r.refurbishCost;
        totalGrossProfit += r.grossProfit;
      }
    });
    const avgMargin = totalRevenue > 0 ? ((totalGrossProfit / totalRevenue) * 100) : 0;

    return {
      rows,
      summary: {
        soldCount: rows.length,
        totalRevenue,
        totalCostOfGoods,
        totalRefurbish,
        totalGrossProfit,
        avgMargin
      }
    };
  }

  function renderAdminProfitView(state, scopedLeads) {
    const gp = getFilteredProfit(state, scopedLeads);
    const s = gp.summary;

    const realNow = new Date();
    const maxYear = Math.max(2027, realNow.getFullYear() + 1);
    const yearOpts = [`<option value="ALL" ${ui.filters.profitYear === 'ALL' ? 'selected' : ''}>Tất cả năm</option>`];
    for (let y = maxYear; y >= 2026; y--) {
      yearOpts.push(`<option value="${y}" ${ui.filters.profitYear === String(y) ? 'selected' : ''}>Năm ${y}</option>`);
    }
    const monthOpts = [`<option value="ALL" ${ui.filters.profitMonth === 'ALL' ? 'selected' : ''}>Tất cả tháng</option>`];
    for (let m = 1; m <= 12; m++) {
      monthOpts.push(`<option value="${m}" ${ui.filters.profitMonth === String(m) ? 'selected' : ''}>Tháng ${m}</option>`);
    }

    return `
      <section class="kpi-grid kpi-grid-6">
        <div class="kpi-card">
          <div class="kpi-label">Số xe đã XHĐ</div>
          <div class="kpi-value">${fmtNum(s.soldCount)}</div>
          <div class="kpi-meta">Giao dịch ghi nhận doanh thu</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Tổng Doanh thu XHĐ</div>
          <div class="kpi-value accent-blue">${fmtMoney(s.totalRevenue)}</div>
          <div class="kpi-meta">Giá bán xuất hóa đơn</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Tổng Giá vốn + Tân trang</div>
          <div class="kpi-value accent-amber">${fmtMoney(s.totalCostOfGoods + s.totalRefurbish)}</div>
          <div class="kpi-meta">Giá mua: ${fmtMoney(s.totalCostOfGoods)} · Chi phí: ${fmtMoney(s.totalRefurbish)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Tổng Lợi nhuận gộp</div>
          <div class="kpi-value accent-green">${fmtMoney(s.totalGrossProfit)}</div>
          <div class="kpi-meta">Biên LN gộp bình quân: <strong>${s.avgMargin.toFixed(1)}%</strong></div>
        </div>
      </section>

      <div class="panel">
        <div class="panel-header">
          <div>
            <h2 class="panel-title">Chi tiết Lợi nhuận gộp theo từng xe bán ra</h2>
            <p class="muted">Tự động khớp Giá mua vào &amp; Chi phí theo Số khung (VIN) hoặc giá vốn nhập trực tiếp</p>
          </div>
          <button class="btn btn-sm btn-primary" id="btn-export-profit-csv">⬇ Xuất CSV Lợi nhuận gộp</button>
        </div>
        <div class="panel-header" style="background:var(--surface-alt);gap:8px;flex-wrap:wrap">
          <input type="text" class="search-input" id="profit-search" value="${esc(ui.filters.profitSearch)}" placeholder="Tìm Tên KH, SĐT, Số khung (VIN), Xe, Showroom, TVBH..." style="min-width:240px;flex:1" />
          <select id="profit-filter-year" style="padding:6px 10px;font-size:12.5px">${yearOpts.join('')}</select>
          <select id="profit-filter-month" style="padding:6px 10px;font-size:12.5px">${monthOpts.join('')}</select>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Ngày XHĐ</th>
                <th>Công ty / Showroom</th>
                <th>Xe bán ra &amp; Số khung</th>
                <th>Khách hàng</th>
                <th class="num">Giá bán XHĐ</th>
                <th class="num">Giá mua vào</th>
                <th class="num">CP Tân trang</th>
                <th class="num">Lợi nhuận gộp</th>
                <th class="num">% Biên LN</th>
              </tr>
            </thead>
            <tbody>
              ${gp.rows.length ? gp.rows.map((r) => `
                <tr>
                  <td style="white-space:nowrap">${esc(r.invoiceDate || '—')}</td>
                  <td><strong>${esc(r.companyName)}</strong><br><span class="muted">${esc(r.showroom)} · ${esc(r.tvbh)}</span></td>
                  <td><strong>${esc(r.carName)}</strong><br><span class="muted">VIN: ${esc(r.vin || 'Chưa có')}</span></td>
                  <td>${esc(r.customerName)}</td>
                  <td class="num"><strong>${fmtMoney(r.revenue)}</strong></td>
                  <td class="num">${r.hasCostData ? fmtMoney(r.buyPrice) : '<span class="muted">Chưa có</span>'}</td>
                  <td class="num">${fmtMoney(r.refurbishCost)}</td>
                  <td class="num"><strong style="color:${r.grossProfit >= 0 ? 'var(--green-600)' : 'var(--red-600)'}">${r.hasCostData ? fmtMoney(r.grossProfit) : '—'}</strong></td>
                  <td class="num">${r.marginPct != null ? r.marginPct.toFixed(1) + '%' : '—'}</td>
                </tr>
              `).join('') : '<tr><td colspan="9" class="empty-state">Chưa có xe xuất hóa đơn (XHĐ) để tính Lợi nhuận gộp.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function getFilteredLedger(state, scopedLeads) {
    const yr = ui.filters.ledgerYear;
    const mo = ui.filters.ledgerMonth;
    const src = ui.filters.ledgerSource;
    const st = ui.filters.ledgerStatus;
    const mdl = ui.filters.ledgerModel;

    const includeAllStatuses = st === 'KHQT' || st === 'GDTD' || st === 'FAIL';
    const raw = window.Analytics.computePurchaseSalesLedger(scopedLeads, { includeAllStatuses });

    const getYearFromDate = (d) => {
      const m = String(d || '').match(/^(\d{4})/);
      return m ? m[1] : '';
    };

    const getMonthFromDate = (d) => {
      const m = String(d || '').match(/^\d{4}-(\d{1,2})/);
      return m ? String(Number(m[1])) : '';
    };

    const matchModel = (carName) => {
      if (mdl === 'ALL') return true;
      return String(carName || '').toUpperCase().includes(mdl.toUpperCase());
    };

    const matchSource = (item) => {
      if (src === 'ALL') return true;
      if (src === 'EXTERNAL') return !item.isInternal;
      if (src === 'INTERNAL') return Boolean(item.isInternal);
      return true;
    };

    const matchStatus = (item, isSale) => {
      if (st === 'ALL') return true;
      const stLast = String(item.statusLast || item.status || '').trim().toUpperCase();
      if (st === 'DA_XHD') return isSale && Boolean(item.isInvoiced);
      if (st === 'BOOKING') return stLast === 'BOOKING';
      if (st === 'GDTD') return stLast.includes('GDTD');
      if (st === 'KHQT') return stLast.includes('KHQT');
      if (st === 'FAIL') return stLast === 'FAIL';
      return true;
    };

    const q = normalizeSearchText(ui.filters.ledgerSearch);
    const matchSearch = (item) => {
      if (!q) return true;
      return normalizeSearchText([item.id, item.customerName, item.phone, item.vin, item.plate, item.carName, item.version, item.companyName, item.showroom, item.tvbh].join(' '))
        .includes(q);
    };

    const purchases = raw.purchases.filter((p) => {
      if (yr !== 'ALL' && getYearFromDate(p.date) !== yr) return false;
      if (mo !== 'ALL') {
        const pm = getMonthFromDate(p.date) || (p.buyMonth ? String(Number(p.buyMonth)) : '');
        if (pm !== mo) return false;
      }
      if (!matchSource(p)) return false;
      if (!matchStatus(p, false)) return false;
      if (!matchModel(p.carName)) return false;
      if (!matchSearch(p)) return false;
      return true;
    });

    const sales = raw.sales.filter((s) => {
      if (yr !== 'ALL') {
        const sy = getYearFromDate(s.invoiceDate) || getYearFromDate(s.contractDate) || getYearFromDate(s.firstContactDate);
        if (sy !== yr) return false;
      }
      if (mo !== 'ALL') {
        const sm = getMonthFromDate(s.invoiceDate)
          || getMonthFromDate(s.contractDate)
          || getMonthFromDate(s.firstContactDate)
          || (s.invoiceMonth ? String(Number(s.invoiceMonth)) : '')
          || (s.contractMonth ? String(Number(s.contractMonth)) : '');
        if (sm !== mo) return false;
      }
      if (!matchSource(s)) return false;
      if (!matchStatus(s, true)) return false;
      if (!matchModel(s.carName)) return false;
      if (!matchSearch(s)) return false;
      return true;
    });

    return { purchases, sales };
  }

  function renderAdminLedgerView(state, scopedLeads) {
    const ledger = getFilteredLedger(state, scopedLeads);
    const showBuy = ui.ledgerSubTab === 'all' || ui.ledgerSubTab === 'purchases';
    const showSell = ui.ledgerSubTab === 'all' || ui.ledgerSubTab === 'sales';

    const yearOpts = ['<option value="ALL">Tất cả năm</option>', '<option value="2027">Năm 2027</option>', '<option value="2026">Năm 2026</option>', '<option value="2025">Năm 2025</option>', '<option value="2024">Năm 2024</option>'];
    const monthOpts = ['<option value="ALL">Tất cả tháng</option>'];
    for (let m = 1; m <= 12; m++) {
      monthOpts.push(`<option value="${m}" ${ui.filters.ledgerMonth === String(m) ? 'selected' : ''}>Tháng ${m}</option>`);
    }
    const sourceOpts = [
      { v: 'ALL', l: 'Tất cả nguồn xe' },
      { v: 'EXTERNAL', l: 'Xe QSD mua ngoài' },
      { v: 'INTERNAL', l: 'Xe QSD nội bộ' }
    ].map((o) => `<option value="${o.v}" ${ui.filters.ledgerSource === o.v ? 'selected' : ''}>${o.l}</option>`);
    const statusOpts = [
      { v: 'ALL', l: 'Tất cả trạng thái cuối' },
      { v: 'DA_XHD', l: 'Đã XHĐ' },
      { v: 'BOOKING', l: 'BOOKING' },
      { v: 'GDTD', l: 'GDTD' },
      { v: 'KHQT', l: 'KHQT' },
      { v: 'FAIL', l: 'FAIL' }
    ].map((o) => `<option value="${o.v}" ${ui.filters.ledgerStatus === o.v ? 'selected' : ''}>${o.l}</option>`);

    const seenModels = new Set();
    const modelOpts = ['<option value="ALL">Tất cả Loại xe</option>'];
    (state.masterData.models || []).forEach((m) => {
      if (m.model && !seenModels.has(m.model)) {
        seenModels.add(m.model);
        modelOpts.push(`<option value="${esc(m.model)}" ${ui.filters.ledgerModel === m.model ? 'selected' : ''}>${esc(m.brand)} — ${esc(m.model)}</option>`);
      }
    });

    return `
      <div class="panel">
        <div class="panel-header">
          <h2 class="panel-title">Bảng kê Mua vào &amp; Bán ra</h2>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <select id="ledger-filter-year" style="padding:6px 9px;font-size:12.5px">
              ${yearOpts.map((o) => o.replace(`value="${ui.filters.ledgerYear}"`, `value="${ui.filters.ledgerYear}" selected`)).join('')}
            </select>
            <select id="ledger-filter-month" style="padding:6px 9px;font-size:12.5px">
              ${monthOpts.join('')}
            </select>
            <select id="ledger-filter-source" style="padding:6px 9px;font-size:12.5px">
              ${sourceOpts.join('')}
            </select>
            <select id="ledger-filter-status" style="padding:6px 9px;font-size:12.5px">
              ${statusOpts.join('')}
            </select>
            <select id="ledger-filter-model" style="padding:6px 9px;font-size:12.5px;max-width:200px">
              ${modelOpts.join('')}
            </select>
            <button class="btn btn-sm btn-secondary" id="btn-export-buy-ledger">⬇ Xuất Bảng kê Mua</button>
            <button class="btn btn-sm btn-primary" id="btn-export-sell-ledger">⬇ Xuất Bảng kê Bán</button>
          </div>
        </div>
        <div class="panel-header" style="background:var(--surface-alt);gap:8px;flex-wrap:wrap">
          <input type="text" class="search-input" id="ledger-search" value="${esc(ui.filters.ledgerSearch)}" placeholder="Tìm Tên KH, SĐT, Số khung (VIN), Biển số, Mã HS, Xe..." style="min-width:260px;flex:1" />
        </div>
        <div class="tabs">
          <button class="tab-btn ${ui.ledgerSubTab === 'all' ? 'active' : ''}" data-lsub="all">Cả hai bảng kê</button>
          <button class="tab-btn ${ui.ledgerSubTab === 'purchases' ? 'active' : ''}" data-lsub="purchases">Bảng kê Mua vào (${ledger.purchases.length})</button>
          <button class="tab-btn ${ui.ledgerSubTab === 'sales' ? 'active' : ''}" data-lsub="sales">Bảng kê Bán ra (${ledger.sales.length})</button>
        </div>

        <div class="panel-body" style="display:flex;flex-direction:column;gap:22px">
          ${showBuy ? `
            <div>
              <h3 style="margin:0 0 10px;font-size:14px;color:var(--amber-600)">A. BẢNG KÊ THU MUA / NHẬN KÝ GỬI XE QSD (${ledger.purchases.length} xe)</h3>
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Mã HS</th><th>Ngày mua</th><th>Công ty / Showroom</th><th>Khách bán</th>
                      <th>Xe &amp; Năm SX</th><th>Biển số / VIN</th><th class="num">Giá mua vào</th><th class="num">CP Tân trang</th><th>Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${ledger.purchases.length ? ledger.purchases.map((p) => `
                      <tr>
                        <td><strong>${esc(p.id)}</strong></td>
                        <td>${esc(p.date || '—')}</td>
                        <td><strong>${esc(p.companyName)}</strong><br><span class="muted">${esc(p.showroom)} · ${esc(p.tvbh)}</span></td>
                        <td>${esc(p.customerName)}</td>
                        <td><strong>${esc(p.carName)}</strong> ${esc(p.version)} (${esc(p.year)})</td>
                        <td>${esc(p.plate || '—')}<br><span class="muted">${esc(p.vin || '—')}</span></td>
                        <td class="num"><strong>${fmtMoney(p.buyPrice)}</strong></td>
                        <td class="num">${fmtMoney(p.refurbishCost)}</td>
                        <td>${statusBadge(p.status)}</td>
                      </tr>
                    `).join('') : '<tr><td colspan="9" class="empty-state">Chưa có giao dịch thu mua nào.</td></tr>'}
                  </tbody>
                </table>
              </div>
            </div>
          ` : ''}

          ${showSell ? `
            <div>
              <h3 style="margin:0 0 10px;font-size:14px;color:var(--green-600)">B. BẢNG KÊ BÁN RA XE QSD (${ledger.sales.length} xe)</h3>
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Mã HS</th><th>Ngày Ký HĐ / XHĐ</th><th>Công ty / Showroom</th><th>Khách mua</th>
                      <th>Xe &amp; Năm SX</th><th>Nguồn xe / VIN</th><th class="num">Giá bán XHĐ</th><th>Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${ledger.sales.length ? ledger.sales.map((s) => `
                      <tr>
                        <td><strong>${esc(s.id)}</strong></td>
                        <td>HĐ: ${esc(s.contractDate || '—')}<br>XHĐ: ${esc(s.invoiceDate || '—')}</td>
                        <td><strong>${esc(s.companyName)}</strong><br><span class="muted">${esc(s.showroom)} · ${esc(s.tvbh)}</span></td>
                        <td>${esc(s.customerName)}</td>
                        <td><strong>${esc(s.carName)}</strong> ${esc(s.version)} (${esc(s.year)})</td>
                        <td>${esc(s.sourceType || '—')}<br><span class="muted">${esc(s.vin || '—')}</span></td>
                        <td class="num"><strong>${fmtMoney(s.invoicePrice)}</strong></td>
                        <td>${statusBadge(s.status)}</td>
                      </tr>
                    `).join('') : '<tr><td colspan="8" class="empty-state">Chưa có giao dịch bán ra nào.</td></tr>'}
                  </tbody>
                </table>
              </div>
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }

  function renderAdminSettingsView(state) {
    const pendingCount = state.leads.filter((l) => l.syncStatus === 'pending').length;
    return `
      <div class="panel">
        <div class="panel-header">
          <div>
            <h2 class="panel-title">Cấu hình 1 Google Sheet Tổng (Khối Bán Lẻ)</h2>
            <p class="muted">21 công ty khi ấn Lưu sẽ tự động đổ dữ liệu về link Sheet Tổng duy nhất này</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            ${pendingCount > 0 ? `<button class="btn btn-success" id="btn-push-all-pending">⬆ Đẩy ${pendingCount} hồ sơ chờ lên Sheet Tổng</button>` : ''}
            <button class="btn btn-primary" id="btn-push-all-force">🔄 Đồng bộ toàn bộ (${state.leads.length} HS) lên DATA_TONG</button>
            <button class="btn btn-danger-ghost" id="btn-clear-all-data">🗑 Xóa toàn bộ dữ liệu test</button>
          </div>
        </div>
        <div class="panel-body">
          <form id="master-config-form" class="form-grid cols-4">
            <label class="span-2" style="grid-column:span 2">
              <span>Link Google Sheet Tổng của bạn</span>
              <input type="url" id="mc-sheetUrl" value="${esc(state.config.masterSheetUrl)}" placeholder="https://docs.google.com/spreadsheets/d/..." />
            </label>
            <label class="span-2" style="grid-column:span 2">
              <span>Apps Script Web App URL (kết thúc bằng /exec)</span>
              <input type="url" id="mc-appsScriptUrl" value="${esc(state.config.masterAppsScriptUrl)}" placeholder="https://script.google.com/macros/s/.../exec" />
            </label>
            <label class="span-4" style="grid-column:span 4">
              <span>Khóa bảo mật API (API_SECRET_KEY — tùy chọn khi deploy rộng rãi, khớp với Script Properties trên Apps Script)</span>
              <input type="password" id="mc-apiSecretKey" value="${esc(state.config.apiSecretKey || '')}" autocomplete="off" placeholder="Để trống nếu chưa bật API_SECRET_KEY trên Apps Script; dán chuỗi bí mật khi deploy cho nhiều người dùng..." />
            </label>
            <div class="span-4" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">
              <label style="flex-direction:row;align-items:center;gap:8px;cursor:pointer">
                <input type="checkbox" id="mc-autoPush" ${state.config.autoPushOnSave ? 'checked' : ''} />
                <span style="font-size:13px;color:var(--text)">Tự động đẩy thẳng lên Sheet Tổng mỗi khi Công ty tỉnh thành ấn Lưu</span>
              </label>
              <button type="submit" class="btn btn-primary">Lưu cấu hình Sheet Tổng</button>
            </div>
          </form>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header">
          <div>
            <h2 class="panel-title">Trung tâm Bảo mật &amp; Nhật ký Kiểm toán (Security Audit Log)</h2>
            <p class="muted">Mật khẩu mã hóa <strong>PBKDF2-SHA256 (100.000 vòng)</strong> · Tự khóa 5 phút nếu nhập sai 5 lần · Tự đăng xuất sau 30 phút không thao tác · CSP &amp; Chống Formula Injection đang bật</p>
          </div>
          <span class="badge badge-green">Bảo mật cao · Đang kích hoạt</span>
        </div>
        <div class="table-wrap" style="max-height:240px;overflow:auto">
          <table>
            <thead><tr><th>Thời gian</th><th>Hành động</th><th>Tài khoản</th><th>Chi tiết</th></tr></thead>
            <tbody>
              ${(state.auditLogs || []).length ? (state.auditLogs || []).slice(0, 30).map((a) => `
                <tr>
                  <td style="white-space:nowrap">${esc(String(a.time || '').slice(0, 19).replace('T', ' '))}</td>
                  <td><span class="badge ${a.action.includes('FAIL') || a.action.includes('DELETED') ? 'badge-red' : 'badge-blue'}">${esc(a.action)}</span></td>
                  <td><strong>${esc(a.actor)}</strong></td>
                  <td>${esc(a.detail)}</td>
                </tr>
              `).join('') : '<tr><td colspan="4" class="empty-state">Chưa có sự kiện bảo mật nào được ghi nhận.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>

      <section class="grid-2-equal">
        <div class="panel">
          <div class="panel-header">
            <h2 class="panel-title">Mã nguồn google-apps-script/Code.gs (Sheet Tổng)</h2>
            <button class="btn btn-sm btn-primary" id="btn-copy-gas">Copy Code.gs</button>
          </div>
          <div class="panel-body">
            <pre class="code-box" id="gas-preview">// Đang tải...</pre>
          </div>
        </div>
        <div class="panel">
          <div class="panel-header">
            <h2 class="panel-title">Nhật ký đổ dữ liệu về Sheet Tổng</h2>
            <span class="badge badge-blue">${fmtNum(state.syncLogs.length)} dòng</span>
          </div>
          <div class="table-wrap" style="max-height:360px;overflow-y:auto">
            <table>
              <thead style="position:sticky;top:0;z-index:2;background:#f8fafc"><tr><th>Thời gian</th><th>Đơn vị</th><th>Chi tiết</th></tr></thead>
              <tbody>
                ${state.syncLogs.length ? state.syncLogs.map((log) => `
                  <tr>
                    <td style="white-space:nowrap">${esc(String(log.time || '').slice(0, 16).replace('T', ' '))}</td>
                    <td><strong>${esc(log.companyName)}</strong></td>
                    <td>${esc(log.message)}</td>
                  </tr>
                `).join('') : '<tr><td colspan="3" class="empty-state">Chưa có lịch sử đồng bộ.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <div class="panel">
        <div class="panel-header">
          <div>
            <h2 class="panel-title">Import Dữ liệu 2025, Thực hiện 2026 &amp; Kế hoạch 2026 từ 21 Link Google Sheets</h2>
            <p class="muted">Chọn <strong>Chỉ sheet BÁO CÁO</strong> để đọc nhanh vùng <code>BW:DE</code> (bảng <strong>TỔNG</strong> công ty + toàn bộ các bảng <strong>Showroom</strong> xếp dọc phía dưới), hoặc <strong>Chỉ sheet DATA KH</strong> để kéo hồ sơ khách hàng</p>
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <select id="import-sheet-mode" style="padding:6px 10px;font-size:12.5px;font-weight:600;border-color:var(--thaco-navy)">
              <option value="BOTH">Cả 2: DATA KH + BÁO CÁO</option>
              <option value="BAO_CAO">Chỉ sheet BÁO CÁO (Kế hoạch 2026/2027 &amp; Chỉ tiêu)</option>
              <option value="DATA_KH">Chỉ sheet DATA KH (Hồ sơ khách hàng)</option>
            </select>
            <select id="import-year-scope" style="padding:6px 10px;font-size:12.5px">
              <option value="2026_2027">Năm 2026 &amp; 2027</option>
              <option value="2027">Chỉ năm 2027</option>
              <option value="2025_2026">Năm 2025 &amp; 2026</option>
              <option value="2026">Chỉ năm 2026</option>
              <option value="2025">Chỉ năm 2025</option>
              <option value="ALL">Tất cả các năm</option>
            </select>
            <button type="button" class="btn btn-sm btn-primary" id="btn-import-all-links">Import hàng loạt các Cty đã dán Link</button>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Mã</th><th>Công ty tỉnh thành</th><th>Link Google Sheet nguồn (DATA KH &amp; BÁO CÁO)</th><th class="num">Hồ sơ</th><th>Thao tác</th></tr>
            </thead>
            <tbody>
              ${state.companies.map((c) => {
                const cnt = state.leads.filter((l) => l.companyId === c.id).length;
                const linkCount = String(c.sourceSheetUrl || '').split(/[\r\n,\s]+/).filter((u) => u.includes('docs.google.com/spreadsheets')).length;
                return `
                  <tr>
                    <td><strong>${esc(c.code)}</strong></td>
                    <td><strong>${esc(c.name)}</strong><br><span class="muted">${esc(c.region)}</span>${linkCount > 1 ? `<br><span class="badge badge-blue">${linkCount} link Showroom</span>` : ''}</td>
                    <td>
                      <textarea rows="${c.id === 'CO-11' || linkCount > 1 ? 3 : 1}" data-co-source-url="${esc(c.id)}" placeholder="Dán 1 hoặc nhiều link Google Sheet (mỗi dòng 1 link Showroom)..." style="width:100%;min-width:260px;padding:5px 8px;font-size:12px;resize:vertical">${esc(c.sourceSheetUrl || '')}</textarea>
                    </td>
                    <td class="num"><strong>${fmtNum(cnt)}</strong></td>
                    <td>
                      <div style="display:flex;gap:5px;flex-wrap:wrap">
                        <button type="button" class="btn btn-sm btn-success" data-import-co-link="${esc(c.id)}">Import Link</button>
                        <label class="btn btn-sm btn-primary" style="cursor:pointer;display:inline-flex;align-items:center;gap:4px;margin:0" title="Tải file Excel (.xlsx/.csv) chứa bảng Kế hoạch 2026/2027 (BW:DE)">
                          Excel KH
                          <input type="file" data-import-co-excel="${esc(c.id)}" accept=".xlsx,.csv" style="display:none" />
                        </label>
                        <button type="button" class="btn btn-sm btn-secondary" data-edit-sr="${esc(c.id)}">Showroom</button>
                      </div>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderInternalInventoryView(state, user) {
    const isGlobalAdmin = !user || user.role === 'ADMIN';
    const isRegionAdmin = Boolean(user && user.role === 'REGION_ADMIN');
    const actingCo = isAdminActingAsCompany(user) ? getActiveCompany(state) : null;
    const regionCos = isRegionAdmin ? window.AppStore.getRegionCompaniesForUser(user) : [];
    const regionCoIds = new Set(regionCos.map((c) => c.id));

    let scopeCompanyId = 'ALL';
    if (actingCo) scopeCompanyId = actingCo.id;
    else if (!isGlobalAdmin && !isRegionAdmin && user?.companyId) scopeCompanyId = user.companyId;
    else if (ui.filters.internalCompany && ui.filters.internalCompany !== 'ALL') scopeCompanyId = ui.filters.internalCompany;

    const invStats = window.Analytics.computeAvailableInternalCars(state.leads || [], state.internalInventory || [], scopeCompanyId);
    let list = invStats.available;
    if (isRegionAdmin && scopeCompanyId === 'ALL') {
      list = list.filter((c) => regionCoIds.has(c.companyId));
    }

    const totalAvail = list.length;
    const postedCount = list.filter((c) => c.webStatus === 'ĐÃ ĐĂNG').length;
    const unpostedCount = totalAvail - postedCount;

    const { year, month, day } = ui.reportDate;
    const refIso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    let scopedExtLeads = state.leads || [];
    if (scopeCompanyId !== 'ALL') {
      scopedExtLeads = scopedExtLeads.filter((l) => l.companyId === scopeCompanyId);
    } else if (isRegionAdmin) {
      scopedExtLeads = scopedExtLeads.filter((l) => regionCoIds.has(l.companyId));
    }
    const extInv = window.Analytics.computeInventoryCars(state.leads || [], scopedExtLeads, refIso);

    const activeViewTab = ui.filters.inventoryViewTab === 'external' ? 'external' : 'internal';
    const q = normalizeSearchText(ui.filters.internalSearch);
    const webFilter = ui.filters.internalWebStatus || 'ALL';
    const filtered = list.filter((c) => {
      if (webFilter !== 'ALL' && c.webStatus !== webFilter) return false;
      if (q) {
        const hay = normalizeSearchText([c.companyName, c.brand, c.model, c.version, c.year, c.color, c.vinOrPlate, c.note].join(' '));
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const filteredExt = (extInv.cars || []).filter((c) => {
      if (!q) return true;
      const hay = normalizeSearchText([c.companyName, c.showroom, c.brand, c.model, c.version, c.year, c.color, c.vin].join(' '));
      return hay.includes(q);
    });

    const filterCos = isGlobalAdmin ? state.companies : regionCos;
    const canPickCompany = (isGlobalAdmin || isRegionAdmin) && !actingCo;
    const showAdminImport = isGlobalAdmin && !actingCo;
    const defaultSheetUrl = (state.config && state.config.internalInventoryUrl) || 'https://docs.google.com/spreadsheets/d/1bw7JmHYj3V5AfygYFKXchlDoo7Ba4RU62drxy4Dl9Yc/';

    const cardActiveStyle = 'border-color:#0057b8;box-shadow:0 0 0 2px rgba(0,87,184,0.22);background:#f0f6fd';
    const fmtBrandCounts = (items) => {
      const counts = new Map();
      const order = ['KIA', 'MAZDA', 'PEUGEOT', 'BMW', 'MINI'];
      (items || []).forEach((c) => {
        const br = String(c.brand || 'KHÁC').trim().toUpperCase() || 'KHÁC';
        counts.set(br, (counts.get(br) || 0) + 1);
      });
      if (!counts.size) return '0 xe';
      const sorted = Array.from(counts.entries()).sort((a, b) => {
        const ia = order.indexOf(a[0]);
        const ib = order.indexOf(b[0]);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return b[1] - a[1];
      });
      return sorted.map(([br, cnt]) => `${esc(br)}: <strong>${cnt}</strong>`).join(' · ');
    };
    const postedCars = list.filter((c) => c.webStatus === 'ĐÃ ĐĂNG');
    const unpostedCars = list.filter((c) => c.webStatus !== 'ĐÃ ĐĂNG');

    return `
      <section class="kpi-grid kpi-grid-6">
        <div class="kpi-card" data-inv-card="internal" style="cursor:pointer;${activeViewTab === 'internal' && webFilter === 'ALL' ? cardActiveStyle : ''}" title="Bấm để xem danh sách xe QSD Nội bộ">
          <div class="kpi-top">
            <div class="kpi-label">Xe QSD Nội bộ</div>
            <span class="kpi-pill blue">Xem danh sách</span>
          </div>
          <div class="kpi-value accent-blue">${fmtNum(totalAvail)} <small>xe</small></div>
          <div class="kpi-meta" style="line-height:1.45">${fmtBrandCounts(list)}</div>
        </div>
        <div class="kpi-card" data-inv-card="external" style="cursor:pointer;${activeViewTab === 'external' ? cardActiveStyle : ''}" title="Bấm để xem danh sách xe QSD Mua ngoài">
          <div class="kpi-top">
            <div class="kpi-label">Xe QSD Mua ngoài</div>
            <span class="kpi-pill slate">Xem danh sách</span>
          </div>
          <div class="kpi-value" style="color:var(--thaco-navy)">${fmtNum(extInv.count)} <small>xe</small></div>
          <div class="kpi-meta" style="line-height:1.45">${fmtBrandCounts(extInv.cars)} · Vốn: <strong>${fmtMoney(extInv.totalCapital)}</strong></div>
        </div>
        <div class="kpi-card" data-inv-card="posted" style="cursor:pointer;${activeViewTab === 'internal' && webFilter === 'ĐÃ ĐĂNG' ? cardActiveStyle : ''}" title="Bấm để lọc xe đã đăng Website">
          <div class="kpi-top">
            <div class="kpi-label">Xe đã đăng Website</div>
            <span class="kpi-pill green">ĐÃ ĐĂNG</span>
          </div>
          <div class="kpi-value accent-green">${fmtNum(postedCount)} <small>xe</small></div>
          <div class="kpi-meta" style="line-height:1.45">${fmtBrandCounts(postedCars)}</div>
        </div>
        <div class="kpi-card" data-inv-card="unposted" style="cursor:pointer;${activeViewTab === 'internal' && webFilter === 'CHƯA ĐĂNG' ? cardActiveStyle : ''}" title="Bấm để lọc xe chưa đăng Website">
          <div class="kpi-top">
            <div class="kpi-label">Xe chưa đăng Website</div>
            <span class="kpi-pill amber">CHƯA ĐĂNG</span>
          </div>
          <div class="kpi-value accent-amber">${fmtNum(unpostedCount)} <small>xe</small></div>
          <div class="kpi-meta" style="line-height:1.45">${fmtBrandCounts(unpostedCars)}</div>
        </div>
      </section>

      ${activeViewTab === 'external' ? `
        <div class="panel">
          <div class="panel-header">
            <div>
              <h2 class="panel-title">Danh sách Xe QSD Mua ngoài / Ký gửi tồn kho (${filteredExt.length} xe · Vốn tồn: ${fmtMoney(extInv.totalCapital)})</h2>
              <p class="muted">Các xe đã mua vào từ năm 2026 trở đi (chưa XHĐ bán ra) · Thời gian tồn tính đến ngày ${day}/${month}/${year}</p>
            </div>
          </div>

          <div class="panel-header" style="background:var(--surface-alt);gap:8px;flex-wrap:wrap">
            <input type="text" class="search-input" id="internal-search" value="${esc(ui.filters.internalSearch)}" placeholder="Tìm Công ty, Showroom, Thương hiệu, Dòng xe, Số khung (VIN)..." style="min-width:240px;flex:1" />
            ${canPickCompany ? `
              <select id="internal-filter-company" style="padding:6px 10px;font-size:12.5px">
                <option value="ALL">${isGlobalAdmin ? 'Tất cả Công ty' : 'Tất cả trong Miền'}</option>
                ${filterCos.map((c) => `<option value="${esc(c.id)}" ${ui.filters.internalCompany === c.id ? 'selected' : ''}>${esc(c.code)}. ${esc(c.name)}</option>`).join('')}
              </select>
            ` : ''}
          </div>

          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>STT</th>
                  <th>Đơn vị / Showroom</th>
                  <th>Thương hiệu / Dòng xe</th>
                  <th>Phiên bản</th>
                  <th>Năm SX</th>
                  <th>Màu sắc</th>
                  <th>Số khung (VIN)</th>
                  <th>Thời điểm mua vào</th>
                  <th class="num">Giá mua vào</th>
                  <th class="num">Thời gian tồn</th>
                </tr>
              </thead>
              <tbody>
                ${filteredExt.length ? filteredExt.map((c, idx) => {
                  const ageBadge = c.daysInStock >= 60
                    ? `<span class="badge badge-red">${c.daysInStock} ngày</span>`
                    : c.daysInStock >= 30
                      ? `<span class="badge badge-amber">${c.daysInStock} ngày</span>`
                      : `<span class="badge badge-green">${c.daysInStock} ngày</span>`;
                  return `
                    <tr>
                      <td>${idx + 1}</td>
                      <td><strong>${esc(c.companyName)}</strong><br><span class="muted">${esc(c.showroom)}</span></td>
                      <td><strong>${esc(c.brand)}</strong> ${esc(c.model)}</td>
                      <td>${esc(c.version || '—')}</td>
                      <td>${esc(c.year || '—')}</td>
                      <td>${esc(c.color || '—')}</td>
                      <td style="font-family:Consolas,monospace;font-size:12px">${esc(c.vin || '—')}</td>
                      <td style="white-space:nowrap">${esc(c.buyDate || '—')}</td>
                      <td class="num"><strong>${fmtMoney(c.buyPrice)}</strong></td>
                      <td class="num">${ageBadge}</td>
                    </tr>
                  `;
                }).join('') : '<tr><td colspan="10" class="empty-state">Hiện không có xe QSD Mua ngoài nào tồn kho.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      ` : `
        <div class="panel">
        <div class="panel-header">
          <div>
            <h2 class="panel-title">Danh sách Xe QSD Nội bộ cần bán (${filtered.length} xe)</h2>
            <p class="muted">Lọc tự động xe <strong>XE QSD NỘI BỘ</strong> · <strong>Chưa có khách</strong>. Có thể chỉnh sửa trực tiếp cột <strong>Tình trạng đăng Website</strong> hoặc thêm xe mới.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            ${showAdminImport ? `
              <label class="btn btn-sm btn-secondary" style="cursor:pointer;display:inline-flex;align-items:center;gap:4px;margin:0">
                Tải Excel (.xlsx)
                <input type="file" id="ic-excel-upload" accept=".xlsx,.csv" style="display:none" />
              </label>
            ` : ''}
            ${(isGlobalAdmin || !isRegionAdmin) ? '<button type="button" class="btn btn-sm btn-primary" id="btn-add-internal-car">+ Thêm xe nội bộ</button>' : ''}
          </div>
        </div>

        ${showAdminImport ? `
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:10px 16px;background:#f0f6fd;border-bottom:1px solid #bfdbfe">
            <strong style="font-size:12.5px;color:#002244">↓ Link Tồn kho (CUNG ỨNG BÁN HÀNG):</strong>
            <input type="url" id="ic-sheet-url" value="${esc(defaultSheetUrl)}" placeholder="Dán link Google Sheet chứa tab CUNG ỨNG BÁN HÀNG..." style="flex:1;min-width:240px;padding:6px 9px;font-size:12.5px" />
            <button type="button" class="btn btn-sm btn-success" id="btn-import-internal-sheet">Import xe Nội bộ (Chưa có khách)</button>
          </div>
        ` : ''}

        <div class="panel-header" style="background:var(--surface-alt);gap:8px;flex-wrap:wrap">
          <input type="text" class="search-input" id="internal-search" value="${esc(ui.filters.internalSearch)}" placeholder="Tìm Công ty, Thương hiệu, Loại xe, Phiên bản, Màu, Số khung/Biển số..." style="min-width:240px;flex:1" />
          ${canPickCompany ? `
            <select id="internal-filter-company" style="padding:6px 10px;font-size:12.5px">
              <option value="ALL">${isGlobalAdmin ? 'Tất cả Công ty' : 'Tất cả trong Miền'}</option>
              ${filterCos.map((c) => `<option value="${esc(c.id)}" ${ui.filters.internalCompany === c.id ? 'selected' : ''}>${esc(c.code)}. ${esc(c.name)}</option>`).join('')}
            </select>
          ` : ''}
          <select id="internal-filter-web" style="padding:6px 10px;font-size:12.5px">
            <option value="ALL" ${webFilter === 'ALL' ? 'selected' : ''}>Tất cả tình trạng Web</option>
            <option value="CHƯA ĐĂNG" ${webFilter === 'CHƯA ĐĂNG' ? 'selected' : ''}>CHƯA ĐĂNG</option>
            <option value="ĐÃ ĐĂNG" ${webFilter === 'ĐÃ ĐĂNG' ? 'selected' : ''}>ĐÃ ĐĂNG</option>
          </select>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>STT</th>
                <th>Công ty tỉnh thành</th>
                <th>Thương hiệu / Xe</th>
                <th>Năm SX / ĐK</th>
                <th>Màu / ODO</th>
                <th>Số khung / Biển số</th>
                <th class="num">Giá Web (Trđ)</th>
                <th>Tình trạng đăng Website</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.length ? filtered.map((c, idx) => `
                <tr>
                  <td>${idx + 1}</td>
                  <td><strong>${esc(c.companyName)}</strong></td>
                  <td><strong>${esc(c.brand)} ${esc(c.model)}</strong><br><span class="muted">${esc(c.version || '—')}</span></td>
                  <td style="white-space:nowrap">${esc(c.year || '—')}${c.regYear ? ` / ${esc(c.regYear)}` : ''}</td>
                  <td>${esc(c.color || '—')}${c.odo ? `<br><span class="muted">${esc(c.odo)} km</span>` : ''}</td>
                  <td><strong>${esc(c.vinOrPlate || '—')}</strong></td>
                  <td class="num"><strong>${c.webPrice ? fmtMoney(c.webPrice) : '—'}</strong></td>
                  <td>
                    <select data-ic-web-status="${esc(c.id)}" style="padding:4px 8px;font-size:12px;font-weight:600;border-radius:6px;background:${c.webStatus === 'ĐÃ ĐĂNG' ? '#ecfdf5' : '#fffbeb'};color:${c.webStatus === 'ĐÃ ĐĂNG' ? '#047857' : '#b45309'};border-color:${c.webStatus === 'ĐÃ ĐĂNG' ? '#a7f3d0' : '#fde68a'}">
                      <option value="CHƯA ĐĂNG" ${c.webStatus !== 'ĐÃ ĐĂNG' ? 'selected' : ''}>CHƯA ĐĂNG</option>
                      <option value="ĐÃ ĐĂNG" ${c.webStatus === 'ĐÃ ĐĂNG' ? 'selected' : ''}>ĐÃ ĐĂNG</option>
                    </select>
                  </td>
                  <td>
                    <div style="display:flex;gap:5px;white-space:nowrap">
                      <button type="button" class="btn btn-sm btn-secondary" data-edit-ic="${esc(c.id)}">Sửa</button>
                      <button type="button" class="btn btn-sm btn-danger-ghost" data-del-ic="${esc(c.id)}">Xóa</button>
                    </div>
                  </td>
                </tr>
              `).join('') : '<tr><td colspan="9" class="empty-state">Không có xe QSD nội bộ nào phù hợp.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
      `}
    `;
  }

  function renderUserGuideView(state, user) {
    const role = user?.role || 'COMPANY_SUB';
    const isActing = isAdminActingAsCompany(user);
    const effectiveRole = isActing ? 'COMPANY_ADMIN' : (role === 'COMPANY_MAIN' ? 'COMPANY_ADMIN' : role);
    const co = getActiveCompany(state);

    const roleMeta = {
      ADMIN: {
        badge: 'ADMIN (KHỐI BÁN LẺ)',
        badgeCls: 'badge-red',
        title: 'Hướng dẫn sử dụng — Tài khoản Admin (Khối Bán Lẻ)',
        desc: 'Toàn quyền quản trị tập trung 21 Công ty tỉnh thành, 110 Showroom, Kế hoạch/Báo cáo Khối Bán Lẻ, Kho xe Nội bộ & Phân quyền tài khoản.'
      },
      REGION_ADMIN: {
        badge: 'QUẢN TRỊ MIỀN',
        badgeCls: 'badge-blue',
        title: `Hướng dẫn sử dụng — Quản trị ${user?.companyId === 'REGION_NORTH' ? 'Miền Bắc (10 Công ty)' : 'Miền Nam (11 Công ty)'}`,
        desc: 'Theo dõi tổng hợp Dashboard, Báo cáo 25 cột, Lợi nhuận gộp, Bảng kê & Kho xe Nội bộ của các Công ty thuộc Miền quản lý.'
      },
      COMPANY_ADMIN: {
        badge: 'QUẢN TRỊ CÔNG TY',
        badgeCls: 'badge-green',
        title: `Hướng dẫn sử dụng — Quản trị Công ty${co ? ` (${co.name})` : ''}`,
        desc: 'Quản lý toàn bộ hoạt động kinh doanh xe QSD của Công ty: Dashboard, Báo cáo, Giao chỉ tiêu Showroom, Nhập KH, Lợi nhuận gộp & Kho xe Nội bộ.'
      },
      COMPANY_SUB: {
        badge: 'TÀI KHOẢN TVBH',
        badgeCls: 'badge-amber',
        title: `Hướng dẫn sử dụng — Tài khoản Tư vấn bán hàng (TVBH)`,
        desc: 'Dành cho TVBH nhập liệu thông tin khách hàng, chọn xe tồn kho hiện hữu, chốt BOOKING và chăm sóc khách hàng quá 10 ngày.'
      }
    }[effectiveRole] || {
      badge: 'NGƯỜI DÙNG',
      badgeCls: 'badge-blue',
      title: 'Hướng dẫn sử dụng hệ thống',
      desc: ''
    };

    const tvbhSections = `
      <div class="panel">
        <div class="panel-header"><h2 class="panel-title">1. Nhập thông tin Khách hàng mới &amp; Chọn luồng giao dịch</h2></div>
        <div class="panel-body" style="line-height:1.7;font-size:13.5px">
          <ol style="margin:0;padding-left:20px">
            <li>Bấm nút <strong>+ Nhập khách hàng</strong> (hoặc <strong>+ Thêm hồ sơ KH mới</strong>).</li>
            <li>Điền đầy đủ <strong>Showroom quản lý</strong>, <strong>Ngày tiếp xúc đầu</strong>, <strong>Họ tên khách hàng</strong>, <strong>Số điện thoại</strong>.</li>
            <li>Chọn đúng <strong>Nhu cầu Khách hàng</strong> (4 luồng): <code>1. BÁN XE QSD - MUA XE MỚI</code>, <code>2. BÁN XE QSD - KHÔNG MUA XE MỚI/QSD</code>, <code>3. BÁN XE QSD - MUA XE QSD</code>, <code>4. MUA XE QSD</code>.</li>
            <li>Chọn <strong>Hình thức giao dịch</strong> (tự động lọc theo nhu cầu):
              <ul>
                <li>Nếu chọn nhóm <code>1.</code>, <code>2.</code>, <code>3.</code> → chỉ chọn <code>1. HÌNH THỨC MUA BÁN</code> hoặc <code>2. HÌNH THỨC KÝ GỬI</code>.</li>
                <li>Nếu chọn <code>4. MUA XE QSD</code> → chọn <code>1. BÁN XE NỘI BỘ</code>, <code>2. BÁN XE KÝ GỬI</code> hoặc <code>3. BÁN XE MUA NGOÀI</code>.</li>
              </ul>
            </li>
          </ol>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header"><h2 class="panel-title">2. Chọn xe từ TỒN KHO HIỆN HỮU &amp; Chọn Màu xe</h2></div>
        <div class="panel-body" style="line-height:1.7;font-size:13.5px">
          <ul style="margin:0;padding-left:20px">
            <li>Khi chọn <code>4. MUA XE QSD</code> + <code>1. BÁN XE NỘI BỘ</code>: ô <strong>TỒN KHO HIỆN HỮU</strong> chỉ hiển thị các <strong>xe QSD nội bộ chưa có khách</strong> của Công ty, mặc định <code>Nguồn xe = XE QSD NỘI BỘ</code>.</li>
            <li>Các trường hợp khác: ô <strong>TỒN KHO HIỆN HỮU</strong> hiển thị xe tồn kho mua ngoài của Công ty, mặc định <code>Nguồn xe = XE MUA NGOÀI</code>.</li>
            <li>Khi chọn 1 xe trong tồn kho: <strong>Thương hiệu, Loại xe, Phiên bản, Năm SX, Màu xe, Số khung</strong> sẽ tự động điền. Nếu khách tìm xe chưa có trong kho, chọn <strong>Xe khác</strong> để tự nhập tay.</li>
            <li>Trường <strong>Màu xe</strong> tự động lọc đúng bảng màu chính hãng (kèm tên tiếng Anh &amp; mã màu sơn) theo Thương hiệu và Loại xe đã chọn.</li>
          </ul>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header"><h2 class="panel-title">3. Quy tắc bắt buộc khi chốt trạng thái BOOKING</h2></div>
        <div class="panel-body" style="line-height:1.7;font-size:13.5px">
          <ul style="margin:0;padding-left:20px">
            <li><strong>Mục 2 — Khách hàng BÁN xe QSD:</strong> Khi chọn trạng thái hiện tại là <code>BOOKING</code>, bắt buộc nhập đủ <strong>Số khung (VIN)</strong>, <strong>Giá mua vào / ký gửi (&gt; 0)</strong> và <strong>Ngày mua vào</strong> mới bấm <strong>Lưu</strong> được. <em>(Trạng thái KHQT, GDTD không bắt buộc số khung).</em></li>
            <li><strong>Mục 3 — Khách hàng MUA xe QSD:</strong> Khi chọn trạng thái hiện tại là <code>BOOKING</code>, bắt buộc nhập đủ <strong>Số khung (VIN)</strong> và <strong>Giá bán XHĐ (&gt; 0)</strong> mới bấm <strong>Lưu</strong> được.</li>
          </ul>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header"><h2 class="panel-title">4. Chăm sóc khách hàng quá 10 ngày &amp; Tìm kiếm</h2></div>
        <div class="panel-body" style="line-height:1.7;font-size:13.5px">
          <ul style="margin:0;padding-left:20px">
            <li>Ngay đầu màn hình có 2 thẻ cảnh báo: <strong>KH MUA XE (quá 10 ngày chưa chăm sóc)</strong> và <strong>KH BÁN XE (quá 10 ngày chưa chăm sóc)</strong> (tính theo <code>Ngày hiện tại - Ngày tiếp xúc cuối &gt; 10 ngày</code>, tự loại trừ khách đã BOOKING/FAIL/XHĐ).</li>
            <li>Bấm vào thẻ → bấm <strong>Chăm sóc</strong> ở dòng khách hàng → cập nhật &amp; bấm <strong>Lưu</strong>. Hệ thống tự động cập nhật <strong>Ngày tiếp xúc cuối = hôm nay</strong>.</li>
            <li>Thanh tìm kiếm hỗ trợ gõ <strong>có dấu hoặc không dấu</strong> theo Tên KH, SĐT, Showroom, Số khung, Biển số. Tài khoản TVBH chỉ xem &amp; sửa khách hàng do chính mình nhập.</li>
          </ul>
        </div>
      </div>
    `;

    const companySections = `
      <div class="panel">
        <div class="panel-header"><h2 class="panel-title">1. Dashboard Quản trị &amp; Theo dõi Tồn kho / Chăm sóc KH</h2></div>
        <div class="panel-body" style="line-height:1.7;font-size:13.5px">
          <ul style="margin:0;padding-left:20px">
            <li>Chọn bộ lọc <strong>Năm</strong> và <strong>Tháng</strong> (hoặc <code>Tất cả tháng</code>) để xem KPI Mua vào (KHĐ), Bán ra (XHĐ), Lợi nhuận gộp, Thực hiện kỳ trước, <strong>TỒN KHO</strong> (chi tiết Mua ngoài/ký gửi &amp; Xe nội bộ theo từng thương hiệu) và biểu đồ cột + đường theo Showroom.</li>
            <li>Bấm vào 2 thẻ <strong>KH MUA XE / KH BÁN XE (quá 10 ngày chưa chăm sóc)</strong> để rà soát danh sách khách hàng quá hạn của toàn Công ty.</li>
          </ul>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header"><h2 class="panel-title">2. Báo cáo (25 cột, Kế hoạch &amp; Thực hiện) và Giao Chỉ tiêu Showroom</h2></div>
        <div class="panel-body" style="line-height:1.7;font-size:13.5px">
          <ul style="margin:0;padding-left:20px">
            <li><strong>Tab Báo cáo:</strong> Bấm <code>▸</code> ở dòng Thương hiệu để mở rộng từng Dòng xe; nhấp vào ô <strong>Dự kiến TH</strong> trên dòng xe để nhập dự kiến theo từng Showroom (tự cộng lên Công ty &amp; Khối Bán Lẻ).</li>
            <li><strong>Tab Chỉ tiêu:</strong> Chọn <strong>Năm</strong>, <strong>Showroom</strong>, <strong>Tháng</strong> → nhập chỉ tiêu Mua/Bán từng dòng xe → bấm <strong>Lưu chỉ tiêu</strong> để tự động cộng dồn lên Kế hoạch năm của Công ty.</li>
          </ul>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header"><h2 class="panel-title">3. Lợi nhuận gộp, Bảng kê Mua bán &amp; Kho xe QSD Nội bộ</h2></div>
        <div class="panel-body" style="line-height:1.7;font-size:13.5px">
          <ul style="margin:0;padding-left:20px">
            <li><strong>Lợi nhuận gộp &amp; Bảng kê mua bán:</strong> Dùng bộ lọc <strong>Năm</strong>, <strong>Tháng</strong>, <strong>Nguồn xe</strong>, <strong>Trạng thái</strong>, <strong>Loại xe</strong> và khung tìm kiếm tiếng Việt (có dấu/không dấu) để tra cứu nhanh, hỗ trợ Xuất CSV.</li>
            <li><strong>Kho xe QSD Nội bộ:</strong> Xem danh sách xe nội bộ của Công ty, đổi trực tiếp cột <strong>Tình trạng đăng Website</strong> (<code>CHƯA ĐĂNG</code> ↔ <code>ĐÃ ĐĂNG</code>), thêm/sửa xe nội bộ. Khi bán XHĐ xe nội bộ trong mục Nhập KH, hệ thống tự động trừ kho và cộng vào chỉ tiêu Xe QSD Nội bộ.</li>
          </ul>
        </div>
      </div>
    `;

    const regionSections = `
      <div class="panel">
        <div class="panel-header"><h2 class="panel-title">1. Giám sát toàn Miền &amp; Chuyển nhanh vào từng Công ty</h2></div>
        <div class="panel-body" style="line-height:1.7;font-size:13.5px">
          <ul style="margin:0;padding-left:20px">
            <li><strong>Dashboard Quản trị &amp; Báo cáo:</strong> Xem tổng hợp 10 Công ty Phía Bắc (hoặc 11 Công ty Phía Nam) theo Thương hiệu, Dòng xe và từng Công ty.</li>
            <li><strong>Lợi nhuận gộp, Bảng kê &amp; Kho xe QSD Nội bộ:</strong> Lọc xem toàn Miền hoặc chọn riêng 1 Công ty trong Miền.</li>
            <li><strong>Thao tác tại Công ty:</strong> Dùng ô chọn <strong>Vào giao diện Công ty</strong> ở thanh Menu bên trái để kiểm tra chi tiết từng Công ty trong Miền, sau đó bấm <strong>← Quay lại Cổng Miền</strong>.</li>
          </ul>
        </div>
      </div>
    `;

    const adminSections = `
      <div class="panel">
        <div class="panel-header"><h2 class="panel-title">1. Báo cáo Tổng hợp, Xuất Báo cáo &amp; Kéo Kế hoạch</h2></div>
        <div class="panel-body" style="line-height:1.7;font-size:13.5px">
          <ul style="margin:0;padding-left:20px">
            <li><strong>Tab Báo cáo:</strong> Xem 6 báo cáo toàn Khối Bán Lẻ (2025–2027). Bấm nút <strong>XUẤT BÁO CÁO</strong> để ghi đè toàn bộ 6 báo cáo sang tab <code>BAO_CAO_TAP_DOAN</code> trên Google Sheet Tổng.</li>
            <li>Ở tab <strong>Kế hoạch 2026 / 2027</strong>: có thể kéo kế hoạch từ Google Sheet (<code>BW:DE</code>) hoặc bấm <strong>Tải file Excel (.xlsx)</strong>.</li>
            <li><strong>Tab Chỉ tiêu:</strong> Giao và theo dõi tiến độ chỉ tiêu Mua/Bán cho tất cả 21 Công ty &amp; từng Showroom.</li>
          </ul>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header"><h2 class="panel-title">2. Quản lý Kho xe QSD Nội bộ (Import từ CUNG ỨNG BÁN HÀNG)</h2></div>
        <div class="panel-body" style="line-height:1.7;font-size:13.5px">
          <ul style="margin:0;padding-left:20px">
            <li>Vào tab <strong>Kho xe QSD Nội bộ</strong> → dán Link Google Sheet chứa tab <code>CUNG ỨNG BÁN HÀNG</code> → bấm <strong>Import xe Nội bộ (Chưa có khách)</strong> (hoặc tải file Excel <code>.xlsx</code>). Hệ thống tự lọc các xe <code>XE QSD NỘI BỘ</code> + <code>Chưa có khách</code> và không ghi đè mất xe cũ/xe đã bán.</li>
            <li>Có thể bấm <strong>+ Thêm xe nội bộ</strong> để nhập tay xe phát sinh mới hoặc sửa trực tiếp cột <strong>Tình trạng đăng Website</strong>.</li>
          </ul>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header"><h2 class="panel-title">3. Quản lý Tài khoản &amp; Đồng bộ Sheet Tổng / 21 Công ty</h2></div>
        <div class="panel-body" style="line-height:1.7;font-size:13.5px">
          <ul style="margin:0;padding-left:20px">
            <li><strong>Quản lý Tài khoản:</strong> Phê duyệt yêu cầu đăng ký <code>@thaco.com.vn</code>, cấp nhanh 4 loại tài khoản (<code>Admin</code>, <code>Quản trị Miền</code>, <code>Quản trị Công ty</code>, <code>TVBH</code>), đổi mật khẩu, khóa hoặc xóa tài khoản.</li>
            <li><strong>Sheet Tổng &amp; 21 Cty:</strong> Cấu hình Link Sheet Tổng, Apps Script URL, khóa bảo mật <code>API_SECRET_KEY</code>. Chọn chế độ import <code>Chỉ sheet DATA KH</code> (tự dọn sạch hồ sơ import cũ trùng lặp trong năm đang chọn), <code>Chỉ sheet BÁO CÁO</code> (đọc vùng <code>BW:DE</code> xếp dọc Tổng + N Showroom), hoặc tải file <strong>Excel KH</strong>.</li>
          </ul>
        </div>
      </div>
    `;

    let bodyHtml = tvbhSections;
    if (effectiveRole === 'ADMIN') bodyHtml = adminSections + companySections + tvbhSections;
    else if (effectiveRole === 'REGION_ADMIN') bodyHtml = regionSections + companySections;
    else if (effectiveRole === 'COMPANY_ADMIN') bodyHtml = companySections + tvbhSections;

    return `
      <div class="panel">
        <div class="panel-header">
          <div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px">
              <span class="badge ${roleMeta.badgeCls}">${esc(roleMeta.badge)}</span>
              <h2 class="panel-title" style="margin:0">${esc(roleMeta.title)}</h2>
            </div>
            <p class="muted">${esc(roleMeta.desc)}</p>
          </div>
          <button type="button" class="btn btn-sm btn-secondary" data-print-report="1">In / Lưu PDF</button>
        </div>
      </div>
      <div style="display:flex;flex-direction:column;gap:14px">${bodyHtml}</div>
    `;
  }

  // ---------- LEAD MODAL ----------
  function fillSelect(id, options) {
    const el = document.getElementById(id);
    if (el) el.innerHTML = options.map((o) => `<option value="${esc(o.v)}">${esc(o.t)}</option>`).join('');
  }

  function resolveModelColors(brand, model) {
    const state = window.AppStore.getState();
    const md = state.masterData || {};
    const b = String(brand || '').trim().toUpperCase();
    const m = String(model || '').trim().toUpperCase();
    const mc = md.modelColors || {};
    const bc = md.brandColors || {};
    if (b && m) {
      const exactKey = `${b}:${m}`;
      if (mc[exactKey]) return mc[exactKey];
      const compactM = m.replace(/\s+/g, '');
      for (const [k, list] of Object.entries(mc)) {
        const [kb, km] = k.split(':');
        if (kb !== b) continue;
        if (m.includes(km) || compactM.includes(km.replace(/\s+/g, ''))) return list;
      }
    }
    if (b && bc[b]) return bc[b];
    return md.colors || [];
  }

  const BRAND_COLOR_LABELS = {
    KIA: {
      'TRẮNG': 'TRẮNG — Glacial White Pearl / Clear White',
      'ĐEN': 'ĐEN — Aurora Black Pearl',
      'ĐỎ': 'ĐỎ — Runway Red / Sunset Red',
      'XÁM': 'XÁM — Steel Gray / Mineral Gray',
      'BẠC': 'BẠC — Silky Silver',
      'XANH': 'XANH — Mineral Blue / Astra Blue',
      'XANH DƯƠNG': 'XANH DƯƠNG — Alice Blue',
      'XANH ĐẬM': 'XANH ĐẬM — Deep Chroma Blue',
      'XANH RÊU': 'XANH RÊU — Jungle Wood Green',
      'XANH LÁ': 'XANH LÁ — Lime Light',
      'VÀNG': 'VÀNG — Honey Bee Yellow',
      'CAM': 'CAM — Orange',
      'VÀNG ĐEN': 'VÀNG ĐEN — Two-Tone (Nóc Đen)'
    },
    MAZDA: {
      'ĐỎ': 'ĐỎ — Soul Red Crystal (46V)',
      'XÁM': 'XÁM — Machine Gray (46G)',
      'TRẮNG': 'TRẮNG — Snowflake White Pearl (25D)',
      'ĐEN': 'ĐEN — Jet Black (41W)',
      'XANH': 'XANH — Deep Crystal Blue (42M)',
      'XÁM XANH': 'XÁM XANH — Polymetal Gray (47C)',
      'XÁM AERO': 'XÁM AERO — Aero Gray Metallic (52C)',
      'VÀNG CÁT': 'VÀNG CÁT — Platinum Quartz Metallic (47S)',
      'NÂU': 'NÂU — Titanium Flash (42S)'
    },
    PEUGEOT: {
      'TRẮNG': 'TRẮNG — Pearl White (N9)',
      'ĐEN': 'ĐEN — Perla Nera Black (9V)',
      'XÁM': 'XÁM — Platinum Grey (VL)',
      'ĐỎ': 'ĐỎ — Ultimate Red / Elixir Red (F3)',
      'XANH': 'XANH — Obsession Blue (3E)',
      'CAM': 'CAM — Orange Fusion (EV)',
      'NÂU': 'NÂU — Rich Oak / Bronze'
    },
    BMW: {
      'TRẮNG': 'TRẮNG — Alpine White (300) / Mineral White (A96)',
      'ĐEN': 'ĐEN — Black Sapphire Metallic (475)',
      'XÁM': 'XÁM — Skyscraper Grey (C4W) / Sophisto Grey (A90)',
      'XANH': 'XANH — Phytonic Blue (C1M) / M Portimao Blue (C31)',
      'BẠC': 'BẠC — Glacier Silver (A83)',
      'NÂU': 'NÂU — Sparkling Brown (B53)'
    },
    MINI: {
      'ĐỎ': 'ĐỎ — Chili Red (851)',
      'XANH RÊU': 'XANH RÊU — British Racing Green (C3B)',
      'XANH': 'XANH — Island Blue (C2M)',
      'TRẮNG': 'TRẮNG — Pepper White (850) / Nanuk White',
      'ĐEN': 'ĐEN — Midnight Black (A94)',
      'XÁM': 'XÁM — Rooftop Grey (B47)',
      'BẠC': 'BẠC — Melting Silver (C2K)',
      'VÀNG': 'VÀNG — Zesty Yellow'
    }
  };

  function getColorDisplayLabel(colorVal, brand) {
    const up = String(colorVal || '').trim().toUpperCase();
    const br = String(brand || '').trim().toUpperCase();
    if (br && BRAND_COLOR_LABELS[br] && BRAND_COLOR_LABELS[br][up]) {
      return BRAND_COLOR_LABELS[br][up];
    }
    return colorVal;
  }

  function populateColorSelect(selectId, currentVal, brand, model) {
    const el = document.getElementById(selectId);
    if (!el) return;
    const colors = resolveModelColors(brand, model);
    const cur = String(currentVal || '').trim();
    const curUp = cur.toUpperCase();
    const matched = colors.find((c) => c.toUpperCase() === curUp);
    const opts = ['<option value="">-- Chọn màu xe --</option>'];
    colors.forEach((c) => opts.push(`<option value="${esc(c)}">${esc(getColorDisplayLabel(c, brand))}</option>`));
    // Giữ nguyên màu sắc thực tế của xe tồn kho / dữ liệu cũ nếu nằm ngoài bảng màu hãng
    if (cur && !matched) {
      opts.push(`<option value="${esc(cur)}">${esc(getColorDisplayLabel(cur, brand))}</option>`);
    }
    el.innerHTML = opts.join('');
    el.value = matched || cur || '';
  }

  function populateModelSelect(brand, selectId, currentVal) {
    const state = window.AppStore.getState();
    const el = document.getElementById(selectId);
    if (!el) return;
    const b = String(brand || '').trim().toUpperCase();
    const models = state.masterData.models.filter((m) => !b || m.brand === b);
    const opts = ['<option value="">-- Chọn loại xe --</option>'];
    const seen = new Set();
    models.forEach((m) => {
      if (!seen.has(m.model)) {
        seen.add(m.model);
        opts.push(`<option value="${esc(m.model)}">${esc(m.model)}</option>`);
      }
    });
    if (currentVal && !seen.has(currentVal)) {
      opts.push(`<option value="${esc(currentVal)}">${esc(currentVal)}</option>`);
    }
    el.innerHTML = opts.join('');
    el.value = currentVal || '';
  }

  function versionMatchesModel(versionStr, modelStr) {
    if (!modelStr) return false;
    const v = String(versionStr || '').toUpperCase().replace(/\s+/g, ' ');
    const m = String(modelStr || '').toUpperCase().replace(/\s+/g, ' ').trim();
    if (v.includes(m)) return true;
    // Handle common variations in DANH MUC (e.g. MORNING vs MORING, NEW SONET vs SONET, MAZDA2 SEDAN vs MAZDA 2)
    const stripped = m.replace(/^NEW\s+/, '').replace(/\s+(SEDAN|SPORT|XĂNG|DẦU|DẦU|HEV|HIỆN HỮU|CLAVIS|\(.*\))$/g, '').trim();
    if (stripped.length >= 2 && v.includes(stripped)) return true;
    if (stripped === 'MORNING' && v.includes('MORING')) return true;
    const compactV = v.replace(/[\s\-]/g, '');
    const compactM = stripped.replace(/[\s\-]/g, '');
    if (compactM.length >= 3 && compactV.includes(compactM)) return true;
    return false;
  }

  function populateVersionSelect(brand, model, selectId, currentVal) {
    const state = window.AppStore.getState();
    const el = document.getElementById(selectId);
    if (!el) return;
    const allVersions = state.masterData.versions || [];
    const matched = [];
    const others = [];
    allVersions.forEach((v) => {
      if (model && versionMatchesModel(v, model)) matched.push(v);
      else others.push(v);
    });

    const parts = ['<option value="">-- Chọn phiên bản --</option>'];
    if (matched.length > 0) {
      parts.push(`<optgroup label="Phiên bản phù hợp (${esc(model)})">`);
      matched.forEach((v) => parts.push(`<option value="${esc(v)}">${esc(v)}</option>`));
      parts.push('</optgroup>');
      parts.push('<optgroup label="Tất cả phiên bản khác">');
      others.forEach((v) => parts.push(`<option value="${esc(v)}">${esc(v)}</option>`));
      parts.push('</optgroup>');
    } else {
      allVersions.forEach((v) => parts.push(`<option value="${esc(v)}">${esc(v)}</option>`));
    }

    if (currentVal && !allVersions.includes(currentVal)) {
      parts.push(`<option value="${esc(currentVal)}">${esc(currentVal)}</option>`);
    }
    el.innerHTML = parts.join('');
    el.value = currentVal || '';
  }

  let modalInventoryMap = new Map();

  function isInternalSaleFlowSelected() {
    const cType = String(document.getElementById('f-customerType')?.value || '').trim();
    const tForm = String(document.getElementById('f-transactionForm')?.value || '').toUpperCase();
    return cType.startsWith('4.') && tForm.includes('NỘI BỘ');
  }

  function setBuyVehicleFieldsLocked(locked) {
    ['f-buy-brand', 'f-buy-model', 'f-buy-version', 'f-buy-year', 'f-buy-color'].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      if (el.tagName === 'SELECT') el.disabled = locked;
      else el.readOnly = locked;
      el.style.background = locked ? '#f1f5f9' : '';
    });
  }

  function populateBuyInventorySelect(companyId, preselectVal) {
    const state = window.AppStore.getState();
    const el = document.getElementById('f-buy-inventoryPick');
    if (!el) return [];
    const internalMode = isInternalSaleFlowSelected();
    modalInventoryMap = new Map();

    if (internalMode) {
      const inv = window.Analytics.computeAvailableInternalCars(state.leads || [], state.internalInventory || [], companyId);
      const opts = [
        '<option value="">-- Chọn xe QSD Nội bộ đang có (hoặc chọn Xe khác) --</option>',
        '<option value="__OTHER__">Xe khác (Tự nhập tay thương hiệu, loại xe, phiên bản...)</option>'
      ];
      if (inv.available.length) {
        opts.push(`<optgroup label="Xe QSD Nội bộ chưa có khách (${inv.available.length} xe)">`);
        inv.available.forEach((c) => {
          const item = {
            id: c.id,
            isInternalCar: true,
            brand: c.brand || '',
            model: c.model || '',
            version: c.version || '',
            year: c.year || '',
            color: c.color || '',
            vin: c.vinOrPlate || '',
            webPrice: Number(c.webPrice || 0),
            webStatus: c.webStatus || ''
          };
          modalInventoryMap.set(c.id, item);
          const label = [
            `${c.brand || ''} ${c.model || ''}`.trim() || 'Xe QSD Nội bộ',
            c.version || '',
            c.year ? `Đời ${c.year}` : '',
            c.color ? `Màu ${c.color}` : '',
            c.vinOrPlate ? `SK/BS: ${c.vinOrPlate}` : '',
            c.webStatus === 'ĐÃ ĐĂNG' ? 'Đã đăng Web' : 'Chưa đăng Web'
          ].filter(Boolean).join(' · ');
          opts.push(`<option value="${esc(c.id)}">${esc(label)}</option>`);
        });
        opts.push('</optgroup>');
      }
      el.innerHTML = opts.join('');
      el.value = preselectVal || '';
      return inv.available;
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    const coLeads = (state.leads || []).filter((l) => l.companyId === companyId);
    const inv = window.Analytics.computeInventoryCars(state.leads || [], coLeads, todayIso);
    const opts = [
      '<option value="">-- Chọn xe tồn kho hiện hữu (hoặc chọn Xe khác) --</option>',
      '<option value="__OTHER__">Xe khác (Tự nhập tay thương hiệu, loại xe, phiên bản...)</option>'
    ];
    if (inv.cars.length) {
      opts.push(`<optgroup label="Xe đang tồn kho mua ngoài (${inv.cars.length} xe)">`);
      inv.cars.forEach((c) => {
        modalInventoryMap.set(c.id, c);
        const label = [
          `${c.brand !== '—' ? c.brand : ''} ${c.model !== '—' ? c.model : ''}`.trim() || 'Xe QSD',
          c.version && c.version !== '—' ? c.version : '',
          c.year && c.year !== '—' ? `Đời ${c.year}` : '',
          c.color ? `Màu ${c.color}` : '',
          c.vin && c.vin !== '—' ? `VIN: ${c.vin}` : '',
          `${c.daysInStock} ngày`
        ].filter(Boolean).join(' · ');
        opts.push(`<option value="${esc(c.id)}">${esc(label)}</option>`);
      });
      opts.push('</optgroup>');
    }
    el.innerHTML = opts.join('');
    el.value = preselectVal || '';
    return inv.cars;
  }

  function applyBuyInventorySelection(val, clearOnManual = false) {
    const car = modalInventoryMap.get(val);
    if (car) {
      const br = car.brand && car.brand !== '—' ? car.brand : '';
      const md = car.model && car.model !== '—' ? car.model : '';
      const ver = car.version && car.version !== '—' ? car.version : '';
      const yr = car.year && car.year !== '—' ? String(car.year) : '';
      const clr = car.color || '';

      const brandEl = document.getElementById('f-buy-brand');
      if (brandEl) brandEl.value = br;
      populateModelSelect(br, 'f-buy-model', md);
      populateVersionSelect(br, md, 'f-buy-version', ver);

      const yearEl = document.getElementById('f-buy-year');
      if (yearEl) {
        if (yr && !Array.from(yearEl.options).some((o) => o.value === yr)) {
          yearEl.insertAdjacentHTML('beforeend', `<option value="${esc(yr)}">${esc(yr)}</option>`);
        }
        yearEl.value = yr;
      }
      const colorEl = document.getElementById('f-buy-color');
      if (colorEl) populateColorSelect('f-buy-color', clr, br, md);

      const vinEl = document.getElementById('f-buy-vin');
      if (vinEl && car.vin && car.vin !== '—') vinEl.value = car.vin;

      if (!car.isInternalCar) {
        const costEl = document.getElementById('f-buy-costPrice');
        const totalCost = (Number(car.buyPrice) || 0) + (Number(car.refurbishCost) || 0);
        if (costEl && totalCost > 0 && !Number(costEl.value)) costEl.value = totalCost;
      }

      const srcEl = document.getElementById('f-buy-sourceType');
      if (srcEl) srcEl.value = car.isInternalCar ? 'XE QSD NỘI BỘ' : 'XE MUA NGOÀI';

      setBuyVehicleFieldsLocked(true);
      return;
    }

    setBuyVehicleFieldsLocked(false);
    if (clearOnManual) {
      const brandEl = document.getElementById('f-buy-brand');
      if (brandEl) brandEl.value = '';
      populateModelSelect('', 'f-buy-model', '');
      populateVersionSelect('', '', 'f-buy-version', '');
      const yearEl = document.getElementById('f-buy-year');
      if (yearEl) yearEl.value = '';
      const colorEl = document.getElementById('f-buy-color');
      if (colorEl) colorEl.value = '';
    }
  }

  function populateTransactionFormSelect(customerType, currentVal) {
    const isBuyUsedOnly = String(customerType || '').trim().startsWith('4.');
    const list = isBuyUsedOnly
      ? ['1. BÁN XE NỘI BỘ', '2. BÁN XE KÝ GỬI', '3. BÁN XE MUA NGOÀI']
      : ['1. HÌNH THỨC MUA BÁN', '2. HÌNH THỨC KÝ GỬI'];
    const opts = [{ v: '', t: '-- Chọn hình thức --' }, ...list.map((x) => ({ v: x, t: x }))];
    if (currentVal && !list.includes(currentVal)) {
      opts.push({ v: currentVal, t: currentVal });
    }
    fillSelect('f-transactionForm', opts);
    const el = document.getElementById('f-transactionForm');
    if (el) el.value = currentVal || '';
  }

  function syncBookingRequiredHints() {
    const sellSec = document.getElementById('sec-sell-used');
    const sellVisible = sellSec && !sellSec.hidden;
    const sellBooked = sellVisible && String(document.getElementById('f-sell-statusLast')?.value || '').trim().toUpperCase() === 'BOOKING';
    ['f-sell-vin', 'f-sell-buyPrice', 'f-sell-buyDate'].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.required = sellBooked;
      el.style.borderColor = sellBooked ? '#d97706' : '';
    });

    const buySec = document.getElementById('sec-buy-used');
    const buyVisible = buySec && !buySec.hidden;
    const buyBooked = buyVisible && String(document.getElementById('f-buy-statusLast')?.value || '').trim().toUpperCase() === 'BOOKING';
    ['f-buy-vin', 'f-buy-invoicePrice'].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.required = buyBooked;
      el.style.borderColor = buyBooked ? '#d97706' : '';
    });
  }

  function updateVisibleSections() {
    const type = document.getElementById('f-customerType').value;
    document.getElementById('sec-sell-used').hidden = !(type.startsWith('1.') || type.startsWith('2.') || type.startsWith('3.'));
    document.getElementById('sec-buy-used').hidden = !(type.startsWith('3.') || type.startsWith('4.'));
    document.getElementById('sec-buy-new').hidden = !type.startsWith('1.');
    syncBookingRequiredHints();
  }

  function updateForecastModalSummary() {
    const state = window.AppStore.getState();
    const { year, month } = ui.reportDate;
    const companyId = document.getElementById('fc-companyId').value;
    const brand = document.getElementById('fc-brand').value;
    const model = document.getElementById('fc-model').value;
    const sr = document.getElementById('fc-showroom').value;
    const co = (state.companies || []).find((c) => c.id === companyId);
    const cur = window.AppStore.getModelShowroomForecast(year, month, companyId, sr, brand, model);
    document.getElementById('fc-buy').value = cur.forecastBuy || 0;
    document.getElementById('fc-sell').value = cur.forecastSell || 0;

    const noteEl = document.getElementById('fc-summary-note');
    if (co && noteEl) {
      let totB = 0, totS = 0;
      const items = [];
      (co.showrooms || []).forEach((s) => {
        const v = window.AppStore.getModelShowroomForecast(year, month, companyId, s, brand, model);
        const b = Number(v.forecastBuy || 0);
        const se = Number(v.forecastSell || 0);
        if (b > 0 || se > 0) {
          totB += b;
          totS += se;
          items.push(`${esc(s)}: Mua <strong>${b}</strong> / Bán <strong>${se}</strong>`);
        }
      });
      noteEl.innerHTML = items.length
        ? `<div>Đã nhập cho dòng xe <strong>${esc(model)}</strong> (Tổng: Mua <strong>${totB}</strong> / Bán <strong>${totS}</strong>):</div><div style="margin-top:4px">${items.join(' · ')}</div>`
        : `Chưa có Showroom nào nhập Dự kiến TH cho dòng xe <strong>${esc(model)}</strong> trong Tháng ${month}/${year}.`;
    }
  }

  function openForecastModal(scopeKey) {
    const state = window.AppStore.getState();
    const parts = String(scopeKey || '').split(':');
    const companyId = parts[0];
    const brand = parts[1];
    const model = parts.slice(2).join(':');
    const co = (state.companies || []).find((c) => c.id === companyId);
    if (!co || !Array.isArray(co.showrooms) || !co.showrooms.length) {
      toast('Công ty chưa có danh sách Showroom để phân bổ Dự kiến TH.', 'error');
      return;
    }
    const { year, month } = ui.reportDate;
    document.getElementById('fc-companyId').value = companyId;
    document.getElementById('fc-brand').value = brand;
    document.getElementById('fc-model').value = model;
    document.getElementById('fc-dialog-title').textContent = `Dự kiến TH — ${brand} · ${model}`;
    document.getElementById('fc-dialog-sub').textContent = `${co.name} · Tháng ${month}/${year}`;

    fillSelect('fc-showroom', co.showrooms.map((s) => ({ v: s, t: s })));
    const firstWithVal = co.showrooms.find((s) => {
      const v = window.AppStore.getModelShowroomForecast(year, month, companyId, s, brand, model);
      return Number(v.forecastBuy || 0) > 0 || Number(v.forecastSell || 0) > 0;
    });
    document.getElementById('fc-showroom').value = firstWithVal || co.showrooms[0];
    updateForecastModalSummary();
    document.getElementById('forecast-dialog').showModal();
  }

  function renderValuationView() {
    return `
      <section class="panel" style="padding:0;overflow:hidden;border-radius:14px">
        <iframe
          id="valuation-iframe"
          src="/valuation/index.html?v=20261221p"
          title="Định giá nhanh Xe QSD THACO AUTO"
          style="width:100%;height:calc(100vh - 135px);min-height:720px;border:0;display:block;background:#f8fafc"
        ></iframe>
      </section>
    `;
  }

  function openLeadModalWithValuation(payload) {
    if (!payload) return;
    openLeadModal(null);
    const state = window.AppStore.getState();
    const md = state.masterData;
    const sellType = (md.customerTypes || []).find((t) => t.startsWith('2.')) || (md.customerTypes || [])[0] || '';
    const cTypeEl = document.getElementById('f-customerType');
    if (cTypeEl && sellType) {
      cTypeEl.value = sellType;
      populateTransactionFormSelect(sellType, '');
      updateVisibleSections();
    }
    const brand = String(payload.brand || '').trim().toUpperCase();
    const model = String(payload.model || '').trim();
    const brandEl = document.getElementById('f-sell-brand');
    if (brandEl && brand) {
      if (!Array.from(brandEl.options).some((o) => o.value === brand)) {
        brandEl.insertAdjacentHTML('beforeend', `<option value="${esc(brand)}">${esc(brand)}</option>`);
      }
      brandEl.value = brand;
    }
    populateModelSelect(brand, 'f-sell-model', model);
    populateVersionSelect(brand, model, 'f-sell-version', '');
    if (payload.year) {
      const yrEl = document.getElementById('f-sell-year');
      if (yrEl && !Array.from(yrEl.options).some((o) => o.value === String(payload.year))) {
        yrEl.insertAdjacentHTML('beforeend', `<option value="${esc(payload.year)}">${esc(payload.year)}</option>`);
      }
      if (yrEl) yrEl.value = String(payload.year);
    }
    populateColorSelect('f-sell-color', payload.color || '', brand, model);
    if (payload.odo !== undefined && payload.odo !== '') document.getElementById('f-sell-odo').value = payload.odo;
    if (payload.buyPriceMil !== undefined && payload.buyPriceMil !== '') document.getElementById('f-sell-buyPrice').value = payload.buyPriceMil;
    if (payload.marketPriceMil !== undefined && payload.marketPriceMil !== '') document.getElementById('f-sell-marketPrice').value = payload.marketPriceMil;
    const stLast = document.getElementById('f-sell-statusLast');
    if (stLast && Array.from(stLast.options).some((o) => o.value === 'GDTD')) stLast.value = 'GDTD';
    if (payload.note) document.getElementById('f-sell-note').value = payload.note;
    toast('Đã chuyển dữ liệu định giá sang phiếu Khách hàng BÁN xe QSD.', 'success');
  }

  window.addEventListener('message', (event) => {
    if (event.origin !== window.location.origin) return;
    const msg = event.data;
    if (msg && msg.type === 'VALUATION_TO_SELL_LEAD') {
      openLeadModalWithValuation(msg.payload);
    } else if (msg && msg.type === 'VALUATION_READY') {
      const iframe = document.getElementById('valuation-iframe');
      if (iframe && iframe.contentWindow) {
        iframe.contentWindow.postMessage({ type: 'VALUATION_AUTH_USER', user: getCurrentUser() }, window.location.origin);
      }
    }
  });

  function openLeadModal(leadId) {
    const state = window.AppStore.getState();
    const md = state.masterData;
    const co = getActiveCompany(state);
    if (!co) return;

    fillSelect('f-showroom', co.showrooms.map((s) => ({ v: s, t: s })));
    fillSelect('f-customerType', md.customerTypes.map((x) => ({ v: x, t: x })));
    populateTransactionFormSelect(md.customerTypes[0], '');
    fillSelect('f-channel', [{ v: '', t: '-- Chọn kênh --' }, ...md.channels.map((x) => ({ v: x, t: x }))]);

    const brandOpts = [{ v: '', t: '-- Chọn --' }, ...(md.allBrands || md.brands).map((b) => ({ v: b, t: b }))];
    fillSelect('f-sell-brand', brandOpts);
    fillSelect('f-buy-brand', brandOpts);
    fillSelect('f-new-brand', brandOpts);

    const yearOpts = [{ v: '', t: '-- Năm --' }, ...md.years.slice().reverse().map((y) => ({ v: y, t: y }))];
    fillSelect('f-sell-year', yearOpts);
    fillSelect('f-buy-year', yearOpts);

    fillSelect('f-sell-inspection', [{ v: '', t: '-- Chọn --' }, ...md.inspectionStatuses.map((x) => ({ v: x, t: x }))]);
    fillSelect('f-sell-statusFirst', [{ v: '', t: '-- Chọn --' }, ...md.sellUsedStatuses.map((x) => ({ v: x, t: x }))]);
    fillSelect('f-sell-statusLast', [{ v: '', t: '-- Chọn --' }, ...md.sellUsedStatuses.map((x) => ({ v: x, t: x }))]);
    fillSelect('f-buy-sourceType', [{ v: '', t: '-- Chọn --' }, ...md.sourceTypes.map((x) => ({ v: x, t: x }))]);
    fillSelect('f-buy-statusFirst', [{ v: '', t: '-- Chọn --' }, ...md.buyUsedStatuses.map((x) => ({ v: x, t: x }))]);
    fillSelect('f-buy-statusLast', [{ v: '', t: '-- Chọn --' }, ...md.buyUsedStatuses.map((x) => ({ v: x, t: x }))]);
    fillSelect('f-new-statusLast', [{ v: '', t: '-- Chọn --' }, ...md.buyNewStatuses.map((x) => ({ v: x, t: x }))]);
    populateColorSelect('f-sell-color', '');
    populateColorSelect('f-buy-color', '');

    const form = document.getElementById('lead-form');
    form.reset();
    document.getElementById('f-companyId').value = co.id;
    document.getElementById('f-companyName').value = `${co.code}. ${co.name}`;
    const delBtn = document.getElementById('btn-delete-lead');

    if (leadId) {
      const l = state.leads.find((x) => x.id === leadId && x.companyId === co.id);
      if (!l) return;
      const curUser = getCurrentUser();
      if (curUser && curUser.role === 'COMPANY_SUB' && !window.AppStore.isLeadOwnedByUser(l, curUser)) {
        toast('Tài khoản TVBH chỉ được phép chỉnh sửa khách hàng do chính mình nhập.', 'error');
        return;
      }
      document.getElementById('lead-dialog-title').textContent = `Cập nhật Khách hàng · ${l.id}`;
      delBtn.hidden = curUser && curUser.role === 'COMPANY_SUB';
      document.getElementById('f-id').value = l.id;
      document.getElementById('f-showroom').value = l.showroom || (co.showrooms[0] || '');
      document.getElementById('f-tvbh').value = l.tvbh || '';
      document.getElementById('f-firstContactDate').value = l.firstContactDate || '';
      document.getElementById('f-customerName').value = l.customerName || '';
      document.getElementById('f-phone').value = l.phone || '';
      const cType = l.customerType || md.customerTypes[0];
      const cTypeEl = document.getElementById('f-customerType');
      if (cType && !Array.from(cTypeEl.options).some((o) => o.value === cType)) {
        cTypeEl.insertAdjacentHTML('beforeend', `<option value="${esc(cType)}">${esc(cType)}</option>`);
      }
      cTypeEl.value = cType;
      populateTransactionFormSelect(cType, l.transactionForm || '');
      document.getElementById('f-channel').value = l.channel || '';

      const s = l.sellUsed || {};
      document.getElementById('f-sell-brand').value = s.brand || '';
      populateModelSelect(s.brand, 'f-sell-model', s.model || '');
      populateVersionSelect(s.brand, s.model || '', 'f-sell-version', s.version || '');
      document.getElementById('f-sell-year').value = s.year || '';
      populateColorSelect('f-sell-color', s.color || '', s.brand || '', s.model || '');
      document.getElementById('f-sell-odo').value = s.odo || '';
      document.getElementById('f-sell-plate').value = s.plate || '';
      document.getElementById('f-sell-vin').value = s.vin || '';
      document.getElementById('f-sell-inspection').value = s.inspection || '';
      document.getElementById('f-sell-expectedPrice').value = s.expectedPrice || '';
      document.getElementById('f-sell-marketPrice').value = s.marketPrice || '';
      document.getElementById('f-sell-buyPrice').value = s.buyPrice || '';
      document.getElementById('f-sell-refurbishCost').value = s.refurbishCost || '';
      document.getElementById('f-sell-statusFirst').value = s.statusFirst || '';
      document.getElementById('f-sell-statusLast').value = s.statusLast || '';
      document.getElementById('f-sell-buyDate').value = s.buyDate || '';
      document.getElementById('f-sell-note').value = s.note || '';

      const b = l.buyUsed || {};
      const invCars = populateBuyInventorySelect(co.id, '');
      const matchedInv = (b.internalCarId && modalInventoryMap.has(b.internalCarId))
        ? b.internalCarId
        : ((b.inventoryLeadId && modalInventoryMap.has(b.inventoryLeadId))
          ? b.inventoryLeadId
          : (b.vin ? (invCars.find((c) => {
              const cv = c.vin || c.vinOrPlate || '';
              return cv && cv.toUpperCase() === b.vin.toUpperCase();
            })?.id || '') : ''));
      const pickVal = matchedInv || ((b.brand || b.model || b.version || b.year || b.color) ? '__OTHER__' : '');
      document.getElementById('f-buy-inventoryPick').value = pickVal;

      document.getElementById('f-buy-brand').value = b.brand || '';
      populateModelSelect(b.brand, 'f-buy-model', b.model || '');
      populateVersionSelect(b.brand, b.model || '', 'f-buy-version', b.version || '');
      document.getElementById('f-buy-sourceType').value = b.sourceType || '';
      document.getElementById('f-buy-year').value = b.year || '';
      populateColorSelect('f-buy-color', b.color || '', b.brand || '', b.model || '');
      document.getElementById('f-buy-vin').value = b.vin || '';
      setBuyVehicleFieldsLocked(Boolean(matchedInv));
      document.getElementById('f-buy-costPrice').value = b.costPrice || '';
      document.getElementById('f-buy-statusFirst').value = b.statusFirst || '';
      document.getElementById('f-buy-statusLast').value = b.statusLast || '';
      document.getElementById('f-buy-contractDate').value = b.contractDate || '';
      document.getElementById('f-buy-invoiceDate').value = b.invoiceDate || '';
      document.getElementById('f-buy-invoicePrice').value = b.invoicePrice || '';
      document.getElementById('f-buy-note').value = b.note || '';

      const n = l.buyNew || {};
      document.getElementById('f-new-brand').value = n.brand || '';
      populateModelSelect(n.brand, 'f-new-model', n.model || '');
      populateVersionSelect(n.brand, n.model || '', 'f-new-version', n.version || '');
      document.getElementById('f-new-statusLast').value = n.statusLast || '';
      document.getElementById('f-new-note').value = n.note || '';
    } else {
      const curUser = getCurrentUser();
      document.getElementById('lead-dialog-title').textContent = `Nhập thông tin Khách hàng — ${co.name}`;
      delBtn.hidden = true;
      document.getElementById('f-id').value = '';
      document.getElementById('f-tvbh').value = (curUser && curUser.role === 'COMPANY_SUB') ? (curUser.fullName || '') : '';
      document.getElementById('f-firstContactDate').value = new Date().toISOString().slice(0, 10);
      document.getElementById('f-customerType').value = md.customerTypes[0];
      populateTransactionFormSelect(md.customerTypes[0], '');
      populateModelSelect('', 'f-sell-model', '');
      populateVersionSelect('', '', 'f-sell-version', '');
      populateBuyInventorySelect(co.id, '');
      setBuyVehicleFieldsLocked(false);
      populateModelSelect('', 'f-buy-model', '');
      populateVersionSelect('', '', 'f-buy-version', '');
      populateModelSelect('', 'f-new-model', '');
      populateVersionSelect('', '', 'f-new-version', '');
    }

    updateVisibleSections();
    document.getElementById('lead-dialog').showModal();
  }

  async function handleLeadSubmit(e) {
    e.preventDefault();
    const sellSec = document.getElementById('sec-sell-used');
    if (sellSec && !sellSec.hidden && String(document.getElementById('f-sell-statusLast')?.value || '').trim().toUpperCase() === 'BOOKING') {
      const sellVin = document.getElementById('f-sell-vin').value.trim();
      const sellBuyPrice = Number(document.getElementById('f-sell-buyPrice').value) || 0;
      const sellBuyDate = document.getElementById('f-sell-buyDate').value;
      if (!sellVin) {
        toast('Mục KH BÁN xe QSD đang chọn BOOKING: Bắt buộc nhập Số khung (VIN).', 'error');
        document.getElementById('f-sell-vin').focus();
        return;
      }
      if (sellBuyPrice <= 0) {
        toast('Mục KH BÁN xe QSD đang chọn BOOKING: Bắt buộc nhập Giá mua vào / ký gửi (> 0).', 'error');
        document.getElementById('f-sell-buyPrice').focus();
        return;
      }
      if (!sellBuyDate) {
        toast('Mục KH BÁN xe QSD đang chọn BOOKING: Bắt buộc nhập Ngày mua vào.', 'error');
        document.getElementById('f-sell-buyDate').focus();
        return;
      }
    }

    const buySec = document.getElementById('sec-buy-used');
    if (buySec && !buySec.hidden && String(document.getElementById('f-buy-statusLast')?.value || '').trim().toUpperCase() === 'BOOKING') {
      const buyVin = document.getElementById('f-buy-vin').value.trim();
      const buyInvoicePrice = Number(document.getElementById('f-buy-invoicePrice').value) || 0;
      if (!buyVin) {
        toast('Mục KH MUA xe QSD đang chọn BOOKING: Bắt buộc nhập Số khung (VIN).', 'error');
        document.getElementById('f-buy-vin').focus();
        return;
      }
      if (buyInvoicePrice <= 0) {
        toast('Mục KH MUA xe QSD đang chọn BOOKING: Bắt buộc nhập Giá bán XHĐ (> 0).', 'error');
        document.getElementById('f-buy-invoicePrice').focus();
        return;
      }
    }

    const id = document.getElementById('f-id').value;
    const companyId = document.getElementById('f-companyId').value;
    const payload = {
      companyId,
      showroom: document.getElementById('f-showroom').value,
      tvbh: document.getElementById('f-tvbh').value.trim(),
      firstContactDate: document.getElementById('f-firstContactDate').value,
      customerName: document.getElementById('f-customerName').value.trim(),
      phone: document.getElementById('f-phone').value.trim(),
      customerType: document.getElementById('f-customerType').value,
      transactionForm: document.getElementById('f-transactionForm').value,
      channel: document.getElementById('f-channel').value,
      sellUsed: {
        brand: document.getElementById('f-sell-brand').value,
        model: document.getElementById('f-sell-model').value.trim(),
        version: document.getElementById('f-sell-version').value.trim(),
        year: document.getElementById('f-sell-year').value,
        color: document.getElementById('f-sell-color').value.trim(),
        odo: document.getElementById('f-sell-odo').value.trim(),
        plate: document.getElementById('f-sell-plate').value.trim(),
        vin: document.getElementById('f-sell-vin').value.trim().toUpperCase(),
        inspection: document.getElementById('f-sell-inspection').value,
        expectedPrice: Number(document.getElementById('f-sell-expectedPrice').value) || 0,
        marketPrice: Number(document.getElementById('f-sell-marketPrice').value) || 0,
        buyPrice: Number(document.getElementById('f-sell-buyPrice').value) || 0,
        refurbishCost: Number(document.getElementById('f-sell-refurbishCost').value) || 0,
        statusFirst: document.getElementById('f-sell-statusFirst').value,
        statusLast: document.getElementById('f-sell-statusLast').value,
        buyDate: document.getElementById('f-sell-buyDate').value,
        note: document.getElementById('f-sell-note').value.trim()
      },
      buyUsed: {
        internalCarId: (() => {
          const pv = document.getElementById('f-buy-inventoryPick')?.value || '';
          const picked = modalInventoryMap.get(pv);
          return (picked && picked.isInternalCar) ? pv : '';
        })(),
        inventoryLeadId: (() => {
          const pv = document.getElementById('f-buy-inventoryPick')?.value || '';
          const picked = modalInventoryMap.get(pv);
          return (picked && !picked.isInternalCar) ? pv : '';
        })(),
        brand: document.getElementById('f-buy-brand').value,
        model: document.getElementById('f-buy-model').value.trim(),
        version: document.getElementById('f-buy-version').value.trim(),
        sourceType: document.getElementById('f-buy-sourceType').value,
        year: document.getElementById('f-buy-year').value,
        color: document.getElementById('f-buy-color').value.trim(),
        vin: document.getElementById('f-buy-vin').value.trim().toUpperCase(),
        costPrice: Number(document.getElementById('f-buy-costPrice').value) || 0,
        statusFirst: document.getElementById('f-buy-statusFirst').value,
        statusLast: document.getElementById('f-buy-statusLast').value,
        contractDate: document.getElementById('f-buy-contractDate').value,
        invoiceDate: document.getElementById('f-buy-invoiceDate').value,
        invoicePrice: Number(document.getElementById('f-buy-invoicePrice').value) || 0,
        note: document.getElementById('f-buy-note').value.trim()
      },
      buyNew: {
        brand: document.getElementById('f-new-brand').value,
        model: document.getElementById('f-new-model').value.trim(),
        version: document.getElementById('f-new-version').value.trim(),
        statusLast: document.getElementById('f-new-statusLast').value,
        note: document.getElementById('f-new-note').value.trim()
      }
    };

    const savedLead = id ? window.AppStore.updateLead(id, payload) : window.AppStore.addLead(payload);
    document.getElementById('lead-dialog').close();

    const state = window.AppStore.getState();
    if (state.config.autoPushOnSave && state.config.masterAppsScriptUrl) {
      try {
        await window.SheetSync.pushLeadsToMaster([savedLead], savedLead.companyName);
        toast(`Đã lưu "${savedLead.customerName}" và đổ về Google Sheet Tổng!`, 'success');
      } catch (err) {
        toast(`Đã lưu trên App (đang chờ đẩy Sheet Tổng): ${err.message}`, 'error');
      }
    } else {
      toast(`Đã lưu "${savedLead.customerName}" (sẵn sàng đẩy về Sheet Tổng).`, 'info');
    }
  }

  // ---------- ADMIN TAB: USER APPROVAL & ACCOUNT MANAGEMENT ----------
  function renderAdminUsersView(state) {
    const users = state.users || [];
    const pending = users.filter((u) => u.status === 'pending');
    const activeUsers = users.filter((u) => u.status !== 'pending');

    return `
      <div class="panel" style="border-left:4px solid var(--thaco-red)">
        <div class="panel-header">
          <div>
            <h2 class="panel-title">Yêu cầu đăng ký chờ phê duyệt (${pending.length})</h2>
            <p class="muted">Người dùng đăng ký email @thaco.com.vn cần Quản trị chính phê duyệt và chọn loại tài khoản mới đăng nhập được</p>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Họ tên</th>
                <th>Email (@thaco.com.vn)</th>
                <th>Công ty tỉnh thành</th>
                <th>Quyền đề xuất / Cấp quyền</th>
                <th>Thời gian ĐK</th>
                <th>Phê duyệt</th>
              </tr>
            </thead>
            <tbody>
              ${pending.length ? pending.map((u) => `
                <tr>
                  <td><strong>${esc(u.fullName)}</strong></td>
                  <td>${esc(u.email)}</td>
                  <td><strong>${esc(u.companyName)}</strong></td>
                  <td>
                    <select data-approve-role="${esc(u.id)}" style="padding:5px 8px;font-size:12.5px">
                      <option value="COMPANY_ADMIN" ${(u.role === 'COMPANY_ADMIN' || u.role === 'COMPANY_MAIN') ? 'selected' : ''}>Quản trị Công ty (Toàn bộ Cty: KH, Dashboard, Báo cáo, LN gộp, Chỉ tiêu)</option>
                      <option value="COMPANY_SUB" ${u.role === 'COMPANY_SUB' ? 'selected' : ''}>Tài khoản TVBH (Chỉ xem &amp; sửa KH của mình)</option>
                      <option value="REGION_ADMIN" ${u.role === 'REGION_ADMIN' ? 'selected' : ''}>Quản trị Miền (Quản lý Miền Bắc / Miền Nam)</option>
                      <option value="ADMIN" ${u.role === 'ADMIN' ? 'selected' : ''}>Admin (Khối Bán Lẻ — Toàn quyền hệ thống)</option>
                    </select>
                  </td>
                  <td style="white-space:nowrap">${esc(String(u.createdAt || '').slice(0, 16).replace('T', ' '))}</td>
                  <td>
                    <div style="display:flex;gap:6px">
                      <button class="btn btn-sm btn-success" data-approve-user="${esc(u.id)}">✓ Phê duyệt</button>
                      <button class="btn btn-sm btn-danger-ghost" data-reject-user="${esc(u.id)}">✕ Từ chối</button>
                    </div>
                  </td>
                </tr>
              `).join('') : '<tr><td colspan="6" class="empty-state">Hiện không có yêu cầu đăng ký nào đang chờ duyệt.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header">
          <div>
            <h2 class="panel-title">Cấp nhanh tài khoản mới cho Công ty tỉnh thành</h2>
            <p class="muted">Mỗi công ty có thể tạo nhiều tài khoản: Tài khoản chính (xem tất cả tab) và Tài khoản phụ (chỉ nhập liệu KH)</p>
          </div>
        </div>
        <div class="panel-body">
          <form id="admin-create-user-form" class="form-grid cols-4">
            <label>
              <span>Họ và tên *</span>
              <input type="text" id="au-name" required placeholder="VD: Trần Văn B" />
            </label>
            <label>
              <span>Email (@thaco.com.vn) *</span>
              <input type="email" id="au-email" required placeholder="tranvanb@thaco.com.vn" />
            </label>
            <label>
              <span>Mật khẩu (≥ 8 ký tự, không khoảng trắng) *</span>
              <input type="text" id="au-pwd" required placeholder="VD: Thaco@26" />
            </label>
            <label>
              <span>Đơn vị (Khối Bán Lẻ / Miền / Công ty) *</span>
              <select id="au-company" required>
                <option value="ADMIN">👑 Khối Bán Lẻ (Admin toàn hệ thống)</option>
                <option value="REGION_NORTH">MIỀN BẮC (10 Công ty Phía Bắc)</option>
                <option value="REGION_SOUTH">MIỀN NAM (11 Công ty Phía Nam)</option>
                ${state.companies.map((c) => `<option value="${esc(c.id)}">${esc(c.code)}. ${esc(c.name)}</option>`).join('')}
              </select>
            </label>
            <label style="grid-column:span 2">
              <span>Loại tài khoản *</span>
              <select id="au-role" required>
                <option value="COMPANY_ADMIN">Quản trị Công ty — Xem &amp; sửa toàn bộ KH, Dashboard, Báo cáo, LN gộp &amp; Chỉ tiêu Cty</option>
                <option value="COMPANY_SUB">Tài khoản TVBH — Chỉ xem &amp; chỉnh sửa khách hàng do chính mình nhập</option>
                <option value="REGION_ADMIN">Quản trị Miền — Quản lý toàn bộ 10 Cty Miền Bắc hoặc 11 Cty Miền Nam</option>
                <option value="ADMIN">Admin (Khối Bán Lẻ) — Toàn quyền quản trị toàn hệ thống (tương tự admin@thaco.com.vn)</option>
              </select>
            </label>
            <div style="grid-column:span 2;display:flex;align-items:flex-end;justify-content:flex-end">
              <button type="submit" class="btn btn-primary">Tạo &amp; Kích hoạt ngay</button>
            </div>
          </form>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header">
          <h2 class="panel-title">Danh sách Tài khoản toàn hệ thống (${activeUsers.length})</h2>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Họ tên</th>
                <th>Email</th>
                <th>Đơn vị</th>
                <th>Loại tài khoản</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              ${activeUsers.map((u) => {
                const roleBadge = u.role === 'ADMIN'
                  ? '<span class="badge badge-red">ADMIN (KHỐI BÁN LẺ)</span>'
                  : u.role === 'REGION_ADMIN'
                    ? '<span class="badge badge-blue">Quản trị Miền</span>'
                    : (u.role === 'COMPANY_ADMIN' || u.role === 'COMPANY_MAIN')
                      ? '<span class="badge badge-green">Quản trị Công ty</span>'
                      : '<span class="badge badge-amber">TVBH</span>';
                const stBadge = u.status === 'approved'
                  ? '<span class="badge badge-green">Đang hoạt động</span>'
                  : u.status === 'locked'
                    ? '<span class="badge badge-red">Đã khóa</span>'
                    : '<span class="badge badge-slate">Từ chối</span>';
                return `
                  <tr>
                    <td><strong>${esc(u.fullName)}</strong></td>
                    <td>${esc(u.email)}</td>
                    <td>${esc(u.companyName)}</td>
                    <td>${roleBadge}</td>
                    <td>${stBadge}</td>
                    <td>
                      <div style="display:flex;gap:5px;flex-wrap:wrap">
                        <button class="btn btn-sm btn-secondary" data-view-pwd="${esc(u.id)}">👁 Xem MK</button>
                        <button class="btn btn-sm btn-secondary" data-reset-pwd="${esc(u.id)}">🔑 Đổi MK</button>
                        ${u.id !== 'USR-ADMIN' ? `
                          <select data-change-role="${esc(u.id)}" style="padding:4px 7px;font-size:12px">
                            <option value="COMPANY_ADMIN" ${(u.role === 'COMPANY_ADMIN' || u.role === 'COMPANY_MAIN') ? 'selected' : ''}>Quản trị Cty</option>
                            <option value="COMPANY_SUB" ${u.role === 'COMPANY_SUB' ? 'selected' : ''}>TVBH</option>
                            <option value="REGION_ADMIN" ${u.role === 'REGION_ADMIN' ? 'selected' : ''}>Quản trị Miền</option>
                            <option value="ADMIN" ${u.role === 'ADMIN' ? 'selected' : ''}>Admin</option>
                          </select>
                          <button class="btn btn-sm btn-secondary" data-toggle-lock="${esc(u.id)}">${u.status === 'locked' ? '🔓 Mở khóa' : 'Khóa'}</button>
                          <button class="btn btn-sm btn-danger-ghost" data-del-user="${esc(u.id)}">Xóa</button>
                        ` : ''}
                      </div>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  // ---------- RENDER & EVENT BINDING ----------
  function render() {
    const state = window.AppStore.getState();
    const user = getCurrentUser();

    const authScreen = document.getElementById('auth-screen');
    const appShell = document.getElementById('app-shell');

    if (!user) {
      authScreen.hidden = false;
      appShell.hidden = true;
      renderAuthScreen(state);
      return;
    }

    authScreen.hidden = true;
    appShell.hidden = false;
    renderChrome(state, user);

    const scopedLeads = getScopedLeads(state);
    const root = document.getElementById('view-root');

    try {
      if ((user.role === 'ADMIN' || user.role === 'REGION_ADMIN' || user.role === 'COMPANY_ADMIN' || user.role === 'COMPANY_MAIN') && !isAdminActingAsCompany(user)) {
        const isGlobalAdmin = user.role === 'ADMIN';
        const isRegionAdmin = user.role === 'REGION_ADMIN';
        const regionFilter = getRegionFilterForUser(user);
        const co = (!isGlobalAdmin && !isRegionAdmin) ? getActiveCompany(state) : null;
        if (ui.adminTab === 'dashboard') root.innerHTML = renderDashboardView(state, isGlobalAdmin, regionFilter);
        else if (!isGlobalAdmin && !isRegionAdmin && ui.adminTab === 'entry') root.innerHTML = renderCompanyEntryView(state, co, scopedLeads);
        else if (ui.adminTab === 'report') root.innerHTML = (isGlobalAdmin || isRegionAdmin) ? renderAdminReportView(state, user) : renderCompanyReportView(state, co);
        else if (!isRegionAdmin && ui.adminTab === 'targets') root.innerHTML = renderTargetsView(state, user);
        else if (ui.adminTab === 'profit') root.innerHTML = renderAdminProfitView(state, scopedLeads);
        else if (ui.adminTab === 'ledger') root.innerHTML = renderAdminLedgerView(state, scopedLeads);
        else if (ui.adminTab === 'internalInv') root.innerHTML = renderInternalInventoryView(state, user);
        else if (ui.adminTab === 'valuation') root.innerHTML = renderValuationView();
        else if (ui.adminTab === 'guide') root.innerHTML = renderUserGuideView(state, user);
        else if (isGlobalAdmin && ui.adminTab === 'users') root.innerHTML = renderAdminUsersView(state);
        else if (isGlobalAdmin && ui.adminTab === 'settings') {
          root.innerHTML = renderAdminSettingsView(state);
          loadGasPreview();
        } else {
          root.innerHTML = renderDashboardView(state, isGlobalAdmin, regionFilter);
        }
      } else {
        const co = getActiveCompany(state);
        if (ui.companyTab === 'valuation') {
          root.innerHTML = renderValuationView();
        } else if (ui.companyTab === 'guide') {
          root.innerHTML = renderUserGuideView(state, user);
        } else if (user.role === 'COMPANY_SUB' || ui.companyTab === 'entry') {
          root.innerHTML = renderCompanyEntryView(state, co, scopedLeads);
        } else if (ui.companyTab === 'dashboard') {
          root.innerHTML = renderDashboardView(state, false);
        } else if (ui.companyTab === 'targets') {
          root.innerHTML = renderTargetsView(state, user);
        } else if (ui.companyTab === 'profit') {
          root.innerHTML = renderAdminProfitView(state, scopedLeads);
        } else if (ui.companyTab === 'internalInv') {
          root.innerHTML = renderInternalInventoryView(state, user);
        } else {
          root.innerHTML = renderCompanyReportView(state, co);
        }
      }
    } catch (err) {
      console.error('View render error:', err);
      root.innerHTML = `<div class="panel"><div class="panel-body"><div class="alert alert-error">Lỗi hiển thị tab: ${esc(err && err.message ? err.message : String(err))}</div></div></div>`;
    }

    bindDynamicEvents(state, scopedLeads, user);

    // Animate view entrance & KPI counting numbers only when tab/period/scope changes
    const viewKey = `${user.role}:${user.companyId}:${ui.adminActingCompanyId || ''}:${ui.adminTab}:${ui.companyTab}:${ui.reportSubTab}:${ui.dashboardMonth}:${ui.reportDate.year}:${ui.reportDate.month}:${ui.reportDate.day}:${ui.filters.inventoryViewTab}`;
    if (ui._lastAnimKey !== viewKey) {
      ui._lastAnimKey = viewKey;
      root.classList.remove('anim-view-enter');
      void root.offsetWidth;
      root.classList.add('anim-view-enter');
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        root.querySelectorAll('.kpi-card .kpi-value').forEach((el) => {
          const firstNode = el.firstChild;
          if (!firstNode || firstNode.nodeType !== 3) return;
          const rawText = firstNode.textContent.trim();
          const numMatch = rawText.match(/^([\d.,]+)(.*)$/);
          if (!numMatch) return;
          const clean = numMatch[1].replace(/\./g, '').replace(',', '.');
          const target = Number(clean);
          const tail = numMatch[2] || '';
          const hasDec = numMatch[1].includes(',');
          if (!Number.isFinite(target) || target <= 0) return;
          const t0 = performance.now();
          const dur = 360;
          const tick = (now) => {
            const p = Math.min(1, (now - t0) / dur);
            const eased = 1 - Math.pow(1 - p, 3);
            const cur = target * eased;
            firstNode.textContent = (hasDec ? cur.toFixed(1).replace('.', ',') : fmtNum(Math.round(cur))) + tail + ' ';
            if (p < 1) requestAnimationFrame(tick);
            else firstNode.textContent = rawText + ' ';
          };
          requestAnimationFrame(tick);
        });
      }
    }
  }

  async function loadGasPreview() {
    const el = document.getElementById('gas-preview');
    if (!el) return;
    try {
      const r = await fetch('google-apps-script/Code.gs');
      if (r.ok) el.textContent = await r.text();
    } catch {
      el.textContent = '// Mở file google-apps-script/Code.gs để copy.';
    }
  }

  function bindDynamicEvents(state, scopedLeads) {
    const autoHideSidebar = () => {
      document.getElementById('sidebar').classList.remove('open');
      const bd = document.getElementById('sidebar-backdrop');
      if (bd) bd.classList.remove('show');
      if (window.innerWidth > 860) {
        document.getElementById('app-shell').classList.add('sidebar-collapsed');
      }
    };
    document.querySelectorAll('[data-admin-tab]').forEach((b) => {
      b.addEventListener('click', () => { ui.adminTab = b.dataset.adminTab; autoHideSidebar(); render(); });
    });
    document.querySelectorAll('[data-company-tab]').forEach((b) => {
      b.addEventListener('click', () => { ui.companyTab = b.dataset.companyTab; autoHideSidebar(); render(); });
    });

    const donutWrap = document.getElementById('brand-donut-wrap');
    const donutTip = document.getElementById('brand-donut-tooltip');
    if (donutWrap && donutTip) {
      donutWrap.querySelectorAll('.donut-seg').forEach((seg) => {
        const showTip = (e) => {
          const rect = donutWrap.getBoundingClientRect();
          donutTip.textContent = `${seg.dataset.brand}: ${seg.dataset.val} xe (${seg.dataset.pct}%)`;
          donutTip.style.left = `${e.clientX - rect.left}px`;
          donutTip.style.top = `${e.clientY - rect.top}px`;
          donutTip.hidden = false;
        };
        seg.addEventListener('mouseenter', showTip);
        seg.addEventListener('mousemove', showTip);
        seg.addEventListener('mouseleave', () => { donutTip.hidden = true; });
      });
    }

    const adminActSelect = document.getElementById('admin-act-company');
    if (adminActSelect) {
      adminActSelect.addEventListener('change', (e) => {
        ui.adminActingCompanyId = e.target.value || null;
        ui.companyTab = 'entry';
        ui.filters.search = '';
        render();
      });
    }
    const backAdminBtn = document.getElementById('btn-back-admin');
    if (backAdminBtn) {
      backAdminBtn.addEventListener('click', () => {
        ui.adminActingCompanyId = null;
        render();
      });
    }

    const topComp = document.getElementById('top-filter-company');
    if (topComp) topComp.addEventListener('change', (e) => { ui.filters.companyId = e.target.value; render(); });

    const topMonth = document.getElementById('top-filter-month');
    if (topMonth) topMonth.addEventListener('change', (e) => { ui.filters.month = e.target.value; render(); });

    const changePwdTopBtn = document.getElementById('btn-change-pwd-top');
    if (changePwdTopBtn) {
      changePwdTopBtn.addEventListener('click', () => {
        document.getElementById('password-form').reset();
        document.getElementById('password-dialog').showModal();
      });
    }

    const rptYear = document.getElementById('rpt-year');
    if (rptYear) rptYear.addEventListener('change', (e) => {
      ui.reportDate.year = Number(e.target.value);
      const maxD = new Date(ui.reportDate.year, ui.reportDate.month, 0).getDate();
      if (ui.reportDate.day > maxD) ui.reportDate.day = maxD;
      updateManualDateOverrideFlag();
      render();
    });
    const rptMonth = document.getElementById('rpt-month');
    if (rptMonth) rptMonth.addEventListener('change', (e) => {
      const val = e.target.value;
      const u = getCurrentUser();
      const acting = isAdminActingAsCompany(u);
      const isDash = (u && (u.role === 'ADMIN' || u.role === 'REGION_ADMIN' || u.role === 'COMPANY_ADMIN' || u.role === 'COMPANY_MAIN') && !acting && ui.adminTab === 'dashboard') ||
                     (u && acting && ui.companyTab === 'dashboard');
      if (isDash) {
        ui.dashboardMonth = val === 'ALL' ? 'ALL' : Number(val);
        if (val !== 'ALL') {
          ui.reportDate.month = Number(val);
          const maxD = new Date(ui.reportDate.year, ui.reportDate.month, 0).getDate();
          if (ui.reportDate.day > maxD) ui.reportDate.day = maxD;
        }
      } else {
        ui.reportDate.month = Number(val);
        ui.dashboardMonth = Number(val);
        const maxD = new Date(ui.reportDate.year, ui.reportDate.month, 0).getDate();
        if (ui.reportDate.day > maxD) ui.reportDate.day = maxD;
      }
      updateManualDateOverrideFlag();
      render();
    });
    const rptDay = document.getElementById('rpt-day');
    if (rptDay) rptDay.addEventListener('change', (e) => {
      ui.reportDate.day = Number(e.target.value);
      updateManualDateOverrideFlag();
      render();
    });
    const rptTodayBtn = document.getElementById('btn-rpt-today');
    if (rptTodayBtn) rptTodayBtn.addEventListener('click', () => syncReportDateToRealTime(true));

    // Inline Target / Forecast Editing on 25-Col Report
    document.querySelectorAll('[data-edit-target]').forEach((td) => {
      td.addEventListener('click', () => {
        const scopeKey = td.dataset.editTarget;
        const field = td.dataset.field;
        const { year, month } = ui.reportDate;
        const parts = String(scopeKey || '').split(':');
        const isCompanyModel = parts.length >= 3 && parts[0] !== 'GROUP' && parts[1] !== 'SR';
        if ((field === 'forecastBuy' || field === 'forecastSell') && isCompanyModel) {
          openForecastModal(scopeKey);
          return;
        }
        const cur = window.AppStore.getTargetOrForecast(year, month, scopeKey)[field] || 0;
        const val = prompt(`Nhập giá trị (${field}) cho Tháng ${month}/${year}:`, cur);
        if (val === null) return;
        const num = Number(val);
        if (Number.isNaN(num) || num < 0) {
          toast('Vui lòng nhập số hợp lệ (>= 0).', 'error');
          return;
        }
        window.AppStore.setTargetOrForecast(year, month, scopeKey, { [field]: num });
        toast('Đã cập nhật Chỉ tiêu / Dự kiến TH!', 'success');
      });
    });

    // Inline Annual Plan Editing (T1..T12 — supports 2027 & 2026)
    document.querySelectorAll('[data-plan-key]').forEach((td) => {
      td.addEventListener('click', () => {
        const scopeKey = td.dataset.planKey;
        const kind = td.dataset.planKind;
        const mIdx = Number(td.dataset.planMonth);
        const planYear = Number(td.dataset.planYear) || 2026;
        const cur = window.AppStore.getAnnualPlan(planYear, scopeKey)[kind][mIdx] || 0;
        const label = kind === 'buy' ? 'Mua KHĐ' : 'Bán XHĐ';
        const val = prompt(`Nhập Kế hoạch ${label} — Tháng ${mIdx + 1}/${planYear}:`, cur);
        if (val === null) return;
        const num = Number(val);
        if (Number.isNaN(num) || num < 0) {
          toast('Vui lòng nhập số hợp lệ (>= 0).', 'error');
          return;
        }
        window.AppStore.setAnnualPlanCell(planYear, scopeKey, kind, mIdx, num);
        toast(`Đã lưu Kế hoạch ${label} Tháng ${mIdx + 1}/${planYear}!`, 'success');
      });
    });

    document.querySelectorAll('[data-open-overdue]').forEach((card) => {
      card.addEventListener('click', () => openOverdueCareModal(card.dataset.openOverdue));
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openOverdueCareModal(card.dataset.openOverdue);
        }
      });
    });

    document.querySelectorAll('[data-kpi-drill]').forEach((card) => {
      card.addEventListener('click', () => openKpiDetailModal(card.dataset.kpiDrill));
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openKpiDetailModal(card.dataset.kpiDrill);
        }
      });
    });

    document.querySelectorAll('[data-rpt-sub]').forEach((b) => {
      b.addEventListener('click', () => { ui.reportSubTab = b.dataset.rptSub; render(); });
    });

    document.querySelectorAll('[data-toggle-brand]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const b = btn.dataset.toggleBrand;
        ui.expandedBrands[b] = !ui.expandedBrands[b];
        render();
      });
    });

    const toggleAllBtn = document.getElementById('btn-toggle-all-brands');
    if (toggleAllBtn) {
      toggleAllBtn.addEventListener('click', () => {
        const brands = state.masterData.brands || ['KIA', 'MAZDA', 'PEUGEOT', 'BMW', 'MINI'];
        const anyOpen = Object.values(ui.expandedBrands).some(Boolean);
        brands.forEach((b) => { ui.expandedBrands[b] = !anyOpen; });
        render();
      });
    }

    const newLeadTop = document.getElementById('btn-new-lead');
    if (newLeadTop) newLeadTop.addEventListener('click', () => openLeadModal(null));
    const newLeadInline = document.getElementById('btn-open-new-lead-inline');
    if (newLeadInline) newLeadInline.addEventListener('click', () => openLeadModal(null));

    const pullMasterBtn = document.getElementById('btn-pull-master');
    if (pullMasterBtn) pullMasterBtn.addEventListener('click', async () => {
      try {
        const res = await window.SheetSync.pullAllFromMaster();
        toast(`Đã đồng bộ từ Sheet Tổng: +${res.added} mới, cập nhật ${res.updated} hồ sơ!`, 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    const coSearch = document.getElementById('company-lead-search');
    if (coSearch) {
      coSearch.addEventListener('input', (e) => {
        ui.filters.search = e.target.value;
        render();
        const f = document.getElementById('company-lead-search');
        if (f) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); }
      });
    }
    const bindEntrySelect = (id, key) => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('change', (e) => {
          ui.filters[key] = e.target.value;
          ui.entryLimit = 100;
          render();
        });
      }
    };
    bindEntrySelect('entry-filter-year', 'entryYear');
    bindEntrySelect('entry-filter-month', 'entryMonth');
    bindEntrySelect('entry-filter-showroom', 'entryShowroom');
    bindEntrySelect('entry-filter-status', 'entryStatus');
    bindEntrySelect('entry-filter-type', 'entryCustomerType');
    const resetEntryBtn = document.getElementById('btn-entry-reset-filters');
    if (resetEntryBtn) {
      resetEntryBtn.addEventListener('click', () => {
        ui.filters.entryYear = 'ALL';
        ui.filters.entryMonth = 'ALL';
        ui.filters.entryShowroom = 'ALL';
        ui.filters.entryStatus = 'ALL';
        ui.filters.entryCustomerType = 'ALL';
        ui.entryLimit = 100;
        render();
      });
    }

    document.querySelectorAll('[data-edit-lead]').forEach((tr) => {
      tr.addEventListener('click', () => openLeadModal(tr.dataset.editLead));
    });

    const entryMoreBtn = document.getElementById('btn-entry-more');
    if (entryMoreBtn) entryMoreBtn.addEventListener('click', () => { ui.entryLimit = (Number(ui.entryLimit) || 100) + 100; render(); });
    const entryAllBtn = document.getElementById('btn-entry-all');
    if (entryAllBtn) entryAllBtn.addEventListener('click', () => { ui.entryLimit = 999999; render(); });

    const expCoCsv = document.getElementById('btn-export-company-csv');
    if (expCoCsv) expCoCsv.addEventListener('click', () => {
      const co = getActiveCompany(state);
      window.SheetSync.exportCsv(scopedLeads, `${co.code}_${co.name}.csv`);
    });

    const pushCoBtn = document.getElementById('btn-push-company-pending');
    if (pushCoBtn) pushCoBtn.addEventListener('click', async () => {
      const co = getActiveCompany(state);
      const pending = scopedLeads.filter((l) => l.syncStatus === 'pending');
      try {
        await window.SheetSync.pushLeadsToMaster(pending, co.name);
        toast(`Đã đẩy ${pending.length} hồ sơ của ${co.name} lên Sheet Tổng!`, 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    document.querySelectorAll('[data-lsub]').forEach((b) => {
      b.addEventListener('click', () => { ui.ledgerSubTab = b.dataset.lsub; render(); });
    });

    const tgtYearEl = document.getElementById('tgt-year');
    if (tgtYearEl) tgtYearEl.addEventListener('change', (e) => {
      ui.targetEditor.year = Number(e.target.value) || 2027;
      render();
    });
    const tgtCompEl = document.getElementById('tgt-company');
    if (tgtCompEl) tgtCompEl.addEventListener('change', (e) => {
      ui.targetEditor.companyId = e.target.value;
      ui.targetEditor.showroom = '';
      render();
    });
    const tgtSrEl = document.getElementById('tgt-showroom');
    if (tgtSrEl) tgtSrEl.addEventListener('change', (e) => {
      ui.targetEditor.showroom = e.target.value;
      render();
    });
    const tgtMonthEl = document.getElementById('tgt-month');
    if (tgtMonthEl) tgtMonthEl.addEventListener('change', (e) => {
      ui.targetEditor.month = Number(e.target.value) || 1;
      render();
    });

    document.querySelectorAll('[data-pick-showroom]').forEach((b) => {
      b.addEventListener('click', () => {
        ui.targetEditor.showroom = b.dataset.pickShowroom;
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });

    document.querySelectorAll('[data-pick-tgt-company]').forEach((b) => {
      b.addEventListener('click', () => {
        ui.targetEditor.companyId = b.dataset.pickTgtCompany;
        ui.targetEditor.showroom = '';
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });

    const saveTgtBtn = document.getElementById('btn-save-showroom-targets');
    const tgtInputs = document.querySelectorAll('.tgt-input');
    const recalcTargetTotals = () => {
      const brandBuy = {};
      const brandSell = {};
      let totBuy = 0;
      let totSell = 0;
      document.querySelectorAll('.tgt-input').forEach((inp) => {
        const br = inp.dataset.tgtBrand;
        const v = Math.max(0, Number(inp.value) || 0);
        if (inp.dataset.tgtKind === 'buy') {
          brandBuy[br] = (brandBuy[br] || 0) + v;
          totBuy += v;
        } else {
          brandSell[br] = (brandSell[br] || 0) + v;
          totSell += v;
        }
      });
      document.querySelectorAll('[data-tgt-brand-buy]').forEach((el) => {
        el.textContent = fmtNum(brandBuy[el.dataset.tgtBrandBuy] || 0);
      });
      document.querySelectorAll('[data-tgt-brand-sell]').forEach((el) => {
        el.textContent = fmtNum(brandSell[el.dataset.tgtBrandSell] || 0);
      });
      const lb = document.getElementById('tgt-live-buy');
      const ls = document.getElementById('tgt-live-sell');
      const fb = document.getElementById('tgt-foot-buy');
      const fs = document.getElementById('tgt-foot-sell');
      if (lb) lb.textContent = fmtNum(totBuy);
      if (ls) ls.textContent = fmtNum(totSell);
      if (fb) fb.textContent = fmtNum(totBuy);
      if (fs) fs.textContent = fmtNum(totSell);
    };

    document.querySelectorAll('[data-tgt-month-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.targetEditor.month = Number(btn.dataset.tgtMonthPick) || 1;
        render();
      });
    });

    const copyPrevBtn = document.getElementById('btn-tgt-copy-prev');
    if (copyPrevBtn) {
      copyPrevBtn.addEventListener('click', () => {
        const yr = Number(ui.targetEditor.year) || 2027;
        const mo = Number(ui.targetEditor.month) || 1;
        const srcYr = mo > 1 ? yr : (yr - 1);
        const srcMIdx = mo > 1 ? (mo - 2) : 11;
        const coId = ui.targetEditor.companyId;
        const sr = ui.targetEditor.showroom;
        let filled = 0;
        document.querySelectorAll('.tgt-input').forEach((inp) => {
          const sp = window.AppStore.getShowroomPlan(srcYr, coId, sr, inp.dataset.tgtBrand, inp.dataset.tgtModel);
          const val = Number((inp.dataset.tgtKind === 'buy' ? sp.buy : sp.sell)?.[srcMIdx] || 0);
          inp.value = val > 0 ? String(val) : '';
          if (val > 0) filled++;
        });
        recalcTargetTotals();
        toast(`Đã sao chép chỉ tiêu từ T${srcMIdx + 1}/${srcYr} (${filled} ô có số) — bấm Lưu chỉ tiêu để lưu lại.`, 'info');
      });
    }

    const sellEqBuyBtn = document.getElementById('btn-tgt-sell-eq-buy');
    if (sellEqBuyBtn) {
      sellEqBuyBtn.addEventListener('click', () => {
        const buyVals = new Map();
        document.querySelectorAll('.tgt-input[data-tgt-kind="buy"]').forEach((inp) => {
          buyVals.set(`${inp.dataset.tgtBrand}::${inp.dataset.tgtModel}`, inp.value);
        });
        document.querySelectorAll('.tgt-input[data-tgt-kind="sell"]').forEach((inp) => {
          const k = `${inp.dataset.tgtBrand}::${inp.dataset.tgtModel}`;
          if (buyVals.has(k)) inp.value = buyVals.get(k);
        });
        recalcTargetTotals();
        toast('Đã điền cột Bán XHĐ bằng cột Mua KHĐ — bấm Lưu chỉ tiêu để lưu lại.', 'info');
      });
    }

    const applyBrandCollapseDom = (brand, collapsed) => {
      document.querySelectorAll(`tr[data-tgt-brand-row="${CSS.escape(brand)}"]`).forEach((tr) => {
        tr.hidden = collapsed;
      });
      const ch = document.querySelector(`[data-tgt-chevron="${CSS.escape(brand)}"]`);
      if (ch) ch.textContent = collapsed ? '▸' : '▾';
    };

    document.querySelectorAll('[data-tgt-toggle-brand]').forEach((row) => {
      row.addEventListener('click', () => {
        const br = row.dataset.tgtToggleBrand;
        if (!(ui.targetEditor.collapsedBrands instanceof Set)) ui.targetEditor.collapsedBrands = new Set();
        const nextCollapsed = !ui.targetEditor.collapsedBrands.has(br);
        if (nextCollapsed) ui.targetEditor.collapsedBrands.add(br);
        else ui.targetEditor.collapsedBrands.delete(br);
        applyBrandCollapseDom(br, nextCollapsed);
        const toggleAllBtn = document.getElementById('btn-tgt-toggle-all');
        const allBrands = document.querySelectorAll('[data-tgt-toggle-brand]').length;
        if (toggleAllBtn) toggleAllBtn.textContent = ui.targetEditor.collapsedBrands.size >= allBrands ? 'Mở tất cả hãng' : 'Thu gọn tất cả hãng';
      });
    });

    const toggleAllBrandsBtn = document.getElementById('btn-tgt-toggle-all');
    if (toggleAllBrandsBtn) {
      toggleAllBrandsBtn.addEventListener('click', () => {
        if (!(ui.targetEditor.collapsedBrands instanceof Set)) ui.targetEditor.collapsedBrands = new Set();
        const brandEls = Array.from(document.querySelectorAll('[data-tgt-toggle-brand]'));
        const shouldCollapse = ui.targetEditor.collapsedBrands.size < brandEls.length;
        brandEls.forEach((el) => {
          const br = el.dataset.tgtToggleBrand;
          if (shouldCollapse) ui.targetEditor.collapsedBrands.add(br);
          else ui.targetEditor.collapsedBrands.delete(br);
          applyBrandCollapseDom(br, shouldCollapse);
        });
        toggleAllBrandsBtn.textContent = shouldCollapse ? 'Mở tất cả hãng' : 'Thu gọn tất cả hãng';
      });
    }

    if (tgtInputs.length) {
      tgtInputs.forEach((inp) => {
        inp.addEventListener('input', recalcTargetTotals);

        // Điều hướng bằng Enter / Mũi tên Lên-Xuống như Excel
        inp.addEventListener('keydown', (e) => {
          if (e.key !== 'Enter' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
          e.preventDefault();
          const kind = inp.dataset.tgtKind;
          const visibleSameCol = Array.from(document.querySelectorAll(`.tgt-input[data-tgt-kind="${kind}"]`))
            .filter((el) => !el.closest('tr')?.hidden);
          const idx = visibleSameCol.indexOf(inp);
          if (idx === -1) return;
          const nextIdx = e.key === 'ArrowUp' ? idx - 1 : idx + 1;
          if (visibleSameCol[nextIdx]) {
            visibleSameCol[nextIdx].focus();
            visibleSameCol[nextIdx].select();
          }
        });

        // Hỗ trợ dán trực tiếp 1 hoặc 2 cột số từ Excel (Ctrl + V)
        inp.addEventListener('paste', (e) => {
          const text = (e.clipboardData || window.clipboardData)?.getData('text') || '';
          if (!text.includes('\n') && !text.includes('\t')) return;
          e.preventDefault();
          const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
          while (lines.length && lines[lines.length - 1].trim() === '') lines.pop();
          if (!lines.length) return;

          const startKind = inp.dataset.tgtKind;
          const visibleBuy = Array.from(document.querySelectorAll('.tgt-input[data-tgt-kind="buy"]'))
            .filter((el) => !el.closest('tr')?.hidden);
          const visibleSell = Array.from(document.querySelectorAll('.tgt-input[data-tgt-kind="sell"]'))
            .filter((el) => !el.closest('tr')?.hidden);
          const colList = startKind === 'buy' ? visibleBuy : visibleSell;
          const startIdx = colList.indexOf(inp);
          if (startIdx === -1) return;

          const parseExcelNum = (raw) => {
            const cleaned = String(raw || '').replace(/[^\d.-]/g, '');
            const n = Math.max(0, Math.round(Number(cleaned) || 0));
            return n > 0 ? String(n) : '';
          };

          let pastedCount = 0;
          lines.forEach((line, offset) => {
            const rowIdx = startIdx + offset;
            if (rowIdx >= visibleBuy.length) return;
            const cells = line.split('\t');
            if (cells.length >= 2 && startKind === 'buy') {
              visibleBuy[rowIdx].value = parseExcelNum(cells[0]);
              if (visibleSell[rowIdx]) visibleSell[rowIdx].value = parseExcelNum(cells[1]);
              pastedCount++;
            } else {
              colList[rowIdx].value = parseExcelNum(cells[0]);
              pastedCount++;
            }
          });
          recalcTargetTotals();
          toast(`Đã dán ${pastedCount} dòng từ Excel — bấm Lưu chỉ tiêu để lưu lại.`, 'success');
        });
      });
    }
    if (saveTgtBtn) saveTgtBtn.addEventListener('click', () => {
      const map = new Map();
      document.querySelectorAll('.tgt-input').forEach((inp) => {
        const brand = inp.dataset.tgtBrand;
        const model = inp.dataset.tgtModel;
        const kind = inp.dataset.tgtKind;
        const key = `${brand}::${model}`;
        if (!map.has(key)) map.set(key, { brand, model, buy: 0, sell: 0 });
        map.get(key)[kind] = Math.max(0, Number(inp.value) || 0);
      });
      const yr = Number(ui.targetEditor.year) || 2027;
      const mo = Number(ui.targetEditor.month) || 1;
      const sr = ui.targetEditor.showroom;
      const coId = ui.targetEditor.companyId;
      try {
        const res = window.AppStore.saveShowroomMonthTargets(yr, coId, sr, mo - 1, Array.from(map.values()));
        toast(`Đã lưu chỉ tiêu ${sr} (T${mo}/${yr}) & tự động đổ về Kế hoạch ${yr} (Tổng Cty T${mo}: Mua ${res.coTotalBuy} / Bán ${res.coTotalSell})!`, 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    const resetTgtBtn = document.getElementById('btn-reset-showroom-targets');
    if (resetTgtBtn) resetTgtBtn.addEventListener('click', () => {
      const yr = Number(ui.targetEditor.year) || 2027;
      const mo = Number(ui.targetEditor.month) || 1;
      const sr = ui.targetEditor.showroom;
      if (!confirm(`Xóa trắng toàn bộ chỉ tiêu của ${sr} trong Tháng ${mo}/${yr}?`)) return;
      const items = [];
      const seen = new Set();
      document.querySelectorAll('.tgt-input').forEach((inp) => {
        const key = `${inp.dataset.tgtBrand}::${inp.dataset.tgtModel}`;
        if (!seen.has(key)) {
          seen.add(key);
          items.push({ brand: inp.dataset.tgtBrand, model: inp.dataset.tgtModel, buy: 0, sell: 0 });
        }
      });
      window.AppStore.saveShowroomMonthTargets(yr, ui.targetEditor.companyId, sr, mo - 1, items);
      toast(`Đã xóa trắng chỉ tiêu ${sr} Tháng ${mo}/${yr}.`, 'info');
    });

    const ledgerYearEl = document.getElementById('ledger-filter-year');
    if (ledgerYearEl) ledgerYearEl.addEventListener('change', (e) => { ui.filters.ledgerYear = e.target.value; render(); });
    const ledgerMonthEl = document.getElementById('ledger-filter-month');
    if (ledgerMonthEl) ledgerMonthEl.addEventListener('change', (e) => { ui.filters.ledgerMonth = e.target.value; render(); });
    const ledgerSourceEl = document.getElementById('ledger-filter-source');
    if (ledgerSourceEl) ledgerSourceEl.addEventListener('change', (e) => { ui.filters.ledgerSource = e.target.value; render(); });
    const ledgerStatusEl = document.getElementById('ledger-filter-status');
    if (ledgerStatusEl) ledgerStatusEl.addEventListener('change', (e) => { ui.filters.ledgerStatus = e.target.value; render(); });
    const ledgerModelEl = document.getElementById('ledger-filter-model');
    if (ledgerModelEl) ledgerModelEl.addEventListener('change', (e) => { ui.filters.ledgerModel = e.target.value; render(); });
    const ledgerSearchEl = document.getElementById('ledger-search');
    if (ledgerSearchEl) {
      ledgerSearchEl.addEventListener('input', (e) => {
        ui.filters.ledgerSearch = e.target.value;
        render();
        const f = document.getElementById('ledger-search');
        if (f) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); }
      });
    }

    const profitYearEl = document.getElementById('profit-filter-year');
    if (profitYearEl) profitYearEl.addEventListener('change', (e) => { ui.filters.profitYear = e.target.value; render(); });
    const profitMonthEl = document.getElementById('profit-filter-month');
    if (profitMonthEl) profitMonthEl.addEventListener('change', (e) => { ui.filters.profitMonth = e.target.value; render(); });
    const profitSearchEl = document.getElementById('profit-search');
    if (profitSearchEl) {
      profitSearchEl.addEventListener('input', (e) => {
        ui.filters.profitSearch = e.target.value;
        render();
        const f = document.getElementById('profit-search');
        if (f) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); }
      });
    }

    const icSearchEl = document.getElementById('internal-search');
    if (icSearchEl) {
      icSearchEl.addEventListener('input', (e) => {
        ui.filters.internalSearch = e.target.value;
        render();
        const f = document.getElementById('internal-search');
        if (f) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); }
      });
    }
    const icCompEl = document.getElementById('internal-filter-company');
    if (icCompEl) icCompEl.addEventListener('change', (e) => { ui.filters.internalCompany = e.target.value; render(); });
    const icWebEl = document.getElementById('internal-filter-web');
    if (icWebEl) icWebEl.addEventListener('change', (e) => { ui.filters.internalWebStatus = e.target.value; render(); });

    document.querySelectorAll('[data-inv-card]').forEach((card) => {
      card.addEventListener('click', () => {
        const kind = card.dataset.invCard;
        if (kind === 'external') {
          ui.filters.inventoryViewTab = 'external';
        } else if (kind === 'posted') {
          ui.filters.inventoryViewTab = 'internal';
          ui.filters.internalWebStatus = 'ĐÃ ĐĂNG';
        } else if (kind === 'unposted') {
          ui.filters.inventoryViewTab = 'internal';
          ui.filters.internalWebStatus = 'CHƯA ĐĂNG';
        } else {
          ui.filters.inventoryViewTab = 'internal';
          ui.filters.internalWebStatus = 'ALL';
        }
        render();
      });
    });

    const btnImportIc = document.getElementById('btn-import-internal-sheet');
    if (btnImportIc) btnImportIc.addEventListener('click', async () => {
      const url = document.getElementById('ic-sheet-url')?.value.trim();
      const orig = btnImportIc.textContent;
      btnImportIc.disabled = true;
      btnImportIc.textContent = 'Đang lọc & import...';
      try {
        const res = await window.SheetSync.importInternalInventoryFromGoogleSheet(url);
        toast(`Đã import ${res.matchedRows} xe QSD Nội bộ (Chưa có khách): +${res.added} mới, cập nhật ${res.updated}!`, 'success');
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        btnImportIc.disabled = false;
        btnImportIc.textContent = orig;
      }
    });

    const icExcelInp = document.getElementById('ic-excel-upload');
    if (icExcelInp) icExcelInp.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        toast(`Đang đọc file Excel "${file.name}"...`, 'info');
        const res = await window.SheetSync.importInternalInventoryFromExcelFile(file);
        toast(`Đã import ${res.matchedRows} xe QSD Nội bộ (Chưa có khách): +${res.added} mới, cập nhật ${res.updated}!`, 'success');
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        icExcelInp.value = '';
      }
    });

    document.querySelectorAll('[data-ic-web-status]').forEach((sel) => {
      sel.addEventListener('change', () => {
        window.AppStore.updateInternalCar(sel.dataset.icWebStatus, { webStatus: sel.value });
        toast(`Đã cập nhật tình trạng Website: ${sel.value}`, 'success');
      });
    });

    const openIcModal = (carId) => {
      const md = state.masterData;
      const curUser = getCurrentUser();
      const co = getActiveCompany(state);
      const isGlobal = !curUser || curUser.role === 'ADMIN';
      const cos = isGlobal ? (co ? [co] : state.companies) : (co ? [co] : state.companies);
      fillSelect('ic-companyId', cos.map((c) => ({ v: c.id, t: `${c.code}. ${c.name}` })));
      fillSelect('ic-brand', [{ v: '', t: '-- Chọn --' }, ...(md.allBrands || md.brands).map((b) => ({ v: b, t: b }))]);
      const yearOpts = [{ v: '', t: '-- Năm --' }, ...(md.years || []).slice().reverse().map((y) => ({ v: y, t: y }))];
      fillSelect('ic-year', yearOpts);
      fillSelect('ic-regYear', yearOpts);
      populateColorSelect('ic-color', '');

      const form = document.getElementById('internal-car-form');
      form.reset();
      if (carId) {
        const car = (state.internalInventory || []).find((x) => x.id === carId);
        if (!car) return;
        document.getElementById('ic-dialog-title').textContent = 'Cập nhật xe QSD Nội bộ';
        document.getElementById('ic-id').value = car.id;
        document.getElementById('ic-companyId').value = car.companyId || '';
        document.getElementById('ic-brand').value = car.brand || '';
        populateModelSelect(car.brand || '', 'ic-model', car.model || '');
        populateVersionSelect(car.brand || '', car.model || '', 'ic-version', car.version || '');
        document.getElementById('ic-year').value = car.year || '';
        document.getElementById('ic-regYear').value = car.regYear || '';
        populateColorSelect('ic-color', car.color || '', car.brand || '', car.model || '');
        document.getElementById('ic-vin').value = car.vinOrPlate || '';
        document.getElementById('ic-seats').value = car.seats || '';
        document.getElementById('ic-odo').value = car.odo || '';
        document.getElementById('ic-webPrice').value = car.webPrice || '';
        document.getElementById('ic-webStatus').value = car.webStatus || 'CHƯA ĐĂNG';
        document.getElementById('ic-note').value = car.note || '';
      } else {
        document.getElementById('ic-dialog-title').textContent = 'Thêm xe QSD Nội bộ';
        document.getElementById('ic-id').value = '';
        if (co) document.getElementById('ic-companyId').value = co.id;
        populateModelSelect('', 'ic-model', '');
        populateVersionSelect('', '', 'ic-version', '');
      }
      document.getElementById('internal-car-dialog').showModal();
    };

    const btnAddIc = document.getElementById('btn-add-internal-car');
    if (btnAddIc) btnAddIc.addEventListener('click', () => openIcModal(null));
    document.querySelectorAll('[data-edit-ic]').forEach((b) => b.addEventListener('click', () => openIcModal(b.dataset.editIc)));
    document.querySelectorAll('[data-del-ic]').forEach((b) => b.addEventListener('click', () => {
      if (confirm('Xóa xe này khỏi Kho xe QSD Nội bộ?')) {
        window.AppStore.deleteInternalCar(b.dataset.delIc);
        toast('Đã xóa xe khỏi Kho xe QSD Nội bộ.', 'info');
      }
    }));

    const expReportSheet = document.getElementById('btn-export-report-sheet');
    if (expReportSheet) expReportSheet.addEventListener('click', async () => {
      const origText = expReportSheet.textContent;
      expReportSheet.disabled = true;
      expReportSheet.textContent = 'Đang xuất TẤT CẢ báo cáo...';
      try {
        const { year, month, day } = ui.reportDate;
        const res = await window.SheetSync.exportGroupReportToMasterSheet(state, year, month, day);
        toast(`Đã xuất TẤT CẢ 6 báo cáo (2025–2027, ${res.writtenRows} dòng) sang tab "${res.sheet}" của Google Sheet Tổng!`, 'success');
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        expReportSheet.disabled = false;
        expReportSheet.textContent = origText;
      }
    });

    const pullCoPlanBtn = document.getElementById('btn-pull-company-plan');
    if (pullCoPlanBtn) pullCoPlanBtn.addEventListener('click', async () => {
      const coId = pullCoPlanBtn.dataset.coPlanId;
      const planYear = Number(pullCoPlanBtn.dataset.coPlanYear) || 2026;
      const url = document.getElementById('co-plan-pull-url')?.value.trim();
      const tab = document.getElementById('co-plan-pull-tab')?.value.trim();
      const range = document.getElementById('co-plan-pull-range')?.value.trim();
      const orig = pullCoPlanBtn.textContent;
      pullCoPlanBtn.disabled = true;
      pullCoPlanBtn.textContent = 'Đang kéo...';
      try {
        const res = await window.SheetSync.pullCompanyPlanFromGoogleSheet(coId, url, tab, range, planYear);
        toast(`Đã kéo Kế hoạch ${planYear} (${res.tabName}!${res.range}): ${res.matchedBrands} Thương hiệu, ${res.matchedModels} Dòng xe & ${res.matchedShowrooms} Showroom!`, 'success');
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        pullCoPlanBtn.disabled = false;
        pullCoPlanBtn.textContent = orig;
      }
    });

    const coExcelInp = document.getElementById('plan-excel-upload-company');
    if (coExcelInp) coExcelInp.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const coId = coExcelInp.dataset.coExcelId;
      const planYear = Number(coExcelInp.dataset.coExcelYear) || 2026;
      try {
        toast(`Đang đọc file Excel "${file.name}"...`, 'info');
        const res = await window.SheetSync.importCompanyPlanFromExcelFile(coId, file, planYear);
        toast(`Đã import Excel "${res.fileName}" (${res.sheetName}): Kế hoạch ${res.planYears.join('/')} (${res.planBrands} TH, ${res.planModels} Dòng xe, ${res.planShowrooms} Showroom)!`, 'success');
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        coExcelInp.value = '';
      }
    });

    const pullPlanBtn = document.getElementById('btn-pull-plan-year');
    if (pullPlanBtn) pullPlanBtn.addEventListener('click', async () => {
      const planYear = Number(pullPlanBtn.dataset.planPullYear) || 2026;
      const url = document.getElementById('plan-pull-url')?.value.trim();
      const tab = document.getElementById('plan-pull-tab')?.value.trim();
      const range = document.getElementById('plan-pull-range')?.value.trim();
      const orig = pullPlanBtn.textContent;
      pullPlanBtn.disabled = true;
      pullPlanBtn.textContent = 'Đang kéo...';
      try {
        const res = await window.SheetSync.pullPlan2026FromGoogleSheet(url, tab, range, planYear);
        toast(`Đã kéo Kế hoạch ${planYear} (${res.tabName}!${res.range}): ${res.matchedBrands} Thương hiệu, ${res.matchedModels} Dòng xe & ${res.matchedCompanies} Công ty!`, 'success');
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        pullPlanBtn.disabled = false;
        pullPlanBtn.textContent = orig;
      }
    });

    const grpExcelInp = document.getElementById('plan-excel-upload-group');
    if (grpExcelInp) grpExcelInp.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const planYear = Number(grpExcelInp.dataset.planExcelYear) || 2026;
      try {
        toast(`Đang đọc file Excel "${file.name}"...`, 'info');
        const res = await window.SheetSync.importGroupPlanFromExcelFile(file, planYear);
        toast(`Đã import Excel "${res.fileName}" (${res.sheetName}): ${res.matchedBrands} Thương hiệu, ${res.matchedModels} Dòng xe & ${res.matchedCompanies} Công ty!`, 'success');
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        grpExcelInp.value = '';
      }
    });

    const expProfit = document.getElementById('btn-export-profit-csv');
    if (expProfit) expProfit.addEventListener('click', () => {
      const gp = getFilteredProfit(state, scopedLeads);
      const headers = ['Ngày XHĐ', 'Công ty', 'Showroom', 'TVBH', 'Khách hàng', 'Xe bán', 'VIN', 'Giá bán XHĐ', 'Giá mua vào', 'CP Tân trang', 'Lợi nhuận gộp', '% Biên LN'];
      const rows = gp.rows.map((r) => [r.invoiceDate, r.companyName, r.showroom, r.tvbh, r.customerName, r.carName, r.vin, r.revenue, r.buyPrice, r.refurbishCost, r.grossProfit, r.marginPct != null ? r.marginPct.toFixed(1) : '']);
      window.SheetSync.exportTableToCsv(headers, rows, `THACO_LOI_NHUAN_GOP_${new Date().toISOString().slice(0, 10)}.csv`);
    });

    const expBuy = document.getElementById('btn-export-buy-ledger');
    if (expBuy) expBuy.addEventListener('click', () => {
      const l = getFilteredLedger(state, scopedLeads);
      const headers = ['Mã HS', 'Ngày mua', 'Công ty', 'Showroom', 'TVBH', 'Khách bán', 'Xe', 'Năm', 'Biển số', 'VIN', 'Giá mua vào', 'CP Tân trang', 'Trạng thái'];
      const rows = l.purchases.map((p) => [p.id, p.date, p.companyName, p.showroom, p.tvbh, p.customerName, p.carName, p.year, p.plate, p.vin, p.buyPrice, p.refurbishCost, p.status]);
      window.SheetSync.exportTableToCsv(headers, rows, `BANG_KE_MUA_VAO_${new Date().toISOString().slice(0, 10)}.csv`);
    });

    const expSell = document.getElementById('btn-export-sell-ledger');
    if (expSell) expSell.addEventListener('click', () => {
      const l = getFilteredLedger(state, scopedLeads);
      const headers = ['Mã HS', 'Ngày Ký HĐ', 'Ngày XHĐ', 'Công ty', 'Showroom', 'TVBH', 'Khách mua', 'Xe', 'Năm', 'Nguồn xe', 'VIN', 'Giá bán XHĐ', 'Trạng thái'];
      const rows = l.sales.map((s) => [s.id, s.contractDate, s.invoiceDate, s.companyName, s.showroom, s.tvbh, s.customerName, s.carName, s.year, s.sourceType, s.vin, s.invoicePrice, s.status]);
      window.SheetSync.exportTableToCsv(headers, rows, `BANG_KE_BAN_RA_${new Date().toISOString().slice(0, 10)}.csv`);
    });

    const mcForm = document.getElementById('master-config-form');
    if (mcForm) mcForm.addEventListener('submit', (e) => {
      e.preventDefault();
      window.AppStore.updateMasterConfig({
        masterSheetUrl: document.getElementById('mc-sheetUrl').value.trim(),
        masterAppsScriptUrl: document.getElementById('mc-appsScriptUrl').value.trim(),
        apiSecretKey: (document.getElementById('mc-apiSecretKey')?.value || '').trim(),
        autoPushOnSave: document.getElementById('mc-autoPush').checked
      });
      toast('Đã lưu cấu hình Sheet Tổng & Bảo mật API!', 'success');
    });

    const pushAllBtn = document.getElementById('btn-push-all-pending');
    if (pushAllBtn) pushAllBtn.addEventListener('click', async () => {
      const pending = state.leads.filter((l) => l.syncStatus === 'pending');
      try {
        await window.SheetSync.pushLeadsToMaster(pending, 'Khối Bán Lẻ');
        toast(`Đã đẩy ${pending.length} hồ sơ chờ lên Sheet Tổng!`, 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    const pushForceBtn = document.getElementById('btn-push-all-force');
    if (pushForceBtn) pushForceBtn.addEventListener('click', async () => {
      if (!state.leads.length) {
        toast('Chưa có hồ sơ nào để đồng bộ.', 'info');
        return;
      }
      const orig = pushForceBtn.textContent;
      pushForceBtn.disabled = true;
      pushForceBtn.textContent = `Đang đồng bộ ${state.leads.length} hồ sơ...`;
      try {
        const res = await window.SheetSync.pushLeadsToMaster(state.leads, 'Khối Bán Lẻ (Chuẩn hóa)');
        toast(`Đã đồng bộ toàn bộ lên DATA_TONG: +${res.inserted || 0} mới, cập nhật ${res.updated || 0} dòng!`, 'success');
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        pushForceBtn.disabled = false;
        pushForceBtn.textContent = orig;
      }
    });

    const clearBtn = document.getElementById('btn-clear-all-data');
    if (clearBtn) clearBtn.addEventListener('click', () => {
      if (confirm('Xóa toàn bộ hồ sơ khách hàng đang lưu trên trình duyệt để làm mới hoàn toàn?')) {
        window.AppStore.clearAllData();
        toast('Đã xóa sạch toàn bộ dữ liệu!', 'info');
      }
    });

    const copyGasBtn = document.getElementById('btn-copy-gas');
    if (copyGasBtn) copyGasBtn.addEventListener('click', async () => {
      const text = document.getElementById('gas-preview')?.textContent || '';
      try {
        await navigator.clipboard.writeText(text);
        toast('Đã copy mã google-apps-script/Code.gs!', 'success');
      } catch {
        toast('Không thể copy tự động — hãy bôi đen để copy.', 'error');
      }
    });

    document.querySelectorAll('[data-co-source-url]').forEach((inp) => {
      inp.addEventListener('change', () => {
        window.AppStore.updateCompanySourceUrl(inp.dataset.coSourceUrl, inp.value);
      });
    });

    document.querySelectorAll('[data-import-co-link]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const cid = btn.dataset.importCoLink;
        const inp = document.querySelector(`[data-co-source-url="${cid}"]`);
        const url = inp ? inp.value.trim() : '';
        const scope = document.getElementById('import-year-scope')?.value || '2025_2026';
        const sheetMode = document.getElementById('import-sheet-mode')?.value || 'BOTH';
        const orig = btn.textContent;
        btn.disabled = true;
        btn.textContent = 'Đang đọc...';
        try {
          const res = await window.SheetSync.importFromCompanyGoogleSheet(cid, url, scope, sheetMode);
          const msgParts = [];
          if (sheetMode !== 'BAO_CAO') msgParts.push(`+${res.added} mới, cập nhật ${res.updated}${res.removed ? `, xóa ${res.removed} HS cũ` : ''}`);
          if (sheetMode !== 'DATA_KH') {
            if (res.planYears && res.planYears.length) {
              msgParts.push(`Kế hoạch ${res.planYears.join('/')}: ${res.planBrands} TH, ${res.planModels} Dòng xe, ${res.planShowrooms} SR`);
            }
            if (res.targetCount) msgParts.push(`${res.targetCount} dòng chỉ tiêu tháng`);
          }
          toast(`Import thành công (${res.linkCount} link): ${msgParts.join(' · ') || 'Hoàn tất'}!`, 'success');
        } catch (err) {
          toast(err.message, 'error');
        } finally {
          btn.disabled = false;
          btn.textContent = orig;
        }
      });
    });

    document.querySelectorAll('[data-import-co-excel]').forEach((inp) => {
      inp.addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const cid = inp.dataset.importCoExcel;
        const scope = document.getElementById('import-year-scope')?.value || '2026';
        const targetYear = scope === '2027' ? 2027 : 2026;
        try {
          toast(`Đang đọc file Excel "${file.name}"...`, 'info');
          const res = await window.SheetSync.importCompanyPlanFromExcelFile(cid, file, targetYear);
          toast(`Import Excel thành công ("${res.fileName}" · ${res.sheetName}): Kế hoạch ${res.planYears.join('/')} — ${res.planBrands} TH, ${res.planModels} Dòng xe, ${res.planShowrooms} Showroom!`, 'success');
        } catch (err) {
          toast(err.message, 'error');
        } finally {
          inp.value = '';
        }
      });
    });

    const importAllBtn = document.getElementById('btn-import-all-links');
    if (importAllBtn) {
      importAllBtn.addEventListener('click', async () => {
        const scope = document.getElementById('import-year-scope')?.value || '2025_2026';
        const sheetMode = document.getElementById('import-sheet-mode')?.value || 'BOTH';
        const targets = [];
        document.querySelectorAll('[data-co-source-url]').forEach((inp) => {
          const u = inp.value.trim();
          if (u) targets.push({ id: inp.dataset.coSourceUrl, url: u });
        });
        if (!targets.length) {
          toast('Chưa có công ty nào được dán Link Google Sheet.', 'error');
          return;
        }
        importAllBtn.disabled = true;
        let totalAdded = 0, totalPlans = 0, totalErr = 0;
        for (let i = 0; i < targets.length; i++) {
          importAllBtn.textContent = `Đang import (${i + 1}/${targets.length})...`;
          try {
            const r = await window.SheetSync.importFromCompanyGoogleSheet(targets[i].id, targets[i].url, scope, sheetMode);
            totalAdded += r.added || 0;
            if (r.planYears && r.planYears.length) totalPlans++;
          } catch (e) {
            totalErr++;
            toast(`Lỗi ${targets[i].id}: ${e.message}`, 'error');
          }
        }
        importAllBtn.disabled = false;
        importAllBtn.textContent = 'Import hàng loạt các Cty đã dán Link';
        const summary = sheetMode === 'BAO_CAO'
          ? `Đã cập nhật Kế hoạch từ BÁO CÁO cho ${totalPlans}/${targets.length} công ty`
          : (sheetMode === 'DATA_KH'
            ? `+${totalAdded} hồ sơ mới`
            : `+${totalAdded} hồ sơ mới & Kế hoạch cho ${totalPlans} công ty`);
        toast(`Hoàn tất import ${targets.length} công ty: ${summary}${totalErr ? ` (${totalErr} lỗi)` : ''}.`, totalErr ? 'info' : 'success');
      });
    }

    document.querySelectorAll('[data-edit-sr]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const co = state.companies.find((c) => c.id === btn.dataset.editSr);
        if (!co) return;
        document.getElementById('sr-companyId').value = co.id;
        document.getElementById('sr-dialog-title').textContent = `Showroom quản lý — ${co.name}`;
        document.getElementById('sr-dialog-sub').textContent = co.provinces;
        document.getElementById('sr-list').value = co.showrooms.join('\n');
        document.getElementById('showroom-dialog').showModal();
      });
    });

    document.querySelectorAll('[data-print-report]').forEach((btn) => {
      btn.addEventListener('click', () => window.print());
    });

    // Admin User Management events
    const auRoleEl = document.getElementById('au-role');
    const auCompEl = document.getElementById('au-company');
    if (auRoleEl && auCompEl) {
      auRoleEl.addEventListener('change', () => {
        if (auRoleEl.value === 'ADMIN') auCompEl.value = 'ADMIN';
        else if (auRoleEl.value === 'REGION_ADMIN' && !auCompEl.value.startsWith('REGION_')) auCompEl.value = 'REGION_NORTH';
        else if ((auRoleEl.value === 'COMPANY_ADMIN' || auRoleEl.value === 'COMPANY_SUB') && (auCompEl.value === 'ADMIN' || auCompEl.value.startsWith('REGION_'))) {
          auCompEl.value = (state.companies[0] && state.companies[0].id) || 'CO-01';
        }
      });
      auCompEl.addEventListener('change', () => {
        if (auCompEl.value === 'ADMIN') auRoleEl.value = 'ADMIN';
        else if (auCompEl.value.startsWith('REGION_')) auRoleEl.value = 'REGION_ADMIN';
        else if (auRoleEl.value === 'ADMIN' || auRoleEl.value === 'REGION_ADMIN') auRoleEl.value = 'COMPANY_ADMIN';
      });
    }
    const adminCreateUserForm = document.getElementById('admin-create-user-form');
    if (adminCreateUserForm) {
      adminCreateUserForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await window.AppStore.createApprovedUserByAdmin({
            fullName: document.getElementById('au-name').value,
            email: document.getElementById('au-email').value,
            password: document.getElementById('au-pwd').value,
            companyId: document.getElementById('au-company').value,
            role: document.getElementById('au-role').value
          });
          toast('Đã tạo và kích hoạt tài khoản thành công!', 'success');
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    }

    document.querySelectorAll('[data-approve-user]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const uid = btn.dataset.approveUser;
        const roleSel = document.querySelector(`[data-approve-role="${uid}"]`);
        const chosenRole = roleSel ? roleSel.value : 'COMPANY_SUB';
        try {
          await window.AppStore.updateUserByAdmin(uid, { status: 'approved', role: chosenRole });
          toast('Đã phê duyệt và cấp quyền tài khoản!', 'success');
        } catch (err) { toast(err.message, 'error'); }
      });
    });

    document.querySelectorAll('[data-reject-user]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await window.AppStore.updateUserByAdmin(btn.dataset.rejectUser, { status: 'rejected' });
          toast('Đã từ chối yêu cầu đăng ký.', 'info');
        } catch (err) { toast(err.message, 'error'); }
      });
    });

    document.querySelectorAll('[data-change-role]').forEach((sel) => {
      sel.addEventListener('change', async () => {
        const u = (state.users || []).find((x) => x.id === sel.dataset.changeRole);
        if (!u) return;
        const nextRole = sel.value;
        const label = nextRole === 'ADMIN'
          ? 'Admin (Khối Bán Lẻ)'
          : nextRole === 'REGION_ADMIN'
            ? 'Quản trị Miền'
            : (nextRole === 'COMPANY_ADMIN' || nextRole === 'COMPANY_MAIN')
              ? 'Quản trị Công ty'
              : 'TVBH';
        try {
          await window.AppStore.updateUserByAdmin(u.id, { role: nextRole });
          toast(`Đã chuyển ${u.email} sang vai trò ${label}.`, 'success');
        } catch (err) { toast(err.message, 'error'); }
      });
    });

    document.querySelectorAll('[data-toggle-lock]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const u = (state.users || []).find((x) => x.id === btn.dataset.toggleLock);
        if (!u) return;
        const next = u.status === 'locked' ? 'approved' : 'locked';
        try {
          await window.AppStore.updateUserByAdmin(u.id, { status: next });
          toast(next === 'locked' ? 'Đã khóa tài khoản.' : 'Đã mở khóa tài khoản.', 'info');
        } catch (err) { toast(err.message, 'error'); }
      });
    });

    document.querySelectorAll('[data-view-pwd]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const u = (state.users || []).find((x) => x.id === btn.dataset.viewPwd);
        if (!u) return;
        try {
          const res = await window.AppStore.viewUserPasswordByAdmin(u.id);
          const dlg = document.getElementById('kpi-detail-dialog');
          const titleEl = document.getElementById('kpi-detail-title');
          const subEl = document.getElementById('kpi-detail-sub');
          const bodyEl = document.getElementById('kpi-detail-body');
          if (dlg && bodyEl) {
            titleEl.textContent = `Thông tin mật khẩu — ${u.fullName || u.email}`;
            subEl.textContent = u.email;
            bodyEl.innerHTML = res.hasPassword && res.password
              ? `
                <div style="padding:14px;background:#f8fafc;border:1px solid var(--border);border-radius:10px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
                  <div>
                    <div class="muted" style="font-size:12px;margin-bottom:4px">Mật khẩu hiện tại:</div>
                    <code id="admin-viewed-pwd-val" style="font-size:18px;font-weight:700;color:var(--primary)">${esc(res.password)}</code>
                  </div>
                  <button type="button" class="btn btn-primary btn-sm" id="btn-copy-viewed-pwd">Copy mật khẩu</button>
                </div>
              `
              : `
                <div class="alert alert-warning" style="margin:0">
                  Tài khoản <strong>${esc(u.email)}</strong> được tạo trước khi bật tính năng lưu mật khẩu mã hóa 2 chiều (chỉ có mã băm một chiều).
                  Vui lòng bấm <strong>🔑 Đổi MK</strong> một lần để cấp mật khẩu mới — từ sau lần đó nút <strong>👁 Xem MK</strong> sẽ hiển thị lại được.
                </div>
              `;
            const cpBtn = document.getElementById('btn-copy-viewed-pwd');
            if (cpBtn && res.password) {
              cpBtn.addEventListener('click', () => {
                navigator.clipboard?.writeText(res.password).then(() => toast('Đã copy mật khẩu!', 'success')).catch(() => {});
              });
            }
            dlg.showModal();
          } else {
            alert(res.hasPassword ? `Mật khẩu của ${u.email}: ${res.password}` : `Chưa có bản lưu mật khẩu cho ${u.email}. Hãy bấm Đổi MK 1 lần.`);
          }
        } catch (err) {
          toast(err.message || 'Không xem được mật khẩu.', 'error');
        }
      });
    });

    document.querySelectorAll('[data-reset-pwd]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const u = (state.users || []).find((x) => x.id === btn.dataset.resetPwd);
        if (!u) return;
        const np = prompt(`Nhập mật khẩu mới cho ${u.email} (tối thiểu 8 ký tự, gồm HOA + thường + số, không khoảng trắng):`);
        if (np === null) return;
        try {
          await window.AppStore.updateUserByAdmin(u.id, { password: np });
          toast(`Đã cập nhật & mã hóa mật khẩu cho ${u.email}!`, 'success');
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });

    document.querySelectorAll('[data-del-user]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (confirm('Xóa tài khoản này khỏi hệ thống?')) {
          window.AppStore.deleteUserByAdmin(btn.dataset.delUser);
          toast('Đã xóa tài khoản.', 'info');
        }
      });
    });
  }

  function init() {
    // Auth Screen Tabs & Forms
    document.getElementById('tab-login').addEventListener('click', () => {
      ui.authMode = 'login';
      showAuthAlert('');
      render();
    });
    document.getElementById('tab-register').addEventListener('click', () => {
      ui.authMode = 'register';
      showAuthAlert('');
      render();
    });

    document.getElementById('login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      showAuthAlert('');
      const submitBtn = e.target.querySelector('button[type="submit"]');
      const origText = submitBtn ? submitBtn.textContent : '';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Đang đăng nhập...';
      }
      try {
        const companyId = document.getElementById('login-company').value;
        const email = document.getElementById('login-email').value;
        const pwd = document.getElementById('login-password').value;
        const user = await window.AppStore.login(email, pwd, companyId);
        ui.filters.search = '';
        ui.filters.companyId = 'ALL';
        ui.entryLimit = 100;
        ui.companyTab = 'entry';
        ui.adminTab = 'dashboard';
        document.getElementById('login-password').value = '';
        toast(`Chào mừng ${user.fullName} đăng nhập hệ thống THACO AUTO!`, 'success');
      } catch (err) {
        showAuthAlert(err.message, 'error');
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = origText;
        }
      }
    });

    document.getElementById('register-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      showAuthAlert('');
      try {
        const res = await window.AppStore.registerAccount({
          fullName: document.getElementById('reg-fullname').value,
          companyId: document.getElementById('reg-company').value,
          requestedRole: document.getElementById('reg-role').value,
          email: document.getElementById('reg-email').value,
          password: document.getElementById('reg-password').value
        });
        document.getElementById('register-form').reset();
        showAuthAlert(
          `Đã gửi yêu cầu đăng ký cho ${res.email} (${res.companyName}) thành công! Vui lòng chờ Quản trị chính phê duyệt cấp tài khoản trước khi đăng nhập.`,
          'success'
        );
      } catch (err) {
        showAuthAlert(err.message, 'error');
      }
    });

    const changePwdBtn = document.getElementById('btn-change-pwd');
    if (changePwdBtn) {
      changePwdBtn.addEventListener('click', () => {
        document.getElementById('password-form').reset();
        document.getElementById('password-dialog').showModal();
      });
    }

    document.getElementById('btn-close-pwd').addEventListener('click', () => document.getElementById('password-dialog').close());
    document.getElementById('btn-cancel-pwd').addEventListener('click', () => document.getElementById('password-dialog').close());
    document.getElementById('password-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const curP = document.getElementById('pwd-current').value;
      const newP = document.getElementById('pwd-new').value;
      const cfmP = document.getElementById('pwd-confirm').value;
      if (newP !== cfmP) {
        toast('Mật khẩu nhập lại không khớp.', 'error');
        return;
      }
      try {
        await window.AppStore.changeOwnPassword(curP, newP);
        document.getElementById('password-dialog').close();
        document.getElementById('password-form').reset();
        toast('Đã đổi mật khẩu & mã hóa an toàn (PBKDF2-SHA256)!', 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    // Gia hạn phiên đăng nhập khi người dùng thao tác (throttle 30s) & tự đăng xuất nếu hết hạn
    let lastTouchMs = 0;
    const onUserActivity = () => {
      const nowMs = Date.now();
      if (nowMs - lastTouchMs > 30000) {
        lastTouchMs = nowMs;
        window.AppStore.touchSession();
      }
    };
    ['click', 'keydown', 'pointerdown'].forEach((ev) => document.addEventListener(ev, onUserActivity, { passive: true }));
    setInterval(() => {
      const wasLoggedIn = !document.getElementById('app-shell').hidden;
      const u = window.AppStore.getCurrentUser();
      if (wasLoggedIn && !u) {
        toast('Phiên đăng nhập đã hết hạn sau 30 phút không thao tác. Vui lòng đăng nhập lại.', 'info');
        render();
      }
    }, 60000);

    document.getElementById('btn-logout').addEventListener('click', () => {
      ui.adminActingCompanyId = null;
      window.AppStore.logout();
      showAuthAlert('');
      toast('Đã đăng xuất khỏi hệ thống.', 'info');
    });

    const toggleMenu = () => {
      if (window.innerWidth <= 860) {
        const sb = document.getElementById('sidebar');
        const bd = document.getElementById('sidebar-backdrop');
        const isOpen = sb.classList.toggle('open');
        if (bd) bd.classList.toggle('show', isOpen);
      } else {
        document.getElementById('app-shell').classList.toggle('sidebar-collapsed');
      }
    };
    document.getElementById('btn-menu').addEventListener('click', toggleMenu);
    const hideSidebarBtn = document.getElementById('btn-hide-sidebar');
    if (hideSidebarBtn) hideSidebarBtn.addEventListener('click', toggleMenu);
    const sidebarBackdrop = document.getElementById('sidebar-backdrop');
    if (sidebarBackdrop) {
      sidebarBackdrop.addEventListener('click', () => {
        document.getElementById('sidebar').classList.remove('open');
        sidebarBackdrop.classList.remove('show');
      });
    }

    document.getElementById('btn-close-lead').addEventListener('click', () => document.getElementById('lead-dialog').close());
    document.getElementById('btn-cancel-lead').addEventListener('click', () => document.getElementById('lead-dialog').close());
    document.getElementById('lead-form').addEventListener('submit', handleLeadSubmit);

    const kpiDlg = document.getElementById('kpi-detail-dialog');
    if (kpiDlg) {
      const btnCloseKpi = document.getElementById('btn-close-kpi-detail');
      const btnCancelKpi = document.getElementById('btn-cancel-kpi-detail');
      if (btnCloseKpi) btnCloseKpi.addEventListener('click', () => kpiDlg.close());
      if (btnCancelKpi) btnCancelKpi.addEventListener('click', () => kpiDlg.close());
      kpiDlg.addEventListener('click', (e) => {
        if (e.target === kpiDlg) kpiDlg.close();
      });
    }

    document.getElementById('btn-delete-lead').addEventListener('click', async () => {
      const id = document.getElementById('f-id').value;
      if (!id || !confirm('Xóa hồ sơ khách hàng này trên App và trên Google Sheet Tổng (DATA_TONG)?')) return;
      const state = window.AppStore.getState();
      const lead = state.leads.find((l) => l.id === id);
      const companyLabel = lead ? lead.companyName : 'Sheet Tổng';
      window.AppStore.deleteLead(id);
      document.getElementById('lead-dialog').close();

      if (state.config.masterAppsScriptUrl) {
        try {
          const res = await window.SheetSync.deleteLeadsFromMaster([id], companyLabel);
          toast(`Đã xóa hồ sơ ${id} trên App và trên Sheet Tổng (${res.deleted || 0} dòng)!`, 'success');
        } catch (err) {
          toast(`Đã xóa trên App (chờ đồng bộ xóa trên Sheet Tổng): ${err.message}`, 'error');
        }
      } else {
        toast(`Đã xóa hồ sơ ${id} trên App.`, 'info');
      }
    });

    document.getElementById('f-customerType').addEventListener('change', (e) => {
      updateVisibleSections();
      const curTf = document.getElementById('f-transactionForm')?.value || '';
      populateTransactionFormSelect(e.target.value, '');
      const el = document.getElementById('f-transactionForm');
      if (el && curTf && Array.from(el.options).some((o) => o.value === curTf)) {
        el.value = curTf;
      }
      const cid = document.getElementById('f-companyId')?.value || '';
      populateBuyInventorySelect(cid, '');
      setBuyVehicleFieldsLocked(false);
    });
    document.getElementById('f-transactionForm').addEventListener('change', () => {
      const cid = document.getElementById('f-companyId')?.value || '';
      populateBuyInventorySelect(cid, '');
      setBuyVehicleFieldsLocked(false);
    });
    document.getElementById('f-buy-inventoryPick').addEventListener('change', (e) => {
      applyBuyInventorySelection(e.target.value, true);
    });
    document.getElementById('f-sell-statusLast').addEventListener('change', syncBookingRequiredHints);
    document.getElementById('f-buy-statusLast').addEventListener('change', syncBookingRequiredHints);
    document.getElementById('f-sell-brand').addEventListener('change', (e) => {
      populateModelSelect(e.target.value, 'f-sell-model', '');
      populateVersionSelect(e.target.value, '', 'f-sell-version', '');
      populateColorSelect('f-sell-color', document.getElementById('f-sell-color')?.value || '', e.target.value, '');
    });
    document.getElementById('f-sell-model').addEventListener('change', (e) => {
      const br = document.getElementById('f-sell-brand').value;
      populateVersionSelect(br, e.target.value, 'f-sell-version', '');
      populateColorSelect('f-sell-color', document.getElementById('f-sell-color')?.value || '', br, e.target.value);
    });
    document.getElementById('f-buy-brand').addEventListener('change', (e) => {
      populateModelSelect(e.target.value, 'f-buy-model', '');
      populateVersionSelect(e.target.value, '', 'f-buy-version', '');
      populateColorSelect('f-buy-color', document.getElementById('f-buy-color')?.value || '', e.target.value, '');
    });
    document.getElementById('f-buy-model').addEventListener('change', (e) => {
      const br = document.getElementById('f-buy-brand').value;
      populateVersionSelect(br, e.target.value, 'f-buy-version', '');
      populateColorSelect('f-buy-color', document.getElementById('f-buy-color')?.value || '', br, e.target.value);
    });
    document.getElementById('f-new-brand').addEventListener('change', (e) => {
      populateModelSelect(e.target.value, 'f-new-model', '');
      populateVersionSelect(e.target.value, '', 'f-new-version', '');
    });
    document.getElementById('f-new-model').addEventListener('change', (e) => {
      populateVersionSelect(document.getElementById('f-new-brand').value, e.target.value, 'f-new-version', '');
    });

    document.getElementById('btn-close-sr').addEventListener('click', () => document.getElementById('showroom-dialog').close());
    document.getElementById('btn-cancel-sr').addEventListener('click', () => document.getElementById('showroom-dialog').close());
    document.getElementById('showroom-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const id = document.getElementById('sr-companyId').value;
      const list = document.getElementById('sr-list').value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      window.AppStore.updateCompanyShowrooms(id, list);
      document.getElementById('showroom-dialog').close();
      toast('Đã cập nhật danh sách Showroom!', 'success');
    });

    document.getElementById('btn-close-fc').addEventListener('click', () => document.getElementById('forecast-dialog').close());
    document.getElementById('btn-cancel-fc').addEventListener('click', () => document.getElementById('forecast-dialog').close());
    document.getElementById('btn-close-overdue').addEventListener('click', () => document.getElementById('overdue-care-dialog').close());
    document.getElementById('btn-cancel-overdue').addEventListener('click', () => document.getElementById('overdue-care-dialog').close());
    document.getElementById('btn-close-ic').addEventListener('click', () => document.getElementById('internal-car-dialog').close());
    document.getElementById('btn-cancel-ic').addEventListener('click', () => document.getElementById('internal-car-dialog').close());
    document.getElementById('ic-brand').addEventListener('change', (e) => {
      populateModelSelect(e.target.value, 'ic-model', '');
      populateVersionSelect(e.target.value, '', 'ic-version', '');
      populateColorSelect('ic-color', document.getElementById('ic-color')?.value || '', e.target.value, '');
    });
    document.getElementById('ic-model').addEventListener('change', (e) => {
      const br = document.getElementById('ic-brand').value;
      populateVersionSelect(br, e.target.value, 'ic-version', '');
      populateColorSelect('ic-color', document.getElementById('ic-color')?.value || '', br, e.target.value);
    });
    document.getElementById('internal-car-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const id = document.getElementById('ic-id').value;
      const payload = {
        companyId: document.getElementById('ic-companyId').value,
        brand: document.getElementById('ic-brand').value,
        model: document.getElementById('ic-model').value,
        version: document.getElementById('ic-version').value.trim(),
        year: document.getElementById('ic-year').value.trim(),
        regYear: document.getElementById('ic-regYear').value.trim(),
        color: document.getElementById('ic-color').value.trim(),
        vinOrPlate: document.getElementById('ic-vin').value.trim().toUpperCase(),
        seats: document.getElementById('ic-seats').value.trim(),
        odo: document.getElementById('ic-odo').value.trim(),
        webPrice: Number(document.getElementById('ic-webPrice').value) || 0,
        webStatus: document.getElementById('ic-webStatus').value,
        note: document.getElementById('ic-note').value.trim()
      };
      if (id) {
        window.AppStore.updateInternalCar(id, payload);
        toast('Đã cập nhật xe QSD Nội bộ!', 'success');
      } else {
        window.AppStore.addInternalCar(payload);
        toast('Đã thêm xe QSD Nội bộ mới vào kho!', 'success');
      }
      document.getElementById('internal-car-dialog').close();
    });
    document.getElementById('fc-showroom').addEventListener('change', updateForecastModalSummary);
    document.getElementById('forecast-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const { year, month } = ui.reportDate;
      const companyId = document.getElementById('fc-companyId').value;
      const showroom = document.getElementById('fc-showroom').value;
      const brand = document.getElementById('fc-brand').value;
      const model = document.getElementById('fc-model').value;
      const buyVal = Math.max(0, Number(document.getElementById('fc-buy').value) || 0);
      const sellVal = Math.max(0, Number(document.getElementById('fc-sell').value) || 0);
      window.AppStore.setModelShowroomForecast(year, month, companyId, showroom, brand, model, buyVal, sellVal);
      document.getElementById('forecast-dialog').close();
      toast(`Đã lưu Dự kiến TH (${model} — ${showroom}): Mua ${buyVal} / Bán ${sellVal}!`, 'success');
    });

    window.AppStore.subscribe(() => render());
    render();

    // Tự động chuyển sang ngày/tháng/năm mới theo đồng hồ thời gian thực (khi sang ngày mới / hết tháng 12 → tháng 1 → tháng 2...)
    setInterval(() => syncReportDateToRealTime(false), 30000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) syncReportDateToRealTime(false);
    });
    window.addEventListener('focus', () => syncReportDateToRealTime(false));
  }

  document.addEventListener('DOMContentLoaded', init);
})();
