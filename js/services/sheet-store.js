// ============================================================
// services/sheet-store.js — สถานะของแอป (แผ่นทั้งหมด + แผ่นที่เลือก)
// ทุกการเปลี่ยนแปลงข้อมูลผ่านที่นี่ แล้วแจ้งหน้าจอผ่านเหตุการณ์:
//   'list'    — มีการเพิ่ม/ลบ/เปลี่ยนชื่อ/สถานะ แผ่น
//   'select'  — เปลี่ยนแผ่นที่เลือก
//   'cell'    — แก้ค่า 1 ช่อง (payload = sheet) — หน้าจอแค่คำนวณยอดใหม่
//   'sheet'   — ข้อมูลตารางถูกแทนทั้งชุด เช่น อ่านรูปเสร็จ (payload = sheet)
// และบันทึกลงเครื่องอัตโนมัติ
// ============================================================

import { Emitter, debounce } from '../core/events.js';
import { sheetRepo } from '../storage/repository.js';
import { settings } from '../storage/settings.js';
import { createSheet } from '../models/sheet.js';
import { SAVE_DEBOUNCE_MS, DEFAULT_BLOCK_COUNT } from '../config.js';

class SheetStore extends Emitter {
  sheets = [];
  selectedId = null;
  #dirty = new Set();
  #flushSoon = debounce(() => this.flush(), SAVE_DEBOUNCE_MS);

  async load() {
    this.sheets = await sheetRepo.list();
    // แผ่นที่ค้างสถานะ "กำลังอ่าน" ตอนปิดแอป ให้กลับเป็นรออ่าน
    for (const s of this.sheets) if (s.status === 'reading') s.status = 'pending';
    const saved = settings.get('selectedSheetId');
    this.selectedId = this.get(saved) ? saved : this.sheets[0]?.id ?? null;
    this.emit('list');
    this.emit('select');
  }

  get(id) {
    return this.sheets.find((s) => s.id === id) || null;
  }

  get selected() {
    return this.get(this.selectedId);
  }

  select(id) {
    if (id === this.selectedId) return;
    this.selectedId = id;
    settings.set('selectedSheetId', id);
    this.emit('select');
  }

  async add(partial = {}) {
    const mode = settings.get('blockMode'); // 'auto' | '3' | '4'
    const blockCount = mode === 'auto' ? DEFAULT_BLOCK_COUNT : Number(mode) || DEFAULT_BLOCK_COUNT;
    const sheet = createSheet({ blockCount, ...partial, name: partial.name || this.#nextName() });
    this.sheets.push(sheet);
    await sheetRepo.save(sheet);
    this.emit('list');
    return sheet;
  }

  async remove(id) {
    const sheet = this.get(id);
    if (!sheet) return;
    const idx = this.sheets.indexOf(sheet);
    this.sheets.splice(idx, 1);
    this.#dirty.delete(id);
    await sheetRepo.remove(sheet);
    if (this.selectedId === id) {
      this.selectedId = null;
      this.select(this.sheets[Math.min(idx, this.sheets.length - 1)]?.id ?? null);
    }
    this.emit('list');
  }

  async removeAll() {
    this.sheets = [];
    this.#dirty.clear();
    await sheetRepo.clearAll();
    this.selectedId = null;
    settings.set('selectedSheetId', null);
    this.emit('list');
    this.emit('select');
  }

  /** แก้ค่า 1 ช่องในตาราง (เรียกตอนพิมพ์) — ไม่วาดหน้าจอใหม่ทั้งหมด */
  setCell(id, blockIndex, rowIndex, key, value) {
    const sheet = this.get(id);
    if (!sheet) return;
    const row = sheet.blocks[blockIndex].rows[rowIndex];
    row[key] = value;
    if (row.unsure) {
      row.unsure = row.unsure.filter((k) => k !== key); // แก้แล้ว = ยืนยันแล้ว
      if (!row.unsure.length) delete row.unsure;
    }
    this.#touch(sheet);
    this.emit('cell', sheet);
  }

  /** กดยืนยันช่องที่ AI ไม่แน่ใจ โดยไม่แก้ค่า */
  confirmCell(id, blockIndex, rowIndex, key) {
    const sheet = this.get(id);
    const row = sheet?.blocks[blockIndex].rows[rowIndex];
    if (!row?.unsure?.includes(key)) return;
    this.setCell(id, blockIndex, rowIndex, key, row[key]);
  }

  /** แก้ข้อมูลระดับแผ่น เช่น name, status, blocks */
  update(id, patch) {
    const sheet = this.get(id);
    if (!sheet) return;
    Object.assign(sheet, patch);
    this.#touch(sheet);
    if ('blocks' in patch || 'blockCount' in patch) this.emit('sheet', sheet);
    this.emit('list');
  }

  /** บันทึกทุกแผ่นที่ค้างอยู่ทันที */
  async flush() {
    const ids = [...this.#dirty];
    this.#dirty.clear();
    await Promise.all(ids.map((id) => this.get(id)).filter(Boolean).map((s) => sheetRepo.save(s)));
  }

  #touch(sheet) {
    sheet.updatedAt = Date.now();
    this.#dirty.add(sheet.id);
    this.#flushSoon();
  }

  #nextName() {
    return `แผ่นที่ ${this.sheets.length + 1}`;
  }
}

export const store = new SheetStore();
