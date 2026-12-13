// ทดสอบสูตรคำนวณ:  node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAmount, isInvalidAmount, blockTotal, sheetTotals } from '../js/core/calc.js';
import { createSheet, normalizeBlocks } from '../js/models/sheet.js';
import { sheetToGrid } from '../js/export/table-layout.js';
import { sheetsToCsv } from '../js/export/csv.js';

test('ช่องว่าง = 0, ข้อความผิด = 0 แต่ถูกไฮไลต์', () => {
  assert.equal(parseAmount(''), 0);
  assert.equal(parseAmount(' 1,200 '), 1200);
  assert.equal(parseAmount('abc'), 0);
  assert.equal(isInvalidAmount('abc'), true);
  assert.equal(isInvalidAmount(''), false);
  assert.equal(isInvalidAmount('12.5'), false);
});

test('รวมช่อง = บ+ต+ล ทุกแถว ไม่รวมคอลัมน์เลข', () => {
  const s = createSheet();
  s.blocks[0].rows[0] = { num: '875', b: '120', t: '120', l: '' };
  s.blocks[0].rows[1] = { num: '75', b: '60', t: '', l: '60' };
  assert.equal(blockTotal(s.blocks[0]), 360);
});

test('รวมทั้งแผ่น = ช่อง 1 + 2 + 3', () => {
  const s = createSheet();
  s.blocks[0].rows[0].b = '10';
  s.blocks[1].rows[34].t = '20.5';
  s.blocks[2].rows[5].l = '0.1';
  s.blocks[2].rows[6].l = '0.2';
  assert.deepEqual(sheetTotals(s), { blocks: [10, 20.5, 0.3], total: 30.8 });
});

test('normalizeBlocks เติมให้ครบ 3 ช่อง x 35 แถว และตัดส่วนเกิน', () => {
  const b = normalizeBlocks([[{ num: 4, b: 12 }], { rows: Array(50).fill({ b: '1' }) }]);
  assert.equal(b.length, 3);
  assert.ok(b.every((x) => x.rows.length === 35));
  assert.deepEqual(b[0].rows[0], { num: '4', b: '12', t: '', l: '' });
  assert.equal(blockTotal(b[1]), 35);
});

test('ส่งออก: แถวรวมและรวมทั้งแผ่นถูกต้อง, เลข 0 นำหน้าไม่หาย', () => {
  const s = createSheet({ name: 'ทดสอบ' });
  s.blocks[0].rows[0] = { num: '04', b: '24', t: '', l: '20' };
  const { rows } = sheetToGrid(s);
  assert.equal(rows.at(-1)[2], 44);
  assert.equal(rows.at(-2)[2], 44);
  assert.ok(rows.every((r) => r.length === 13));
  assert.match(sheetsToCsv([s]), /="04",24,,20/);
});

// ---------- ตัวแปลงคำตอบ AI ----------
import { parseSheetJson } from '../js/readers/sheet-prompt.js';
import { countUnsure } from '../js/models/sheet.js';

test('parseSheetJson: วางตามเลขแถว, ทำความสะอาดค่า, เก็บ unsure', () => {
  const text = '```json\n' + JSON.stringify({
    blocks: [
      { rows: [{ row: 1, num: '875', b: '120', t: '120', l: '' }, { row: 3, num: '57', b: '60', t: '', l: '6O', unsure: ['b'] }] },
      { rows: [] },
      { rows: [{ row: 28, num: '86', b: '24', t: '', l: '24' }] },
    ],
  }) + '\n```';
  const { blocks } = parseSheetJson(text);
  const norm = normalizeBlocks(blocks);
  assert.deepEqual(norm[0].rows[0], { num: '875', b: '120', t: '120', l: '' });
  assert.equal(norm[0].rows[1].num, '');
  assert.equal(norm[0].rows[2].l, '6');               // 'O' ถูกตัด
  assert.deepEqual(norm[0].rows[2].unsure.sort(), ['b', 'l']); // และถูกทำเครื่องหมายไม่แน่ใจ
  assert.equal(norm[2].rows[27].num, '86');
  const s = createSheet(); s.blocks = norm;
  assert.equal(countUnsure(s), 2);
  assert.equal(sheetTotals(s).total, 240 + 66 + 48);
});
