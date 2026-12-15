// ============================================================
// readers/sheet-prompt.js — คำสั่ง (prompt) ที่ส่งให้ AI + ตัวแปลงคำตอบ
// ใช้ร่วมกันทุกเจ้า (Gemini / Claude / GPT) — แก้คำสั่งที่นี่ที่เดียว
//
// วิธีอ่าน: แยกถาม "ทีละช่อง" (ซ้าย / กลาง / ขวา) ยิงพร้อมกัน 3 คำขอ
//   - แต่ละคำขอตอบสั้นลง 3 เท่า → เสร็จเร็วขึ้น
//   - AI โฟกัสช่องเดียว → สับสนข้ามช่องน้อยลง
// รูปแบบคำตอบ: บรรทัดละแถว "แถว,เลข,บ,ต,ล" (สั้นกว่า JSON มาก = เร็วกว่า)
// ============================================================

import { BLOCK_COUNT, ROWS_PER_BLOCK } from '../config.js';

const BLOCK_NAMES = ['LEFT', 'MIDDLE', 'RIGHT'];
const BLOCK_WHERE = [
  'the 4 columns immediately to the right of the printed row numbers (1, 2, 3 …) on the far left',
  'the 4 columns in the middle of the table',
  'the 4 columns on the right side of the table',
];

/** คำสั่งสำหรับอ่านช่องที่ blockIndex (0 = ซ้าย) */
export function blockPrompt(blockIndex) {
  return `
Transcribe ONE block of a handwritten number table in this photo.

WHAT TO IGNORE
- Ignore everything above the table (header boxes such as "ว.บ.", "ชื่อ", "วันที่", "ว.ล." and anything written in them).
- Ignore the "รวม" row at the bottom, the background, and the other two blocks.

WHICH BLOCK
- The table has ${BLOCK_COUNT} blocks side by side. Each block has 4 columns: [number] [บ.] [ต.] [ล.]
  (the first column of each block has no header).
- Read ONLY the ${BLOCK_NAMES[blockIndex]} block: ${BLOCK_WHERE[blockIndex]}.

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
