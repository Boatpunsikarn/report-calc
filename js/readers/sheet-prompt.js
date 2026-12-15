// ============================================================
// readers/sheet-prompt.js — คำสั่ง (prompt) ที่ส่งให้ AI + ตัวแปลงคำตอบ
// ใช้ร่วมกันทุกเจ้า (Gemini / Claude / GPT) — แก้คำสั่งที่นี่ที่เดียว
//
// วิธีอ่าน: แยกถาม "ทีละช่อง" (ซ้าย / กลาง / ขวา) ยิงพร้อมกัน 3 คำขอ
//   - แต่ละคำขอตอบสั้นลง 3 เท่า → เสร็จเร็วขึ้น
//   - AI โฟกัสช่องเดียว → สับสนข้ามช่องน้อยลง
// รูปแบบคำตอบ: บรรทัดละแถว "แถว,เลข,บ,ต,ล" (สั้นกว่า JSON มาก = เร็วกว่า)
// ============================================================

import { ROWS_PER_BLOCK, BLOCK_COUNT_OPTIONS } from '../config.js';

const MIN_BLOCKS = Math.min(...BLOCK_COUNT_OPTIONS);

const ORDINALS = ['1st', '2nd', '3rd', '4th'];

/**
 * คำสั่งสำหรับอ่านช่องที่ blockIndex (0 = ซ้ายสุด)
 * @param {number} blockIndex
 * @param {number|null} blockCount  3 / 4 ถ้ารู้แน่ · null = ไม่รู้ (ให้ AI ตอบ NONE ถ้าไม่มีช่องนี้)
 */
export function blockPrompt(blockIndex, blockCount = null) {
  const layout = blockCount
    ? `The table has ${blockCount} blocks side by side.`
    : 'The table has 3 or 4 blocks side by side (count the groups of "บ. ต. ล." headers).';
  const where =
    blockIndex === 0
      ? 'the leftmost block: the 4 columns immediately to the right of the printed row numbers (1, 2, 3 …)'
      : `the ${ORDINALS[blockIndex]} block counting from the left` +
        (blockCount && blockIndex === blockCount - 1 ? ' (the rightmost block)' : '');
  // ช่องที่อาจไม่มี (เช่น ช่อง 4 ตอนไม่รู้ว่ากระดาษมี 3 หรือ 4) → ให้ตอบ NONE ได้
  const none = blockCount || blockIndex < MIN_BLOCKS
    ? ''
    : `\n- If the table does NOT have a ${ORDINALS[blockIndex]} block, reply with exactly: NONE`;
  return `
Transcribe ONE block of a handwritten number table in this photo.

WHAT TO IGNORE
- Ignore everything above the table (header boxes such as "ว.บ.", "ชื่อ", "วันที่", "ว.ล." and anything written in them).
- Ignore the "รวม" row at the bottom, the background, and the other blocks.

WHICH BLOCK
- ${layout} Each block has 4 columns: [number] [บ.] [ต.] [ล.]
  (the first column of each block has no header).
- Read ONLY ${where}.${none}

OUTPUT FORMAT — plain text, one line per printed row, nothing else:
row,number,บ,ต,ล
- "row" is the printed row number (1, 2, 3 …). Write every row up to the last printed row (usually 28), even if empty.
- Leave empty cells empty, e.g. "7,02,24,,24" or "12,,,,".
- Keep leading zeros in the number column (e.g. 02, 066).
- If you are unsure of a value, write your best guess followed by "?", e.g. "5,85?,240,,240".
- No headers, no explanations, no code fences.

HANDWRITING NOTES (this writer)
- The digit 4 is written like the Thai letter "ม" / "u" / "ч" (open loop with a tail). So "2ม" = 24, "มo" = 40, "ม6" = 46, "6ม" = 64, "0ม" = 04, "3ม" = 34, "มม" = 44.
- The digit 2 after 1 often looks like "R", "ใ" or "ก": "1R" / "1ใ" = 12.
- 0 can look like "o" or "a"; 6 can look like "b"; 7 can have a bar; 1 may have a flag.
- Amounts in บ./ต./ล. are usually one of: 12, 20, 24, 30, 36, 40, 60, 96, 100, 120, 240 (others are possible — write what is there).
- Read each cell on its own. Do not calculate, and do not copy from neighbouring rows.
`.trim();
}

/** AI บอกว่าไม่มีช่องนี้ */
export function isNoneAnswer(text) {
  return /^\s*NONE\s*$/i.test(String(text || '').replace(/```[a-z]*|```/gi, ''));
}

/**
 * แปลงคำตอบ 1 ช่อง → rows (index = เลขแถว - 1) ยาว ROWS_PER_BLOCK
 * ทนต่อคำตอบเพี้ยน: ข้ามบรรทัดที่ไม่ใช่ข้อมูล, ตัดตัวอักษรแปลก ๆ ออก (และทำเครื่องหมายไม่แน่ใจ)
 */
export function parseBlockText(text) {
  const rows = Array(ROWS_PER_BLOCK).fill(null);
  const lines = String(text || '')
    .replace(/```[a-z]*|```/gi, '')
    .split(/\r?\n/);
  for (const line of lines) {
    const m = line.trim().match(/^(\d{1,2})\s*[,|;\t]\s*(.*)$/);
    if (!m) continue;
    const idx = Number(m[1]) - 1;
    if (idx < 0 || idx >= ROWS_PER_BLOCK) continue;
    const cells = m[2].split(/\s*[,|;\t]\s*/);
    const row = { unsure: [] };
    ['num', 'b', 't', 'l'].forEach((k, i) => {
      const raw = (cells[i] || '').trim();
      const value = raw.replace(/[^\d.]/g, '');
      row[k] = value;
      // มี ? หรือมีตัวแปลกที่ถูกตัดทิ้ง → ให้คนเช็ก
      if (raw.includes('?') || value !== raw.replace(/[?\s]/g, '')) row.unsure.push(k);
    });
    rows[idx] = row;
  }
  return rows;
}
