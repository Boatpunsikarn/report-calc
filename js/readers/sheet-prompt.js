// ============================================================
// readers/sheet-prompt.js — คำสั่ง (prompt) และรูปแบบ JSON ที่ให้ AI ตอบ
// ใช้ร่วมกันทุกเจ้า (Gemini / Claude / GPT) — แก้คำสั่งที่นี่ที่เดียว
// ============================================================

import { BLOCK_COUNT, ROWS_PER_BLOCK } from '../config.js';

export const SHEET_PROMPT = `
You are reading a photo of a handwritten Thai report sheet. Transcribe it exactly.

LAYOUT
- The printed sheet has ${BLOCK_COUNT} side-by-side blocks (left, middle, right).
- Each block has numbered rows (usually 28, sometimes up to ${ROWS_PER_BLOCK}). Row numbers are printed on the far left.
- Each block has 4 columns, left to right:
  1. "num"  — an unlabeled column: a handwritten number used as a label (e.g. 875, 04, 064). Keep leading zeros. It is NOT an amount.
  2. "b"    — column headed "บ."
  3. "t"    — column headed "ต."
  4. "l"    — column headed "ล."
- Ignore the printed "รวม" (total) row at the bottom and anything outside the table.

RULES
- Output one entry per row that has ANY handwriting, with "row" = the printed row number (1-based).
- Each cell is a string of digits exactly as written (may contain a decimal point). Empty cell → "".
- Do not calculate, guess missing values, or copy values from neighbouring rows. Read each cell on its own.
- Handwritten digits to watch: "4" is often written like "ม"/"ч", "1" may have a flag, "7" may have a bar, "9" vs "4", "0" vs "6".
- If you are not confident about a cell, still give your best reading and list that column key ("num","b","t","l") in "unsure".
- Always return exactly ${BLOCK_COUNT} blocks in order left → right, even if a block is empty.
`.trim();

/** JSON Schema ของคำตอบ (ใช้ชื่อสั้นเพื่อประหยัด token) */
export const SHEET_SCHEMA = {
  type: 'object',
  properties: {
    blocks: {
      type: 'array',
      minItems: BLOCK_COUNT,
      maxItems: BLOCK_COUNT,
      items: {
        type: 'object',
        properties: {
          rows: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                row: { type: 'integer', minimum: 1, maximum: ROWS_PER_BLOCK },
                num: { type: 'string' },
                b: { type: 'string' },
                t: { type: 'string' },
                l: { type: 'string' },
                unsure: { type: 'array', items: { type: 'string', enum: ['num', 'b', 't', 'l'] } },
              },
              required: ['row', 'num', 'b', 't', 'l'],
            },
          },
        },
        required: ['rows'],
      },
    },
  },
  required: ['blocks'],
};

/**
 * แปลงคำตอบ AI (ข้อความ JSON) → { blocks } ตามรูปแบบของแอป
 * วางแถวตามเลขแถว "row" (ไม่ใช่ลำดับใน array) เพราะ AI ข้ามแถวว่าง
 */
export function parseSheetJson(text) {
  const data = JSON.parse(stripFences(text));
  const blocks = Array.isArray(data?.blocks) ? data.blocks : [];
  return {
    blocks: blocks.slice(0, BLOCK_COUNT).map((block) => {
      const rows = [];
      (block?.rows || []).forEach((r, i) => {
        const idx = Number.isInteger(r?.row) ? r.row - 1 : i;
        if (idx < 0 || idx >= ROWS_PER_BLOCK) return;
        const unsure = new Set(Array.isArray(r.unsure) ? r.unsure : []);
        const row = { unsure: [] };
        for (const k of ['num', 'b', 't', 'l']) {
          const raw = String(r[k] ?? '').trim();
          row[k] = clean(raw);
          if (row[k] !== raw.replace(/,/g, '')) unsure.add(k); // มีตัวแปลก ๆ ถูกตัดทิ้ง → ให้คนเช็ก
        }
        row.unsure = [...unsure].filter((k) => ['num', 'b', 't', 'l'].includes(k));
        rows[idx] = row;
      });
      return { rows: Array.from({ length: ROWS_PER_BLOCK }, (_, i) => rows[i] || null) };
    }),
  };
}

/** เก็บเฉพาะตัวเลขและจุดทศนิยม (AI บางทีใส่ช่องว่าง/ลูกน้ำ/ตัวอักษรมา) */
function clean(v) {
  return String(v ?? '').replace(/[^\d.]/g, '');
}

function stripFences(text) {
  return String(text).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
}
