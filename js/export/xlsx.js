// ============================================================
// export/xlsx.js — ส่งออกเป็นไฟล์ Excel (.xlsx)
//   gridsToXlsx: ตารางหลายชุด → แท็บละชุด (ใช้ได้ทั้งแผ่นงานและตัวเลขยอดฮิต)
// ============================================================

import { sheetToGrid } from './table-layout.js';
import { createZip } from './zip.js';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** แผ่นงาน → แท็บละแผ่น (+ แท็บเพิ่มเติม เช่น ยอดฮิต ต่อท้าย) */
export function sheetsToXlsx(sheets, extraTabs = []) {
  return gridsToXlsx([...sheets.map((s) => ({ name: s.name, grid: sheetToGrid(s) })), ...extraTabs]);
}

/** @param {{ name: string, grid: { rows, boldRows, freezeRows? } }[]} tabs */
export function gridsToXlsx(tabs) {
  const names = uniqueSheetNames(tabs.map((t) => t.name));
  const files = [
    { name: '[Content_Types].xml', data: contentTypes(tabs.length) },
    { name: '_rels/.rels', data: ROOT_RELS },
    { name: 'xl/workbook.xml', data: workbook(names) },
    { name: 'xl/_rels/workbook.xml.rels', data: workbookRels(tabs.length) },
    { name: 'xl/styles.xml', data: STYLES },
    ...tabs.map((t, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: worksheet(t.grid) })),
  ];
  return createZip(files, XLSX_MIME);
}

// ---------- worksheet ----------

function worksheet({ rows, boldRows, freezeRows = 3 }) {
  const bold = new Set(boldRows);
  const body = rows
    .map((row, r) => {
      const cells = row
        .map((v, c) => cell(v, `${colName(c)}${r + 1}`, bold.has(r)))
        .filter(Boolean)
        .join('');
      return `<row r="${r + 1}">${cells}</row>`;
    })
    .join('');
  return (
    XML_HEAD +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${freezeRows}" topLeftCell="A${freezeRows + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    `<cols><col min="1" max="1" width="11" customWidth="1"/></cols>` +
    `<sheetData>${body}</sheetData></worksheet>`
  );
}

function cell(v, ref, bold) {
  if (v == null || v === '') return '';
  const s = bold ? ' s="1"' : '';
  if (typeof v === 'number') return `<c r="${ref}"${s}><v>${v}</v></c>`;
  return `<c r="${ref}" t="inlineStr"${s}><is><t>${esc(v)}</t></is></c>`;
}

function colName(i) {
  let s = '';
  for (i += 1; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s;
  return s;
}

function esc(s) {
  return String(s).replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]);
}

/** ชื่อแท็บ Excel: ไม่เกิน 31 ตัว ห้าม []:*?/\ และห้ามซ้ำ */
function uniqueSheetNames(raw) {
  const used = new Set();
  return raw.map((name, i) => {
    const base = (String(name || '').replace(/[[\]:*?/\\]/g, ' ').trim() || `แผ่นที่ ${i + 1}`).slice(0, 28);
    let n = base;
    for (let k = 2; used.has(n.toLowerCase()); k++) n = `${base} (${k})`;
    used.add(n.toLowerCase());
    return n;
  });
}

// ---------- ไฟล์ประกอบของ xlsx ----------

const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

const ROOT_RELS =
  XML_HEAD +
  `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
  `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
  `</Relationships>`;

const STYLES =
  XML_HEAD +
  `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
  `<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>` +
  `<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>` +
  `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
  `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
  `<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` +
  `<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>` +
  `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>` +
  `</styleSheet>`;

function contentTypes(n) {
  const sheets = Array.from(
    { length: n },
    (_, i) =>
      `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
  ).join('');
  return (
    XML_HEAD +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
    `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
    sheets +
    `</Types>`
  );
}

function workbook(names) {
  const sheets = names.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('');
  return (
    XML_HEAD +
    `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `<sheets>${sheets}</sheets></workbook>`
  );
}

function workbookRels(n) {
  const rels = Array.from(
    { length: n },
    (_, i) =>
      `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
  ).join('');
  return (
    XML_HEAD +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    rels +
    `<Relationship Id="rId${n + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
    `</Relationships>`
  );
}
