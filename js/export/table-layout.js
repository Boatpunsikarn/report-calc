// ============================================================
// export/table-layout.js — จัดข้อมูล 1 แผ่นเป็นตาราง 2 มิติ (หน้าตาเหมือนกระดาษ)
// ใช้ร่วมกันทั้ง CSV และ Excel เพื่อให้สองไฟล์ออกมาเหมือนกัน
// ============================================================

import { LABEL_FIELD, AMOUNT_FIELDS, ROWS_PER_BLOCK } from '../config.js';
import { sheetTotals, isInvalidAmount, parseAmount } from '../core/calc.js';
import { visibleBlocks } from '../models/sheet.js';

/**
 * เซลล์: string = ข้อความ, number = ตัวเลข, null = ว่าง
 * { rows: (string|number|null)[][], boldRows: number[] }
 */
export function sheetToGrid(sheet) {
  const totals = sheetTotals(sheet);
  const blocks = visibleBlocks(sheet);
  const width = 1 + blocks.length * (1 + AMOUNT_FIELDS.length);
  const rows = [];
  const boldRows = [];

  boldRows.push(rows.length);
  rows.push([sheet.name, ...Array(width - 1).fill(null)]);

  boldRows.push(rows.length);
  const groupRow = [null];
  blocks.forEach((_, i) => groupRow.push(`ช่อง ${i + 1}`, ...Array(AMOUNT_FIELDS.length).fill(null)));
  rows.push(groupRow);

  boldRows.push(rows.length);
  const header = ['ลำดับ'];
  blocks.forEach(() => header.push(LABEL_FIELD.label, ...AMOUNT_FIELDS.map((f) => f.label)));
  rows.push(header);

  for (let r = 0; r < ROWS_PER_BLOCK; r++) {
    const line = [r + 1];
    for (const block of blocks) {
      const row = block.rows[r];
      line.push(row[LABEL_FIELD.key] || null); // เลขเก็บเป็นข้อความ (กันเลข 0 นำหน้าหาย)
      for (const f of AMOUNT_FIELDS) line.push(amountCell(row[f.key]));
    }
    rows.push(line);
  }

  boldRows.push(rows.length);
  const totalRow = ['รวม'];
  totals.blocks.forEach((t) => totalRow.push(null, t, ...Array(AMOUNT_FIELDS.length - 1).fill(null)));
  rows.push(totalRow);

  boldRows.push(rows.length);
  rows.push(['รวมทั้งแผ่น', null, totals.total, ...Array(width - 3).fill(null)]);

  return { rows, boldRows };
}

function amountCell(v) {
  if (v === '' || v == null) return null;
  return isInvalidAmount(v) ? String(v) : parseAmount(v);
}
