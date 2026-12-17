// ============================================================
// export/index.js — จุดเดียวที่หน้าจอเรียกเพื่อส่งออกไฟล์
// ============================================================

import { sheetsToCsv, gridsToCsv } from './csv.js';
import { sheetsToXlsx, gridsToXlsx } from './xlsx.js';
import { rankingToGrid } from './ranking-layout.js';
import { rankNumbers } from '../core/ranking.js';

/** ส่งออกแผ่นงาน — Excel ทุกแผ่นจะมีแท็บ "ยอดฮิต" (ทุกแผ่นรวมกัน) ต่อท้ายด้วย */
export function exportSheets(sheets, format, personName = '') {
  if (!sheets.length) return;
  const prefix = personName ? `${personName}-` : '';
  const base = safeFileName(prefix + (sheets.length === 1 ? sheets[0].name : `ทุกแผ่น-${sheets.length}แผ่น-${today()}`));
  if (format === 'csv') {
    download(new Blob([sheetsToCsv(sheets)], { type: 'text/csv;charset=utf-8' }), `${base}.csv`);
  } else {
    const extra = sheets.length > 1 ? [{ name: 'ยอดฮิต (ทุกแผ่น)', grid: rankingGrid(sheets, personName, `ทุกแผ่น (${sheets.length} แผ่น)`, true) }] : [];
    download(sheetsToXlsx(sheets, extra), `${base}.xlsx`);
  }
}

/**
 * ส่งออก "ตัวเลขยอดฮิต"
 * @param {object[]} sheets  แผ่นที่ใช้คิด
 * @param {'xlsx'|'csv'} format
 * @param {{ personName?: string, scopeLabel: string, showAll: boolean }} opts
 */
export function exportRanking(sheets, format, { personName = '', scopeLabel, showAll }) {
  if (!sheets.length) return;
  const grid = rankingGrid(sheets, personName, scopeLabel, showAll);
  const base = safeFileName(`${personName ? personName + '-' : ''}ยอดฮิต-${scopeLabel}-${today()}`);
  if (format === 'csv') download(new Blob([gridsToCsv([grid])], { type: 'text/csv;charset=utf-8' }), `${base}.csv`);
  else download(gridsToXlsx([{ name: 'ยอดฮิต', grid }]), `${base}.xlsx`);
}

function rankingGrid(sheets, personName, scopeLabel, showAll) {
  const title = ['ตัวเลขยอดฮิต', personName, scopeLabel, 'มูลค่า = บ.+ต.+ล.'].filter(Boolean).join(' — ');
  return rankingToGrid(rankNumbers(sheets, { showAll }), title);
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
