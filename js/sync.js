// Master Google Sheet Sync V2 (All 21 Companies -> 1 Master Google Sheet)
(function () {
  const HEADERS = [
    'Mã Hồ Sơ', 'Mã Cty', 'Tên Công Ty Tỉnh Thành', 'Showroom', 'TVBH',
    'Ngày TX Đầu', 'Họ Tên KH', 'SĐT', 'Phân Loại Nhu Cầu', 'Hình Thức', 'Kênh Phát Sinh',
    'Bán QSD - Thương Hiệu', 'Bán QSD - Loại Xe', 'Bán QSD - Phiên Bản', 'Bán QSD - Năm SX', 'Bán QSD - Màu',
    'Bán QSD - ODO', 'Bán QSD - Biển Số', 'Bán QSD - Số Khung (VIN)', 'Bán QSD - Thẩm Định',
    'Giá Mong Muốn (Trđ)', 'Giá Thị Trường (Trđ)', 'Giá Mua Vào (Trđ)', 'Chi Phí Tân Trang/Khác (Trđ)',
    'Bán QSD - Trạng Thái Đầu', 'Bán QSD - Trạng Thái Cuối', 'Ngày Mua Vào', 'Bán QSD - Ghi Chú',
    'Mua QSD - Thương Hiệu', 'Mua QSD - Loại Xe', 'Mua QSD - Phiên Bản', 'Nguồn Xe',
    'Mua QSD - Năm SX', 'Mua QSD - Màu', 'Mua QSD - Số Khung (VIN)',
    'Mua QSD - Trạng Thái Đầu', 'Mua QSD - Trạng Thái Cuối', 'Ngày Ký HĐ', 'Ngày XHĐ',
    'Giá Bán XHĐ (Trđ)', 'Lợi Nhuận Gộp Ước Tính (Trđ)', 'Mua QSD - Ghi Chú',
    'Mua Mới - Thương Hiệu', 'Mua Mới - Loại Xe', 'Mua Mới - Phiên Bản', 'Mua Mới - Trạng Thái', 'Mua Mới - Ghi Chú',
    'Thời Gian Cập Nhật'
  ];

  function leadToMasterRow(l) {
    const s = l.sellUsed || {};
    const b = l.buyUsed || {};
    const n = l.buyNew || {};
    const buyPrice = Number(s.buyPrice || b.costPrice || 0);
    const refurb = Number(s.refurbishCost || b.refurbishCost || 0);
    const invPrice = Number(b.invoicePrice || 0);
    const estProfit = (invPrice > 0 && buyPrice > 0) ? (invPrice - buyPrice - refurb) : '';

    return [
      l.id || '', l.companyId || '', l.companyName || '', l.showroom || '', l.tvbh || '',
      l.firstContactDate || '', l.customerName || '', l.phone || '', l.customerType || '', l.transactionForm || '', l.channel || '',
      s.brand || '', s.model || '', s.version || '', s.year || '', s.color || '',
      s.odo || '', s.plate || '', s.vin || '', s.inspection || '',
      s.expectedPrice || '', s.marketPrice || '', s.buyPrice || '', s.refurbishCost || '',
      s.statusFirst || '', s.statusLast || '', s.buyDate || '', s.note || '',
      b.brand || '', b.model || '', b.version || '', b.sourceType || '',
      b.year || '', b.color || '', b.vin || '',
      b.statusFirst || '', b.statusLast || '', b.contractDate || '', b.invoiceDate || '',
      b.invoicePrice || '', estProfit, b.note || '',
      n.brand || '', n.model || '', n.version || '', n.statusLast || '', n.note || '',
      l.updatedAt || new Date().toISOString()
    ];
  }

  function normalizePriceScale(val, isCarPrice) {
    let n = Number(val) || 0;
    if (!Number.isFinite(n) || n <= 0) return 0;
    if (n >= 1000000) {
      n = n / 1000000;
    } else if (n >= 100000) {
      n = n / 1000;
    } else if (isCarPrice && n > 0 && n < 20) {
      // Sửa lỗi chuỗi định dạng nghìn VN ("1.000" -> 1, "1.200" -> 1.2) hoặc nhập đơn vị tỷ
      n = n * 1000;
    }
    return Math.round(n * 10) / 10;
  }

  function parsePriceMillion(raw, isCarPrice) {
    if (raw == null || raw === '') return 0;
    if (typeof raw === 'number') {
      return normalizePriceScale(raw, isCarPrice);
    }
    let s = String(raw).replace(/[\u200B-\u200D\uFEFF\s]/g, '').trim();
    if (!s) return 0;
    const hasTy = /t[yỷ]/i.test(s);
    s = s.replace(/[^\d.,-]/g, '');
    if (!s) return 0;

    let val = 0;
    const hasDot = s.includes('.');
    const hasComma = s.includes(',');
    if (hasDot && hasComma) {
      if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
        val = Number(s.replace(/\./g, '').replace(',', '.'));
      } else {
        val = Number(s.replace(/,/g, ''));
      }
    } else if (hasDot) {
      if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) {
        val = Number(s.replace(/\./g, ''));
      } else {
        val = Number(s);
      }
    } else if (hasComma) {
      if (/^-?\d{1,3}(,\d{3})+$/.test(s)) {
        val = Number(s.replace(/,/g, ''));
      } else {
        val = Number(s.replace(',', '.'));
      }
    } else {
      val = Number(s);
    }
    if (!Number.isFinite(val) || val <= 0) return 0;
    if (hasTy && val < 50) return Math.round(val * 1000 * 10) / 10;
    return normalizePriceScale(val, isCarPrice);
  }

  function masterRowToLead(r) {
    const c = (i) => String(r[i] == null ? '' : r[i]).trim();
    const carPrice = (i) => parsePriceMillion(r[i], true);
    const costPrice = (i) => parsePriceMillion(r[i], false);
    return {
      id: c(0),
      companyId: c(1),
      companyName: c(2),
      showroom: c(3),
      tvbh: c(4),
      firstContactDate: c(5),
      customerName: c(6),
      phone: c(7),
      customerType: c(8),
      transactionForm: c(9),
      channel: c(10),
      sellUsed: {
        brand: c(11).toUpperCase(),
        model: c(12),
        version: c(13),
        year: c(14),
        color: c(15),
        odo: c(16),
        plate: c(17),
        vin: c(18),
        inspection: c(19),
        expectedPrice: carPrice(20),
        marketPrice: carPrice(21),
        buyPrice: carPrice(22),
        refurbishCost: costPrice(23),
        statusFirst: c(24).toUpperCase(),
        statusLast: c(25).toUpperCase(),
        buyDate: c(26),
        note: c(27)
      },
      buyUsed: {
        brand: c(28).toUpperCase(),
        model: c(29),
        version: c(30),
        sourceType: c(31).toUpperCase(),
        year: c(32),
        color: c(33),
        vin: c(34),
        statusFirst: c(35).toUpperCase(),
        statusLast: c(36).toUpperCase(),
        contractDate: c(37),
        invoiceDate: c(38),
        invoicePrice: carPrice(39),
        note: c(41)
      },
      buyNew: {
        brand: c(42).toUpperCase(),
        model: c(43),
        version: c(44),
        statusLast: c(45).toUpperCase(),
        note: c(46)
      },
      updatedAt: c(47) || new Date().toISOString()
    };
  }

  async function safeReadJson(resp, fallbackLabel) {
    const text = await resp.text();
    try {
      return JSON.parse(text);
    } catch {
      throw new Error(`${fallbackLabel || 'API'} không trả về JSON (HTTP ${resp.status}). Kiểm tra lại kết nối hoặc quyền chia sẻ Google Sheet.`);
    }
  }

  function escapeCsv(val) {
    let s = String(val == null ? '' : val);
    // Chống lỗ hổng CSV Formula Injection khi mở bằng Excel
    if (/^[=+\-@\t\r]/.test(s)) {
      s = "'" + s;
    }
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  async function callMasterAppsScript(url, method, bodyObj) {
    const u = String(url || '').trim();
    if (!u) {
      throw new Error('Chưa cấu hình URL Google Apps Script của Sheet Tổng.');
    }
    if (!u.startsWith('https://script.google.com/macros/s/') || !u.includes('/exec')) {
      throw new Error('URL Apps Script chưa đúng định dạng (phải là https://script.google.com/macros/s/.../exec).');
    }

    const apiKey = String(window.AppStore?.getState?.().config?.apiSecretKey || '').trim();
    let finalUrl = u;
    let finalBody = bodyObj ? { ...bodyObj } : null;
    if (apiKey) {
      if (method === 'GET') {
        finalUrl = u + (u.includes('?') ? '&' : '?') + 'apiKey=' + encodeURIComponent(apiKey);
      } else {
        finalBody = { ...(finalBody || {}), apiKey };
      }
    }

    const useSameOriginProxy = window.location.protocol.startsWith('http');

    let resp;
    if (useSameOriginProxy) {
      resp = await fetch('/api/sheets-proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: finalUrl, method, body: finalBody })
      });
    } else {
      const opts = { method, redirect: 'follow', credentials: 'omit' };
      if (method === 'POST') {
        opts.headers = { 'Content-Type': 'text/plain;charset=utf-8' };
        opts.body = JSON.stringify(finalBody || {});
      }
      resp = await fetch(finalUrl, opts);
    }

    const text = await resp.text();
    let data = null;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error(`Apps Script không trả về JSON (HTTP ${resp.status}). Kiểm tra quyền Deploy phải là "Bất kỳ ai (Anyone)".`);
    }
    if (!resp.ok || data.ok === false) {
      throw new Error(data.error || `HTTP ${resp.status}: Lỗi kết nối Google Sheet Tổng.`);
    }
    return data;
  }

  window.SheetSync = {
    exportCsv(leads, filename) {
      const lines = [HEADERS.map(escapeCsv).join(',')];
      leads.forEach((l) => lines.push(leadToMasterRow(l).map(escapeCsv).join(',')));
      const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename || `THACO_AUTO_SHEET_TONG_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    },

    exportTableToCsv(headers, rows, filename) {
      const lines = [headers.map(escapeCsv).join(',')];
      rows.forEach((r) => lines.push(r.map(escapeCsv).join(',')));
      const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    },

    async pushLeadsToMaster(leadsList, companyLabel) {
      const state = window.AppStore.getState();
      const url = state.config.masterAppsScriptUrl;
      if (!url) return { skipped: true, reason: 'Chưa cấu hình URL Sheet Tổng' };

      // Flush any pending deletes first
      const pendingDel = state.pendingDeletes || [];
      if (pendingDel.length > 0) {
        await this.deleteLeadsFromMaster(pendingDel, companyLabel);
      }

      if (!leadsList.length) return { inserted: 0, updated: 0 };

      const BATCH_SIZE = 200;
      let totalInserted = 0;
      let totalUpdated = 0;

      for (let i = 0; i < leadsList.length; i += BATCH_SIZE) {
        const chunk = leadsList.slice(i, i + BATCH_SIZE);
        const rows = chunk.map(leadToMasterRow);
        const res = await callMasterAppsScript(url, 'POST', { rows });
        totalInserted += Number(res.inserted || 0);
        totalUpdated += Number(res.updated || 0);
        window.AppStore.markLeadsSynced(chunk.map((l) => l.id));
      }

      window.AppStore.addSyncLog({
        companyName: companyLabel || 'Sheet Tổng',
        direction: 'push',
        message: `Đổ về Sheet Tổng thành công: +${totalInserted} mới, cập nhật ${totalUpdated} dòng.`
      });
      return { inserted: totalInserted, updated: totalUpdated };
    },

    async deleteLeadsFromMaster(ids, companyLabel) {
      const state = window.AppStore.getState();
      const url = state.config.masterAppsScriptUrl;
      const list = Array.isArray(ids) ? ids.filter(Boolean) : [];
      if (!url || !list.length) return { skipped: true, deleted: 0 };

      const res = await callMasterAppsScript(url, 'POST', { action: 'delete_leads', ids: list });
      if (res.deleted === undefined && res.inserted === undefined && res.updated === undefined) {
        throw new Error('Apps Script chưa có hàm xóa dòng (delete_leads). Hãy cập nhật lại Code.gs.');
      }
      window.AppStore.clearPendingDeletes(list);
      window.AppStore.addSyncLog({
        companyName: companyLabel || 'Sheet Tổng',
        direction: 'push',
        message: `Đã xóa ${res.deleted || 0} hồ sơ (${list.join(', ')}) trên tab DATA_TONG của Sheet Tổng.`
      });
      return res;
    },

    async pullAllFromMaster() {
      const state = window.AppStore.getState();
      const url = state.config.masterAppsScriptUrl;
      // Flush pending local deletes before pulling so deleted rows are removed on Sheet Tổng first
      if ((state.pendingDeletes || []).length > 0) {
        await this.deleteLeadsFromMaster(state.pendingDeletes, 'Khối Bán Lẻ');
      }
      const data = await callMasterAppsScript(url, 'GET');
      const incoming = (data.rows || []).map(masterRowToLead).filter((l) => l.id && l.companyId);
      const res = window.AppStore.mergePulledLeads(incoming);
      window.AppStore.addSyncLog({
        companyName: 'Khối Bán Lẻ',
        direction: 'pull',
        message: `Đồng bộ từ Sheet Tổng: +${res.added} mới, cập nhật ${res.updated} hồ sơ.`
      });
      return res;
    },

    async exportGroupReportToMasterSheet(state, year, month, day) {
      const url = state.config.masterAppsScriptUrl;
      if (!url) {
        throw new Error('Chưa cấu hình Apps Script Web App URL trong tab "Sheet Tổng & 21 Cty".');
      }

      const prevM = month === 1 ? 12 : month - 1;
      const exportedAt = new Date().toLocaleString('vi-VN');
      const rows = [];
      const merges = [];
      const styles = [];
      const tableBorders = [];
      const colWidths = [225, ...Array(24).fill(56), ...Array(10).fill(50)];

      const nz = (v) => (Number(v || 0) === 0 ? '' : Number(v));

      // Top Document Title
      rows.push([`BÁO CÁO TỔNG HỢP XE DU LỊCH ĐÃ QUA SỬ DỤNG - KHỐI BÁN LẺ (XUẤT TẤT CẢ BÁO CÁO)`]);
      merges.push({ r: 1, c: 1, rs: 1, cs: 25 });
      styles.push({ r: 1, c: 1, rs: 1, cs: 25, bg: '#003a70', fg: '#ffffff', bold: true, align: 'left', fontSize: 12 });

      rows.push([`Cập nhật tự động từ Web App THACO AUTO lúc: ${exportedAt} · Gồm: Real-time 25 cột (${year}), Kế hoạch 2027, Thực hiện 2027, Kế hoạch 2026, Thực hiện 2026, Thực hiện 2025`]);
      merges.push({ r: 2, c: 1, rs: 1, cs: 25 });
      styles.push({ r: 2, c: 1, rs: 1, cs: 25, bg: '#eef4fb', fg: '#334155', italic: true, align: 'left', fontSize: 9 });

      // ===== PHẦN 1: BÁO CÁO REAL-TIME 25 CỘT =====
      const grp = window.Analytics.computeGroupReport(state, year, month, day);
      const push25ColHeaderBlock = (firstColTitle) => {
        const r1 = rows.length + 1;
        rows.push([
          firstColTitle,
          `TH THÁNG ${prevM}`, '',
          `CÒN LẠI CHUYỂN SANG THÁNG ${month}`, '', '',
          `CHỈ TIÊU THÁNG ${month}`, '', '', '', '', '', '',
          `LŨY KẾ THỰC HIỆN ĐẾN NGÀY ${day}/${month}`, '', '', '', '', '', '',
          `CÒN LẠI ĐẾN ${day}/${month}`,
          'DỰ KIẾN TH', '',
          `LŨY KẾ THỰC HIỆN XE QSD NỘI BỘ THÁNG ${month}`,
          `LŨY KẾ THỰC HIỆN XE QSD NỘI BỘ NĂM ${year}`
        ]);
        rows.push([
          '', 'Mua\nKHĐ', 'Bán\nXHĐ', 'Bán xe QSD', '', 'CUNG ỨNG',
          'Mua', '', '', 'Bán', '', '', '',
          'Mua', '', '', 'Bán', '', '', '',
          '', '', '', '', ''
        ]);
        rows.push([
          '', '', '', 'GDTD', 'HĐ TỒN', '',
          'KHQT', 'GDTD', 'KHĐ', 'KHQT', 'GDTD', 'KHĐ', 'XHĐ',
          'KHQT', 'GDTD', 'KHĐ', 'KHQT', 'GDTD', 'KHĐ', 'XHĐ',
          'TỒN KHO', 'Mua', 'Bán', '', ''
        ]);
        merges.push(
          { r: r1, c: 1, rs: 3, cs: 1 },
          { r: r1, c: 2, rs: 1, cs: 2 }, { r: r1 + 1, c: 2, rs: 2, cs: 1 }, { r: r1 + 1, c: 3, rs: 2, cs: 1 },
          { r: r1, c: 4, rs: 1, cs: 3 }, { r: r1 + 1, c: 4, rs: 1, cs: 2 }, { r: r1 + 1, c: 6, rs: 2, cs: 1 },
          { r: r1, c: 7, rs: 1, cs: 7 }, { r: r1 + 1, c: 7, rs: 1, cs: 3 }, { r: r1 + 1, c: 10, rs: 1, cs: 4 },
          { r: r1, c: 14, rs: 1, cs: 7 }, { r: r1 + 1, c: 14, rs: 1, cs: 3 }, { r: r1 + 1, c: 17, rs: 1, cs: 4 },
          { r: r1, c: 21, rs: 2, cs: 1 }, { r: r1, c: 22, rs: 2, cs: 2 },
          { r: r1, c: 24, rs: 3, cs: 1 }, { r: r1, c: 25, rs: 3, cs: 1 }
        );
        styles.push(
          { r: r1, c: 1, rs: 3, cs: 1, bg: '#002244', fg: '#ffffff', bold: true },
          { r: r1, c: 2, rs: 1, cs: 2, bg: '#1e3a5f', fg: '#ffffff', bold: true },
          { r: r1, c: 4, rs: 1, cs: 3, bg: '#334155', fg: '#ffffff', bold: true },
          { r: r1, c: 7, rs: 1, cs: 7, bg: '#0b3d7a', fg: '#ffffff', bold: true },
          { r: r1, c: 14, rs: 1, cs: 7, bg: '#0057b8', fg: '#ffffff', bold: true },
          { r: r1, c: 21, rs: 2, cs: 1, bg: '#1e293b', fg: '#ffffff', bold: true },
          { r: r1, c: 22, rs: 2, cs: 2, bg: '#003a70', fg: '#ffffff', bold: true },
          { r: r1, c: 24, rs: 3, cs: 1, bg: '#475569', fg: '#ffffff', bold: true },
          { r: r1, c: 25, rs: 3, cs: 1, bg: '#334155', fg: '#ffffff', bold: true },
          { r: r1 + 1, c: 2, rs: 2, cs: 22, bg: '#eef3f8', fg: '#002244', bold: true },
          { r: r1 + 2, c: 9, rs: 1, cs: 1, bg: '#0057b8', fg: '#ffffff', bold: true },
          { r: r1 + 2, c: 13, rs: 1, cs: 1, bg: '#d71920', fg: '#ffffff', bold: true },
          { r: r1 + 2, c: 16, rs: 1, cs: 1, bg: '#0057b8', fg: '#ffffff', bold: true },
          { r: r1 + 2, c: 20, rs: 1, cs: 1, bg: '#d71920', fg: '#ffffff', bold: true }
        );
        return r1;
      };

      const pushDataRow25 = (r, type) => {
        rows.push([
          r.label,
          nz(r.prevBuyKhd), nz(r.prevSellXhd),
          nz(r.carryGdtd), nz(r.carryHdTon), nz(r.carryCungUng),
          nz(r.tBuyKhqt), nz(r.tBuyGdtd), nz(r.tBuyKhd),
          nz(r.tSellKhqt), nz(r.tSellGdtd), nz(r.tSellKhd), nz(r.tSellXhd),
          nz(r.curBuyKhqt), nz(r.curBuyGdtd), nz(r.curBuyKhd),
          nz(r.curSellKhqt), nz(r.curSellGdtd), nz(r.curSellKhd), nz(r.curSellXhd),
          nz(r.tonKho), nz(r.forecastBuy), nz(r.forecastSell),
          nz(r.internalMonth), nz(r.internalYear)
        ]);
        const rn = rows.length;
        if (type === 'brand') {
          styles.push({ r: rn, c: 1, rs: 1, cs: 25, bg: '#f4f8fd', fg: '#002244' });
          styles.push({ r: rn, c: 1, rs: 1, cs: 1, bg: '#eaf2fc', bold: true, align: 'left' });
          styles.push({ r: rn, c: 20, rs: 1, cs: 1, bg: '#fef2f2', fg: '#b91c1c', bold: true });
        } else if (type === 'model') {
          styles.push({ r: rn, c: 1, rs: 1, cs: 25, bg: '#ffffff', fg: '#334155' });
          styles.push({ r: rn, c: 1, rs: 1, cs: 1, align: 'left' });
          styles.push({ r: rn, c: 20, rs: 1, cs: 1, bg: '#fef2f2', fg: '#b91c1c' });
        } else if (type === 'company') {
          styles.push({ r: rn, c: 1, rs: 1, cs: 25, bg: '#ffffff', fg: '#0f172a' });
          styles.push({ r: rn, c: 1, rs: 1, cs: 1, bg: '#f8fafc', fg: '#002244', bold: true, align: 'left' });
          styles.push({ r: rn, c: 20, rs: 1, cs: 1, bg: '#fef2f2', fg: '#b91c1c', bold: true });
        } else if (type === 'total') {
          styles.push({ r: rn, c: 1, rs: 1, cs: 25, bg: '#dbeafe', fg: '#002244', bold: true });
          styles.push({ r: rn, c: 1, rs: 1, cs: 1, align: 'left' });
          styles.push({ r: rn, c: 9, rs: 1, cs: 1, bg: '#bfdbfe', bold: true });
          styles.push({ r: rn, c: 13, rs: 1, cs: 1, bg: '#fee2e2', fg: '#b91c1c', bold: true });
          styles.push({ r: rn, c: 16, rs: 1, cs: 1, bg: '#bfdbfe', bold: true });
          styles.push({ r: rn, c: 20, rs: 1, cs: 1, bg: '#fee2e2', fg: '#b91c1c', bold: true });
        }
      };

      rows.push([]);
      const t25Start = push25ColHeaderBlock('THƯƠNG HIỆU / ĐƠN VỊ');
      grp.brandRows.forEach((br) => {
        pushDataRow25(br, 'brand');
        if (Array.isArray(br.modelRows)) {
          br.modelRows.forEach((mr) => pushDataRow25({ ...mr, label: `    ${mr.label}` }, 'model'));
        }
      });
      pushDataRow25(grp.totalBrands, 'total');
      grp.northRows.forEach((r) => pushDataRow25(r, 'company'));
      pushDataRow25(grp.totalNorth, 'total');
      grp.southRows.forEach((r) => pushDataRow25(r, 'company'));
      pushDataRow25(grp.totalSouth, 'total');
      tableBorders.push({ r: t25Start, c: 1, rs: rows.length - t25Start + 1, cs: 25 });

      // ===== PHẦN 2..5: KẾ HOẠCH 2026, THỰC HIỆN 2026, THỰC HIỆN 2025, THỰC HIỆN 2024 =====
      const appendAnnualBlock = (targetYear, isPlan) => {
        const ann = window.Analytics.computeAnnualTables(state, targetYear, null);
        const data = isPlan ? ann.plan : ann.actual;
        const periods = [
          { label: 'THÁNG 1', q: false, idx: 0 }, { label: 'THÁNG 2', q: false, idx: 1 }, { label: 'THÁNG 3', q: false, idx: 2 },
          { label: 'QUÝ I', q: true, months: [0, 1, 2] },
          { label: 'THÁNG 4', q: false, idx: 3 }, { label: 'THÁNG 5', q: false, idx: 4 }, { label: 'THÁNG 6', q: false, idx: 5 },
          { label: 'QUÝ II', q: true, months: [3, 4, 5] },
          { label: 'THÁNG 7', q: false, idx: 6 }, { label: 'THÁNG 8', q: false, idx: 7 }, { label: 'THÁNG 9', q: false, idx: 8 },
          { label: 'QUÝ III', q: true, months: [6, 7, 8] },
          { label: 'THÁNG 10', q: false, idx: 9 }, { label: 'THÁNG 11', q: false, idx: 10 }, { label: 'THÁNG 12', q: false, idx: 11 },
          { label: 'QUÝ IV', q: true, months: [9, 10, 11] },
          { label: `CẢ NĂM ${targetYear}`, q: true, isYear: true, months: [0,1,2,3,4,5,6,7,8,9,10,11] }
        ];

        rows.push([]);
        rows.push([]);
        const bannerBg = isPlan ? '#002244' : '#003a70';
        const bannerTitle = isPlan
          ? `KẾ HOẠCH ${targetYear} — KHỐI BÁN LẺ`
          : `THỰC HIỆN ${targetYear} — KHỐI BÁN LẺ (XE MUA NGOÀI & ĐÃ XHĐ)`;

        const tStart = rows.length + 1;
        rows.push([bannerTitle]);
        merges.push({ r: tStart, c: 1, rs: 1, cs: 35 });
        styles.push({ r: tStart, c: 1, rs: 1, cs: 35, bg: bannerBg, fg: '#ffffff', bold: true, fontSize: 12 });

        const h1 = ['THƯƠNG HIỆU / ĐƠN VỊ'];
        const h2 = [''];
        periods.forEach((p, i) => {
          h1.push(p.label, '');
          h2.push('Mua\nKHĐ', 'Bán\nXHĐ');
          const cStart = 2 + i * 2;
          merges.push({ r: tStart + 1, c: cStart, rs: 1, cs: 2 });
          styles.push({ r: tStart + 1, c: cStart, rs: 1, cs: 2, bg: p.q ? '#002244' : '#0b3d7a', fg: '#ffffff', bold: true });
        });
        rows.push(h1);
        rows.push(h2);
        merges.push({ r: tStart + 1, c: 1, rs: 2, cs: 1 });
        styles.push({ r: tStart + 1, c: 1, rs: 2, cs: 1, bg: '#002244', fg: '#ffffff', bold: true });
        styles.push({ r: tStart + 2, c: 2, rs: 1, cs: 34, bg: '#eef3f8', fg: '#002244', bold: true });

        const pushAnnualRow = (r, type) => {
          const out = [r.label];
          periods.forEach((p) => {
            if (p.q) {
              out.push(
                nz(p.months.reduce((s, m) => s + Number(r.buy[m] || 0), 0)),
                nz(p.months.reduce((s, m) => s + Number(r.sell[m] || 0), 0))
              );
            } else {
              out.push(nz(r.buy[p.idx]), nz(r.sell[p.idx]));
            }
          });
          rows.push(out);
          const rn = rows.length;
          if (type === 'brand') {
            styles.push({ r: rn, c: 1, rs: 1, cs: 35, bg: '#f4f8fd', fg: '#002244' });
            styles.push({ r: rn, c: 1, rs: 1, cs: 1, bg: '#eaf2fc', bold: true, align: 'left' });
          } else if (type === 'company') {
            styles.push({ r: rn, c: 1, rs: 1, cs: 35, bg: '#ffffff', fg: '#0f172a' });
            styles.push({ r: rn, c: 1, rs: 1, cs: 1, bg: '#f8fafc', fg: '#002244', bold: true, align: 'left' });
          } else if (type === 'total') {
            styles.push({ r: rn, c: 1, rs: 1, cs: 35, bg: '#dbeafe', fg: '#002244', bold: true });
            styles.push({ r: rn, c: 1, rs: 1, cs: 1, align: 'left' });
          }
          periods.forEach((p, i) => {
            if (p.q && type !== 'total') {
              styles.push({ r: rn, c: 2 + i * 2, rs: 1, cs: 2, bg: p.isYear ? '#dbeafe' : '#f0f6fd', fg: '#002244', bold: true });
            }
          });
        };

        data.brandRows.forEach((r) => pushAnnualRow(r, 'brand'));
        pushAnnualRow(data.totalBrands, 'total');
        data.northRows.forEach((r) => pushAnnualRow(r, 'company'));
        pushAnnualRow(data.totalNorth, 'total');
        data.southRows.forEach((r) => pushAnnualRow(r, 'company'));
        pushAnnualRow(data.totalSouth, 'total');
        tableBorders.push({ r: tStart, c: 1, rs: rows.length - tStart + 1, cs: 35 });
      };

      appendAnnualBlock(2027, true);  // Kế hoạch 2027
      appendAnnualBlock(2027, false); // Thực hiện 2027
      appendAnnualBlock(2026, true);  // Kế hoạch 2026
      appendAnnualBlock(2026, false); // Thực hiện 2026
      appendAnnualBlock(2025, false); // Thực hiện 2025

      const sheetName = 'BAO_CAO_TAP_DOAN';
      const res = await callMasterAppsScript(url, 'POST', {
        action: 'export_report',
        sheetName,
        reportRows: rows,
        merges,
        styles,
        tableBorders,
        colWidths
      });
      if (!res || res.sheet !== sheetName) {
        throw new Error('Apps Script trên Google Sheet Tổng vẫn đang chạy phiên bản cũ. Hãy vào tab "Sheet Tổng & 21 Cty" → bấm "Copy Code.gs" → dán vào Apps Script → Deploy → Manage deployments → Edit → chọn New version → Deploy.');
      }
      window.AppStore.addSyncLog({
        companyName: 'Báo cáo Khối Bán Lẻ',
        direction: 'push',
        message: `Đã xuất TẤT CẢ 6 báo cáo (2025–2027, ${res.writtenRows || rows.length} dòng, định dạng THACO AUTO) sang tab "${sheetName}".`
      });
      return res;
    },

    // ---------- PULL KẾ HOẠCH (2027 / 2026) FROM GOOGLE SHEET (BW:DE) ----------
    async pullPlan2026FromGoogleSheet(sheetUrl, tabName, rangeExpr, targetYear = 2026) {
      const planYear = Number(targetYear) || 2026;
      const url = String(sheetUrl || '').trim();
      if (!url) throw new Error(`Vui lòng dán Link Google Sheet chứa bảng KẾ HOẠCH ${planYear}.`);

      const resp = await fetch('/api/gsheet-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sheetUrl: url,
          tabName: String(tabName || '').trim(),
          range: String(rangeExpr || '').trim()
        })
      });
      const data = await safeReadJson(resp, 'API đọc Kế hoạch');
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || `HTTP ${resp.status}: Không thể đọc bảng Kế hoạch 2026.`);
      }

      const rawRows = Array.isArray(data.rows) ? data.rows : [];
      if (!rawRows.length) throw new Error('Tab Kế hoạch 2026 không có dữ liệu.');

      const normName = (s) => String(s || '')
        .replace(/[\u200B-\u200D\uFEFF]/g, '')
        .normalize('NFC')
        .toUpperCase()
        .replace(/HOÀ/g, 'HÒA')
        .replace(/HOÁ/g, 'HÓA')
        .replace(/ĐẮK LẮK|ĐĂK LĂK/g, 'ĐAK LAK')
        .replace(/TP\.?\s*HCM/g, 'TP. HCM')
        .replace(/\s+/g, ' ')
        .trim();

      const num = (v) => Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')) || 0;
      const state = window.AppStore.getState();

      const compMap = new Map();
      state.companies.forEach((c) => compMap.set(normName(c.name), c));
      const brandSet = new Set(['KIA', 'MAZDA', 'PEUGEOT', 'BMW', 'MINI']);

      // Build model lookup map: norm(modelLabel) -> { brand, label }
      const reportModels = {
        KIA: ['Morning', 'Soluto', 'K3/Cerato', 'K5/Optima', 'Sonet', 'Seltos', 'CARENS', 'SPORTAGE', 'Sorento', 'Carnival', 'SEDONA', 'Xe Kia Khác'],
        MAZDA: ['Mazda 2', 'Mazda 3', 'Mazda 6', 'CX-3', 'CX-30', 'CX-5', 'CX-8', 'Xe Mazda Khác'],
        PEUGEOT: ['Peugeot 2008', 'Peugeot 3008', 'Peugeot 5008', 'Peugeot 408', 'TRAVELLER', 'Xe Peugeot khác'],
        BMW: ['3 Series', '4 Series', '5 SERIES', '7 SERIES', 'X3', 'X4', 'X5', 'X6', 'X7', 'Xe khác'],
        MINI: ['MINI']
      };
      const modelMap = new Map();
      Object.entries(reportModels).forEach(([brand, list]) => {
        list.forEach((mLabel) => {
          modelMap.set(normName(mLabel), { brand, label: mLabel });
        });
      });
      modelMap.set('XE BMW KHÁC', { brand: 'BMW', label: 'Xe khác' });

      // Column indices for T1..T12 in standard 35-col Plan layout (BW:DE, skipping Quý I, II, III, IV):
      // Col 1-2: T1, 3-4: T2, 5-6: T3, (7-8: QI), 9-10: T4, 11-12: T5, 13-14: T6, (15-16: QII),
      // 17-18: T7, 19-20: T8, 21-22: T9, (23-24: QIII), 25-26: T10, 27-28: T11, 29-30: T12
      const monthColPairs = [
        [1, 2], [3, 4], [5, 6],
        [9, 10], [11, 12], [13, 14],
        [17, 18], [19, 20], [21, 22],
        [25, 26], [27, 28], [29, 30]
      ];

      let matchedCompanies = 0;
      let matchedBrands = 0;
      let matchedModels = 0;
      const batchPlans = {};

      rawRows.forEach((r) => {
        if (!r || !r.length) return;
        const label = normName(r[0]);
        if (!label || label.startsWith('TỔNG') || label === 'THƯƠNG HIỆU' || label.startsWith('KẾ HOẠCH ')) return;

        const buyArr = monthColPairs.map(([bc]) => num(r[bc]));
        const sellArr = monthColPairs.map(([, sc]) => num(r[sc]));

        let scopeKey = null;
        if (brandSet.has(label)) {
          scopeKey = `GROUP:${label}`;
          matchedBrands++;
          if (label === 'MINI') {
            batchPlans['GROUP:MINI:MINI'] = { buy: buyArr, sell: sellArr };
            matchedModels++;
          }
        } else if (compMap.has(label)) {
          scopeKey = `${compMap.get(label).id}:ALL`;
          matchedCompanies++;
        } else if (modelMap.has(label)) {
          const info = modelMap.get(label);
          scopeKey = `GROUP:${info.brand}:${info.label}`;
          matchedModels++;
        }

        if (scopeKey) {
          batchPlans[scopeKey] = { buy: buyArr, sell: sellArr };
        }
      });

      if (matchedCompanies === 0 && matchedBrands === 0) {
        throw new Error(`Đã đọc ${data.tabName}!${data.range || ''} nhưng không tìm thấy tên Thương hiệu hoặc 21 Công ty ở cột đầu tiên.`);
      }

      window.AppStore.setAnnualPlanBatch(planYear, batchPlans);

      window.AppStore.addSyncLog({
        companyName: `Kế hoạch ${planYear}`,
        direction: 'pull',
        message: `Đã kéo Kế hoạch ${planYear} từ "${data.tabName}!${data.range || 'BW1:DE250'}": ${matchedBrands} Thương hiệu, ${matchedModels} Dòng xe & ${matchedCompanies} Công ty.`
      });

      return { tabName: data.tabName, range: data.range || 'BW1:DE250', planYear, matchedBrands, matchedModels, matchedCompanies };
    },

    // ---------- PULL COMPANY KẾ HOẠCH (BRAND + MODEL + SHOWROOM) FROM GOOGLE SHEET (BW:DE) ----------
    async pullCompanyPlanFromGoogleSheet(companyId, sheetUrl, tabName, rangeExpr, targetYear = 2026) {
      const planYear = Number(targetYear) || 2026;
      const url = String(sheetUrl || '').trim();
      if (!url) throw new Error(`Vui lòng dán Link Google Sheet chứa bảng KẾ HOẠCH ${planYear}.`);

      const state = window.AppStore.getState();
      const co = state.companies.find((c) => c.id === companyId);
      if (!co) throw new Error('Không tìm thấy công ty.');

      const resp = await fetch('/api/gsheet-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sheetUrl: url,
          tabName: String(tabName || co.name).trim(),
          range: String(rangeExpr || 'BW1:DE120').trim()
        })
      });
      const data = await safeReadJson(resp, `API đọc Kế hoạch ${planYear}`);
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || `HTTP ${resp.status}: Không thể đọc bảng Kế hoạch ${planYear}.`);
      }

      const rawRows = Array.isArray(data.rows) ? data.rows : [];
      if (!rawRows.length) throw new Error(`Tab "${data.tabName}" không có dữ liệu.`);

      const normName = (s) => String(s || '')
        .replace(/[\u200B-\u200D\uFEFF]/g, '')
        .normalize('NFC')
        .toUpperCase()
        .replace(/HOÀ/g, 'HÒA')
        .replace(/HOÁ/g, 'HÓA')
        .replace(/\s+/g, ' ')
        .trim();

      const srAliases = {
        'SR NGUYỄN OANH': 'SR GÒ VẤP',
        'NGUYỄN OANH': 'SR GÒ VẤP',
        'SR PHAN HUY ÍCH': 'SR GÒ VẤP',
        'PHAN HUY ÍCH': 'SR GÒ VẤP',
        'SR THUẬN AN': 'SR BÌNH DƯƠNG',
        'THUẬN AN': 'SR BÌNH DƯƠNG',
        'SR TDM': 'SR THỦ DẦU MỘT',
        'TDM': 'SR THỦ DẦU MỘT'
      };

      const srMap = new Map();
      (co.showrooms || []).forEach((sr) => {
        const n = normName(sr);
        srMap.set(n, sr);
        if (n.startsWith('SR ')) srMap.set(n.slice(3).trim(), sr);
      });

      const brandSet = new Set(['KIA', 'MAZDA', 'PEUGEOT', 'BMW', 'MINI']);
      const reportModels = {
        KIA: ['Morning', 'Soluto', 'K3/Cerato', 'K5/Optima', 'Sonet', 'Seltos', 'CARENS', 'SPORTAGE', 'Sorento', 'Carnival', 'SEDONA', 'Xe Kia Khác'],
        MAZDA: ['Mazda 2', 'Mazda 3', 'Mazda 6', 'CX-3', 'CX-30', 'CX-5', 'CX-8', 'Xe Mazda Khác'],
        PEUGEOT: ['Peugeot 2008', 'Peugeot 3008', 'Peugeot 5008', 'Peugeot 408', 'TRAVELLER', 'Xe Peugeot khác'],
        BMW: ['3 Series', '4 Series', '5 SERIES', '7 SERIES', 'X3', 'X4', 'X5', 'X6', 'X7', 'Xe khác'],
        MINI: ['MINI']
      };
      const modelMap = new Map();
      Object.entries(reportModels).forEach(([brand, list]) => {
        list.forEach((mLabel) => modelMap.set(normName(mLabel), { brand, label: mLabel }));
      });
      modelMap.set('XE BMW KHÁC', { brand: 'BMW', label: 'Xe khác' });

      const monthColPairs = [
        [1, 2], [3, 4], [5, 6],
        [9, 10], [11, 12], [13, 14],
        [17, 18], [19, 20], [21, 22],
        [25, 26], [27, 28], [29, 30]
      ];
      const num = (v) => Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')) || 0;

      const batchPlans = {};
      let matchedBrands = 0;
      let matchedModels = 0;
      let matchedShowrooms = 0;

      rawRows.forEach((r) => {
        if (!r || !r.length) return;
        const label = normName(r[0]);
        if (!label || label === 'THƯƠNG HIỆU' || label.startsWith('KẾ HOẠCH ') || label.startsWith('CÁC SHOWROOM') || label.startsWith('CAC SHOWROOM')) return;

        const buyArr = monthColPairs.map(([bc]) => num(r[bc]));
        const sellArr = monthColPairs.map(([, sc]) => num(r[sc]));

        if (label === 'TỔNG' || label.startsWith('TỔNG THACO')) {
          batchPlans[`${co.id}:ALL`] = { buy: buyArr, sell: sellArr };
          return;
        }
        if (brandSet.has(label)) {
          batchPlans[`${co.id}:${label}`] = { buy: buyArr, sell: sellArr };
          matchedBrands++;
          if (label === 'MINI') {
            batchPlans[`${co.id}:MINI:MINI`] = { buy: buyArr, sell: sellArr };
            matchedModels++;
          }
          return;
        }
        if (modelMap.has(label)) {
          const info = modelMap.get(label);
          batchPlans[`${co.id}:${info.brand}:${info.label}`] = { buy: buyArr, sell: sellArr };
          matchedModels++;
          return;
        }
        const aliasTarget = srAliases[label] || label;
        const canonicalSr = srMap.get(aliasTarget) || srMap.get(aliasTarget.replace(/^SR\s+/, ''));
        if (canonicalSr) {
          batchPlans[`${co.id}:SR:${canonicalSr}`] = { buy: buyArr, sell: sellArr };
          matchedShowrooms++;
        }
      });

      if (matchedBrands === 0 && matchedShowrooms === 0) {
        throw new Error(`Đã đọc ${data.tabName}!${data.range || ''} nhưng không tìm thấy dữ liệu Thương hiệu hoặc Showroom của ${co.name}.`);
      }

      window.AppStore.setAnnualPlanBatch(planYear, batchPlans);
      window.AppStore.addSyncLog({
        companyName: co.name,
        direction: 'pull',
        message: `Đã kéo Kế hoạch ${planYear} (${data.tabName}!${data.range || 'BW1:DE120'}): ${matchedBrands} Thương hiệu, ${matchedModels} Dòng xe & ${matchedShowrooms} Showroom.`
      });

      return { tabName: data.tabName, range: data.range || 'BW1:DE120', planYear, matchedBrands, matchedModels, matchedShowrooms };
    },

    // ---------- IMPORT 2025, 2026 ACTUALS & 2026 TARGETS/PLANS FROM 1 OR MULTIPLE GOOGLE SHEET LINKS ----------
    async importFromCompanyGoogleSheet(companyId, rawSheetUrls, yearScope, sheetMode = 'BOTH') {
      const mode = ['BOTH', 'DATA_KH', 'BAO_CAO'].includes(String(sheetMode || '').toUpperCase())
        ? String(sheetMode).toUpperCase()
        : 'BOTH';
      const wantKh = mode === 'BOTH' || mode === 'DATA_KH';
      const wantBc = mode === 'BOTH' || mode === 'BAO_CAO';

      const rawText = String(rawSheetUrls || '').trim();
      if (!rawText) throw new Error('Vui lòng dán ít nhất 1 Link Google Sheet của công ty / showroom.');
      window.AppStore.updateCompanySourceUrl(companyId, rawText);

      // Split multiple Showroom URLs (by newline, comma, or whitespace)
      const urls = Array.from(new Set(
        rawText.split(/[\r\n,\s]+/).map((u) => u.trim()).filter((u) => u.includes('docs.google.com/spreadsheets'))
      ));
      if (!urls.length) {
        throw new Error('Link Google Sheet không hợp lệ. Vui lòng dán link dạng https://docs.google.com/spreadsheets/d/...');
      }

      const state = window.AppStore.getState();
      const co = state.companies.find((c) => c.id === companyId);

      const clean = (v) => String(v == null ? '' : v).replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
      const normName = (s) => clean(s)
        .normalize('NFC')
        .toUpperCase()
        .replace(/HOÀ/g, 'HÒA')
        .replace(/HOÁ/g, 'HÓA')
        .replace(/\s+/g, ' ')
        .trim();
      const stripAccents = (s) => normName(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/Đ/g, 'D');
      const num = (v) => parsePriceMillion(v, false);
      const carPrice = (v) => parsePriceMillion(v, true);
      const intNum = (v) => {
        const s = clean(v);
        if (!s || /[a-zA-ZÀ-ỹ]/.test(s)) return 0;
        return Number(s.replace(/[^\d.-]/g, '')) || 0;
      };
      const toIso = (d, m, y) => {
        const mon = Number(clean(m));
        const yr = Number(clean(y));
        if (!mon || mon < 1 || mon > 12 || !yr || yr < 2020) return '';
        const day = Math.max(1, Math.min(31, Number(clean(d)) || 1));
        return `${yr}-${String(mon).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      };

      // Lookup maps for BÁO CÁO annual plan parsing (Brand, Model, Showroom)
      const srAliases = {
        'SR NGUYỄN OANH': 'SR GÒ VẤP',
        'NGUYỄN OANH': 'SR GÒ VẤP',
        'SR PHAN HUY ÍCH': 'SR GÒ VẤP',
        'PHAN HUY ÍCH': 'SR GÒ VẤP',
        'SR THUẬN AN': 'SR BÌNH DƯƠNG',
        'THUẬN AN': 'SR BÌNH DƯƠNG',
        'SR TDM': 'SR THỦ DẦU MỘT',
        'TDM': 'SR THỦ DẦU MỘT'
      };
      const srMap = new Map();
      ((co && co.showrooms) || []).forEach((sr) => {
        const n = normName(sr);
        srMap.set(n, sr);
        if (n.startsWith('SR ')) srMap.set(n.slice(3).trim(), sr);
      });
      const brandSet = new Set(['KIA', 'MAZDA', 'PEUGEOT', 'BMW', 'MINI']);
      const reportModels = {
        KIA: ['Morning', 'Soluto', 'K3/Cerato', 'K5/Optima', 'Sonet', 'Seltos', 'CARENS', 'SPORTAGE', 'Sorento', 'Carnival', 'SEDONA', 'Xe Kia Khác'],
        MAZDA: ['Mazda 2', 'Mazda 3', 'Mazda 6', 'CX-3', 'CX-30', 'CX-5', 'CX-8', 'Xe Mazda Khác'],
        PEUGEOT: ['Peugeot 2008', 'Peugeot 3008', 'Peugeot 5008', 'Peugeot 408', 'TRAVELLER', 'Xe Peugeot khác'],
        BMW: ['3 Series', '4 Series', '5 SERIES', '7 SERIES', 'X3', 'X4', 'X5', 'X6', 'X7', 'Xe khác'],
        MINI: ['MINI']
      };
      const modelMap = new Map();
      Object.entries(reportModels).forEach(([brand, list]) => {
        list.forEach((mLabel) => modelMap.set(normName(mLabel), { brand, label: mLabel }));
      });
      modelMap.set('XE BMW KHÁC', { brand: 'BMW', label: 'Xe khác' });

      const monthColPairs = [
        [1, 2], [3, 4], [5, 6],
        [9, 10], [11, 12], [13, 14],
        [17, 18], [19, 20], [21, 22],
        [25, 26], [27, 28], [29, 30]
      ];

      const resolveCanonicalShowroom = (rawTitle) => {
        const lbl = normName(rawTitle);
        if (!lbl) return '';
        const aliasTarget = srAliases[lbl] || lbl;
        return srMap.get(aliasTarget) || srMap.get(aliasTarget.replace(/^SR\s+/, '')) || clean(rawTitle);
      };

      const parsedLeads = [];
      const aggregatedTargets = new Map(); // key: `${targetYear}|${targetMonth}|${companyId}:${br}:${label}`
      const targetFields = ['tBuyKhqt', 'tBuyGdtd', 'tBuyKhd', 'tSellKhqt', 'tSellGdtd', 'tSellKhd', 'tSellXhd'];
      const aggregatedPlansByYear = {}; // { [year]: Map<scopeKey, { buy: number[12], sell: number[12], kind }> }
      const aggregatedSrModelsByYear = {}; // { [year]: Map<`${companyId}:${sr}:${brand}:${model}`, { buy, sell }> }

      const addPlanRow = (yr, scopeKey, buyArr, sellArr, kind) => {
        if (!aggregatedPlansByYear[yr]) aggregatedPlansByYear[yr] = new Map();
        const m = aggregatedPlansByYear[yr];
        if (!m.has(scopeKey)) {
          m.set(scopeKey, { buy: Array(12).fill(0), sell: Array(12).fill(0), kind });
        }
        const acc = m.get(scopeKey);
        for (let i = 0; i < 12; i++) {
          acc.buy[i] += buyArr[i] || 0;
          acc.sell[i] += sellArr[i] || 0;
        }
      };

      const addSrModelRow = (yr, srName, brand, modelLabel, buyArr, sellArr) => {
        if (!aggregatedSrModelsByYear[yr]) aggregatedSrModelsByYear[yr] = new Map();
        const m = aggregatedSrModelsByYear[yr];
        const k = `${companyId}:${srName}:${brand}:${modelLabel}`;
        if (!m.has(k)) {
          m.set(k, { buy: Array(12).fill(0), sell: Array(12).fill(0) });
        }
        const acc = m.get(k);
        for (let i = 0; i < 12; i++) {
          acc.buy[i] += buyArr[i] || 0;
          acc.sell[i] += sellArr[i] || 0;
        }
      };

      // Parse stacked vertical BW1:DE1200 tables:
      // Top table: banner "KẾ HOẠCH 2026" -> title "TỔNG" -> THƯƠNG HIỆU -> models/brands -> bottom "TỔNG"
      // Below it: 1..N showroom tables, each: banner "KẾ HOẠCH 2026" -> title "SR ..." -> THƯƠNG HIỆU -> models/brands -> bottom "TỔNG"
      const parseStackedPlanMatrix = (matrix) => {
        if (!Array.isArray(matrix) || !matrix.length) return;
        const blocks = [];
        let cur = null;
        let lastDetectedYear = 2026;

        const isBannerRow = (row) => {
          if (!Array.isArray(row)) return 0;
          for (let c = 0; c < row.length; c++) {
            const p = stripAccents(row[c]);
            const m = p.match(/KE\s*HOACH\s*(2026|2027)/);
            if (m) return Number(m[1]);
          }
          return 0;
        };

        const looksLikeTableHeaderAt = (idx) => {
          for (let k = idx; k <= Math.min(matrix.length - 1, idx + 2); k++) {
            const c0 = normName(matrix[k]?.[0]);
            if (c0 === 'THƯƠNG HIỆU' || stripAccents(c0) === 'THUONG HIEU') return k;
          }
          return -1;
        };

        for (let r = 0; r < matrix.length; r++) {
          const row = matrix[r] || [];
          const bannerYr = isBannerRow(row);
          if (bannerYr) {
            lastDetectedYear = bannerYr;
            // 1. Check BW (row[0]) on the SAME row first (e.g. THACO AUTO HÀ NỘI puts SR name in BW and "KẾ HOẠCH 2026" in BX)
            let titleRow = r;
            let titleText = '';
            const sameRowC0 = clean(row[0]);
            const sameRowNorm = normName(sameRowC0);
            const sameRowPlain = stripAccents(sameRowNorm);
            if (sameRowNorm && !/KE\s*HOACH/.test(sameRowPlain) && sameRowPlain !== 'THUONG HIEU') {
              titleText = sameRowC0;
            } else {
              // 2. Otherwise look right below the banner (r+1..r+3) for the title cell (e.g. BW2="TỔNG", BW52="SR BÀ TRIỆU")
              for (let k = r + 1; k <= Math.min(matrix.length - 1, r + 3); k++) {
                const c0 = clean(matrix[k]?.[0]);
                const c0n = normName(c0);
                if (!c0n) continue;
                if (stripAccents(c0n) === 'THUONG HIEU') break;
                titleRow = k;
                titleText = c0;
                break;
              }
            }
            const titleNorm = normName(titleText);
            const alreadyHasCompany = blocks.some((b) => b.year === bannerYr && b.kind === 'COMPANY');
            const isExplicitTotal = titleNorm === 'TỔNG' || titleNorm.startsWith('TỔNG ') || (co && titleNorm === normName(co.name));
            const isCompanyBlock = (!alreadyHasCompany && (!titleNorm || isExplicitTotal));
            cur = {
              year: bannerYr,
              kind: isCompanyBlock ? 'COMPANY' : (titleNorm ? 'SHOWROOM' : 'SKIP'),
              showroom: isCompanyBlock ? '' : (titleNorm ? resolveCanonicalShowroom(titleText) : ''),
              rows: []
            };
            blocks.push(cur);
            if (titleRow > r) r = titleRow;
            continue;
          }

          // Fallback: if a Showroom block starts with its name in BW right above "THƯƠNG HIỆU" without a red banner
          const c0Raw = clean(row[0]);
          const c0Norm = normName(c0Raw);
          if (c0Norm && c0Norm !== 'THƯƠNG HIỆU' && !brandSet.has(c0Norm) && !modelMap.has(c0Norm)) {
            const hdrIdx = looksLikeTableHeaderAt(r + 1);
            if (hdrIdx !== -1 && (c0Norm === 'TỔNG' || c0Norm.startsWith('SR ') || srMap.has(c0Norm) || srAliases[c0Norm])) {
              const alreadyHasCompany = blocks.some((b) => b.year === lastDetectedYear && b.kind === 'COMPANY');
              const isCompanyBlock = !alreadyHasCompany && (c0Norm === 'TỔNG' || c0Norm.startsWith('TỔNG '));
              cur = {
                year: lastDetectedYear,
                kind: isCompanyBlock ? 'COMPANY' : 'SHOWROOM',
                showroom: isCompanyBlock ? '' : resolveCanonicalShowroom(c0Raw),
                rows: []
              };
              blocks.push(cur);
              continue;
            }
          }

          if (!cur || cur.kind === 'SKIP') {
            // If sheet has no banner at all, start default COMPANY block when we hit THƯƠNG HIỆU
            if (!cur && (c0Norm === 'THƯƠNG HIỆU' || stripAccents(c0Norm) === 'THUONG HIEU')) {
              cur = { year: 2026, kind: 'COMPANY', showroom: '', rows: [] };
              blocks.push(cur);
            }
            continue;
          }

          if (!c0Norm || c0Norm === 'THƯƠNG HIỆU' || stripAccents(c0Norm) === 'THUONG HIEU' || c0Norm === 'MUA' || c0Norm === 'KHĐ') continue;
          cur.rows.push({ label: c0Norm, rawLabel: c0Raw, row });
        }

        const hasCompanyBlockByYear = new Set(blocks.filter((b) => b.kind === 'COMPANY').map((b) => b.year));

        blocks.forEach((blk) => {
          if (yearScope === '2026' && blk.year !== 2026) return;
          if (yearScope === '2027' && blk.year !== 2027) return;

          blk.rows.forEach(({ label, row }) => {
            const buyArr = monthColPairs.map(([bc]) => intNum(row[bc]));
            const sellArr = monthColPairs.map(([, sc]) => intNum(row[sc]));

            if (blk.kind === 'COMPANY') {
              if (label === 'TỔNG' || label.startsWith('TỔNG THACO')) {
                addPlanRow(blk.year, `${companyId}:ALL`, buyArr, sellArr, 'total');
              } else if (brandSet.has(label)) {
                addPlanRow(blk.year, `${companyId}:${label}`, buyArr, sellArr, 'brand');
                if (label === 'MINI') {
                  addPlanRow(blk.year, `${companyId}:MINI:MINI`, buyArr, sellArr, 'model');
                }
              } else if (modelMap.has(label)) {
                const info = modelMap.get(label);
                addPlanRow(blk.year, `${companyId}:${info.brand}:${info.label}`, buyArr, sellArr, 'model');
              } else {
                const aliasTarget = srAliases[label] || label;
                const canonicalSr = srMap.get(aliasTarget) || srMap.get(aliasTarget.replace(/^SR\s+/, ''));
                if (canonicalSr) {
                  addPlanRow(blk.year, `${companyId}:SR:${canonicalSr}`, buyArr, sellArr, 'showroom');
                }
              }
            } else if (blk.kind === 'SHOWROOM' && blk.showroom) {
              if (label === 'TỔNG' || label.startsWith('TỔNG ')) {
                addPlanRow(blk.year, `${companyId}:SR:${blk.showroom}`, buyArr, sellArr, 'showroom');
                if (!hasCompanyBlockByYear.has(blk.year)) {
                  addPlanRow(blk.year, `${companyId}:ALL`, buyArr, sellArr, 'total');
                }
              } else if (brandSet.has(label)) {
                if (label === 'MINI') {
                  addSrModelRow(blk.year, blk.showroom, 'MINI', 'MINI', buyArr, sellArr);
                }
                if (!hasCompanyBlockByYear.has(blk.year)) {
                  addPlanRow(blk.year, `${companyId}:${label}`, buyArr, sellArr, 'brand');
                  if (label === 'MINI') addPlanRow(blk.year, `${companyId}:MINI:MINI`, buyArr, sellArr, 'model');
                }
              } else if (modelMap.has(label)) {
                const info = modelMap.get(label);
                addSrModelRow(blk.year, blk.showroom, info.brand, info.label, buyArr, sellArr);
                if (!hasCompanyBlockByYear.has(blk.year)) {
                  addPlanRow(blk.year, `${companyId}:${info.brand}:${info.label}`, buyArr, sellArr, 'model');
                }
              }
            }
          });
        });
      };

      for (let uIdx = 0; uIdx < urls.length; uIdx++) {
        const url = urls[uIdx];
        const resp = await fetch('/api/gsheet-import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sheetUrl: url, sheetMode: mode })
        });
        const data = await safeReadJson(resp, `Link #${uIdx + 1}`);
        if (!resp.ok || !data.ok) {
          throw new Error(`Link #${uIdx + 1}: ${data.error || `HTTP ${resp.status}: Không thể đọc file Google Sheet.`}`);
        }

        if (wantKh) {
          const rawRows = Array.isArray(data.dataKh) ? data.dataKh : [];
          for (let i = 2; i < rawRows.length; i++) {
            const r = rawRows[i];
            if (!r || (!clean(r[1]) && !clean(r[6]))) continue;
            const yr = clean(r[5]) || '2026';
            if (yearScope === '2025' && yr !== '2025') continue;
            if (yearScope === '2026' && yr !== '2026') continue;
            if (yearScope === '2027' && yr !== '2027') continue;
            if (yearScope === '2025_2026' && yr !== '2025' && yr !== '2026') continue;
            if (yearScope === '2026_2027' && yr !== '2026' && yr !== '2027') continue;

            const firstIso = toIso(r[3], r[4], yr);
            const buyIso = toIso(r[26], r[27], yr);
            const ctrIso = toIso(r[40], r[41], yr);
            const invIso = toIso(r[42], r[43], yr);

            parsedLeads.push({
              importYear: yr,
              showroom: clean(r[1]),
              tvbh: clean(r[2]),
              firstContactDate: firstIso,
              customerName: clean(r[6]),
              phone: clean(r[7]),
              customerType: clean(r[8]),
              transactionForm: clean(r[9]),
              channel: clean(r[10]),
              sellUsed: {
                brand: clean(r[11]).toUpperCase(),
                model: clean(r[12]),
                version: clean(r[13]),
                year: clean(r[14]),
                color: clean(r[15]),
                odo: clean(r[16]),
                plate: clean(r[17]),
                vin: clean(r[18]).toUpperCase(),
                inspection: clean(r[19]),
                expectedPrice: carPrice(r[20]),
                marketPrice: carPrice(r[21]),
                buyPrice: carPrice(r[22]),
                refurbishCost: 0,
                statusFirst: clean(r[24]).toUpperCase(),
                statusLast: clean(r[25]).toUpperCase(),
                buyDate: buyIso,
                note: clean(r[28])
              },
              buyUsed: {
                brand: clean(r[29]).toUpperCase(),
                model: clean(r[30]),
                version: clean(r[31]),
                sourceType: clean(r[32]).toUpperCase(),
                year: clean(r[33]),
                color: clean(r[34]),
                vin: clean(r[35]).toUpperCase(),
                statusFirst: clean(r[37]).toUpperCase(),
                statusLast: clean(r[38]).toUpperCase(),
                contractDate: ctrIso,
                invoiceDate: invIso,
                invoicePrice: carPrice(r[44]),
                note: clean(r[39])
              },
              buyNew: {
                brand: clean(r[45]).toUpperCase(),
                model: clean(r[46]),
                version: clean(r[47]),
                statusLast: clean(r[52]).toUpperCase(),
                note: clean(r[53])
              }
            });
          }
        }

        if (wantBc) {
          // 1. Parse & SUM BAO CAO monthly real-time targets (A1:P55)
          const bcRows = Array.isArray(data.baoCao) ? data.baoCao : [];
          if (bcRows.length > 6) {
            const targetMonth = Number(clean(bcRows[0]?.[13])) || (new Date().getMonth() + 1);
            const targetYear = 2026;
            const brandMap = {
              Morning: 'KIA', Soluto: 'KIA', 'K3/Cerato': 'KIA', 'K5/Optima': 'KIA', Sonet: 'KIA', Seltos: 'KIA',
              CARENS: 'KIA', SPORTAGE: 'KIA', Sorento: 'KIA', Carnival: 'KIA', Sedona: 'KIA', 'Xe Kia Khác': 'KIA',
              'Mazda 2': 'MAZDA', 'Mazda 3': 'MAZDA', 'Mazda 6': 'MAZDA', 'CX-3': 'MAZDA', 'CX-30': 'MAZDA', 'CX-5': 'MAZDA', 'CX-8': 'MAZDA', 'Xe Mazda Khác': 'MAZDA',
              'Peugeot 2008': 'PEUGEOT', 'Peugeot 3008': 'PEUGEOT', 'Peugeot 5008': 'PEUGEOT', 'Peugeot 408': 'PEUGEOT', Traveller: 'PEUGEOT', 'Xe Peugeot khác': 'PEUGEOT',
              '3 Series': 'BMW', '4 Series': 'BMW', '5 SERIES': 'BMW', '7 SERIES': 'BMW', X3: 'BMW', X4: 'BMW', X5: 'BMW', X6: 'BMW', X7: 'BMW', 'Xe BMW Khác': 'BMW'
            };
            const skip = new Set(['KIA', 'MAZDA', 'PEUGEOT', 'BMW', 'MINI', 'TỔNG', '']);
            for (let i = 6; i < Math.min(48, bcRows.length); i++) {
              const row = bcRows[i];
              const label = clean(row[0]);
              if (skip.has(label)) continue;
              const vals = {
                tBuyKhqt: num(row[8]), tBuyGdtd: num(row[9]), tBuyKhd: num(row[10]),
                tSellKhqt: num(row[11]), tSellGdtd: num(row[12]), tSellKhd: num(row[13]), tSellXhd: num(row[14])
              };
              const sumRow = targetFields.reduce((s, k) => s + vals[k], 0);
              if (sumRow > 0) {
                const br = brandMap[label] || 'KIA';
                const tKey = `${targetYear}|${targetMonth}|${companyId}:${br}:${label}`;
                if (!aggregatedTargets.has(tKey)) {
                  aggregatedTargets.set(tKey, {
                    year: targetYear, month: targetMonth, scopeKey: `${companyId}:${br}:${label}`,
                    tBuyKhqt: 0, tBuyGdtd: 0, tBuyKhd: 0, tSellKhqt: 0, tSellGdtd: 0, tSellKhd: 0, tSellXhd: 0
                  });
                }
                const acc = aggregatedTargets.get(tKey);
                targetFields.forEach((k) => { acc[k] += vals[k]; });
              }
            }
          }

          // 2. Parse & SUM BAO CAO stacked vertical Annual Plan tables (BW1:DE1200: TỔNG + N Showrooms)
          const bcPlanRows = Array.isArray(data.baoCaoPlan) ? data.baoCaoPlan : [];
          if (bcPlanRows.length > 4) {
            parseStackedPlanMatrix(bcPlanRows);
          }
        }
      }

      const leadRes = wantKh ? window.AppStore.mergeImportedCompanyLeads(companyId, parsedLeads, yearScope) : { added: 0, updated: 0, removed: 0 };

      let targetCount = 0;
      if (wantBc) {
        aggregatedTargets.forEach((t) => {
          window.AppStore.setTargetOrForecast(t.year, t.month, t.scopeKey, {
            tBuyKhqt: t.tBuyKhqt, tBuyGdtd: t.tBuyGdtd, tBuyKhd: t.tBuyKhd,
            tSellKhqt: t.tSellKhqt, tSellGdtd: t.tSellGdtd, tSellKhd: t.tSellKhd, tSellXhd: t.tSellXhd
          });
          targetCount++;
        });
      }

      let planBrands = 0, planModels = 0, planShowrooms = 0;
      const planYears = [];
      if (wantBc) {
        Object.entries(aggregatedPlansByYear).forEach(([yrStr, map]) => {
          const yr = Number(yrStr);
          if (!map || !map.size) return;
          const batch = {};
          map.forEach((val, scopeKey) => {
            batch[scopeKey] = { buy: val.buy, sell: val.sell };
            if (val.kind === 'brand') planBrands++;
            else if (val.kind === 'model') planModels++;
            else if (val.kind === 'showroom') planShowrooms++;
          });
          // Ensure company ALL row exists if Brands were imported
          if (!batch[`${companyId}:ALL`]) {
            const sumBuy = Array(12).fill(0);
            const sumSell = Array(12).fill(0);
            let anyBrand = false;
            brandSet.forEach((br) => {
              if (batch[`${companyId}:${br}`]) {
                anyBrand = true;
                for (let i = 0; i < 12; i++) {
                  sumBuy[i] += batch[`${companyId}:${br}`].buy[i] || 0;
                  sumSell[i] += batch[`${companyId}:${br}`].sell[i] || 0;
                }
              }
            });
            if (anyBrand) batch[`${companyId}:ALL`] = { buy: sumBuy, sell: sumSell };
          }
          window.AppStore.setAnnualPlanBatch(yr, batch, companyId);
          planYears.push(yr);
        });

        // Also save per-Showroom × Model breakdown into showroomPlans (populates tab Chỉ tiêu!)
        Object.entries(aggregatedSrModelsByYear).forEach(([yrStr, map]) => {
          const yr = Number(yrStr);
          if (!map || !map.size) return;
          const srBatch = {};
          map.forEach((val, key) => {
            srBatch[key] = { buy: val.buy, sell: val.sell };
          });
          if (typeof window.AppStore.setShowroomPlanBatch === 'function') {
            window.AppStore.setShowroomPlanBatch(yr, srBatch, companyId);
          }
        });
      }

      const modeLabel = mode === 'BAO_CAO' ? 'Chỉ BÁO CÁO' : (mode === 'DATA_KH' ? 'Chỉ DATA KH' : 'DATA KH + BÁO CÁO');
      const parts = [];
      if (wantKh) parts.push(`+${leadRes.added} mới, cập nhật ${leadRes.updated}${leadRes.removed ? `, xóa ${leadRes.removed} HS cũ` : ''}`);
      if (wantBc && planYears.length) parts.push(`Kế hoạch ${planYears.join('/')}: ${planBrands} TH, ${planModels} Dòng xe, ${planShowrooms} SR`);
      if (wantBc && targetCount) parts.push(`${targetCount} dòng chỉ tiêu tháng`);
      window.AppStore.addSyncLog({
        companyName: co ? co.name : companyId,
        direction: 'pull',
        message: `Import [${modeLabel}] từ ${urls.length} link (${yearScope}): ${parts.join(' · ') || 'Không có dữ liệu mới'}.`
      });
      return {
        ...leadRes,
        targetCount,
        planYears,
        planBrands,
        planModels,
        planShowrooms,
        linkCount: urls.length,
        sheetMode: mode
      };
    },

    // ---------- IMPORT COMPANY KẾ HOẠCH 2026/2027 FROM EXCEL (.xlsx / .csv) ----------
    async importCompanyPlanFromExcelFile(companyId, file, targetYear = 2026) {
      if (!window.XlsxReader) throw new Error('Thiếu module đọc file Excel (xlsx-reader.js).');
      const state = window.AppStore.getState();
      const co = state.companies.find((c) => c.id === companyId);
      if (!co) throw new Error('Không tìm thấy công ty.');

      const wb = await window.XlsxReader.readWorkbook(file);
      const sheet = window.XlsxReader.pickBestSheet(wb.sheets, ['BÁO CÁO', 'BAO CAO', co.name]);
      if (!sheet) throw new Error('Không tìm thấy tab dữ liệu trong file Excel.');

      const { matrix, detectedRange } = window.XlsxReader.extractPlanMatrixFromSheet(sheet, 1200);
      if (!matrix || !matrix.length) throw new Error(`Sheet "${sheet.name}" không có dữ liệu.`);

      const clean = (v) => String(v == null ? '' : v).replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
      const normName = (s) => clean(s).normalize('NFC').toUpperCase().replace(/HOÀ/g, 'HÒA').replace(/HOÁ/g, 'HÓA').replace(/\s+/g, ' ').trim();
      const stripAccents = (s) => normName(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/Đ/g, 'D');
      const intNum = (v) => {
        const s = clean(v);
        if (!s || /[a-zA-ZÀ-ỹ]/.test(s)) return 0;
        return Number(s.replace(/[^\d.-]/g, '')) || 0;
      };

      const srAliases = {
        'SR NGUYỄN OANH': 'SR GÒ VẤP', 'NGUYỄN OANH': 'SR GÒ VẤP',
        'SR PHAN HUY ÍCH': 'SR GÒ VẤP', 'PHAN HUY ÍCH': 'SR GÒ VẤP',
        'SR THUẬN AN': 'SR BÌNH DƯƠNG', 'THUẬN AN': 'SR BÌNH DƯƠNG',
        'SR TDM': 'SR THỦ DẦU MỘT', 'TDM': 'SR THỦ DẦU MỘT'
      };
      const srMap = new Map();
      (co.showrooms || []).forEach((sr) => {
        const n = normName(sr);
        srMap.set(n, sr);
        if (n.startsWith('SR ')) srMap.set(n.slice(3).trim(), sr);
      });
      const resolveCanonicalShowroom = (rawTitle) => {
        const lbl = normName(rawTitle);
        if (!lbl) return '';
        const aliasTarget = srAliases[lbl] || lbl;
        return srMap.get(aliasTarget) || srMap.get(aliasTarget.replace(/^SR\s+/, '')) || clean(rawTitle);
      };

      const brandSet = new Set(['KIA', 'MAZDA', 'PEUGEOT', 'BMW', 'MINI']);
      const reportModels = {
        KIA: ['Morning', 'Soluto', 'K3/Cerato', 'K5/Optima', 'Sonet', 'Seltos', 'CARENS', 'SPORTAGE', 'Sorento', 'Carnival', 'SEDONA', 'Xe Kia Khác'],
        MAZDA: ['Mazda 2', 'Mazda 3', 'Mazda 6', 'CX-3', 'CX-30', 'CX-5', 'CX-8', 'Xe Mazda Khác'],
        PEUGEOT: ['Peugeot 2008', 'Peugeot 3008', 'Peugeot 5008', 'Peugeot 408', 'TRAVELLER', 'Xe Peugeot khác'],
        BMW: ['3 Series', '4 Series', '5 SERIES', '7 SERIES', 'X3', 'X4', 'X5', 'X6', 'X7', 'Xe khác'],
        MINI: ['MINI']
      };
      const modelMap = new Map();
      Object.entries(reportModels).forEach(([brand, list]) => {
        list.forEach((mLabel) => modelMap.set(normName(mLabel), { brand, label: mLabel }));
      });
      modelMap.set('XE BMW KHÁC', { brand: 'BMW', label: 'Xe khác' });

      const monthColPairs = [
        [1, 2], [3, 4], [5, 6],
        [9, 10], [11, 12], [13, 14],
        [17, 18], [19, 20], [21, 22],
        [25, 26], [27, 28], [29, 30]
      ];

      const defaultYear = Number(targetYear) || 2026;
      const blocks = [];
      let cur = null;
      let lastYear = defaultYear;

      const isBannerRow = (row) => {
        for (let c = 0; c < (row || []).length; c++) {
          const m = stripAccents(row[c]).match(/KE\s*HOACH\s*(2026|2027)/);
          if (m) return Number(m[1]);
        }
        return 0;
      };
      const looksLikeTableHeaderAt = (idx) => {
        for (let k = idx; k <= Math.min(matrix.length - 1, idx + 2); k++) {
          const c0 = stripAccents(matrix[k]?.[0]);
          if (c0 === 'THUONG HIEU') return k;
        }
        return -1;
      };

      for (let r = 0; r < matrix.length; r++) {
        const row = matrix[r] || [];
        const bannerYr = isBannerRow(row);
        if (bannerYr) {
          lastYear = bannerYr;
          let titleRow = r;
          let titleText = '';
          const sameRowC0 = clean(row[0]);
          const sameRowNorm = normName(sameRowC0);
          const sameRowPlain = stripAccents(sameRowNorm);
          if (sameRowNorm && !/KE\s*HOACH/.test(sameRowPlain) && sameRowPlain !== 'THUONG HIEU') {
            titleText = sameRowC0;
          } else {
            for (let k = r + 1; k <= Math.min(matrix.length - 1, r + 3); k++) {
              const c0 = clean(matrix[k]?.[0]);
              const c0n = normName(c0);
              if (!c0n) continue;
              if (stripAccents(c0n) === 'THUONG HIEU') break;
              titleRow = k;
              titleText = c0;
              break;
            }
          }
          const tn = normName(titleText);
          const alreadyHasComp = blocks.some((b) => b.year === bannerYr && b.kind === 'COMPANY');
          const isExplicitTotal = tn === 'TỔNG' || tn.startsWith('TỔNG ') || tn === normName(co.name);
          const isComp = !alreadyHasComp && (!tn || isExplicitTotal);
          cur = {
            year: bannerYr,
            kind: isComp ? 'COMPANY' : (tn ? 'SHOWROOM' : 'SKIP'),
            showroom: isComp ? '' : (tn ? resolveCanonicalShowroom(titleText) : ''),
            rows: []
          };
          blocks.push(cur);
          if (titleRow > r) r = titleRow;
          continue;
        }
        const c0Raw = clean(row[0]);
        const c0Norm = normName(c0Raw);
        if (c0Norm && stripAccents(c0Norm) !== 'THUONG HIEU' && !brandSet.has(c0Norm) && !modelMap.has(c0Norm)) {
          if (looksLikeTableHeaderAt(r + 1) !== -1 && (c0Norm === 'TỔNG' || c0Norm.startsWith('SR ') || srMap.has(c0Norm) || srAliases[c0Norm])) {
            const alreadyHasComp = blocks.some((b) => b.year === lastYear && b.kind === 'COMPANY');
            const isComp = !alreadyHasComp && (c0Norm === 'TỔNG' || c0Norm.startsWith('TỔNG '));
            cur = { year: lastYear, kind: isComp ? 'COMPANY' : 'SHOWROOM', showroom: isComp ? '' : resolveCanonicalShowroom(c0Raw), rows: [] };
            blocks.push(cur);
            continue;
          }
        }
        if (!cur || cur.kind === 'SKIP') {
          if (!cur && stripAccents(c0Norm) === 'THUONG HIEU') {
            cur = { year: defaultYear, kind: 'COMPANY', showroom: '', rows: [] };
            blocks.push(cur);
          }
          continue;
        }
        if (!c0Norm || stripAccents(c0Norm) === 'THUONG HIEU' || c0Norm === 'MUA' || c0Norm === 'KHĐ') continue;
        cur.rows.push({ label: c0Norm, row });
      }

      const hasCompanyBlock = new Set(blocks.filter((b) => b.kind === 'COMPANY').map((b) => b.year));
      const plansByYear = {};
      const srModelsByYear = {};
      const addP = (yr, scopeKey, buyArr, sellArr, kind) => {
        if (!plansByYear[yr]) plansByYear[yr] = new Map();
        const m = plansByYear[yr];
        if (!m.has(scopeKey)) m.set(scopeKey, { buy: Array(12).fill(0), sell: Array(12).fill(0), kind });
        const acc = m.get(scopeKey);
        for (let i = 0; i < 12; i++) { acc.buy[i] += buyArr[i] || 0; acc.sell[i] += sellArr[i] || 0; }
      };
      const addSrM = (yr, srName, brand, modelLabel, buyArr, sellArr) => {
        if (!srModelsByYear[yr]) srModelsByYear[yr] = new Map();
        const k = `${companyId}:${srName}:${brand}:${modelLabel}`;
        const m = srModelsByYear[yr];
        if (!m.has(k)) m.set(k, { buy: Array(12).fill(0), sell: Array(12).fill(0) });
        const acc = m.get(k);
        for (let i = 0; i < 12; i++) { acc.buy[i] += buyArr[i] || 0; acc.sell[i] += sellArr[i] || 0; }
      };

      blocks.forEach((blk) => {
        blk.rows.forEach(({ label, row }) => {
          const buyArr = monthColPairs.map(([bc]) => intNum(row[bc]));
          const sellArr = monthColPairs.map(([, sc]) => intNum(row[sc]));
          if (blk.kind === 'COMPANY') {
            if (label === 'TỔNG' || label.startsWith('TỔNG THACO')) addP(blk.year, `${companyId}:ALL`, buyArr, sellArr, 'total');
            else if (brandSet.has(label)) {
              addP(blk.year, `${companyId}:${label}`, buyArr, sellArr, 'brand');
              if (label === 'MINI') addP(blk.year, `${companyId}:MINI:MINI`, buyArr, sellArr, 'model');
            } else if (modelMap.has(label)) {
              const info = modelMap.get(label);
              addP(blk.year, `${companyId}:${info.brand}:${info.label}`, buyArr, sellArr, 'model');
            } else {
              const aliasTarget = srAliases[label] || label;
              const canonicalSr = srMap.get(aliasTarget) || srMap.get(aliasTarget.replace(/^SR\s+/, ''));
              if (canonicalSr) addP(blk.year, `${companyId}:SR:${canonicalSr}`, buyArr, sellArr, 'showroom');
            }
          } else if (blk.kind === 'SHOWROOM' && blk.showroom) {
            if (label === 'TỔNG' || label.startsWith('TỔNG ')) {
              addP(blk.year, `${companyId}:SR:${blk.showroom}`, buyArr, sellArr, 'showroom');
              if (!hasCompanyBlock.has(blk.year)) addP(blk.year, `${companyId}:ALL`, buyArr, sellArr, 'total');
            } else if (brandSet.has(label)) {
              if (label === 'MINI') addSrM(blk.year, blk.showroom, 'MINI', 'MINI', buyArr, sellArr);
              if (!hasCompanyBlock.has(blk.year)) {
                addP(blk.year, `${companyId}:${label}`, buyArr, sellArr, 'brand');
                if (label === 'MINI') addP(blk.year, `${companyId}:MINI:MINI`, buyArr, sellArr, 'model');
              }
            } else if (modelMap.has(label)) {
              const info = modelMap.get(label);
              addSrM(blk.year, blk.showroom, info.brand, info.label, buyArr, sellArr);
              if (!hasCompanyBlock.has(blk.year)) addP(blk.year, `${companyId}:${info.brand}:${info.label}`, buyArr, sellArr, 'model');
            }
          }
        });
      });

      let planBrands = 0, planModels = 0, planShowrooms = 0;
      const planYears = [];
      Object.entries(plansByYear).forEach(([yrStr, map]) => {
        const yr = Number(yrStr);
        if (!map || !map.size) return;
        const batch = {};
        map.forEach((val, scopeKey) => {
          batch[scopeKey] = { buy: val.buy, sell: val.sell };
          if (val.kind === 'brand') planBrands++;
          else if (val.kind === 'model') planModels++;
          else if (val.kind === 'showroom') planShowrooms++;
        });
        if (!batch[`${companyId}:ALL`]) {
          const sumBuy = Array(12).fill(0), sumSell = Array(12).fill(0);
          let anyBrand = false;
          brandSet.forEach((br) => {
            if (batch[`${companyId}:${br}`]) {
              anyBrand = true;
              for (let i = 0; i < 12; i++) { sumBuy[i] += batch[`${companyId}:${br}`].buy[i] || 0; sumSell[i] += batch[`${companyId}:${br}`].sell[i] || 0; }
            }
          });
          if (anyBrand) batch[`${companyId}:ALL`] = { buy: sumBuy, sell: sumSell };
        }
        window.AppStore.setAnnualPlanBatch(yr, batch, companyId);
        planYears.push(yr);
      });

      Object.entries(srModelsByYear).forEach(([yrStr, map]) => {
        const yr = Number(yrStr);
        if (!map || !map.size) return;
        const srBatch = {};
        map.forEach((val, k) => { srBatch[k] = { buy: val.buy, sell: val.sell }; });
        if (typeof window.AppStore.setShowroomPlanBatch === 'function') {
          window.AppStore.setShowroomPlanBatch(yr, srBatch, companyId);
        }
      });

      if (!planYears.length) {
        throw new Error(`Đã đọc file "${wb.fileName}" (sheet "${sheet.name}", vùng ${detectedRange}) nhưng không tìm thấy bảng Kế hoạch 2026/2027 (Thương hiệu / Dòng xe / Showroom).`);
      }

      window.AppStore.addSyncLog({
        companyName: co.name,
        direction: 'pull',
        message: `Import Excel "${wb.fileName}" (sheet ${sheet.name}): Kế hoạch ${planYears.join('/')} (${planBrands} TH, ${planModels} Dòng xe, ${planShowrooms} Showroom).`
      });
      return { fileName: wb.fileName, sheetName: sheet.name, detectedRange, planYears, planBrands, planModels, planShowrooms };
    },

    // ---------- IMPORT GROUP KẾ HOẠCH 2026/2027 FROM EXCEL (.xlsx / .csv) ----------
    async importGroupPlanFromExcelFile(file, targetYear = 2026) {
      if (!window.XlsxReader) throw new Error('Thiếu module đọc file Excel (xlsx-reader.js).');
      const planYear = Number(targetYear) || 2026;
      const wb = await window.XlsxReader.readWorkbook(file);
      const sheet = window.XlsxReader.pickBestSheet(wb.sheets, ['TOÀN QUỐC', 'TOAN QUOC', 'BÁO CÁO']);
      if (!sheet) throw new Error('Không tìm thấy sheet dữ liệu trong file Excel.');

      const { matrix, detectedRange } = window.XlsxReader.extractPlanMatrixFromSheet(sheet, 300);
      if (!matrix || !matrix.length) throw new Error(`Sheet "${sheet.name}" không có dữ liệu.`);

      const normName = (s) => String(s || '')
        .replace(/[\u200B-\u200D\uFEFF]/g, '')
        .normalize('NFC')
        .toUpperCase()
        .replace(/HOÀ/g, 'HÒA')
        .replace(/HOÁ/g, 'HÓA')
        .replace(/ĐẮK LẮK|ĐĂK LĂK/g, 'ĐAK LAK')
        .replace(/TP\.?\s*HCM/g, 'TP. HCM')
        .replace(/\s+/g, ' ')
        .trim();
      const intNum = (v) => {
        const s = clean(v);
        if (!s || /[a-zA-ZÀ-ỹ]/.test(s)) return 0;
        return Number(s.replace(/[^\d.-]/g, '')) || 0;
      };

      const state = window.AppStore.getState();
      const compMap = new Map();
      state.companies.forEach((c) => compMap.set(normName(c.name), c));
      const brandSet = new Set(['KIA', 'MAZDA', 'PEUGEOT', 'BMW', 'MINI']);
      const reportModels = {
        KIA: ['Morning', 'Soluto', 'K3/Cerato', 'K5/Optima', 'Sonet', 'Seltos', 'CARENS', 'SPORTAGE', 'Sorento', 'Carnival', 'SEDONA', 'Xe Kia Khác'],
        MAZDA: ['Mazda 2', 'Mazda 3', 'Mazda 6', 'CX-3', 'CX-30', 'CX-5', 'CX-8', 'Xe Mazda Khác'],
        PEUGEOT: ['Peugeot 2008', 'Peugeot 3008', 'Peugeot 5008', 'Peugeot 408', 'TRAVELLER', 'Xe Peugeot khác'],
        BMW: ['3 Series', '4 Series', '5 SERIES', '7 SERIES', 'X3', 'X4', 'X5', 'X6', 'X7', 'Xe khác'],
        MINI: ['MINI']
      };
      const modelMap = new Map();
      Object.entries(reportModels).forEach(([brand, list]) => {
        list.forEach((mLabel) => modelMap.set(normName(mLabel), { brand, label: mLabel }));
      });
      modelMap.set('XE BMW KHÁC', { brand: 'BMW', label: 'Xe khác' });

      const monthColPairs = [
        [1, 2], [3, 4], [5, 6],
        [9, 10], [11, 12], [13, 14],
        [17, 18], [19, 20], [21, 22],
        [25, 26], [27, 28], [29, 30]
      ];

      let matchedCompanies = 0, matchedBrands = 0, matchedModels = 0;
      const batchPlans = {};
      matrix.forEach((r) => {
        if (!r || !r.length) return;
        const label = normName(r[0]);
        if (!label || label.startsWith('TỔNG') || label === 'THƯƠNG HIỆU' || label.startsWith('KẾ HOẠCH ')) return;
        const buyArr = monthColPairs.map(([bc]) => intNum(r[bc]));
        const sellArr = monthColPairs.map(([, sc]) => intNum(r[sc]));
        let scopeKey = null;
        if (brandSet.has(label)) {
          scopeKey = `GROUP:${label}`;
          matchedBrands++;
          if (label === 'MINI') {
            batchPlans['GROUP:MINI:MINI'] = { buy: buyArr, sell: sellArr };
            matchedModels++;
          }
        } else if (compMap.has(label)) {
          scopeKey = `${compMap.get(label).id}:ALL`;
          matchedCompanies++;
        } else if (modelMap.has(label)) {
          const info = modelMap.get(label);
          scopeKey = `GROUP:${info.brand}:${info.label}`;
          matchedModels++;
        }
        if (scopeKey) batchPlans[scopeKey] = { buy: buyArr, sell: sellArr };
      });

      if (matchedCompanies === 0 && matchedBrands === 0) {
        throw new Error(`Đã đọc file "${wb.fileName}" (sheet "${sheet.name}", vùng ${detectedRange}) nhưng không tìm thấy tên Thương hiệu hoặc 21 Công ty.`);
      }

      window.AppStore.setAnnualPlanBatch(planYear, batchPlans);
      window.AppStore.addSyncLog({
        companyName: `Kế hoạch ${planYear}`,
        direction: 'pull',
        message: `Import Excel "${wb.fileName}" (sheet ${sheet.name}): ${matchedBrands} Thương hiệu, ${matchedModels} Dòng xe & ${matchedCompanies} Công ty.`
      });
      return { fileName: wb.fileName, sheetName: sheet.name, detectedRange, planYear, matchedBrands, matchedModels, matchedCompanies };
    },

    // ---------- IMPORT INTERNAL USED-CAR INVENTORY (CUNG ỨNG BÁN HÀNG: XE QSD NỘI BỘ + CHƯA CÓ KHÁCH) ----------
    parseInternalInventoryMatrix(rawRows, sourceLabel, sheetUrl) {
      const clean = (v) => String(v == null ? '' : v).replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
      const normName = (s) => clean(s)
        .normalize('NFC')
        .toUpperCase()
        .replace(/HOÀ/g, 'HÒA')
        .replace(/HOÁ/g, 'HÓA')
        .replace(/ĐẮK LẮK|ĐĂK LĂK/g, 'ĐAK LAK')
        .replace(/TP\.?\s*HCM/g, 'TP. HCM')
        .replace(/\s+/g, ' ')
        .trim();
      const stripAccents = (s) => normName(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/Đ/g, 'D');

      const state = window.AppStore.getState();
      const compMap = new Map();
      (state.companies || []).forEach((c) => compMap.set(normName(c.name), c));

      let headerIdx = -1;
      for (let i = 0; i < Math.min(10, (rawRows || []).length); i++) {
        const row = rawRows[i] || [];
        const joined = stripAccents(row.join(' '));
        if (joined.includes('CONG TY TINH THANH') && joined.includes('THUONG HIEU')) {
          headerIdx = i;
          break;
        }
      }
      const startRow = headerIdx >= 0 ? headerIdx + 1 : 3;

      const items = [];
      for (let i = startRow; i < (rawRows || []).length; i++) {
        const r = rawRows[i];
        if (!r || (!clean(r[1]) && !clean(r[2]))) continue;

        const srcPlain = stripAccents(r[11]);
        const custPlain = stripAccents(r[14]);
        if (!srcPlain.includes('NOI BO')) continue;
        if (!custPlain.includes('CHUA CO KHACH')) continue;

        const coNorm = normName(r[1]);
        const co = compMap.get(coNorm);
        const webPlain = stripAccents(r[12]);
        const webStatus = webPlain.includes('DA DANG') ? 'ĐÃ ĐĂNG' : 'CHƯA ĐĂNG';
        const webPrice = parsePriceMillion(r[13], true);

        items.push({
          companyId: co ? co.id : '',
          companyName: co ? co.name : coNorm,
          brand: normName(r[2]),
          model: clean(r[3]),
          version: clean(r[4]),
          year: clean(r[5]),
          regYear: clean(r[6]),
          color: clean(r[7]),
          vinOrPlate: clean(r[8]).toUpperCase(),
          seats: clean(r[9]),
          odo: clean(r[10]),
          sourceType: 'XE QSD NỘI BỘ',
          webStatus,
          webPrice,
          customerStatus: 'Chưa có khách',
          note: clean(r[18])
        });
      }

      if (!items.length) {
        throw new Error(`Không tìm thấy xe nào thỏa điều kiện "XE QSD NỘI BỘ" & "Chưa có khách" trong "${sourceLabel}".`);
      }

      const res = window.AppStore.importInternalInventory(items, sheetUrl);
      window.AppStore.addSyncLog({
        companyName: 'Kho xe QSD Nội bộ',
        direction: 'pull',
        message: `Import ${sourceLabel}: lọc được ${items.length} xe NB chưa có khách (+${res.added} mới, cập nhật ${res.updated}).`
      });
      return { ...res, matchedRows: items.length };
    },

    async importInternalInventoryFromGoogleSheet(sheetUrl) {
      const url = String(sheetUrl || '').trim();
      if (!url) throw new Error('Vui lòng dán Link Google Sheet Tồn kho (chứa tab CUNG ỨNG BÁN HÀNG).');
      const resp = await fetch('/api/gsheet-import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sheetUrl: url, sheetMode: 'INTERNAL_INV' })
      });
      const data = await safeReadJson(resp, 'API đọc Kho xe Nội bộ');
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || `HTTP ${resp.status}: Không thể đọc sheet CUNG ỨNG BÁN HÀNG.`);
      }
      return this.parseInternalInventoryMatrix(data.rows || [], 'Google Sheet CUNG ỨNG BÁN HÀNG', url);
    },

    async importInternalInventoryFromExcelFile(file) {
      if (!window.XlsxReader) throw new Error('Thiếu module đọc file Excel (xlsx-reader.js).');
      const wb = await window.XlsxReader.readWorkbook(file);
      const sheet = window.XlsxReader.pickBestSheet(wb.sheets, ['CUNG ỨNG BÁN HÀNG', 'CUNG UNG BAN HANG']);
      if (!sheet) throw new Error('Không tìm thấy tab CUNG ỨNG BÁN HÀNG trong file Excel.');
      const rows = sheet.sliceMatrix(0, 20, 1200);
      return this.parseInternalInventoryMatrix(rows, `Excel "${wb.fileName}" (${sheet.name})`);
    }
  };
})();
