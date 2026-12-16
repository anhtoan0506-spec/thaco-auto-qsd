// Lightweight zero-dependency Excel (.xlsx) & CSV Reader (100% client-side, CSP script-src 'self' safe)
(function () {
  function parseCsvMatrix(text) {
    const rows = [];
    let row = [];
    let cell = '';
    let inQuotes = false;
    const s = String(text || '').replace(/^\uFEFF/, '');
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (inQuotes) {
        if (ch === '"') {
          if (s[i + 1] === '"') { cell += '"'; i++; }
          else inQuotes = false;
        } else {
          cell += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(cell);
        cell = '';
      } else if (ch === '\r') {
        if (s[i + 1] === '\n') i++;
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
      } else if (ch === '\n') {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
      } else {
        cell += ch;
      }
    }
    if (cell.length > 0 || row.length > 0) {
      row.push(cell);
      rows.push(row);
    }
    return rows;
  }

  function colLettersToIndex(letters) {
    let idx = 0;
    const up = String(letters || '').toUpperCase();
    for (let i = 0; i < up.length; i++) {
      idx = idx * 26 + (up.charCodeAt(i) - 64);
    }
    return idx - 1;
  }

  async function inflateRawBytes(bytes) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('Trình duyệt hiện tại chưa hỗ trợ đọc file .xlsx trực tiếp. Vui lòng cập nhật Chrome/Edge hoặc lưu file sang dạng .csv.');
    }
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    writer.write(bytes);
    writer.close();
    const resp = new Response(ds.readable);
    const buf = await resp.arrayBuffer();
    return new Uint8Array(buf);
  }

  async function unzipEntries(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    const view = new DataView(arrayBuffer);
    const dec = new TextDecoder('utf-8');

    // Locate End of Central Directory (0x06054b50) from the end of file
    let eocdOffset = -1;
    const minOffset = Math.max(0, bytes.length - 65558);
    for (let i = bytes.length - 22; i >= minOffset; i--) {
      if (view.getUint32(i, true) === 0x06054b50) {
        eocdOffset = i;
        break;
      }
    }
    if (eocdOffset === -1) {
      throw new Error('File không đúng định dạng Excel .xlsx (ZIP hợp lệ). Nếu là file .xls cũ, vui lòng mở bằng Excel và lưu lại thành .xlsx hoặc .csv.');
    }

    const totalEntries = view.getUint16(eocdOffset + 10, true);
    const cdOffset = view.getUint32(eocdOffset + 16, true);
    const entries = new Map();
    let ptr = cdOffset;

    for (let i = 0; i < totalEntries; i++) {
      if (ptr + 46 > bytes.length || view.getUint32(ptr, true) !== 0x02014b50) break;
      const compressionMethod = view.getUint16(ptr + 10, true);
      const compressedSize = view.getUint32(ptr + 20, true);
      const nameLen = view.getUint16(ptr + 28, true);
      const extraLen = view.getUint16(ptr + 30, true);
      const commentLen = view.getUint16(ptr + 32, true);
      const localHeaderOffset = view.getUint32(ptr + 42, true);
      const name = dec.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen)).replace(/\\/g, '/');

      entries.set(name, { compressionMethod, compressedSize, localHeaderOffset });
      ptr += 46 + nameLen + extraLen + commentLen;
    }

    async function readEntryText(path) {
      const normalized = path.replace(/^\/+/, '');
      const meta = entries.get(normalized) || entries.get(normalized.toLowerCase());
      if (!meta) return null;
      const lh = meta.localHeaderOffset;
      if (lh + 30 > bytes.length || view.getUint32(lh, true) !== 0x04034b50) return null;
      const lhNameLen = view.getUint16(lh + 26, true);
      const lhExtraLen = view.getUint16(lh + 28, true);
      const dataStart = lh + 30 + lhNameLen + lhExtraLen;
      const compBytes = bytes.subarray(dataStart, dataStart + meta.compressedSize);

      let rawBytes;
      if (meta.compressionMethod === 0) {
        rawBytes = compBytes;
      } else if (meta.compressionMethod === 8) {
        rawBytes = await inflateRawBytes(compBytes);
      } else {
        throw new Error(`Không hỗ trợ phương thức nén ZIP (${meta.compressionMethod}) trong file Excel.`);
      }
      return dec.decode(rawBytes);
    }

    return { entries, readEntryText };
  }

  function parseSharedStrings(xmlText) {
    if (!xmlText) return [];
    const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
    const sis = doc.getElementsByTagName('si');
    const out = [];
    for (let i = 0; i < sis.length; i++) {
      const tNodes = sis[i].getElementsByTagName('t');
      let s = '';
      for (let j = 0; j < tNodes.length; j++) {
        s += tNodes[j].textContent || '';
      }
      out.push(s);
    }
    return out;
  }

  function parseWorksheetSparse(xmlText, sharedStrings, maxRow = 1500) {
    const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
    const rowNodes = doc.getElementsByTagName('row');
    const rowMap = new Map();
    let highestRow = 0;
    let highestCol = 0;

    for (let i = 0; i < rowNodes.length; i++) {
      const rNode = rowNodes[i];
      const rNum = Number(rNode.getAttribute('r')) || (i + 1);
      if (rNum > maxRow) continue;
      const rIdx = rNum - 1;
      if (rIdx > highestRow) highestRow = rIdx;

      let cellsMap = rowMap.get(rIdx);
      if (!cellsMap) {
        cellsMap = new Map();
        rowMap.set(rIdx, cellsMap);
      }

      const cNodes = rNode.getElementsByTagName('c');
      let fallbackCol = 0;
      for (let j = 0; j < cNodes.length; j++) {
        const cNode = cNodes[j];
        const ref = cNode.getAttribute('r') || '';
        const colMatch = ref.match(/^([A-Z]+)/i);
        const cIdx = colMatch ? colLettersToIndex(colMatch[1]) : fallbackCol;
        fallbackCol = cIdx + 1;
        if (cIdx > highestCol) highestCol = cIdx;

        const t = cNode.getAttribute('t') || '';
        let val = '';
        if (t === 's') {
          const vNode = cNode.getElementsByTagName('v')[0];
          const si = vNode ? Number(vNode.textContent) : -1;
          val = (si >= 0 && si < sharedStrings.length) ? sharedStrings[si] : '';
        } else if (t === 'inlineStr') {
          const tNodes = cNode.getElementsByTagName('t');
          for (let k = 0; k < tNodes.length; k++) val += tNodes[k].textContent || '';
        } else {
          const vNode = cNode.getElementsByTagName('v')[0];
          val = vNode ? (vNode.textContent || '') : '';
        }
        if (val !== '') cellsMap.set(cIdx, val);
      }
    }

    function sliceMatrix(colStart = 0, colEnd = highestCol, maxRowsOut = maxRow) {
      const limitRow = Math.min(highestRow + 1, maxRowsOut);
      const width = Math.max(0, colEnd - colStart + 1);
      const out = [];
      for (let r = 0; r < limitRow; r++) {
        const cells = rowMap.get(r);
        const arr = new Array(width).fill('');
        if (cells) {
          cells.forEach((v, c) => {
            if (c >= colStart && c <= colEnd) arr[c - colStart] = v;
          });
        }
        out.push(arr);
      }
      return out;
    }

    return { rowMap, highestRow, highestCol, sliceMatrix };
  }

  function normSimple(s) {
    return String(s || '')
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .normalize('NFC')
      .toUpperCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  function stripAccents(s) {
    return normSimple(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/Đ/g, 'D');
  }

  function extractPlanMatrixFromSheet(sheetObj, maxRows = 1200) {
    // 1. Check standard BW:DE (cols 74..108) first
    const bwMatrix = sheetObj.sliceMatrix(74, 108, maxRows);
    const hasSignal = (mat) => {
      for (let r = 0; r < Math.min(60, mat.length); r++) {
        const c0 = stripAccents(mat[r]?.[0]);
        if (c0 === 'KIA' || c0 === 'MAZDA' || c0 === 'TONG' || c0 === 'THUONG HIEU' || c0.startsWith('THACO AUTO')) return true;
        for (let c = 0; c < Math.min(20, (mat[r] || []).length); c++) {
          if (/KE\s*HOACH\s*(2026|2027)/.test(stripAccents(mat[r][c]))) return true;
        }
      }
      return false;
    };
    if (hasSignal(bwMatrix)) return { matrix: bwMatrix, detectedRange: 'BW1:DE' + maxRows };

    // 2. Check col A..AI (0..34) in case user exported/trimmed only the Plan table
    const aMatrix = sheetObj.sliceMatrix(0, 34, maxRows);
    if (hasSignal(aMatrix)) return { matrix: aMatrix, detectedRange: 'A1:AI' + maxRows };

    // 3. Scan across all columns up to highestCol to find where THƯƠNG HIỆU / KIA / KẾ HOẠCH 2026 starts
    const maxCol = Math.min(sheetObj.highestCol, 180);
    for (let c = 0; c <= maxCol; c++) {
      let hit = false;
      for (let r = 0; r < Math.min(40, sheetObj.highestRow + 1); r++) {
        const val = sheetObj.rowMap.get(r)?.get(c);
        if (!val) continue;
        const p = stripAccents(val);
        if (p === 'THUONG HIEU' || p === 'KIA' || p === 'MAZDA' || p.startsWith('THACO AUTO HA NOI')) {
          hit = true;
          break;
        }
      }
      if (hit) {
        return { matrix: sheetObj.sliceMatrix(c, c + 34, maxRows), detectedRange: `Col${c + 1}..Col${c + 35}` };
      }
    }

    return { matrix: aMatrix, detectedRange: 'A1:AI' + maxRows };
  }

  async function readWorkbook(file) {
    if (!file) throw new Error('Chưa chọn file Excel.');
    const fileName = String(file.name || '');
    const lower = fileName.toLowerCase();

    if (lower.endsWith('.csv')) {
      const text = await file.text();
      const rows = parseCsvMatrix(text);
      const rowMap = new Map();
      let highestCol = 0;
      rows.forEach((r, rIdx) => {
        const cm = new Map();
        r.forEach((v, cIdx) => {
          if (v !== '') cm.set(cIdx, v);
          if (cIdx > highestCol) highestCol = cIdx;
        });
        rowMap.set(rIdx, cm);
      });
      const sheetObj = {
        name: fileName.replace(/\.csv$/i, ''),
        rowMap,
        highestRow: Math.max(0, rows.length - 1),
        highestCol,
        sliceMatrix(colStart = 0, colEnd = highestCol, maxRowsOut = 1500) {
          const limit = Math.min(rows.length, maxRowsOut);
          const width = Math.max(0, colEnd - colStart + 1);
          const out = [];
          for (let r = 0; r < limit; r++) {
            const src = rows[r] || [];
            const arr = new Array(width).fill('');
            for (let c = 0; c < width; c++) {
              const v = src[colStart + c];
              if (v != null) arr[c] = v;
            }
            out.push(arr);
          }
          return out;
        }
      };
      return { fileName, sheets: [sheetObj] };
    }

    if (lower.endsWith('.xls')) {
      throw new Error('File định dạng .xls cũ không được hỗ trợ trực tiếp. Vui lòng mở bằng Excel → Save As (Lưu dưới dạng) → Excel Workbook (.xlsx) hoặc .csv rồi tải lên lại.');
    }

    const buf = await file.arrayBuffer();
    const { readEntryText } = await unzipEntries(buf);

    const wbXml = await readEntryText('xl/workbook.xml');
    const relsXml = await readEntryText('xl/_rels/workbook.xml.rels');
    if (!wbXml || !relsXml) {
      throw new Error('Không đọc được cấu trúc workbook bên trong file .xlsx.');
    }

    const ssXml = await readEntryText('xl/sharedStrings.xml');
    const sharedStrings = parseSharedStrings(ssXml);

    const relsDoc = new DOMParser().parseFromString(relsXml, 'application/xml');
    const relMap = new Map();
    const relNodes = relsDoc.getElementsByTagName('Relationship');
    for (let i = 0; i < relNodes.length; i++) {
      const id = relNodes[i].getAttribute('Id');
      const target = relNodes[i].getAttribute('Target') || '';
      if (id && target) {
        const cleanTarget = target.startsWith('/') ? target.slice(1) : (target.startsWith('xl/') ? target : `xl/${target}`);
        relMap.set(id, cleanTarget);
      }
    }

    const wbDoc = new DOMParser().parseFromString(wbXml, 'application/xml');
    const sheetNodes = wbDoc.getElementsByTagName('sheet');
    const sheets = [];
    for (let i = 0; i < sheetNodes.length; i++) {
      const sNode = sheetNodes[i];
      const name = sNode.getAttribute('name') || `Sheet${i + 1}`;
      const rId = sNode.getAttribute('r:id') || sNode.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
      const xmlPath = relMap.get(rId);
      if (!xmlPath) continue;
      const xmlText = await readEntryText(xmlPath);
      if (!xmlText) continue;
      const parsed = parseWorksheetSparse(xmlText, sharedStrings, 1500);
      sheets.push({ name, ...parsed });
    }

    if (!sheets.length) {
      throw new Error('Không tìm thấy sheet dữ liệu nào trong file Excel.');
    }

    return { fileName, sheets };
  }

  function pickBestSheet(sheets, preferredNames = []) {
    if (!sheets || !sheets.length) return null;
    const prefs = preferredNames.filter(Boolean).map(stripAccents);
    for (const want of prefs) {
      const exact = sheets.find((s) => stripAccents(s.name) === want);
      if (exact) return exact;
    }
    for (const want of prefs) {
      const partial = sheets.find((s) => stripAccents(s.name).includes(want) || want.includes(stripAccents(s.name)));
      if (partial) return partial;
    }
    return sheets[0];
  }

  window.XlsxReader = {
    readWorkbook,
    pickBestSheet,
    extractPlanMatrixFromSheet
  };
})();
