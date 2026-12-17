// ============================================================
// export/index.js — จุดเดียวที่หน้าจอเรียกเพื่อส่งออกไฟล์
// ============================================================

import { sheetsToCsv } from './csv.js';
import { sheetsToXlsx } from './xlsx.js';

export function exportSheets(sheets, format, personName = '') {
  if (!sheets.length) return;
  const prefix = personName ? `${personName}-` : '';
  const base = safeFileName(prefix + (sheets.length === 1 ? sheets[0].name : `ทุกแผ่น-${sheets.length}แผ่น-${today()}`));
  if (format === 'csv') {
    download(new Blob([sheetsToCsv(sheets)], { type: 'text/csv;charset=utf-8' }), `${base}.csv`);
  } else {
    download(sheetsToXlsx(sheets), `${base}.xlsx`);
  }
}

function download(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function safeFileName(name) {
  return String(name || 'แผ่นงาน').replace(/[\\/:*?"<>|]/g, '-').trim() || 'แผ่นงาน';
}

function today() {
  return new Date().toISOString().slice(0, 10);
}
