/* 名簿ファイルの読込（CSV / TSV / TXT / Excel .xlsx）および書き出し */
(function (global) {
  'use strict';

  /**
   * バイナリを UTF-8 / Shift_JIS 自動判定でデコードする
   */
  function decodeTextBuffer(buffer) {
    const bytes = new Uint8Array(buffer);
    if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
      return new TextDecoder('utf-8').decode(bytes.subarray(3));
    }
    const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    const badCount = (utf8.match(/\uFFFD/g) || []).length;
    if (badCount > 0) {
      try {
        return new TextDecoder('shift_jis').decode(bytes);
      } catch (_) {
        return utf8;
      }
    }
    return utf8;
  }

  /**
   * RFC 4180 準拠の簡易 CSV / TSV パーサ
   */
  function parseDelimitedText(text, delimiter) {
    const clean = text.replace(/^\uFEFF/, '');
    const sep = delimiter || detectDelimiter(clean);
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;

    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      if (inQuotes) {
        if (ch === '"') {
          if (clean[i + 1] === '"') {
            field += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          field += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === sep) {
        row.push(field.trim());
        field = '';
      } else if (ch === '\r') {
        if (clean[i + 1] === '\n') i++;
        row.push(field.trim());
        if (row.some((c) => c !== '')) rows.push(row);
        row = [];
        field = '';
      } else if (ch === '\n') {
        row.push(field.trim());
        if (row.some((c) => c !== '')) rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
    row.push(field.trim());
    if (row.some((c) => c !== '')) rows.push(row);
    return rows;
  }

  function detectDelimiter(text) {
    const sample = text.split(/\r?\n/).slice(0, 5).join('\n');
    const tabs = (sample.match(/\t/g) || []).length;
    const commas = (sample.match(/,/g) || []).length;
    if (tabs > commas && tabs >= 1) return '\t';
    return ',';
  }

  /**
   * 列ヘッダーを推定して名簿オブジェクト配列へ変換
   */
  function rowsToRoster(rows) {
    if (!rows || rows.length === 0) return [];
    const headerRules = {
      name: /^(氏名|名前|お名前|生徒名|社員名|参加者|name|full\s*name|student)$/i,
      kana: /^(ふりがな|フリガナ|よみ|読み|かな|カナ|kana|furigana)$/i,
      group: /^(グループ|班|部署|クラス|組|チーム|所属|group|team|dept|class)$/i,
      note: /^(備考|メモ|注記|特記|役職|note|memo|comment|role)$/i,
      no: /^(番号|出席番号|社員番号|no|no\.|id|#)$/i,
    };

    const first = rows[0].map((c) => String(c || '').trim());
    const colMap = { name: -1, kana: -1, group: -1, note: -1, no: -1 };
    let isHeader = false;

    first.forEach((cell, idx) => {
      for (const [key, re] of Object.entries(headerRules)) {
        if (colMap[key] === -1 && re.test(cell)) {
          colMap[key] = idx;
          isHeader = true;
          break;
        }
      }
    });

    const dataRows = isHeader ? rows.slice(1) : rows;
    if (!isHeader) {
      // ヘッダーなしの場合: 1列目が氏名、2列目ふりがな、3列目グループ、4列目備考
      // ただし1列目が数字のみの場合は2列目を氏名とみなす
      const numFirstCount = dataRows.filter((r) => /^\d+$/.test((r[0] || '').trim())).length;
      if (dataRows.length > 0 && numFirstCount / dataRows.length > 0.7 && (dataRows[0] || []).length >= 2) {
        colMap.no = 0;
        colMap.name = 1;
        colMap.kana = 2;
        colMap.group = 3;
        colMap.note = 4;
      } else {
        colMap.name = 0;
        colMap.kana = 1;
        colMap.group = 2;
        colMap.note = 3;
      }
    } else if (colMap.name === -1) {
      colMap.name = colMap.no === 0 && first.length > 1 ? 1 : 0;
    }

    const result = [];
    for (const r of dataRows) {
      const name = String(r[colMap.name] || '').trim();
      if (!name) continue;
      result.push({
        name,
        kana: colMap.kana >= 0 ? String(r[colMap.kana] || '').trim() : '',
        group: colMap.group >= 0 ? String(r[colMap.group] || '').trim() : '',
        note: colMap.note >= 0 ? String(r[colMap.note] || '').trim() : '',
      });
    }
    return result;
  }

  /* ===== 純粋JS Excel (.xlsx) リーダー（DecompressionStream 利用） ===== */

  function readUint16LE(view, offset) {
    return view.getUint16(offset, true);
  }

  function readUint32LE(view, offset) {
    return view.getUint32(offset, true);
  }

  async function inflateRaw(compressedBytes) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('お使いのブラウザは .xlsx 直接読込に対応していません。CSV 形式で保存して読み込んでください。');
    }
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    writer.write(compressedBytes);
    writer.close();
    const res = new Response(ds.readable);
    const buf = await res.arrayBuffer();
    return new Uint8Array(buf);
  }

  async function unzipEntries(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    const view = new DataView(arrayBuffer);

    // End of Central Directory (0x06054b50) を後方から検索
    let eocdOffset = -1;
    const minOffset = Math.max(0, bytes.length - 65557);
    for (let i = bytes.length - 22; i >= minOffset; i--) {
      if (readUint32LE(view, i) === 0x06054b50) {
        eocdOffset = i;
        break;
      }
    }
    if (eocdOffset === -1) {
      throw new Error('有効な .xlsx（ZIP）ファイルではありません。');
    }

    const totalEntries = readUint16LE(view, eocdOffset + 10);
    const cdOffset = readUint32LE(view, eocdOffset + 16);
    const decoder = new TextDecoder('utf-8');
    const entries = new Map();

    let ptr = cdOffset;
    for (let i = 0; i < totalEntries; i++) {
      if (readUint32LE(view, ptr) !== 0x02014b50) break;
      const method = readUint16LE(view, ptr + 10);
      const compSize = readUint32LE(view, ptr + 20);
      const nameLen = readUint16LE(view, ptr + 28);
      const extraLen = readUint16LE(view, ptr + 30);
      const commentLen = readUint16LE(view, ptr + 32);
      const localHeaderOffset = readUint32LE(view, ptr + 42);
      const entryName = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
      ptr += 46 + nameLen + extraLen + commentLen;

      entries.set(entryName, { method, compSize, localHeaderOffset });
    }

    async function readEntryText(name) {
      const entry = entries.get(name);
      if (!entry) return null;
      const lh = entry.localHeaderOffset;
      if (readUint32LE(view, lh) !== 0x04034b50) {
        throw new Error('ZIP ローカルヘッダーの読込に失敗しました。');
      }
      const lNameLen = readUint16LE(view, lh + 26);
      const lExtraLen = readUint16LE(view, lh + 28);
      const dataStart = lh + 30 + lNameLen + lExtraLen;
      const raw = bytes.subarray(dataStart, dataStart + entry.compSize);
      if (entry.method === 0) {
        return decoder.decode(raw);
      }
      if (entry.method === 8) {
        const inflated = await inflateRaw(raw);
        return decoder.decode(inflated);
      }
      throw new Error(`未対応のZIP圧縮方式です (${entry.method})。CSV形式で保存して読み込んでください。`);
    }

    return { entries, readEntryText };
  }

  function colLettersToIndex(letters) {
    let idx = 0;
    for (let i = 0; i < letters.length; i++) {
      idx = idx * 26 + (letters.charCodeAt(i) - 64);
    }
    return idx - 1;
  }

  function parseXml(xmlText) {
    return new DOMParser().parseFromString(xmlText, 'application/xml');
  }

  async function parseXlsx(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    // 旧形式 .xls (OLE2) の判定
    if (bytes.length >= 4 && bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) {
      throw new Error('旧形式の Excel (.xls) には対応していません。Excel で .xlsx または CSV 形式で保存してから読み込んでください。');
    }

    const zip = await unzipEntries(arrayBuffer);

    // 共有文字列テーブル
    const sharedStrings = [];
    const ssXmlText = await zip.readEntryText('xl/sharedStrings.xml');
    if (ssXmlText) {
      const ssDoc = parseXml(ssXmlText);
      const siList = ssDoc.getElementsByTagName('si');
      for (let i = 0; i < siList.length; i++) {
        const tNodes = siList[i].getElementsByTagName('t');
        let text = '';
        for (let j = 0; j < tNodes.length; j++) {
          text += tNodes[j].textContent || '';
        }
        sharedStrings.push(text);
      }
    }

    // 最初のワークシートパスを特定
    let sheetPath = 'xl/worksheets/sheet1.xml';
    const wbXmlText = await zip.readEntryText('xl/workbook.xml');
    const relsXmlText = await zip.readEntryText('xl/_rels/workbook.xml.rels');
    if (wbXmlText && relsXmlText) {
      const wbDoc = parseXml(wbXmlText);
      const relsDoc = parseXml(relsXmlText);
      const firstSheet = wbDoc.getElementsByTagName('sheet')[0];
      if (firstSheet) {
        const rid = firstSheet.getAttribute('r:id') || firstSheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
        const rels = relsDoc.getElementsByTagName('Relationship');
        for (let i = 0; i < rels.length; i++) {
          if (rels[i].getAttribute('Id') === rid) {
            let target = rels[i].getAttribute('Target') || '';
            if (target.startsWith('/')) target = target.slice(1);
            else if (!target.startsWith('xl/')) target = 'xl/' + target.replace(/^\.\//, '');
            if (zip.entries.has(target)) sheetPath = target;
            break;
          }
        }
      }
    }

    if (!zip.entries.has(sheetPath)) {
      const found = Array.from(zip.entries.keys()).find((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k));
      if (!found) throw new Error('Excel ファイル内にワークシートが見つかりませんでした。');
      sheetPath = found;
    }

    const sheetXmlText = await zip.readEntryText(sheetPath);
    const sheetDoc = parseXml(sheetXmlText);
    const rowNodes = sheetDoc.getElementsByTagName('row');
    const rows = [];

    for (let i = 0; i < rowNodes.length; i++) {
      const cNodes = rowNodes[i].getElementsByTagName('c');
      const rowArr = [];
      let nextCol = 0;

      for (let j = 0; j < cNodes.length; j++) {
        const c = cNodes[j];
        const ref = c.getAttribute('r') || '';
        const refMatch = ref.match(/^([A-Z]+)/i);
        const colIdx = refMatch ? colLettersToIndex(refMatch[1].toUpperCase()) : nextCol;
        nextCol = colIdx + 1;

        const type = c.getAttribute('t') || '';
        let val = '';
        if (type === 's') {
          const v = c.getElementsByTagName('v')[0];
          const sIdx = v ? parseInt(v.textContent, 10) : NaN;
          val = Number.isFinite(sIdx) && sharedStrings[sIdx] !== undefined ? sharedStrings[sIdx] : '';
        } else if (type === 'inlineStr') {
          const tNodes = c.getElementsByTagName('t');
          for (let k = 0; k < tNodes.length; k++) val += tNodes[k].textContent || '';
        } else if (type === 'b') {
          const v = c.getElementsByTagName('v')[0];
          val = v && v.textContent === '1' ? 'TRUE' : 'FALSE';
        } else {
          const v = c.getElementsByTagName('v')[0];
          val = v ? v.textContent || '' : '';
        }

        while (rowArr.length <= colIdx) rowArr.push('');
        rowArr[colIdx] = String(val).trim();
      }

      if (rowArr.some((cell) => cell !== '')) {
        rows.push(rowArr);
      }
    }

    return rows;
  }

  /**
   * File オブジェクトから名簿候補リストを抽出
   */
  async function parseRosterFile(file) {
    const name = file.name || '';
    const lower = name.toLowerCase();
    const buf = await file.arrayBuffer();

    if (lower.endsWith('.xlsx')) {
      const rows = await parseXlsx(buf);
      return { rows, roster: rowsToRoster(rows), sourceType: 'Excel (.xlsx)' };
    }
    if (lower.endsWith('.xls')) {
      throw new Error('旧形式の Excel (.xls) には対応していません。Excel で .xlsx または CSV 形式で保存してから読み込んでください。');
    }

    const text = decodeTextBuffer(buf);
    const delimiter = lower.endsWith('.tsv') ? '\t' : undefined;
    const rows = parseDelimitedText(text, delimiter);
    return { rows, roster: rowsToRoster(rows), sourceType: lower.endsWith('.tsv') ? 'TSV' : 'CSV / テキスト' };
  }

  function escapeCsvCell(val) {
    const s = String(val ?? '');
    if (/[",\r\n]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 2000);
  }

  function downloadSampleCsv() {
    const lines = [
      ['氏名', 'ふりがな', 'グループ', '備考'],
      ['山田 太郎', 'やまだ たろう', 'A班', ''],
      ['佐藤 花子', 'さとう はなこ', 'A班', '前列希望'],
      ['鈴木 一郎', 'すずき いちろう', 'B班', ''],
      ['高橋 美咲', 'たかはし みさき', 'B班', ''],
      ['田中 健太', 'たなか けんた', 'C班', ''],
      ['伊藤 結衣', 'いとう ゆい', 'C班', ''],
      ['渡辺 翔太', 'わたなべ しょうた', '運営', '司会'],
      ['中村 さくら', 'なかむら さくら', '運営', '記録'],
    ];
    const csv = '\uFEFF' + lines.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n') + '\r\n';
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'meibo_sample.csv');
  }

  global.SeatingParsers = {
    decodeTextBuffer,
    parseDelimitedText,
    rowsToRoster,
    parseXlsx,
    parseRosterFile,
    escapeCsvCell,
    downloadBlob,
    downloadSampleCsv,
  };
})(window);
