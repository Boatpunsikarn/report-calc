// ============================================================
// export/csv.js — ส่งออกเป็น CSV (หลายแผ่นต่อกันในไฟล์เดียว คั่นด้วยบรรทัดว่าง)
// ============================================================

import { sheetToGrid } from './table-layout.js';

export function sheetsToCsv(sheets) {
  return gridsToCsv(sheets.map(sheetToGrid));
}

/** ตารางหลายชุดต่อกันในไฟล์เดียว คั่นด้วยบรรทัดว่าง */
export function gridsToCsv(grids) {
  const parts = grids.map((g) => g.rows.map((row) => row.map(csvCell).join(',')).join('\r\n'));
  return '\uFEFF' + parts.join('\r\n\r\n') + '\r\n'; // BOM ให้ Excel อ่านภาษาไทยถูก
}

function csvCell(v) {
  if (v == null) return '';
  if (typeof v === 'number') return String(v);
  // เลขที่ขึ้นต้นด้วย 0 เช่น "04" — บังคับให้ Excel เก็บเป็นข้อความ
  if (/^0\d+$/.test(v)) return `="${v}"`;
  return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}
