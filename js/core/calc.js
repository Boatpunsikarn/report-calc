// ============================================================
// core/calc.js — สูตรคำนวณทั้งหมด (ไม่ยุ่งกับหน้าจอ ทดสอบแยกได้)
//
// กติกา:
//   - รวมช่อง  = บ. + ต. + ล. ทุกแถวในช่องนั้น (ช่องว่าง = 0)
//   - รวมทั้งแผ่น = รวมทุกช่องของแผ่น (1 + 2 + 3 หรือ + 4)
//   - คอลัมน์ "เลข" ไม่เอามาคิด
// ============================================================

import { AMOUNT_FIELDS } from '../config.js';
import { visibleBlocks } from '../models/sheet.js';

const AMOUNT_KEYS = AMOUNT_FIELDS.map((f) => f.key);

/** แปลงข้อความเป็นตัวเลข ช่องว่างหรืออ่านไม่ได้ = 0 */
export function parseAmount(value) {
  const s = String(value ?? '').replace(/,/g, '').trim();
  if (s === '') return 0;
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

/** มีค่าแต่ไม่ใช่ตัวเลข (ใช้ไฮไลต์ช่องที่พิมพ์ผิด) */
export function isInvalidAmount(value) {
  const s = String(value ?? '').replace(/,/g, '').trim();
  return s !== '' && !Number.isFinite(Number(s));
}

export function rowTotal(row) {
  return AMOUNT_KEYS.reduce((sum, k) => sum + parseAmount(row[k]), 0);
}

export function blockTotal(block) {
  return roundMoney(block.rows.reduce((sum, row) => sum + rowTotal(row), 0));
}

/** @returns {{ blocks: number[], total: number }} */
export function sheetTotals(sheet) {
  const blocks = visibleBlocks(sheet).map(blockTotal);
  const total = roundMoney(blocks.reduce((a, b) => a + b, 0));
  return { blocks, total };
}

/** กันทศนิยมเพี้ยนแบบ 0.1 + 0.2 */
function roundMoney(n) {
  return Math.round(n * 100) / 100;
}

const numberFormat = new Intl.NumberFormat('th-TH', { maximumFractionDigits: 2 });
export function formatNumber(n) {
  return numberFormat.format(n);
}
