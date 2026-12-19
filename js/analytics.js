// Analytics Engine V2: Company Reports, Admin Gross Profit & Purchase/Sales Ledger
(function () {
  function norm(s) {
    return String(s || '').trim().toUpperCase();
  }

  const SHOWROOM_ALIASES = {
    'SR NGUYỄN OANH': 'SR GÒ VẤP',
    'SR PHAN HUY ÍCH': 'SR GÒ VẤP',
    'SR THUẬN AN': 'SR BÌNH DƯƠNG',
    'SR TDM': 'SR THỦ DẦU MỘT'
  };

  function normSr(s) {
    const k = String(s || '').normalize('NFC').trim().toUpperCase().replace(/\s+/g, ' ');
    return SHOWROOM_ALIASES[k] || k;
  }

  function hasSellUsed(lead) {
    const s = lead.sellUsed || {};
    return Boolean(s.brand || s.model || s.statusLast || (lead.customerType || '').includes('Bán xe QSD'));
  }

  function hasBuyUsed(lead) {
    const b = lead.buyUsed || {};
    return Boolean(b.brand || b.model || b.statusLast || (lead.customerType || '').includes('Mua xe QSD'));
  }

  // CHỈ tính đúng trạng thái tiếp xúc cuối cùng (statusLast), KHÔNG cộng dồn ngược lên KHQT/GDTD
  // Quy tắc KPI:
  // - Mua vào (KHĐ): bắt buộc statusLast === 'BOOKING' VÀ có ngày/tháng ký hợp đồng (buyDate/buyMonth)
  // - Bán ra (KHĐ / HĐ tồn): bắt buộc statusLast === 'BOOKING' VÀ có ngày/tháng ký HĐ (contractDate/contractMonth)
  // - Bán ra (XHĐ — ghi nhận KPI): bắt buộc có ngày/tháng xuất hóa đơn (invoiceDate/invoiceMonth) và không FAIL
  function isBuyBooked(lead) {
    const s = lead.sellUsed || {};
    const st = norm(s.statusLast);
    if (st !== 'BOOKING') return false;
    return Boolean(s.buyDate || s.buyMonth);
  }

  function isBuyKhqt(lead) {
    if (isBuyBooked(lead)) return false;
    const st = norm(lead.sellUsed?.statusLast);
    return st.includes('KHQT');
  }

  function isBuyGdtd(lead) {
    if (isBuyBooked(lead)) return false;
    const st = norm(lead.sellUsed?.statusLast);
    return st.includes('GDTD');
  }

  function isSellContracted(lead) {
    const b = lead.buyUsed || {};
    const st = norm(b.statusLast);
    if (st !== 'BOOKING') return false;
    return Boolean(b.contractDate || b.contractMonth);
  }

  function isSellInvoiced(lead) {
    const b = lead.buyUsed || {};
    if (norm(b.statusLast) === 'FAIL') return false;
    return Boolean(b.invoiceDate || b.invoiceMonth);
  }

  function isSellKhqt(lead) {
    if (isSellContracted(lead) || isSellInvoiced(lead)) return false;
    const st = norm(lead.buyUsed?.statusLast);
    return st.includes('KHQT');
  }

  function isSellGdtd(lead) {
    if (isSellContracted(lead) || isSellInvoiced(lead)) return false;
    const st = norm(lead.buyUsed?.statusLast);
    return st.includes('GDTD');
  }

  function filterLeads(leads, filters) {
    return leads.filter((l) => {
      if (filters.companyId && filters.companyId !== 'ALL' && l.companyId !== filters.companyId) return false;
      if (filters.showroom && filters.showroom !== 'ALL' && l.showroom !== filters.showroom) return false;
      if (filters.month && filters.month !== 'ALL') {
        const m = String(Number(filters.month));
        const d1 = l.firstContactDate ? String(Number(l.firstContactDate.split('-')[1] || 0)) : String(Number(l.firstMonth || 0));
        const dBuy = l.sellUsed?.buyDate ? String(Number(l.sellUsed.buyDate.split('-')[1] || 0)) : String(Number(l.sellUsed?.buyMonth || 0));
        const dInv = l.buyUsed?.invoiceDate ? String(Number(l.buyUsed.invoiceDate.split('-')[1] || 0)) : String(Number(l.buyUsed?.invoiceMonth || 0));
        if (d1 !== m && dBuy !== m && dInv !== m) return false;
      }
      return true;
    });
  }

  function computeKpis(leads) {
    let totalLeads = leads.length;
    let buyKhqt = 0, buyGdtd = 0, buyKhd = 0, buyTotalValue = 0, totalRefurbCost = 0;
    let sellKhqt = 0, sellGdtd = 0, sellKhd = 0, sellXhd = 0, sellRevenue = 0;
    let sellInternal = 0, sellExternal = 0, pendingSync = 0;

    leads.forEach((l) => {
      if (l.syncStatus === 'pending') pendingSync++;
      if (hasSellUsed(l)) {
        if (isBuyKhqt(l)) buyKhqt++;
        if (isBuyGdtd(l)) buyGdtd++;
        if (isBuyBooked(l)) {
          buyKhd++;
          buyTotalValue += Number(l.sellUsed?.buyPrice || 0);
          totalRefurbCost += Number(l.sellUsed?.refurbishCost || 0);
        }
      }
      if (hasBuyUsed(l)) {
        const src = norm(l.buyUsed?.sourceType);
        const form = norm(l.transactionForm);
        const isInternal = src.includes('NỘI BỘ') || (!src && form.includes('NỘI BỘ'));
        if (isSellInvoiced(l) && isInternal) {
          sellInternal++;
        } else if (!isInternal) {
          if (isSellKhqt(l)) sellKhqt++;
          if (isSellGdtd(l)) sellGdtd++;
          if (isSellContracted(l)) sellKhd++;
          if (isSellInvoiced(l)) {
            sellXhd++;
            sellExternal++;
            sellRevenue += Number(l.buyUsed?.invoicePrice || 0);
          }
        }
      }
    });

    return {
      totalLeads, buyKhqt, buyGdtd, buyKhd, buyTotalValue, totalRefurbCost,
      sellKhqt, sellGdtd, sellKhd, sellXhd, sellRevenue,
      sellInternal, sellExternal, pendingSync
    };
  }

  function computeCompanyMatrix(state, leads) {
    return state.companies.map((co) => {
      const coLeads = leads.filter((l) => l.companyId === co.id);
      return { company: co, kpi: computeKpis(coLeads) };
    });
  }

  function computeBrandModelMatrix(state, leads) {
    const groups = new Map();
    function ensure(brand, reportGroup) {
      const b = brand || 'KHÁC';
      const g = reportGroup || 'Khác';
      const key = `${b}::${g}`;
      if (!groups.has(key)) {
        groups.set(key, {
          brand: b, reportGroup: g,
          buyKhqt: 0, buyGdtd: 0, buyKhd: 0,
          sellKhqt: 0, sellGdtd: 0, sellKhd: 0, sellXhd: 0,
          revenue: 0
        });
      }
      return groups.get(key);
    }

    leads.forEach((l) => {
      if (hasSellUsed(l) && (l.sellUsed?.brand || l.sellUsed?.model)) {
        const row = ensure(l.sellUsed.brand, l.sellUsed.reportGroup || l.sellUsed.model);
        row.buyKhqt++;
        if (isBuyGdtd(l)) row.buyGdtd++;
        if (isBuyBooked(l)) row.buyKhd++;
      }
      if (hasBuyUsed(l) && (l.buyUsed?.brand || l.buyUsed?.model)) {
        const row = ensure(l.buyUsed.brand, l.buyUsed.reportGroup || l.buyUsed.model);
        row.sellKhqt++;
        if (isSellGdtd(l)) row.sellGdtd++;
        if (isSellContracted(l)) row.sellKhd++;
        if (isSellInvoiced(l)) {
          row.sellXhd++;
          row.revenue += Number(l.buyUsed.invoicePrice || 0);
        }
      }
    });

    const brandOrder = ['KIA', 'MAZDA', 'PEUGEOT', 'BMW', 'MINI'];
    return Array.from(groups.values()).sort((a, b) => {
      const ia = brandOrder.indexOf(a.brand);
      const ib = brandOrder.indexOf(b.brand);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
  }

  // Admin Tab 2: Gross Profit Report (Lợi nhuận gộp)
  function computeGrossProfitReport(allLeads, scopedLeads) {
    // Index purchase cost by VIN across all leads so cross-lead buy/sell matches automatically
    const buyByVin = new Map();
    allLeads.forEach((l) => {
      const vin = norm(l.sellUsed?.vin);
      if (vin && Number(l.sellUsed?.buyPrice || 0) > 0) {
        buyByVin.set(vin, {
          buyPrice: Number(l.sellUsed.buyPrice || 0),
          refurbishCost: Number(l.sellUsed.refurbishCost || 0),
          buyDate: l.sellUsed.buyDate || ''
        });
      }
    });

    const rows = [];
    let totalRevenue = 0;
    let totalCostOfGoods = 0;
    let totalRefurbish = 0;
    let totalGrossProfit = 0;

    scopedLeads.forEach((l) => {
      if (!isSellInvoiced(l)) return;
      // Chỉ lấy lợi nhuận gộp các xe bán ra (XHĐ) từ năm 2026 trở đi
      const invYm = parseYMD(l.buyUsed?.invoiceDate);
      if (!invYm || invYm.y < 2026) return;
      // Chỉ tính xe MUA NGOÀI vào Doanh thu XHĐ & Lợi nhuận gộp (loại trừ xe QSD nội bộ)
      const src = norm(l.buyUsed?.sourceType);
      const form = norm(l.transactionForm);
      if (src.includes('NỘI BỘ') || (!src && form.includes('NỘI BỘ'))) return;

      const revenue = Number(l.buyUsed?.invoicePrice || 0);
      const vin = norm(l.buyUsed?.vin);
      const matchedBuy = vin ? buyByVin.get(vin) : null;

      // Priority: matched purchase by VIN -> same-record sellUsed cost -> manual buyCost on buyUsed
      const buyPrice = matchedBuy
        ? matchedBuy.buyPrice
        : Number(l.buyUsed?.costPrice || l.sellUsed?.buyPrice || 0);
      const refurbishCost = matchedBuy
        ? matchedBuy.refurbishCost
        : Number(l.buyUsed?.refurbishCost || l.sellUsed?.refurbishCost || 0);

      const totalCost = buyPrice + refurbishCost;
      const hasCostData = buyPrice > 0;
      const hasCompletePnL = revenue > 0 && hasCostData;
      const grossProfit = hasCompletePnL ? (revenue - totalCost) : 0;
      const marginPct = hasCompletePnL ? ((grossProfit / revenue) * 100) : null;

      // Chỉ cộng vào Tổng Doanh thu & LN gộp khi xe có đủ cả Giá bán XHĐ và Giá vốn để Doanh thu - Giá vốn = Lợi nhuận gộp chính xác 100%
      if (hasCompletePnL) {
        totalRevenue += revenue;
        totalCostOfGoods += buyPrice;
        totalRefurbish += refurbishCost;
        totalGrossProfit += grossProfit;
      }

      rows.push({
        id: l.id,
        companyId: l.companyId,
        companyName: l.companyName,
        showroom: l.showroom,
        tvbh: l.tvbh,
        customerName: l.customerName,
        phone: l.phone || '',
        invoiceDate: l.buyUsed?.invoiceDate || '',
        carName: `${l.buyUsed?.brand || ''} ${l.buyUsed?.model || ''} ${l.buyUsed?.year || ''}`.trim(),
        vin: l.buyUsed?.vin || '',
        sourceType: l.buyUsed?.sourceType || '',
        revenue,
        buyPrice,
        refurbishCost,
        totalCost,
        grossProfit,
        marginPct,
        hasCostData: buyPrice > 0
      });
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

  // Admin Tab 3: Purchase & Sales Ledger (Bảng kê mua bán)
  function computePurchaseSalesLedger(leads, options) {
    const includeAllStatuses = Boolean(options && options.includeAllStatuses);
    const purchases = [];
    const sales = [];

    leads.forEach((l) => {
      const formNorm = norm(l.transactionForm);
      if (hasSellUsed(l) && (includeAllStatuses || isBuyBooked(l))) {
        purchases.push({
          id: l.id,
          date: l.sellUsed?.buyDate || l.firstContactDate || '',
          firstContactDate: l.firstContactDate || '',
          buyMonth: l.sellUsed?.buyMonth || l.firstMonth || '',
          companyName: l.companyName,
          showroom: l.showroom,
          tvbh: l.tvbh,
          customerName: l.customerName,
          phone: l.phone,
          carName: `${l.sellUsed?.brand || ''} ${l.sellUsed?.model || ''}`.trim(),
          version: l.sellUsed?.version || '',
          year: l.sellUsed?.year || '',
          plate: l.sellUsed?.plate || '',
          vin: l.sellUsed?.vin || '',
          form: l.transactionForm || '',
          isInternal: formNorm.includes('NỘI BỘ'),
          buyPrice: Number(l.sellUsed?.buyPrice || 0),
          refurbishCost: Number(l.sellUsed?.refurbishCost || 0),
          statusLast: l.sellUsed?.statusLast || '',
          status: l.sellUsed?.statusLast || ''
        });
      }
      if (hasBuyUsed(l) && (includeAllStatuses || isSellContracted(l) || isSellInvoiced(l))) {
        const srcNorm = norm(l.buyUsed?.sourceType);
        const invoiced = isSellInvoiced(l);
        sales.push({
          id: l.id,
          contractDate: l.buyUsed?.contractDate || '',
          invoiceDate: l.buyUsed?.invoiceDate || '',
          firstContactDate: l.firstContactDate || '',
          contractMonth: l.buyUsed?.contractMonth || '',
          invoiceMonth: l.buyUsed?.invoiceMonth || '',
          companyName: l.companyName,
          showroom: l.showroom,
          tvbh: l.tvbh,
          customerName: l.customerName,
          phone: l.phone,
          carName: `${l.buyUsed?.brand || ''} ${l.buyUsed?.model || ''}`.trim(),
          version: l.buyUsed?.version || '',
          year: l.buyUsed?.year || '',
          vin: l.buyUsed?.vin || '',
          sourceType: l.buyUsed?.sourceType || '',
          isInternal: srcNorm.includes('NỘI BỘ') || (!srcNorm && formNorm.includes('NỘI BỘ')),
          isInvoiced: invoiced,
          invoicePrice: Number(l.buyUsed?.invoicePrice || 0),
          statusLast: l.buyUsed?.statusLast || '',
          status: invoiced ? 'ĐÃ XHĐ' : (l.buyUsed?.statusLast || '')
        });
      }
    });

    return { purchases, sales };
  }

  // ---------- 25-COLUMN EXECUTIVE REPORT ENGINE (MATCHING TEMPLATE) ----------
  function parseYMD(isoStr) {
    if (!isoStr || !String(isoStr).includes('-')) return null;
    const parts = String(isoStr).split('-');
    const y = Number(parts[0]);
    const m = Number(parts[1]);
    const d = Number(parts[2]);
    if (!y || !m) return null;
    return { y, m, d: d || 1 };
  }

  function ymCompare(ym, targetY, targetM) {
    if (!ym) return 999;
    return (ym.y * 12 + ym.m) - (targetY * 12 + targetM);
  }

  function ymdCompare(ym, targetY, targetM, targetD) {
    if (!ym) return 999;
    const a = ym.y * 10000 + ym.m * 100 + (ym.d || 1);
    const b = targetY * 10000 + targetM * 100 + (targetD || 31);
    return a - b;
  }

  function sumReportRows(rows, label, rowType) {
    const keys = [
      'prevBuyKhd', 'prevSellXhd',
      'carryGdtd', 'carryHdTon', 'carryCungUng',
      'tBuyKhqt', 'tBuyGdtd', 'tBuyKhd', 'tSellKhqt', 'tSellGdtd', 'tSellKhd', 'tSellXhd',
      'curBuyKhqt', 'curBuyGdtd', 'curBuyKhd', 'curSellKhqt', 'curSellGdtd', 'curSellKhd', 'curSellXhd',
      'tonKho', 'forecastBuy', 'forecastSell', 'internalMonth', 'internalYear'
    ];
    const out = { label, rowType: rowType || 'total' };
    keys.forEach((k) => {
      out[k] = rows.reduce((s, r) => s + Number(r[k] || 0), 0);
    });
    return out;
  }

  function buildInvoicedVinMap(leads) {
    const invoicedVinMap = new Map();
    (leads || []).forEach((l) => {
      if (!isSellInvoiced(l)) return;
      const invYm = parseYMD(l.buyUsed?.invoiceDate);
      const vin = norm(l.buyUsed?.vin);
      if (vin && invYm) invoicedVinMap.set(vin, invYm);
    });
    return invoicedVinMap;
  }

  function buildTargetForecastIndex(targets) {
    const byCoMonth = new Map();
    const entries = Object.entries(targets || {});
    for (let i = 0; i < entries.length; i++) {
      const k = entries[i][0];
      const val = entries[i][1];
      const srIdx = k.indexOf(':SR:');
      if (srIdx === -1) continue;
      const ymCo = k.slice(0, srIdx);
      const rest = k.slice(srIdx + 4);
      const parts = rest.split(':');
      if (parts.length < 3) continue;
      let arr = byCoMonth.get(ymCo);
      if (!arr) {
        arr = [];
        byCoMonth.set(ymCo, arr);
      }
      arr.push({
        srNorm: normSr(parts[0]),
        brandNorm: norm(parts[1]),
        modelNorm: norm(parts.slice(2).join(':')),
        forecastBuy: Number(val?.forecastBuy || 0),
        forecastSell: Number(val?.forecastSell || 0)
      });
    }
    return byCoMonth;
  }

  function getShowroomForecastSum(state, year, month, companyId, srName, targetIndex) {
    const prefix = `${year}-${month}:${companyId}`;
    const srNorm = normSr(srName);
    let hasEntries = false;
    let forecastBuy = 0;
    let forecastSell = 0;
    if (targetIndex) {
      const list = targetIndex.get(prefix) || [];
      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        if (item.srNorm !== srNorm) continue;
        hasEntries = true;
        forecastBuy += item.forecastBuy;
        forecastSell += item.forecastSell;
      }
      return { hasEntries, forecastBuy, forecastSell };
    }
    const fullPrefix = `${prefix}:SR:`;
    Object.entries(state.targets || {}).forEach(([k, val]) => {
      if (!k.startsWith(fullPrefix)) return;
      const rest = k.slice(fullPrefix.length);
      const parts = rest.split(':');
      if (parts.length < 3) return; // Must be showroom:brand:model
      if (normSr(parts[0]) !== srNorm) return;
      hasEntries = true;
      forecastBuy += Number(val?.forecastBuy || 0);
      forecastSell += Number(val?.forecastSell || 0);
    });
    return { hasEntries, forecastBuy, forecastSell };
  }

  function getCompanyModelForecast(state, year, month, companyId, brand, model, targetIndex) {
    const prefix = `${year}-${month}:${companyId}`;
    const bNorm = norm(brand);
    const mNorm = norm(model);
    let hasEntries = false;
    let forecastBuy = 0;
    let forecastSell = 0;
    if (targetIndex) {
      const list = targetIndex.get(prefix) || [];
      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        if (item.brandNorm === bNorm && item.modelNorm === mNorm) {
          hasEntries = true;
          forecastBuy += item.forecastBuy;
          forecastSell += item.forecastSell;
        }
      }
    } else {
      const fullPrefix = `${prefix}:SR:`;
      Object.entries(state.targets || {}).forEach(([k, val]) => {
        if (!k.startsWith(fullPrefix)) return;
        const rest = k.slice(fullPrefix.length);
        const parts = rest.split(':');
        if (parts.length < 3) return;
        const pBrand = parts[1];
        const pModel = parts.slice(2).join(':');
        if (norm(pBrand) === bNorm && norm(pModel) === mNorm) {
          hasEntries = true;
          forecastBuy += Number(val?.forecastBuy || 0);
          forecastSell += Number(val?.forecastSell || 0);
        }
      });
    }
    if (hasEntries) return { forecastBuy, forecastSell };
    const direct = (state.targets && state.targets[`${year}-${month}:${companyId}:${brand}:${model}`]) || {};
    return {
      forecastBuy: Number(direct.forecastBuy || 0),
      forecastSell: Number(direct.forecastSell || 0)
    };
  }

  function computeSingleReportRow(leadsSubset, state, year, month, refDay, scopeKey, label, rowType, sideFilter, opts) {
    const prevM = month === 1 ? 12 : month - 1;
    const prevY = month === 1 ? year - 1 : year;

    let prevBuyKhd = 0, prevSellXhd = 0;
    let carryGdtd = 0, carryHdTon = 0, carryCungUng = 0, tonKho = 0;
    let curBuyKhqt = 0, curBuyGdtd = 0, curBuyKhd = 0;
    let curSellKhqt = 0, curSellGdtd = 0, curSellKhd = 0, curSellXhd = 0;
    let internalMonth = 0, internalYear = 0;

    // Index invoiced VINs with their invoice YM (chỉ tính xe đã XHĐ hợp lệ, loại trừ FAIL)
    const invoicedVinMap = (opts && opts.invoicedVinMap) || buildInvoicedVinMap(state.leads);
    const targetIndex = opts && opts.targetIndex;

    const matchesSide = (sideObj) => {
      if (!sideFilter) return true;
      if (norm(sideObj?.brand) !== norm(sideFilter.brand)) return false;
      if (sideFilter.model) {
        return norm(sideObj?.reportGroup || sideObj?.model) === norm(sideFilter.model);
      }
      return true;
    };

    leadsSubset.forEach((l) => {
      const firstYm = parseYMD(l.firstContactDate);
      const formNorm = norm(l.transactionForm);
      const srcNorm = norm(l.buyUsed?.sourceType);
      const isInternalRow = srcNorm.includes('NỘI BỘ') || (!srcNorm && formNorm.includes('NỘI BỘ'));

      // 1. Thu mua (Chỉ tính xe mua ngoài/ký gửi — loại trừ xe nội bộ; KPI mua bắt buộc BOOKING + có ngày ký HĐ mua)
      if (hasSellUsed(l) && !formNorm.includes('NỘI BỘ') && matchesSide(l.sellUsed)) {
        const buyYm = isBuyBooked(l) ? parseYMD(l.sellUsed?.buyDate) : null;
        if (buyYm && buyYm.y === prevY && buyYm.m === prevM) {
          prevBuyKhd++;
        }
        // Cung ứng chuyển sang tháng M & Tồn kho đến ngày refDay/M:
        // Từ năm 2026 trở đi chỉ tính xe mua vào từ năm 2026 (2025 thiếu số khung) — đồng bộ 100% với Dashboard
        const minInvYear = year >= 2026 ? 2026 : 2000;
        if (buyYm && buyYm.y >= minInvYear) {
          const vin = norm(l.sellUsed?.vin);
          const sameLeadInvYm = (!vin && isSellInvoiced(l)) ? parseYMD(l.buyUsed?.invoiceDate) : null;
          const soldYm = vin ? invoicedVinMap.get(vin) : sameLeadInvYm;
          if (ymCompare(buyYm, year, month) < 0) {
            if (!soldYm || ymCompare(soldYm, year, month) >= 0) {
              carryCungUng++;
            }
          }
          if (ymdCompare(buyYm, year, month, refDay) <= 0) {
            if (!soldYm || ymdCompare(soldYm, year, month, refDay) > 0) {
              tonKho++;
            }
          }
        }
        // Lũy kế thực hiện tháng M đến ngày refDay (chỉ tính theo tình trạng tiếp xúc cuối)
        if (firstYm && firstYm.y === year && firstYm.m === month && firstYm.d <= refDay) {
          if (isBuyKhqt(l)) curBuyKhqt++;
          if (isBuyGdtd(l)) curBuyGdtd++;
        }
        if (buyYm && buyYm.y === year && buyYm.m === month && buyYm.d <= refDay) {
          curBuyKhd++;
        }
      }

      // 2. Bán ra (Xe QSD Nội bộ CHỈ thống kê ở 2 cột Nội bộ; Xe Mua ngoài tính vào các cột chính)
      // KPI bán ra CHỈ ghi nhận khi có Ngày/Tháng XHĐ; xe BOOKING có Ngày Ký HĐ nhưng chưa có Ngày XHĐ là Hợp đồng tồn
      if (hasBuyUsed(l) && matchesSide(l.buyUsed)) {
        const ctrYm = isSellContracted(l) ? parseYMD(l.buyUsed?.contractDate) : null;
        const invYm = isSellInvoiced(l) ? parseYMD(l.buyUsed?.invoiceDate) : null;

        if (isInternalRow) {
          if (invYm && invYm.y === year && invYm.m === month && invYm.d <= refDay) {
            internalMonth++;
          }
          if (invYm && invYm.y === year) {
            internalYear++;
          }
          return; // Không cộng xe QSD nội bộ vào các cột thực hiện chính
        }

        if (invYm && invYm.y === prevY && invYm.m === prevM) {
          prevSellXhd++;
        }
        // Còn lại chuyển sang tháng M (chỉ tính theo tình trạng tiếp xúc cuối)
        if (firstYm && ymCompare(firstYm, year, month) < 0) {
          if (norm(l.buyUsed?.statusLast).includes('GDTD') && !isSellContracted(l)) {
            carryGdtd++;
          }
        }
        if (ctrYm && ymCompare(ctrYm, year, month) < 0) {
          if (!invYm || ymCompare(invYm, year, month) >= 0) {
            carryHdTon++;
          }
        }

        // Lũy kế thực hiện tháng M đến ngày refDay (chỉ tính theo tình trạng tiếp xúc cuối)
        if (firstYm && firstYm.y === year && firstYm.m === month && firstYm.d <= refDay) {
          if (isSellKhqt(l)) curSellKhqt++;
          if (isSellGdtd(l)) curSellGdtd++;
        }
        if (ctrYm && ctrYm.y === year && ctrYm.m === month && ctrYm.d <= refDay) {
          curSellKhd++;
        }
        if (invYm && invYm.y === year && invYm.m === month && invYm.d <= refDay) {
          curSellXhd++;
        }
      }
    });

    const t = (state.targets && state.targets[`${year}-${month}:${scopeKey}`]) || {};
    const mIdx = Math.max(0, Math.min(11, Number(month) - 1));

    // Đồng bộ trực tiếp Chỉ tiêu tháng từ Kế hoạch năm (showroomPlans / annualPlans) để Real-time khớp 100% Kế hoạch
    let hasPlanSource = false;
    let planBuy = 0;
    let planSell = 0;

    if (scopeKey && scopeKey.includes(':SR:')) {
      const [coIdPart, srPart] = scopeKey.split(':SR:');
      const srPrefix = `${year}:${coIdPart}:`;
      const srNormTarget = normSr(srPart);
      let srHasFromDetail = false;
      Object.entries(state.showroomPlans || {}).forEach(([k, val]) => {
        if (!k.startsWith(srPrefix)) return;
        const pSr = k.slice(srPrefix.length).split(':')[0];
        if (normSr(pSr) !== srNormTarget) return;
        const b = Number(val.buy?.[mIdx] || 0);
        const s = Number(val.sell?.[mIdx] || 0);
        if (b > 0 || s > 0) srHasFromDetail = true;
        planBuy += b;
        planSell += s;
      });
      if (srHasFromDetail) {
        hasPlanSource = true;
      } else if (state.annualPlans && state.annualPlans[`${year}:${scopeKey}`]) {
        hasPlanSource = true;
        planBuy = Number(state.annualPlans[`${year}:${scopeKey}`].buy?.[mIdx] || 0);
        planSell = Number(state.annualPlans[`${year}:${scopeKey}`].sell?.[mIdx] || 0);
      }
    } else if (state.annualPlans && state.annualPlans[`${year}:${scopeKey}`]) {
      hasPlanSource = true;
      planBuy = Number(state.annualPlans[`${year}:${scopeKey}`].buy?.[mIdx] || 0);
      planSell = Number(state.annualPlans[`${year}:${scopeKey}`].sell?.[mIdx] || 0);
    }

    const tBuyKhd = hasPlanSource ? planBuy : Number(t.tBuyKhd || 0);
    const tBuyGdtd = hasPlanSource ? (planBuy * 2) : Number(t.tBuyGdtd || 0);
    const tBuyKhqt = hasPlanSource ? (planBuy * 4) : Number(t.tBuyKhqt || 0);
    const tSellXhd = hasPlanSource ? planSell : Number(t.tSellXhd || 0);
    const tSellKhd = hasPlanSource ? planSell : Number(t.tSellKhd || 0);
    const tSellGdtd = hasPlanSource ? (planSell * 2) : Number(t.tSellGdtd || 0);
    const tSellKhqt = hasPlanSource ? (planSell * 4) : Number(t.tSellKhqt || 0);

    let forecastBuy = Number(t.forecastBuy || 0);
    let forecastSell = Number(t.forecastSell || 0);
    if (scopeKey && scopeKey.includes(':SR:')) {
      const [coIdPart, srPart] = scopeKey.split(':SR:');
      const srSum = getShowroomForecastSum(state, year, month, coIdPart, srPart, targetIndex);
      if (srSum.hasEntries) {
        forecastBuy = srSum.forecastBuy;
        forecastSell = srSum.forecastSell;
      }
    } else if (rowType === 'model' && scopeKey && !scopeKey.startsWith('GROUP:') && sideFilter && sideFilter.brand && sideFilter.model) {
      const coIdPart = scopeKey.split(':')[0];
      const mSum = getCompanyModelForecast(state, year, month, coIdPart, sideFilter.brand, sideFilter.model, targetIndex);
      forecastBuy = mSum.forecastBuy;
      forecastSell = mSum.forecastSell;
    }

    return {
      label,
      scopeKey,
      rowType: rowType || 'item',
      prevBuyKhd, prevSellXhd,
      carryGdtd, carryHdTon, carryCungUng,
      tBuyKhqt,
      tBuyGdtd,
      tBuyKhd,
      tSellKhqt,
      tSellGdtd,
      tSellKhd,
      tSellXhd,
      curBuyKhqt, curBuyGdtd, curBuyKhd,
      curSellKhqt, curSellGdtd, curSellKhd, curSellXhd,
      tonKho,
      forecastBuy,
      forecastSell,
      internalMonth,
      internalYear
    };
  }

  const REPORT_MODELS_BY_BRAND = {
    KIA: ['Morning', 'Soluto', 'K3/Cerato', 'K5/Optima', 'Sonet', 'Seltos', 'CARENS', 'SPORTAGE', 'Sorento', 'Carnival', 'SEDONA', 'Xe Kia Khác'],
    MAZDA: ['Mazda 2', 'Mazda 3', 'Mazda 6', 'CX-3', 'CX-30', 'CX-5', 'CX-8', 'Xe Mazda Khác'],
    PEUGEOT: ['Peugeot 2008', 'Peugeot 3008', 'Peugeot 5008', 'Peugeot 408', 'TRAVELLER', 'Xe Peugeot khác'],
    BMW: ['3 Series', '4 Series', '5 SERIES', '7 SERIES', 'X3', 'X4', 'X5', 'X6', 'X7', 'Xe khác'],
    MINI: ['MINI']
  };

  function matchBrandModel(lead, brand, reportModel) {
    const bNorm = norm(brand);
    const mNorm = norm(reportModel);
    const otherLabels = new Set(['XE KIA KHÁC', 'XE MAZDA KHÁC', 'XE PEUGEOT KHÁC', 'XE KHÁC']);
    const knownSet = new Set((REPORT_MODELS_BY_BRAND[bNorm] || []).map((x) => norm(x)));

    const matchSide = (side) => {
      if (norm(side?.brand) !== bNorm) return false;
      const g = norm(side?.reportGroup || side?.model);
      if (g === mNorm) return true;
      if (otherLabels.has(mNorm) && (!g || !knownSet.has(g))) return true;
      return false;
    };
    return matchSide(lead.sellUsed) || matchSide(lead.buyUsed);
  }

  function buildBrandWithModels25(leadsSubset, state, year, month, refDay, scopePrefix, brand, opts) {
    const models = REPORT_MODELS_BY_BRAND[brand] || [brand];
    const skipModels = Boolean(opts && opts.skipModels);
    const modelRows = models.map((m) => {
      const mLeads = skipModels ? [] : leadsSubset.filter((l) => matchBrandModel(l, brand, m));
      return computeSingleReportRow(mLeads, state, year, month, refDay, `${scopePrefix}:${brand}:${m}`, m, 'model', { brand, model: m }, opts);
    });
    const brandLeads = leadsSubset.filter((l) => norm(l.sellUsed?.brand) === brand || norm(l.buyUsed?.brand) === brand);
    const brandDirect = computeSingleReportRow(brandLeads, state, year, month, refDay, `${scopePrefix}:${brand}`, brand, 'brand', { brand }, opts);
    // Sum targets/forecasts entered at model level up to brand if brand-level target is 0
    const sumModelTargets = sumReportRows(modelRows, brand, 'brand');
    ['tBuyKhqt', 'tBuyGdtd', 'tBuyKhd', 'tSellKhqt', 'tSellGdtd', 'tSellKhd', 'tSellXhd'].forEach((k) => {
      if (!brandDirect[k] && sumModelTargets[k]) brandDirect[k] = sumModelTargets[k];
    });
    ['forecastBuy', 'forecastSell'].forEach((k) => {
      if (sumModelTargets[k] > 0 || !brandDirect[k]) brandDirect[k] = sumModelTargets[k];
    });
    brandDirect.brand = brand;
    brandDirect.modelRows = skipModels ? [] : modelRows;
    return brandDirect;
  }

  function computeCompanyReport(state, companyId, year, month, refDay, opts) {
    const brands = state.masterData.brands || ['KIA', 'MAZDA', 'PEUGEOT', 'BMW', 'MINI'];
    const invoicedVinMap = (opts && opts.invoicedVinMap) || buildInvoicedVinMap(state.leads);
    const targetIndex = (opts && opts.targetIndex) || buildTargetForecastIndex(state.targets);
    const rowOpts = {
      invoicedVinMap,
      targetIndex,
      skipModels: Boolean(opts && opts.skipModels)
    };
    const coLeads = (opts && opts.leadsByCompany && opts.leadsByCompany.get(companyId))
      || state.leads.filter((l) => l.companyId === companyId);
    const co = (state.companies || []).find((c) => c.id === companyId);

    const brandRows = brands.map((b) => buildBrandWithModels25(coLeads, state, year, month, refDay, companyId, b, rowOpts));
    const totalRow = sumReportRows(brandRows, 'TỔNG', 'grand-total');

    if (opts && opts.skipShowrooms) {
      return { brandRows, totalRow, showroomRows: [], totalShowrooms: totalRow };
    }

    const showrooms = (co && Array.isArray(co.showrooms) && co.showrooms.length) ? co.showrooms : [];
    const srNormSet = new Set(showrooms.map(normSr));
    const showroomRows = showrooms.map((sr) => {
      const targetNorm = normSr(sr);
      const srLeads = coLeads.filter((l) => normSr(l.showroom) === targetNorm);
      return computeSingleReportRow(srLeads, state, year, month, refDay, `${companyId}:SR:${sr}`, sr, 'company', null, rowOpts);
    });
    const unmatchedLeads = coLeads.filter((l) => !srNormSet.has(normSr(l.showroom)));
    if (unmatchedLeads.length > 0) {
      const otherRow = computeSingleReportRow(unmatchedLeads, state, year, month, refDay, `${companyId}:SR:OTHER`, 'Showroom khác / Chưa phân SR', 'company', null, rowOpts);
      const hasAny = ['prevBuyKhd', 'prevSellXhd', 'carryGdtd', 'carryHdTon', 'carryCungUng', 'curBuyKhqt', 'curBuyGdtd', 'curBuyKhd', 'curSellKhqt', 'curSellGdtd', 'curSellKhd', 'curSellXhd', 'tonKho', 'internalMonth', 'internalYear'].some((k) => Number(otherRow[k] || 0) > 0);
      if (hasAny) showroomRows.push(otherRow);
    }
    const totalShowrooms = sumReportRows(showroomRows, co ? `TỔNG ${co.name}` : 'TỔNG SHOWROOM', 'grand-total');

    return { brandRows, totalRow, showroomRows, totalShowrooms };
  }

  function computeGroupReport(state, year, month, refDay, regionFilter, opts) {
    const brands = state.masterData.brands || ['KIA', 'MAZDA', 'PEUGEOT', 'BMW', 'MINI'];
    const targetOnlyFields = ['tBuyKhqt', 'tBuyGdtd', 'tBuyKhd', 'tSellKhqt', 'tSellGdtd', 'tSellKhd', 'tSellXhd'];
    const forecastFields = ['forecastBuy', 'forecastSell'];
    const mIdx = Math.max(0, Math.min(11, Number(month) - 1));
    const invoicedVinMap = (opts && opts.invoicedVinMap) || buildInvoicedVinMap(state.leads);
    const targetIndex = (opts && opts.targetIndex) || buildTargetForecastIndex(state.targets);
    let leadsByCompany = opts && opts.leadsByCompany;
    if (!leadsByCompany) {
      leadsByCompany = new Map();
      (state.leads || []).forEach((l) => {
        let arr = leadsByCompany.get(l.companyId);
        if (!arr) {
          arr = [];
          leadsByCompany.set(l.companyId, arr);
        }
        arr.push(l);
      });
    }
    const rowOpts = {
      invoicedVinMap,
      targetIndex,
      leadsByCompany,
      skipModels: Boolean(opts && opts.skipModels)
    };
    const scopedCompanies = regionFilter
      ? state.companies.filter((c) => c.region === regionFilter)
      : state.companies;
    const scopedCoIds = new Set(scopedCompanies.map((c) => c.id));
    const scopedLeads = regionFilter
      ? state.leads.filter((l) => scopedCoIds.has(l.companyId))
      : state.leads;
    const scopePrefix = regionFilter ? (regionFilter === 'PHÍA BẮC' ? 'REGION_NORTH' : 'REGION_SOUTH') : 'GROUP';

    const hasAnnualPlanData = (key) => {
      const p = state.annualPlans && state.annualPlans[key];
      return Boolean(p && ((p.buy || []).some((v) => Number(v) > 0) || (p.sell || []).some((v) => Number(v) > 0)));
    };

    const brandRows = brands.map((b) => {
      const row = buildBrandWithModels25(scopedLeads, state, year, month, refDay, scopePrefix, b, rowOpts);
      const hasGroupBrandPlan = !regionFilter && hasAnnualPlanData(`${year}:GROUP:${b}`);

      // Aggregate each model row across scoped companies ONLY when GROUP plan is absent (giữ nguyên Kế hoạch năm đồng bộ từ annualPlans)
      if (Array.isArray(row.modelRows)) {
        row.modelRows.forEach((mr) => {
          const hasGroupModelPlan = !regionFilter && hasAnnualPlanData(`${year}:GROUP:${b}:${mr.label}`);
          const directM = (state.targets && state.targets[`${year}-${month}:${scopePrefix}:${b}:${mr.label}`]) || {};
          if (!hasGroupModelPlan && !hasGroupBrandPlan) {
            targetOnlyFields.forEach((k) => {
              if (!directM[k]) {
                let sumM = 0;
                scopedCompanies.forEach((c) => {
                  const cp = state.annualPlans && state.annualPlans[`${year}:${c.id}:${b}:${mr.label}`];
                  if (cp) {
                    const pb = Number(cp.buy?.[mIdx] || 0);
                    const ps = Number(cp.sell?.[mIdx] || 0);
                    if (k === 'tBuyKhd') sumM += pb;
                    else if (k === 'tBuyGdtd') sumM += pb * 2;
                    else if (k === 'tBuyKhqt') sumM += pb * 4;
                    else if (k === 'tSellXhd' || k === 'tSellKhd') sumM += ps;
                    else if (k === 'tSellGdtd') sumM += ps * 2;
                    else if (k === 'tSellKhqt') sumM += ps * 4;
                  } else {
                    const cm = (state.targets && state.targets[`${year}-${month}:${c.id}:${b}:${mr.label}`]) || {};
                    sumM += Number(cm[k] || 0);
                  }
                });
                mr[k] = sumM;
              }
            });
          }
          // Dự kiến TH luôn cộng dồn từ các Công ty (bao gồm nhập theo Showroom + Dòng xe) nếu chưa nhập trực tiếp
          forecastFields.forEach((k) => {
            if (!directM[k]) {
              let sumF = 0;
              scopedCompanies.forEach((c) => {
                const cm = getCompanyModelForecast(state, year, month, c.id, b, mr.label, targetIndex);
                sumF += Number(cm[k] || 0);
              });
              mr[k] = sumF;
            }
          });
        });
      }

      // Aggregate brand row: nếu đã có Kế hoạch năm ở GROUP:brand thì giữ nguyên để khớp 100% Kế hoạch năm
      const directB = (state.targets && state.targets[`${year}-${month}:${scopePrefix}:${b}`]) || {};
      const sumModels = sumReportRows(row.modelRows || [], b, 'brand');
      if (!hasGroupBrandPlan) {
        targetOnlyFields.forEach((k) => {
          if (directB[k]) {
            row[k] = Number(directB[k]);
          } else {
            let sumCoBrand = 0;
            scopedCompanies.forEach((c) => {
              const cp = state.annualPlans && state.annualPlans[`${year}:${c.id}:${b}`];
              if (cp) {
                const pb = Number(cp.buy?.[mIdx] || 0);
                const ps = Number(cp.sell?.[mIdx] || 0);
                if (k === 'tBuyKhd') sumCoBrand += pb;
                else if (k === 'tBuyGdtd') sumCoBrand += pb * 2;
                else if (k === 'tBuyKhqt') sumCoBrand += pb * 4;
                else if (k === 'tSellXhd' || k === 'tSellKhd') sumCoBrand += ps;
                else if (k === 'tSellGdtd') sumCoBrand += ps * 2;
                else if (k === 'tSellKhqt') sumCoBrand += ps * 4;
                return;
              }
              const cb = (state.targets && state.targets[`${year}-${month}:${c.id}:${b}`]) || {};
              if (cb[k]) {
                sumCoBrand += Number(cb[k]);
              } else {
                const models = REPORT_MODELS_BY_BRAND[b] || [b];
                models.forEach((m) => {
                  const cm = (state.targets && state.targets[`${year}-${month}:${c.id}:${b}:${m}`]) || {};
                  sumCoBrand += Number(cm[k] || 0);
                });
              }
            });
            row[k] = sumCoBrand || sumModels[k] || 0;
          }
        });
      }
      forecastFields.forEach((k) => {
        if (directB[k]) {
          row[k] = Number(directB[k]);
        } else {
          let sumCoF = 0;
          scopedCompanies.forEach((c) => {
            const models = REPORT_MODELS_BY_BRAND[b] || [b];
            let sumCoModels = 0;
            models.forEach((m) => {
              const cm = getCompanyModelForecast(state, year, month, c.id, b, m, targetIndex);
              sumCoModels += Number(cm[k] || 0);
            });
            if (sumCoModels > 0) {
              sumCoF += sumCoModels;
            } else {
              const cb = (state.targets && state.targets[`${year}-${month}:${c.id}:${b}`]) || {};
              sumCoF += Number(cb[k] || 0);
            }
          });
          row[k] = sumCoF || sumModels[k] || 0;
        }
      });

      return row;
    });
    const totalBrands = sumReportRows(brandRows, 'TỔNG', 'subtotal');

    // Bottom section: North (10) & South (11)
    function buildCompanyRow(co) {
      const coReport = computeCompanyReport(state, co.id, year, month, refDay, {
        invoicedVinMap,
        targetIndex,
        leadsByCompany,
        skipShowrooms: true,
        skipModels: Boolean(opts && opts.skipModels)
      });
      const tRow = { ...coReport.totalRow, label: co.name, companyId: co.id, scopeKey: `${co.id}:ALL`, rowType: 'company' };
      const directT = (state.targets && state.targets[`${year}-${month}:${co.id}:ALL`]) || {};

      // Đồng bộ trực tiếp Chỉ tiêu tháng từ Kế hoạch năm của công ty (annualPlans['YYYY:CO-XX:ALL'])
      if (hasAnnualPlanData(`${year}:${co.id}:ALL`)) {
        const coPlan = state.annualPlans[`${year}:${co.id}:ALL`];
        const pb = Number(coPlan.buy?.[mIdx] || 0);
        const ps = Number(coPlan.sell?.[mIdx] || 0);
        tRow.tBuyKhd = pb;
        tRow.tBuyGdtd = pb * 2;
        tRow.tBuyKhqt = pb * 4;
        tRow.tSellXhd = ps;
        tRow.tSellKhd = ps;
        tRow.tSellGdtd = ps * 2;
        tRow.tSellKhqt = ps * 4;
      } else if (!tRow.tBuyKhd && !tRow.tSellXhd && (directT.tBuyKhd || directT.tSellXhd)) {
        tRow.tBuyKhqt = Number(directT.tBuyKhqt || tRow.tBuyKhqt);
        tRow.tBuyGdtd = Number(directT.tBuyGdtd || tRow.tBuyGdtd);
        tRow.tBuyKhd = Number(directT.tBuyKhd || tRow.tBuyKhd);
        tRow.tSellKhqt = Number(directT.tSellKhqt || tRow.tSellKhqt);
        tRow.tSellGdtd = Number(directT.tSellGdtd || tRow.tSellGdtd);
        tRow.tSellKhd = Number(directT.tSellKhd || tRow.tSellKhd);
        tRow.tSellXhd = Number(directT.tSellXhd || tRow.tSellXhd);
      }

      if (directT.forecastBuy) tRow.forecastBuy = Number(directT.forecastBuy);
      if (directT.forecastSell) tRow.forecastSell = Number(directT.forecastSell);
      return tRow;
    }

    const northRows = (!regionFilter || regionFilter === 'PHÍA BẮC')
      ? state.companies.filter((c) => c.region === 'PHÍA BẮC').map(buildCompanyRow)
      : [];
    const totalNorth = sumReportRows(northRows, 'TỔNG PHÍA BẮC', 'region-total');

    const southRows = (!regionFilter || regionFilter === 'PHÍA NAM')
      ? state.companies.filter((c) => c.region === 'PHÍA NAM').map(buildCompanyRow)
      : [];
    const totalSouth = sumReportRows(southRows, 'TỔNG PHÍA NAM', 'region-total');

    // Khi xem theo Miền (REGION_ADMIN), nếu chỉ tiêu theo Thương hiệu chưa tách riêng theo Miền thì đồng bộ tổng chỉ tiêu từ tổng các Công ty trong Miền
    if (regionFilter) {
      const regTotal = regionFilter === 'PHÍA BẮC' ? totalNorth : totalSouth;
      if (!totalBrands.tBuyKhd && regTotal.tBuyKhd) {
        totalBrands.tBuyKhd = regTotal.tBuyKhd;
        totalBrands.tBuyGdtd = regTotal.tBuyGdtd;
        totalBrands.tBuyKhqt = regTotal.tBuyKhqt;
      }
      if (!totalBrands.tSellXhd && regTotal.tSellXhd) {
        totalBrands.tSellXhd = regTotal.tSellXhd;
        totalBrands.tSellKhd = regTotal.tSellKhd;
        totalBrands.tSellGdtd = regTotal.tSellGdtd;
        totalBrands.tSellKhqt = regTotal.tSellKhqt;
      }
    }

    return { brandRows, totalBrands, northRows, totalNorth, southRows, totalSouth };
  }

  // ---------- ANNUAL PLAN & ACTUAL 12-MONTH TABLES (Q1..Q4 + FULL YEAR) ----------
  // Lưu ý quy tắc: Bảng THỰC HIỆN chỉ tính XE MUA NGOÀI và trạng thái ĐÃ XHĐ (với bán) / mua ngoài (với mua)
  function emptyAnnualRow(label, scopeKey, rowType) {
    return {
      label,
      scopeKey,
      rowType: rowType || 'item',
      buy: Array(12).fill(0),
      sell: Array(12).fill(0)
    };
  }

  function sumAnnualRows(rows, label, rowType) {
    const out = emptyAnnualRow(label, '', rowType || 'total');
    rows.forEach((r) => {
      for (let i = 0; i < 12; i++) {
        out.buy[i] += Number(r.buy[i] || 0);
        out.sell[i] += Number(r.sell[i] || 0);
      }
    });
    return out;
  }

  function isExternalPurchaseLead(l) {
    if (!hasSellUsed(l)) return false;
    const form = norm(l.transactionForm);
    // Loại trừ xe thanh lý / xe nội bộ
    if (form.includes('NỘI BỘ')) return false;
    return isBuyBooked(l);
  }

  function isExternalInvoicedSaleLead(l) {
    if (!hasBuyUsed(l)) return false;
    const src = norm(l.buyUsed?.sourceType);
    const form = norm(l.transactionForm);
    // Chỉ tính XE MUA NGOÀI và ĐÃ XHĐ (bắt buộc có Ngày/Tháng XHĐ, không tính HĐ tồn)
    if (src.includes('NỘI BỘ') || (!src && form.includes('NỘI BỘ'))) return false;
    if (src && !src.includes('MUA NGOÀI')) return false;
    return isSellInvoiced(l);
  }

  function computeActualAnnualRow(leadsSubset, year, label, scopeKey, rowType, sideFilter) {
    const row = emptyAnnualRow(label, scopeKey, rowType);
    const matchesSide = (sideObj) => {
      if (!sideFilter) return true;
      if (norm(sideObj?.brand) !== norm(sideFilter.brand)) return false;
      if (sideFilter.model) {
        return norm(sideObj?.reportGroup || sideObj?.model) === norm(sideFilter.model);
      }
      return true;
    };
    leadsSubset.forEach((l) => {
      if (isExternalPurchaseLead(l) && matchesSide(l.sellUsed)) {
        // KPI mua vào: chỉ ghi nhận đúng tháng của Ngày ký HĐ mua vào (buyDate)
        const buyYm = parseYMD(l.sellUsed?.buyDate);
        if (buyYm && buyYm.y === year && buyYm.m >= 1 && buyYm.m <= 12) {
          row.buy[buyYm.m - 1]++;
        }
      }
      if (isExternalInvoicedSaleLead(l) && matchesSide(l.buyUsed)) {
        // KPI bán ra: chỉ ghi nhận đúng tháng của Ngày xuất hóa đơn (invoiceDate)
        const invYm = parseYMD(l.buyUsed?.invoiceDate);
        if (invYm && invYm.y === year && invYm.m >= 1 && invYm.m <= 12) {
          row.sell[invYm.m - 1]++;
        }
      }
    });
    return row;
  }

  function computePlanRow(state, year, label, scopeKey, rowType) {
    const p = (state.annualPlans && state.annualPlans[`${year}:${scopeKey}`]) || { buy: Array(12).fill(0), sell: Array(12).fill(0) };
    return {
      label,
      scopeKey,
      rowType: rowType || 'item',
      buy: p.buy.map((x) => Number(x || 0)),
      sell: p.sell.map((x) => Number(x || 0))
    };
  }

  function buildAnnualBrandWithModelsPlan(state, year, scopePrefix, brand) {
    const models = REPORT_MODELS_BY_BRAND[brand] || [brand];
    const modelRows = models.map((m) => computePlanRow(state, year, m, `${scopePrefix}:${brand}:${m}`, 'model'));
    const direct = computePlanRow(state, year, brand, `${scopePrefix}:${brand}`, 'brand');
    const hasDirect = direct.buy.some((v) => v > 0) || direct.sell.some((v) => v > 0);
    const row = hasDirect ? direct : sumAnnualRows(modelRows, brand, 'brand');
    row.scopeKey = `${scopePrefix}:${brand}`;
    row.brand = brand;
    row.modelRows = modelRows;
    return row;
  }

  function buildAnnualBrandWithModelsActual(leadsSubset, year, scopePrefix, brand) {
    const models = REPORT_MODELS_BY_BRAND[brand] || [brand];
    const modelRows = models.map((m) => {
      const mLeads = leadsSubset.filter((l) => matchBrandModel(l, brand, m));
      return computeActualAnnualRow(mLeads, year, m, `${scopePrefix}:${brand}:${m}`, 'model', { brand, model: m });
    });
    const bLeads = leadsSubset.filter((l) => norm(l.sellUsed?.brand) === brand || norm(l.buyUsed?.brand) === brand);
    const row = computeActualAnnualRow(bLeads, year, brand, `${scopePrefix}:${brand}`, 'brand', { brand });
    row.brand = brand;
    row.modelRows = modelRows;
    return row;
  }

  function computeAnnualTables(state, year, companyIdOrNull, regionFilter) {
    const brands = state.masterData.brands || ['KIA', 'MAZDA', 'PEUGEOT', 'BMW', 'MINI'];

    if (companyIdOrNull) {
      const coLeads = state.leads.filter((l) => l.companyId === companyIdOrNull);
      const co = (state.companies || []).find((c) => c.id === companyIdOrNull);
      const showrooms = (co && Array.isArray(co.showrooms) && co.showrooms.length) ? co.showrooms : [];
      const srNormSet = new Set(showrooms.map(normSr));

      const planBrands = brands.map((b) => buildAnnualBrandWithModelsPlan(state, year, companyIdOrNull, b));
      const planTotal = sumAnnualRows(planBrands, 'TỔNG', 'grand-total');

      // Plan per Showroom (summed from state.showroomPlans, falling back to direct annualPlans[year:co:SR:sr])
      const prefix = `${year}:${companyIdOrNull}:`;
      const planShowroomRows = showrooms.map((sr) => {
        const row = emptyAnnualRow(sr, `${companyIdOrNull}:SR:${sr}`, 'company');
        const srKeyNorm = normSr(sr);
        Object.entries(state.showroomPlans || {}).forEach(([k, val]) => {
          if (!k.startsWith(prefix)) return;
          const srPart = k.slice(prefix.length).split(':')[0];
          if (normSr(srPart) !== srKeyNorm) return;
          for (let m = 0; m < 12; m++) {
            row.buy[m] += Number(val.buy?.[m] || 0);
            row.sell[m] += Number(val.sell?.[m] || 0);
          }
        });
        const hasSrPlan = row.buy.some((v) => v > 0) || row.sell.some((v) => v > 0);
        if (!hasSrPlan) {
          const direct = computePlanRow(state, year, sr, `${companyIdOrNull}:SR:${sr}`, 'company');
          row.buy = direct.buy;
          row.sell = direct.sell;
        }
        return row;
      });
      const planTotalShowrooms = sumAnnualRows(planShowroomRows, co ? `TỔNG ${co.name}` : 'TỔNG SHOWROOM', 'grand-total');

      const actualBrands = brands.map((b) => buildAnnualBrandWithModelsActual(coLeads, year, companyIdOrNull, b));
      const actualTotal = sumAnnualRows(actualBrands, 'TỔNG', 'grand-total');

      // Actual per Showroom
      const actualShowroomRows = showrooms.map((sr) => {
        const targetNorm = normSr(sr);
        const srLeads = coLeads.filter((l) => normSr(l.showroom) === targetNorm);
        return computeActualAnnualRow(srLeads, year, sr, `${companyIdOrNull}:SR:${sr}`, 'company');
      });
      const unmatchedLeads = coLeads.filter((l) => !srNormSet.has(normSr(l.showroom)));
      if (unmatchedLeads.length > 0) {
        const otherRow = computeActualAnnualRow(unmatchedLeads, year, 'Showroom khác / Chưa phân SR', `${companyIdOrNull}:SR:OTHER`, 'company');
        if (otherRow.buy.some((v) => v > 0) || otherRow.sell.some((v) => v > 0)) {
          actualShowroomRows.push(otherRow);
        }
      }
      const actualTotalShowrooms = sumAnnualRows(actualShowroomRows, co ? `TỔNG ${co.name}` : 'TỔNG SHOWROOM', 'grand-total');

      return {
        isGroup: false,
        plan: { brandRows: planBrands, totalBrands: planTotal, showroomRows: planShowroomRows, totalShowrooms: planTotalShowrooms },
        actual: { brandRows: actualBrands, totalBrands: actualTotal, showroomRows: actualShowroomRows, totalShowrooms: actualTotalShowrooms }
      };
    }

    // Group / Region level: Top = 5 brands (with modelRows), Bottom = North (10) &/or South (11)
    const scopedCompanies = regionFilter
      ? state.companies.filter((c) => c.region === regionFilter)
      : state.companies;
    const scopedCoIds = new Set(scopedCompanies.map((c) => c.id));
    const scopedLeads = regionFilter
      ? state.leads.filter((l) => scopedCoIds.has(l.companyId))
      : state.leads;

    const planNorth = (!regionFilter || regionFilter === 'PHÍA BẮC')
      ? state.companies.filter((c) => c.region === 'PHÍA BẮC').map((c) => {
          const direct = computePlanRow(state, year, c.name, `${c.id}:ALL`, 'company');
          const hasDirect = direct.buy.some((v) => v > 0) || direct.sell.some((v) => v > 0);
          if (hasDirect) return direct;
          const bRows = brands.map((b) => buildAnnualBrandWithModelsPlan(state, year, c.id, b));
          const summed = sumAnnualRows(bRows, c.name, 'company');
          summed.scopeKey = `${c.id}:ALL`;
          return summed;
        })
      : [];
    const planTotalNorth = sumAnnualRows(planNorth, 'TỔNG PHÍA BẮC', 'region-total');

    const planSouth = (!regionFilter || regionFilter === 'PHÍA NAM')
      ? state.companies.filter((c) => c.region === 'PHÍA NAM').map((c) => {
          const direct = computePlanRow(state, year, c.name, `${c.id}:ALL`, 'company');
          const hasDirect = direct.buy.some((v) => v > 0) || direct.sell.some((v) => v > 0);
          if (hasDirect) return direct;
          const bRows = brands.map((b) => buildAnnualBrandWithModelsPlan(state, year, c.id, b));
          const summed = sumAnnualRows(bRows, c.name, 'company');
          summed.scopeKey = `${c.id}:ALL`;
          return summed;
        })
      : [];
    const planTotalSouth = sumAnnualRows(planSouth, 'TỔNG PHÍA NAM', 'region-total');

    const planBrands = brands.map((b) => {
      const row = !regionFilter
        ? buildAnnualBrandWithModelsPlan(state, year, 'GROUP', b)
        : buildAnnualBrandWithModelsPlan(state, year, regionFilter === 'PHÍA BẮC' ? 'REGION_NORTH' : 'REGION_SOUTH', b);
      const hasDirect = row.buy.some((v) => v > 0) || row.sell.some((v) => v > 0);
      if (!hasDirect) {
        const cRows = scopedCompanies.map((c) => buildAnnualBrandWithModelsPlan(state, year, c.id, b));
        const summed = sumAnnualRows(cRows, b, 'brand');
        summed.scopeKey = `${regionFilter ? (regionFilter === 'PHÍA BẮC' ? 'REGION_NORTH' : 'REGION_SOUTH') : 'GROUP'}:${b}`;
        summed.brand = b;
        summed.modelRows = row.modelRows.map((mr, mIdx) => {
          const modelSum = sumAnnualRows(cRows.map((cr) => cr.modelRows[mIdx]), mr.label, 'model');
          modelSum.scopeKey = mr.scopeKey;
          return modelSum;
        });
        return summed;
      }
      return row;
    });
    const planTotalBrands = sumAnnualRows(planBrands, 'TỔNG', 'subtotal');

    const actualBrands = brands.map((b) => buildAnnualBrandWithModelsActual(scopedLeads, year, regionFilter ? 'REGION' : 'GROUP', b));
    const actualTotalBrands = sumAnnualRows(actualBrands, 'TỔNG', 'subtotal');

    const actualNorth = (!regionFilter || regionFilter === 'PHÍA BẮC')
      ? state.companies.filter((c) => c.region === 'PHÍA BẮC').map((c) => {
          const cLeads = state.leads.filter((l) => l.companyId === c.id);
          return computeActualAnnualRow(cLeads, year, c.name, `${c.id}:ALL`, 'company');
        })
      : [];
    const actualTotalNorth = sumAnnualRows(actualNorth, 'TỔNG PHÍA BẮC', 'region-total');

    const actualSouth = (!regionFilter || regionFilter === 'PHÍA NAM')
      ? state.companies.filter((c) => c.region === 'PHÍA NAM').map((c) => {
          const cLeads = state.leads.filter((l) => l.companyId === c.id);
          return computeActualAnnualRow(cLeads, year, c.name, `${c.id}:ALL`, 'company');
        })
      : [];
    const actualTotalSouth = sumAnnualRows(actualSouth, 'TỔNG PHÍA NAM', 'region-total');

    return {
      isGroup: true,
      plan: { brandRows: planBrands, totalBrands: planTotalBrands, northRows: planNorth, totalNorth: planTotalNorth, southRows: planSouth, totalSouth: planTotalSouth },
      actual: { brandRows: actualBrands, totalBrands: actualTotalBrands, northRows: actualNorth, totalNorth: actualTotalNorth, southRows: actualSouth, totalSouth: actualTotalSouth }
    };
  }

  // ---------- DASHBOARD: GROSS PROFIT BY BRAND & DETAILED INVENTORY ----------
  function computeGrossProfitByBrand(allLeads, scopedLeads, brands) {
    const gp = computeGrossProfitReport(allLeads, scopedLeads);
    const brandList = brands || ['KIA', 'MAZDA', 'PEUGEOT', 'BMW', 'MINI'];
    const map = new Map();
    brandList.forEach((b) => {
      map.set(b, { brand: b, soldCount: 0, revenue: 0, cost: 0, grossProfit: 0 });
    });

    gp.rows.forEach((r) => {
      const lead = scopedLeads.find((l) => l.id === r.id);
      const b = norm(lead?.buyUsed?.brand || '') || 'KHÁC';
      if (!map.has(b)) map.set(b, { brand: b, soldCount: 0, revenue: 0, cost: 0, grossProfit: 0 });
      const item = map.get(b);
      item.soldCount++;
      if (r.revenue > 0 && r.hasCostData) {
        item.revenue += r.revenue;
        item.cost += r.totalCost;
        item.grossProfit += r.grossProfit;
      }
    });

    const byBrand = Array.from(map.values()).map((it) => ({
      ...it,
      marginPct: it.revenue > 0 && it.cost > 0 ? (it.grossProfit / it.revenue) * 100 : 0
    }));

    return { summary: gp.summary, byBrand };
  }

  function computeInventoryCars(allLeads, scopedLeads, refDateIso) {
    const refTime = refDateIso ? new Date(refDateIso + 'T00:00:00').getTime() : Date.now();
    const refYm = parseYMD(refDateIso);
    // Index invoiced VINs with their invoice date (đồng bộ 100% logic với Báo cáo 25 cột)
    const invoicedVinMap = new Map();
    allLeads.forEach((l) => {
      if (!isSellInvoiced(l)) return;
      const vin = norm(l.buyUsed?.vin);
      const invYm = parseYMD(l.buyUsed?.invoiceDate);
      if (vin && invYm) invoicedVinMap.set(vin, invYm);
    });

    const cars = [];
    scopedLeads.forEach((l) => {
      if (!isExternalPurchaseLead(l)) return;
      const s = l.sellUsed || {};
      const buyDate = s.buyDate || '';
      const buyYm = parseYMD(buyDate);
      // Chỉ lấy tồn kho các xe mua vào từ năm 2026 trở đi (và đã mua đến ngày refDateIso)
      if (!buyYm || buyYm.y < 2026) return;
      if (refYm && ymdCompare(buyYm, refYm.y, refYm.m, refYm.d) > 0) return;

      const vin = norm(s.vin);
      const sameLeadInvYm = (!vin && isSellInvoiced(l)) ? parseYMD(l.buyUsed?.invoiceDate) : null;
      const soldYm = vin ? invoicedVinMap.get(vin) : sameLeadInvYm;
      // Loại bỏ nếu xe đã XHĐ bán ra tại hoặc trước ngày refDateIso
      if (soldYm && (!refYm || ymdCompare(soldYm, refYm.y, refYm.m, refYm.d) <= 0)) return;

      let daysInStock = 0;
      if (buyDate) {
        const buyTime = new Date(buyDate + 'T00:00:00').getTime();
        if (!Number.isNaN(buyTime)) {
          daysInStock = Math.max(0, Math.floor((refTime - buyTime) / 86400000));
        }
      }

      cars.push({
        id: l.id,
        companyName: l.companyName,
        showroom: l.showroom,
        brand: s.brand || '—',
        model: s.model || '—',
        version: s.version || '—',
        color: s.color || '',
        year: s.year || '—',
        vin: s.vin || '—',
        buyDate: buyDate || '—',
        buyPrice: Number(s.buyPrice || 0),
        refurbishCost: Number(s.refurbishCost || 0),
        daysInStock
      });
    });

    cars.sort((a, b) => b.daysInStock - a.daysInStock);
    const totalCapital = cars.reduce((sum, c) => sum + c.buyPrice + c.refurbishCost, 0);
    return { cars, count: cars.length, totalCapital };
  }

  function computeDashboardAllMonths(state, year, isAdmin, companyId, regionFilter) {
    const invoicedVinMap = buildInvoicedVinMap(state.leads);
    const targetIndex = buildTargetForecastIndex(state.targets);
    const leadsByCompany = new Map();
    (state.leads || []).forEach((l) => {
      let arr = leadsByCompany.get(l.companyId);
      if (!arr) {
        arr = [];
        leadsByCompany.set(l.companyId, arr);
      }
      arr.push(l);
    });
    const opts = { invoicedVinMap, targetIndex, leadsByCompany, skipModels: true };

    const monthly = [];
    for (let m = 1; m <= 12; m++) {
      monthly.push(isAdmin
        ? computeGroupReport(state, year, m, 31, regionFilter, opts)
        : computeCompanyReport(state, companyId, year, m, 31, opts));
    }

    const sumFieldList = (rows, label, rowType) => {
      const out = sumReportRows(rows, label, rowType);
      return out;
    };

    const mergeRowAcrossYear = (getRowFn, prevYearRow) => {
      const rows = monthly.map(getRowFn);
      const out = sumReportRows(rows, rows[0]?.label || '', rows[0]?.rowType || 'item');
      out.brand = rows[0]?.brand;
      out.companyId = rows[0]?.companyId;
      out.scopeKey = rows[0]?.scopeKey;
      // Full-year inventory & internalYear are year-end values from month 12, not 12x sum
      out.tonKho = Number(rows[11]?.tonKho || 0);
      out.internalYear = Number(rows[11]?.internalYear || 0);
      out.internalMonth = out.internalYear;
      if (prevYearRow) {
        out.prevBuyKhd = prevYearRow.curBuyKhd;
        out.prevSellXhd = prevYearRow.curSellXhd;
      }
      return out;
    };

    // Compute previous year totals in a single pass over scoped leads (only curBuyKhd & curSellXhd are needed)
    const prevY = year - 1;
    const brands = state.masterData.brands || ['KIA', 'MAZDA', 'PEUGEOT', 'BMW', 'MINI'];
    const brandSet = new Set(brands.map((b) => norm(b)));
    const prevBrandBuy = new Map();
    const prevBrandSell = new Map();
    const prevCoBuy = new Map();
    const prevCoSell = new Map();
    const prevSrBuy = new Map();
    const prevSrSell = new Map();
    let prevSrOtherBuy = 0;
    let prevSrOtherSell = 0;

    let scopedLeads = [];
    let srNormSet = null;
    if (isAdmin) {
      if (regionFilter) {
        const regCoIds = new Set((state.companies || []).filter((c) => c.region === regionFilter).map((c) => c.id));
        scopedLeads = (state.leads || []).filter((l) => regCoIds.has(l.companyId));
      } else {
        scopedLeads = state.leads || [];
      }
    } else {
      scopedLeads = leadsByCompany.get(companyId) || [];
      const co = (state.companies || []).find((c) => c.id === companyId);
      const showrooms = (co && Array.isArray(co.showrooms) && co.showrooms.length) ? co.showrooms : [];
      srNormSet = new Set(showrooms.map(normSr));
    }

    for (let i = 0; i < scopedLeads.length; i++) {
      const l = scopedLeads[i];
      const formNorm = norm(l.transactionForm);
      if (hasSellUsed(l) && !formNorm.includes('NỘI BỘ') && isBuyBooked(l)) {
        const buyYm = parseYMD(l.sellUsed?.buyDate);
        if (buyYm && buyYm.y === prevY && buyYm.m >= 1 && buyYm.m <= 12 && buyYm.d >= 1 && buyYm.d <= 31) {
          const bNorm = norm(l.sellUsed?.brand);
          if (brandSet.has(bNorm)) {
            prevBrandBuy.set(bNorm, (prevBrandBuy.get(bNorm) || 0) + 1);
            prevCoBuy.set(l.companyId, (prevCoBuy.get(l.companyId) || 0) + 1);
          }
          if (!isAdmin) {
            const srN = normSr(l.showroom);
            if (srNormSet.has(srN)) prevSrBuy.set(srN, (prevSrBuy.get(srN) || 0) + 1);
            else prevSrOtherBuy++;
          }
        }
      }
      if (hasBuyUsed(l)) {
        const srcNorm = norm(l.buyUsed?.sourceType);
        const isInternalRow = srcNorm.includes('NỘI BỘ') || (!srcNorm && formNorm.includes('NỘI BỘ'));
        if (!isInternalRow && isSellInvoiced(l)) {
          const invYm = parseYMD(l.buyUsed?.invoiceDate);
          if (invYm && invYm.y === prevY && invYm.m >= 1 && invYm.m <= 12 && invYm.d >= 1 && invYm.d <= 31) {
            const bNorm = norm(l.buyUsed?.brand);
            if (brandSet.has(bNorm)) {
              prevBrandSell.set(bNorm, (prevBrandSell.get(bNorm) || 0) + 1);
              prevCoSell.set(l.companyId, (prevCoSell.get(l.companyId) || 0) + 1);
            }
            if (!isAdmin) {
              const srN = normSr(l.showroom);
              if (srNormSet.has(srN)) prevSrSell.set(srN, (prevSrSell.get(srN) || 0) + 1);
              else prevSrOtherSell++;
            }
          }
        }
      }
    }

    let prevTotalBuy = 0;
    let prevTotalSell = 0;
    brands.forEach((b) => {
      const bn = norm(b);
      prevTotalBuy += prevBrandBuy.get(bn) || 0;
      prevTotalSell += prevBrandSell.get(bn) || 0;
    });
    const prevTotal = { curBuyKhd: prevTotalBuy, curSellXhd: prevTotalSell };
    const prevBrandByIdx = (bIdx) => {
      const bn = norm(brands[bIdx]);
      return { curBuyKhd: prevBrandBuy.get(bn) || 0, curSellXhd: prevBrandSell.get(bn) || 0 };
    };

    const brandRows = monthly[0].brandRows.map((_, bIdx) =>
      mergeRowAcrossYear((m) => m.brandRows[bIdx], prevBrandByIdx(bIdx))
    );

    // Apply full-year Kế hoạch (annualPlans) to tBuyKhd / tSellXhd when available
    const annPlan = computeAnnualTables(state, year, isAdmin ? null : companyId, regionFilter).plan;
    const sumArr = (arr) => (arr || []).reduce((s, x) => s + Number(x || 0), 0);
    brandRows.forEach((br, idx) => {
      const pRow = annPlan.brandRows[idx];
      if (pRow) {
        const pb = sumArr(pRow.buy);
        const ps = sumArr(pRow.sell);
        if (pb > 0) br.tBuyKhd = pb;
        if (ps > 0) br.tSellXhd = ps;
      }
    });

    if (!isAdmin) {
      const totalRow = mergeRowAcrossYear((m) => m.totalRow, prevTotal);
      const pTotB = sumArr(annPlan.totalBrands?.buy);
      const pTotS = sumArr(annPlan.totalBrands?.sell);
      if (pTotB > 0) totalRow.tBuyKhd = pTotB;
      if (pTotS > 0) totalRow.tSellXhd = pTotS;
      const baseSrList = monthly[0].showroomRows || [];
      const showroomRows = baseSrList.map((srTpl, idx) => {
        const isOther = srTpl.scopeKey && srTpl.scopeKey.endsWith(':SR:OTHER');
        const srN = normSr(srTpl.label);
        const prevSr = isOther
          ? { curBuyKhd: prevSrOtherBuy, curSellXhd: prevSrOtherSell }
          : { curBuyKhd: prevSrBuy.get(srN) || 0, curSellXhd: prevSrSell.get(srN) || 0 };
        return mergeRowAcrossYear((m) => (m.showroomRows || [])[idx] || srTpl, prevSr);
      });
      const totalShowrooms = sumFieldList(showroomRows, monthly[0].totalShowrooms?.label || 'TỔNG SHOWROOM', 'grand-total');
      return { brandRows, totalRow, showroomRows, totalShowrooms };
    }

    const northRows = monthly[0].northRows.map((coTpl, idx) => {
      const prevCo = { curBuyKhd: prevCoBuy.get(coTpl.companyId) || 0, curSellXhd: prevCoSell.get(coTpl.companyId) || 0 };
      return mergeRowAcrossYear((m) => m.northRows[idx], prevCo);
    });
    const southRows = monthly[0].southRows.map((coTpl, idx) => {
      const prevCo = { curBuyKhd: prevCoBuy.get(coTpl.companyId) || 0, curSellXhd: prevCoSell.get(coTpl.companyId) || 0 };
      return mergeRowAcrossYear((m) => m.southRows[idx], prevCo);
    });
    const totalNorth = sumFieldList(northRows, 'TỔNG PHÍA BẮC', 'region-total');
    const totalSouth = sumFieldList(southRows, 'TỔNG PHÍA NAM', 'region-total');
    const totalBrands = mergeRowAcrossYear((m) => m.totalBrands, prevTotal);
    const pTotB = sumArr(annPlan.totalBrands?.buy) || (regionFilter === 'PHÍA BẮC' ? sumArr(annPlan.totalNorth?.buy) : (regionFilter === 'PHÍA NAM' ? sumArr(annPlan.totalSouth?.buy) : 0));
    const pTotS = sumArr(annPlan.totalBrands?.sell) || (regionFilter === 'PHÍA BẮC' ? sumArr(annPlan.totalNorth?.sell) : (regionFilter === 'PHÍA NAM' ? sumArr(annPlan.totalSouth?.sell) : 0));
    if (pTotB > 0) totalBrands.tBuyKhd = pTotB;
    if (pTotS > 0) totalBrands.tSellXhd = pTotS;

    return { brandRows, totalBrands, northRows, totalNorth, southRows, totalSouth };
  }

  function computeOverdueCareLeads(leads, todayIso) {
    const now = new Date();
    const refIso = todayIso || new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const refYm = parseYMD(refIso);
    const refMs = refYm ? Date.UTC(refYm.y, refYm.m - 1, refYm.d) : Date.now();

    const calcDays = (isoStr) => {
      const ym = parseYMD(isoStr);
      if (!ym) return -1;
      const ms = Date.UTC(ym.y, ym.m - 1, ym.d);
      return Math.floor((refMs - ms) / 86400000);
    };

    const buyOverdue = [];
    const sellOverdue = [];

    (leads || []).forEach((l) => {
      const lastDate = l.lastContactDate || l.firstContactDate || '';
      const days = calcDays(lastDate);
      if (days <= 10) return;

      const cType = String(l.customerType || '').trim();
      const s = l.sellUsed || {};
      const b = l.buyUsed || {};

      const isSellFlow = cType.startsWith('1.') || cType.startsWith('2.') || cType.startsWith('3.') || (!cType && (s.model || s.statusLast));
      if (isSellFlow) {
        const stSell = norm(s.statusLast);
        if (stSell !== 'BOOKING' && stSell !== 'FAIL' && !s.buyDate) {
          sellOverdue.push({
            lead: l,
            days,
            lastDate,
            status: s.statusLast || 'Chưa cập nhật',
            carLabel: [s.brand, s.model, s.year].filter(Boolean).join(' ') || 'Chưa rõ xe'
          });
        }
      }

      const isBuyFlow = cType.startsWith('3.') || cType.startsWith('4.') || (!cType && (b.model || b.statusLast));
      if (isBuyFlow) {
        const stBuy = norm(b.statusLast);
        if (stBuy !== 'BOOKING' && stBuy !== 'FAIL' && !b.invoiceDate && !b.contractDate) {
          buyOverdue.push({
            lead: l,
            days,
            lastDate,
            status: b.statusLast || 'Chưa cập nhật',
            carLabel: [b.brand, b.model, b.year].filter(Boolean).join(' ') || 'Chưa rõ xe'
          });
        }
      }
    });

    buyOverdue.sort((a, b) => b.days - a.days);
    sellOverdue.sort((a, b) => b.days - a.days);
    return { buyOverdue, sellOverdue, refIso };
  }

  function computeAvailableInternalCars(allLeads, internalInventory, companyId) {
    const soldIds = new Set();
    const soldVins = new Set();
    (allLeads || []).forEach((l) => {
      if (!isSellInvoiced(l)) return;
      const src = norm(l.buyUsed?.sourceType);
      const form = norm(l.transactionForm);
      if (!src.includes('NỘI BỘ') && !form.includes('NỘI BỘ')) return;
      if (l.buyUsed?.internalCarId) soldIds.add(String(l.buyUsed.internalCarId));
      const v = norm(l.buyUsed?.vin);
      if (v) soldVins.add(v);
    });

    const list = Array.isArray(internalInventory) ? internalInventory : [];
    const available = [];
    const sold = [];
    list.forEach((c) => {
      if (companyId && companyId !== 'ALL' && c.companyId !== companyId) return;
      const v = norm(c.vinOrPlate);
      const isSold = soldIds.has(String(c.id)) || (v && soldVins.has(v));
      if (isSold) sold.push(c);
      else available.push(c);
    });
    return { available, sold, totalCount: available.length + sold.length };
  }

  window.Analytics = {
    filterLeads,
    computeKpis,
    computeCompanyMatrix,
    computeBrandModelMatrix,
    computeGrossProfitReport,
    computeGrossProfitByBrand,
    computeInventoryCars,
    computePurchaseSalesLedger,
    computeCompanyReport,
    computeGroupReport,
    computeDashboardAllMonths,
    computeAnnualTables,
    computeOverdueCareLeads,
    computeAvailableInternalCars
  };
})();
