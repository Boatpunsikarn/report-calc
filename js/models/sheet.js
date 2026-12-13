// ============================================================
// models/sheet.js — โครงสร้างข้อมูลของกระดาษ 1 แผ่น
//
// Sheet = {
//   id, name, createdAt, updatedAt,
//   imageId: string | null,          // รูปที่เก็บใน IndexedDB
//   status: 'pending' | 'reading' | 'done' | 'error',
//   error: string | null,
//   blocks: [                        // BLOCK_COUNT ช่อง
//     { rows: [ { num, b, t, l, unsure? } ] } // ROWS_PER_BLOCK แถว (เก็บเป็นข้อความตามที่พิมพ์)
//                                              // unsure = ['b', ...] ช่องที่ AI ไม่แน่ใจ
//   ]
// }
// ============================================================

import { BLOCK_COUNT, ROWS_PER_BLOCK, LABEL_FIELD, AMOUNT_FIELDS } from '../config.js';

export const ROW_KEYS = [LABEL_FIELD.key, ...AMOUNT_FIELDS.map((f) => f.key)];

export function newId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

export function createEmptyRow() {
  return Object.fromEntries(ROW_KEYS.map((k) => [k, '']));
}

export function createEmptyBlocks() {
  return Array.from({ length: BLOCK_COUNT }, () => ({
    rows: Array.from({ length: ROWS_PER_BLOCK }, createEmptyRow),
  }));
}

export function createSheet({ name = '', imageId = null, status = 'done' } = {}) {
  const now = Date.now();
  return {
    id: newId(),
    name,
    createdAt: now,
    updatedAt: now,
    imageId,
    status,
    error: null,
    blocks: createEmptyBlocks(),
  };
}

/**
 * แปลงผลลัพธ์จากตัวอ่าน (หรือข้อมูลเก่า) ให้เป็นรูปแบบมาตรฐานเสมอ
 * — ครบ BLOCK_COUNT ช่อง ช่องละ ROWS_PER_BLOCK แถว ค่าทุกช่องเป็น string
 * รับได้ทั้ง [{rows:[...]}] และ [[...]]
 */
export function normalizeBlocks(input) {
  const blocks = createEmptyBlocks();
  if (!Array.isArray(input)) return blocks;
  input.slice(0, BLOCK_COUNT).forEach((block, bi) => {
    const rows = Array.isArray(block) ? block : block?.rows;
    if (!Array.isArray(rows)) return;
    rows.slice(0, ROWS_PER_BLOCK).forEach((row, ri) => {
      if (!row) return;
      const target = blocks[bi].rows[ri];
      for (const k of ROW_KEYS) {
        const v = row[k];
        target[k] = v == null ? '' : String(v).trim();
      }
      // ช่องที่ AI ไม่แน่ใจ (ถ้ามี) — ไว้ไฮไลต์ให้คนเช็ก
      const unsure = Array.isArray(row.unsure) ? row.unsure.filter((k) => ROW_KEYS.includes(k)) : [];
      if (unsure.length) target.unsure = unsure;
    });
  });
  return blocks;
}

/** นับช่องที่ AI ไม่แน่ใจ (ยังไม่ได้แก้/ยืนยัน) */
export function countUnsure(sheet) {
  return sheet.blocks.reduce((n, b) => n + b.rows.reduce((m, r) => m + (r.unsure?.length || 0), 0), 0);
}

/** ตารางว่างทั้งหมดหรือไม่ */
export function isSheetEmpty(sheet) {
  return sheet.blocks.every((b) => b.rows.every((r) => ROW_KEYS.every((k) => r[k] === '')));
}

/** ตั้งชื่อแผ่นจากชื่อไฟล์ เช่น "38989.jpg" → "38989" */
export function nameFromFile(fileName) {
  return String(fileName || '').replace(/\.[^.]+$/, '').trim();
}
