/**
 * THACO AUTO — Cầu nối 1 Google Sheet Tổng (V2)
 * Toàn bộ 21 công ty tỉnh thành khi ấn Lưu sẽ đổ dữ liệu về 1 Google Sheet Tổng này.
 *
 * HƯỚNG DẪN CÀI ĐẶT:
 * 1. Tạo 1 file Google Sheets mới làm "Sheet Tổng" do bạn quản lý.
 * 2. Mở Tiện ích mở rộng (Extensions) -> Apps Script.
 * 3. Dán toàn bộ mã này vào Code.gs -> Lưu.
 * 4. Nhấn Triển khai (Deploy) -> Tùy chọn triển khai mới (New deployment) -> Ứng dụng web (Web app):
 *    - Thực thi với tư cách: Tôi (Me)
 *    - Người có quyền truy cập: Bất kỳ ai (Anyone)
 * 5. Copy URL Web App (.../exec) dán vào mục "Cấu hình Sheet Tổng" trong tài khoản Quản trị chính.
 */

const MASTER_SHEET_NAME = 'DATA_TONG';

/**
 * BẢO MẬT API (Khuyến nghị bật khi deploy rộng rãi):
 * Vào Apps Script -> Cài đặt dự án (Project Settings) -> Thuộc tính tập lệnh (Script Properties)
 * -> Thêm thuộc tính: API_SECRET_KEY = <chuỗi bí mật dài ngẫu nhiên>
 * Sau đó dán đúng chuỗi này vào mục "Khóa bảo mật API" trong tab Sheet Tổng của App.
 * (Nếu chưa cấu hình API_SECRET_KEY, chế độ tương thích cũ vẫn hoạt động bình thường.)
 */
function verifyApiSecret(providedKey) {
  const expected = PropertiesService.getScriptProperties().getProperty('API_SECRET_KEY');
  if (!expected) return true; // Chưa bật khóa bí mật -> cho phép tương thích ngược
  return String(providedKey || '').trim() === String(expected).trim();
}

/**
 * Chống tấn công Formula Injection (Excel/Sheets) cho ô chuỗi người dùng nhập
 */
function sanitizeSheetCell(val) {
  if (val === undefined || val === null) return '';
  if (typeof val === 'number' || typeof val === 'boolean') return val;
  const s = String(val);
  if (/^[=+\-@\t\r]/.test(s)) {
    return "'" + s;
  }
  return s;
}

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

function getOrInitSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(MASTER_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(MASTER_SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold').setBackground('#0b2545').setFontColor('#ffffff');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function doGet(e) {
  try {
    const reqKey = e && e.parameter ? e.parameter.apiKey : '';
    if (!verifyApiSecret(reqKey)) {
      return jsonResponse({ ok: false, error: 'Unauthorized: Khóa bảo mật API (API_SECRET_KEY) không đúng hoặc bị thiếu.' });
    }
    const sheet = getOrInitSheet();
    const lastRow = sheet.getLastRow();
    if (lastRow <= 1) {
      return jsonResponse({ ok: true, sheet: sheet.getName(), count: 0, rows: [] });
    }
    const values = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getDisplayValues();
    return jsonResponse({
      ok: true,
      spreadsheetTitle: SpreadsheetApp.getActiveSpreadsheet().getName(),
      sheet: sheet.getName(),
      count: values.length,
      rows: values
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message });
  }
}

function handleExportReport(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const targetName = String(payload.sheetName || 'BAO_CAO_TAP_DOAN').trim();
  let sheet = ss.getSheetByName(targetName);
  if (!sheet) {
    sheet = ss.insertSheet(targetName);
  }

  // Xóa sạch nội dung, định dạng và các ô gộp của phiên bản cũ
  sheet.getDataRange().breakApart();
  sheet.clearContents();
  sheet.clearFormats();

  const rows = Array.isArray(payload.reportRows) ? payload.reportRows : (Array.isArray(payload.rows) ? payload.rows : []);
  if (!rows.length) {
    return jsonResponse({ ok: true, sheet: targetName, writtenRows: 0 });
  }

  const maxCols = rows.reduce(function (m, r) { return Math.max(m, (r || []).length); }, 1);
  const matrix = rows.map(function (r) {
    const out = [];
    for (var i = 0; i < maxCols; i++) {
      out.push(r && r[i] !== undefined && r[i] !== null ? r[i] : '');
    }
    return out;
  });

  const fullRange = sheet.getRange(1, 1, matrix.length, maxCols);
  fullRange.setValues(matrix);
  fullRange.setFontFamily('Arial').setFontSize(10).setVerticalAlignment('middle').setHorizontalAlignment('center').setWrap(true);

  // Áp dụng gộp ô (3 tầng tiêu đề, banner, tiêu đề mục...)
  const merges = Array.isArray(payload.merges) ? payload.merges : [];
  merges.forEach(function (m) {
    if (m.r >= 1 && m.c >= 1 && m.rs >= 1 && m.cs >= 1) {
      sheet.getRange(m.r, m.c, m.rs, m.cs).merge();
    }
  });

  // Áp dụng bảng màu, in đậm, căn lề giống 100% trong App
  const styles = Array.isArray(payload.styles) ? payload.styles : [];
  styles.forEach(function (st) {
    if (st.r >= 1 && st.c >= 1 && st.rs >= 1 && st.cs >= 1) {
      var rng = sheet.getRange(st.r, st.c, st.rs, st.cs);
      if (st.bg) rng.setBackground(st.bg);
      if (st.fg) rng.setFontColor(st.fg);
      if (st.bold) rng.setFontWeight('bold');
      if (st.italic) rng.setFontStyle('italic');
      if (st.align) rng.setHorizontalAlignment(st.align);
      if (st.fontSize) rng.setFontSize(st.fontSize);
    }
  });

  // Kẻ khung viền bảng
  const borders = Array.isArray(payload.tableBorders) ? payload.tableBorders : [];
  borders.forEach(function (b) {
    if (b.r >= 1 && b.c >= 1 && b.rs >= 1 && b.cs >= 1) {
      sheet.getRange(b.r, b.c, b.rs, b.cs).setBorder(true, true, true, true, true, true, '#94a3b8', SpreadsheetApp.BorderStyle.SOLID);
    }
  });

  // Căn chỉnh độ rộng cột đẹp sẵn
  const colWidths = Array.isArray(payload.colWidths) ? payload.colWidths : [];
  colWidths.forEach(function (w, idx) {
    if (w > 0 && idx + 1 <= maxCols) {
      sheet.setColumnWidth(idx + 1, w);
    }
  });

  // Cố định cột 1 (Thương hiệu / Công ty)
  sheet.setFrozenColumns(1);

  return jsonResponse({
    ok: true,
    sheet: targetName,
    writtenRows: matrix.length,
    writtenCols: maxCols
  });
}

function handleDeleteLeads(payload) {
  const ids = Array.isArray(payload.ids) ? payload.ids.map(function (x) { return String(x || '').trim(); }).filter(Boolean) : [];
  if (!ids.length) {
    return jsonResponse({ ok: true, deleted: 0 });
  }
  const idSet = new Set(ids);
  const sheet = getOrInitSheet();
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    return jsonResponse({ ok: true, deleted: 0 });
  }

  const idCol = sheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues();
  let deleted = 0;
  // Delete from bottom to top so row indices do not shift
  for (var i = idCol.length - 1; i >= 0; i--) {
    var rowId = String(idCol[i][0] || '').trim();
    if (idSet.has(rowId)) {
      sheet.deleteRow(i + 2);
      deleted++;
    }
  }
  return jsonResponse({ ok: true, deleted: deleted });
}

function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents || '{}');
    if (!verifyApiSecret(payload.apiKey)) {
      return jsonResponse({ ok: false, error: 'Unauthorized: Khóa bảo mật API (API_SECRET_KEY) không đúng hoặc bị thiếu.' });
    }
    if (payload.action === 'export_report') {
      return handleExportReport(payload);
    }
    if (payload.action === 'delete_leads') {
      return handleDeleteLeads(payload);
    }

    const sheet = getOrInitSheet();
    const rows = payload.rows || [];
    if (!rows.length) {
      return jsonResponse({ ok: true, saved: 0 });
    }

    // Upsert by Mã Hồ Sơ (column 1) so editing an existing lead updates its row instead of duplicating
    const lastRow = sheet.getLastRow();
    const existingIds = new Map();
    if (lastRow > 1) {
      const idCol = sheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues();
      idCol.forEach(function (r, idx) {
        if (r[0]) existingIds.set(String(r[0]).trim(), idx + 2);
      });
    }

    let inserted = 0;
    let updated = 0;
    const toAppend = [];

    rows.forEach(function (row) {
      const normalized = [];
      for (var i = 0; i < HEADERS.length; i++) {
        normalized.push(sanitizeSheetCell(row[i]));
      }
      const id = String(normalized[0] || '').trim();
      if (id && existingIds.has(id)) {
        const targetRow = existingIds.get(id);
        sheet.getRange(targetRow, 1, 1, HEADERS.length).setValues([normalized]);
        updated++;
      } else {
        toAppend.push(normalized);
        inserted++;
      }
    });

    if (toAppend.length > 0) {
      const startRow = sheet.getLastRow() + 1;
      sheet.getRange(startRow, 1, toAppend.length, HEADERS.length).setValues(toAppend);
    }

    return jsonResponse({ ok: true, inserted: inserted, updated: updated });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message });
  }
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
