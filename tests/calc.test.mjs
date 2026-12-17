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

test('normalizeBlocks เติมให้ครบ 4 ช่อง x 35 แถว และตัดส่วนเกิน', () => {
  const b = normalizeBlocks([[{ num: 4, b: 12 }], { rows: Array(50).fill({ b: '1' }) }]);
  assert.equal(b.length, 4);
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
import { parseBlockText, blockPrompt } from '../js/readers/sheet-prompt.js';
import { countUnsure } from '../js/models/sheet.js';

test('parseBlockText: บรรทัดละแถว, ช่องว่าง, ?, ตัวแปลก, บรรทัดขยะ', () => {
  const text = [
    'Here is the block:',
    '```',
    '1,137,100,100,',
    '2,37,100,,100',
    '4,58?,240,,24O',
    '7,02,24,,24',
    '12,,,,',
    '28,55,60,,60',
    '40,1,1,1,1',
    '```',
  ].join('\n');
  const rows = parseBlockText(text);
  assert.equal(rows.length, 35);
  assert.deepEqual(rows[0], { num: '137', b: '100', t: '100', l: '', unsure: [] });
  assert.equal(rows[2], null);
  assert.deepEqual(rows[3], { num: '58', b: '240', t: '', l: '24', unsure: ['num', 'l'] });
  assert.equal(rows[6].num, '02');
  assert.deepEqual(rows[11], { num: '', b: '', t: '', l: '', unsure: [] });
  assert.equal(rows[27].l, '60');

  const s = createSheet();
  s.blocks = normalizeBlocks([{ rows }, { rows: [] }, { rows: [] }]);
  assert.equal(countUnsure(s), 2);
  assert.equal(sheetTotals(s).total, 200 + 200 + 264 + 48 + 120);
});

test('blockPrompt: แต่ละช่องบอกตำแหน่งต่างกัน และสั่งไม่สนหัวกระดาษ', () => {
  assert.match(blockPrompt(0), /leftmost/);
  assert.match(blockPrompt(1, 3), /2nd block/);
  assert.match(blockPrompt(2, 3), /rightmost/);
  assert.doesNotMatch(blockPrompt(2), /NONE/);
  assert.match(blockPrompt(3), /NONE/);
  assert.doesNotMatch(blockPrompt(3, 4), /NONE/);
  assert.match(blockPrompt(0), /Ignore everything above the table/);
});

test('รูปตัวอย่างจริง (ถอดด้วยตาคน): รวมช่อง 2904 / 2316 / 4200 รวมทั้งแผ่น 9420', async () => {
  const { readFileSync } = await import('node:fs');
  const text = readFileSync(new URL('./fixtures/sheet-2-expected.txt', import.meta.url), 'utf8');
  const parts = text.split(/^\[(?:LEFT|MIDDLE|RIGHT)\]$/m).slice(1);
  const s = createSheet();
  s.blocks = normalizeBlocks(parts.map((p) => ({ rows: parseBlockText(p) })));
  assert.deepEqual(sheetTotals(s), { blocks: [2904, 2316, 4200], total: 9420 });
});

test('แผ่น 4 ช่อง: รวม 4 ช่อง, แผ่นเก่าไม่มี blockCount = 3 ช่อง, ส่งออกกว้าง 17 คอลัมน์', () => {
  const s = createSheet({ blockCount: 4 });
  s.blocks[0].rows[0].b = '10';
  s.blocks[3].rows[0].l = '5';
  assert.deepEqual(sheetTotals(s), { blocks: [10, 0, 0, 5], total: 15 });
  assert.ok(sheetToGrid(s).rows.every((r) => r.length === 17));
  const old = { ...s, blockCount: undefined };
  assert.deepEqual(sheetTotals(old), { blocks: [10, 0, 0], total: 10 }); // ช่อง 4 ไม่นับเมื่อเป็นแผ่น 3 ช่อง
});

// ---------- โควตา / โหมดคำขอเดียว ----------
import { quotaKind, retryDelayMs } from '../js/readers/http.js';
import { parseSheetText, sheetPrompt } from '../js/readers/sheet-prompt.js';

test('แยกโควตารายวัน/รายนาที และอ่าน retryDelay', () => {
  const daily = { error: { message: 'Quota exceeded', details: [{ '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] }, { '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '40s' }] } };
  const minute = { error: { message: 'Quota exceeded', details: [{ violations: [{ quotaId: 'GenerateRequestsPerMinutePerProjectPerModel-FreeTier' }] }, { retryDelay: '12.5s' }] } };
  assert.equal(quotaKind(daily), 'daily');
  assert.equal(quotaKind(minute), 'minute');
  assert.equal(quotaKind({ error: { message: 'x' } }), null);
  assert.equal(retryDelayMs(minute), 13000);
  assert.equal(retryDelayMs({ error: {} }, { headers: { get: () => '3' } }), 3000);
});

test('โหมดคำขอเดียว: แปลงคำตอบทั้งแผ่น (ตรงกับรูปตัวอย่าง)', async () => {
  const { readFileSync } = await import('node:fs');
  const text = readFileSync(new URL('./fixtures/sheet-2-expected.txt', import.meta.url), 'utf8');
  const parts = text.split(/^\[(?:LEFT|MIDDLE|RIGHT)\]$/m).slice(1);
  const answer = 'BLOCKS=3\n' + parts.map((p, b) => p.trim().split('\n').map((l) => `${b + 1},${l}`).join('\n')).join('\n');
  const r = parseSheetText(answer);
  assert.equal(r.blockCount, 3);
  const s = createSheet();
  s.blocks = normalizeBlocks(r.blocks);
  assert.deepEqual(sheetTotals(s), { blocks: [2904, 2316, 4200], total: 9420 });
  assert.match(sheetPrompt(), /BLOCKS=3 or BLOCKS=4/);
  assert.doesNotMatch(sheetPrompt(4), /BLOCKS=/);
});

// ---------- ตัวเลขยอดฮิต ----------
import { rankNumbers } from '../js/core/ranking.js';

test('ยอดฮิต: รวมตามเลข แยก 2/3 ตัว เรียงมากไปน้อย, 0 นำหน้านับเป็นเลขของมัน', () => {
  const a = createSheet();
  a.blocks[0].rows[0] = { num: '24', b: '12', t: '12', l: '' };
  a.blocks[1].rows[0] = { num: '24', b: '', t: '', l: '6' };
  a.blocks[2].rows[0] = { num: '04', b: '100', t: '', l: '' };
  a.blocks[0].rows[1] = { num: '895', b: '12', t: '12', l: '12' };
  a.blocks[0].rows[2] = { num: '7', b: '5', t: '', l: '' };   // 1 หลัก → ข้าม
  a.blocks[0].rows[3] = { num: '33', b: '', t: '', l: '' };   // มูลค่า 0
  const b = createSheet();
  b.blocks[0].rows[0] = { num: '895', b: '1', t: '', l: '' };
  b.blocks[3].rows[0] = { num: '24', b: '999', t: '', l: '' }; // ช่อง 4 ของแผ่น 3 ช่อง → ไม่นับ
  const r = rankNumbers([a, b]);
  assert.deepEqual(r.groups[0].items, [
    { num: '04', total: 100, count: 1, rank: 1 },
    { num: '24', total: 30, count: 2, rank: 2 },
    { num: '33', total: 0, count: 1, rank: 3 },
  ]);
  assert.deepEqual(r.groups[1].items, [{ num: '895', total: 37, count: 2, rank: 1 }]);
  assert.equal(r.skipped, 1);
  const all = rankNumbers([a], { showAll: true });
  assert.equal(all.groups[0].items.length, 100);
  assert.equal(all.groups[1].items.length, 1000);
  assert.equal(all.groups[1].items.at(-1).num, '999');
});

test('ส่งออกยอดฮิต: 2 กลุ่มข้างกัน, เลขเป็นข้อความ, แถวรวม', async () => {
  const { rankingToGrid } = await import('../js/export/ranking-layout.js');
  const { gridsToCsv } = await import('../js/export/csv.js');
  const a = createSheet();
  a.blocks[0].rows[0] = { num: '04', b: '100', t: '', l: '' };
  a.blocks[0].rows[1] = { num: '895', b: '12', t: '12', l: '12' };
  const g = rankingToGrid(rankNumbers([a]), 'T');
  assert.ok(g.rows.every((r) => r.length === 7));
  assert.deepEqual(g.rows[3], [1, '04', 100, null, 1, '895', 36]);
  assert.deepEqual(g.rows.at(-1), ['รวม', null, 100, null, 'รวม', null, 36]);
  assert.match(gridsToCsv([g]), /1,="04",100,,1,895,36/);
});
