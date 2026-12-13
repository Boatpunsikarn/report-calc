// ============================================================
// storage/repository.js — บันทึก/โหลด แผ่นงานและรูป
// ส่วนอื่นของแอปเรียกผ่านไฟล์นี้เท่านั้น (ไม่แตะ IndexedDB ตรง ๆ)
// ถ้าวันหลังอยากย้ายไปเก็บที่อื่น แก้แค่ไฟล์นี้
// ============================================================

import { db, STORES } from './db.js';
import { normalizeBlocks, newId } from '../models/sheet.js';

export const sheetRepo = {
  async list() {
    const all = await db.getAll(STORES.sheets);
    return all
      .map((s) => ({ ...s, blocks: normalizeBlocks(s.blocks) })) // เผื่อเปลี่ยนจำนวนแถวใน config ภายหลัง
      .sort((a, b) => a.createdAt - b.createdAt);
  },
  save(sheet) {
    return db.put(STORES.sheets, sheet);
  },
  async remove(sheet) {
    await db.delete(STORES.sheets, sheet.id);
    if (sheet.imageId) await db.delete(STORES.images, sheet.imageId);
  },
  async clearAll() {
    await db.clear(STORES.sheets);
    await db.clear(STORES.images);
  },
};

export const imageRepo = {
  /** @returns {Promise<string>} imageId */
  async add(blob) {
    const id = newId();
    await db.put(STORES.images, blob, id);
    return id;
  },
  get(id) {
    return db.get(STORES.images, id);
  },
};
