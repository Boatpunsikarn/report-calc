// ============================================================
// core/ranking.js — "ตัวเลขยอดฮิต": รวมมูลค่าตามเลข แล้วจัดอันดับ
//   - แยกเลข 2 ตัว กับ 3 ตัว (นับตามจำนวนหลักที่เขียน: "04" = 2 ตัว, "066" = 3 ตัว)
//   - มูลค่าของเลข = ผลรวม บ. + ต. + ล. ของทุกแถวที่มีเลขนั้น
//   - เรียงมูลค่ามากสุดอยู่บน (เท่ากัน → เรียงตามเลข)
//   - showAll = แสดงทุกเลข 00–99 และ 000–999 แม้มูลค่าเป็น 0
// ============================================================

import { rowTotal } from './calc.js';
import { visibleBlocks } from '../models/sheet.js';
import { LABEL_FIELD } from '../config.js';

export const GROUPS = [
  { digits: 2, label: 'เลข 2 ตัว' },
  { digits: 3, label: 'เลข 3 ตัว' },
];

/**
 * @param {object[]} sheets
 * @param {{ showAll?: boolean }} [opts]
 * @returns {{ groups: { digits, label, items: { rank, num, total, count }[], sum }[], skipped: number }}
 */
export function rankNumbers(sheets, { showAll = false } = {}) {
  const maps = Object.fromEntries(GROUPS.map((g) => [g.digits, new Map()]));
  let skipped = 0; // เลขที่ไม่ใช่ 2 หรือ 3 หลัก (เช่น เขียนผิด)

  for (const sheet of sheets) {
    for (const block of visibleBlocks(sheet)) {
      for (const row of block.rows) {
        const num = String(row[LABEL_FIELD.key] ?? '').replace(/\D/g, '');
        if (!num) continue;
        const map = maps[num.length];
        if (!map) {
          skipped++;
          continue;
        }
        const item = map.get(num) || { num, total: 0, count: 0 };
        item.total = Math.round((item.total + rowTotal(row)) * 100) / 100;
        item.count++;
        map.set(num, item);
      }
    }
  }

  const groups = GROUPS.map((g) => {
    const map = maps[g.digits];
    if (showAll) {
      for (let i = 0; i < 10 ** g.digits; i++) {
        const num = String(i).padStart(g.digits, '0');
        if (!map.has(num)) map.set(num, { num, total: 0, count: 0 });
      }
    }
    const items = [...map.values()].sort((a, b) => b.total - a.total || a.num.localeCompare(b.num));
    // อันดับ: มูลค่าเท่ากัน = อันดับเดียวกัน (1, 1, 3, …)
    items.forEach((it, i) => (it.rank = i > 0 && it.total === items[i - 1].total ? items[i - 1].rank : i + 1));
    return { ...g, items, sum: items.reduce((s, x) => s + x.total, 0) };
  });
  return { groups, skipped };
}
