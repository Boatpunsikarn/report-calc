// ============================================================
// services/sheet-store.js — สถานะของแอป (คน + แผ่น + แผ่นที่เลือก)
// แยกข้อมูลตาม "คน": แต่ละคนมีแผ่นของตัวเอง สลับคนแล้วเห็นแค่ของคนนั้น
//   all     — แผ่นทั้งหมดในเครื่อง
//   sheets  — เฉพาะแผ่นของคนที่เลือกอยู่
// ทุกการเปลี่ยนแปลงข้อมูลผ่านที่นี่ แล้วแจ้งหน้าจอผ่านเหตุการณ์:
//   'people'  — เพิ่ม/ลบ/เปลี่ยนชื่อ/สลับ คน
//   'list'    — มีการเพิ่ม/ลบ/เปลี่ยนชื่อ/สถานะ แผ่น
//   'select'  — เปลี่ยนแผ่นที่เลือก
//   'cell'    — แก้ค่า 1 ช่อง (payload = sheet) — หน้าจอแค่คำนวณยอดใหม่
//   'sheet'   — ข้อมูลตารางถูกแทนทั้งชุด เช่น อ่านรูปเสร็จ (payload = sheet)
// และบันทึกลงเครื่องอัตโนมัติ
// ============================================================

import { Emitter, debounce } from '../core/events.js';
import { sheetRepo } from '../storage/repository.js';
import { settings } from '../storage/settings.js';
import { createSheet, newId } from '../models/sheet.js';
import { SAVE_DEBOUNCE_MS, DEFAULT_BLOCK_COUNT } from '../config.js';

const DEFAULT_PERSON_NAME = 'คนที่ 1';

class SheetStore extends Emitter {
  all = [];
  sheets = [];
  people = []; // [{ id, name }]
  personId = null;
  selectedId = null;
  #dirty = new Set();
  #flushSoon = debounce(() => this.flush(), SAVE_DEBOUNCE_MS);

  async load() {
    this.all = await sheetRepo.list();
    this.people = settings.get('people') || [];
    if (!this.people.length) this.people = [{ id: newId(), name: DEFAULT_PERSON_NAME }];
    this.personId = this.person(settings.get('personId')) ? settings.get('personId') : this.people[0].id;
    this.#savePeople();
    for (const s of this.all) {
      // แผ่นที่ค้างสถานะ "กำลังอ่าน" ตอนปิดแอป ให้กลับเป็นรออ่าน
      if (s.status === 'reading') s.status = 'pending';
      // แผ่นเก่า (ก่อนมีระบบแยกคน) หรือของคนที่ถูกลบ → ให้คนแรก
      if (!this.person(s.personId)) {
        s.personId = this.people[0].id;
        this.#dirty.add(s.id);
      }
    }
    this.#flushSoon();
    this.#refilter();
    const saved = (settings.get('selectedByPerson') || {})[this.personId];
    this.selectedId = this.get(saved)?.personId === this.personId ? saved : this.sheets[0]?.id ?? null;
    this.emit('people');
    this.emit('list');
    this.emit('select');
  }

  // ---------- คน ----------
  person(id) {
    return this.people.find((p) => p.id === id) || null;
  }

  get currentPerson() {
    return this.person(this.personId);
  }

  switchPerson(id) {
    if (id === this.personId || !this.person(id)) return;
    this.personId = id;
    settings.set('personId', id);
    this.#refilter();
    const saved = (settings.get('selectedByPerson') || {})[id];
    this.selectedId = null;
    this.emit('people');
    this.emit('list');
    this.select(this.sheets.some((s) => s.id === saved) ? saved : this.sheets[0]?.id ?? null);
    if (!this.selectedId) this.emit('select');
  }

  addPerson(name) {
    const p = { id: newId(), name: name.trim() || `คนที่ ${this.people.length + 1}` };
    this.people.push(p);
    this.#savePeople();
    this.switchPerson(p.id);
    return p;
  }

  renamePerson(id, name) {
    const p = this.person(id);
    if (!p || !name.trim()) return;
    p.name = name.trim();
    this.#savePeople();
    this.emit('people');
  }

  /** ลบคน พร้อมแผ่นและรูปของคนนั้นทั้งหมด (ต้องเหลืออย่างน้อย 1 คน) */
  async removePerson(id) {
    if (this.people.length <= 1 || !this.person(id)) return;
    const mine = this.all.filter((s) => s.personId === id);
    await Promise.all(mine.map((s) => sheetRepo.remove(s)));
    this.all = this.all.filter((s) => s.personId !== id);
    this.people = this.people.filter((p) => p.id !== id);
    this.#savePeople();
    if (this.personId === id) {
      this.personId = null;
      this.switchPerson(this.people[0].id);
    } else this.emit('people');
  }

  countFor(personId) {
    return this.all.filter((s) => s.personId === personId).length;
  }

  #savePeople() {
    settings.set('people', this.people);
    settings.set('personId', this.personId);
  }

  #refilter() {
    this.sheets = this.all.filter((s) => s.personId === this.personId);
  }

  // ---------- แผ่น ----------
  /** หาแผ่นจากทุกคน (งานอ่านรูปที่ค้างอยู่ยังอัปเดตได้แม้สลับคนไปแล้ว) */
  get(id) {
    return this.all.find((s) => s.id === id) || null;
  }

  get selected() {
    return this.get(this.selectedId);
  }

  select(id) {
    if (id === this.selectedId) return;
    this.selectedId = id;
    settings.set('selectedByPerson', { ...settings.get('selectedByPerson'), [this.personId]: id });
    this.emit('select');
  }

  async add(partial = {}) {
    const mode = settings.get('blockMode'); // 'auto' | '3' | '4'
    const blockCount = mode === 'auto' ? DEFAULT_BLOCK_COUNT : Number(mode) || DEFAULT_BLOCK_COUNT;
    const sheet = createSheet({ blockCount, ...partial, name: partial.name || this.#nextName() });
    sheet.personId = this.personId;
    this.all.push(sheet);
    this.#refilter();
    await sheetRepo.save(sheet);
    this.emit('list');
    return sheet;
  }

  async remove(id) {
    const sheet = this.get(id);
    if (!sheet) return;
    const idx = this.sheets.indexOf(sheet);
    this.all = this.all.filter((s) => s.id !== id);
    this.#refilter();
    this.#dirty.delete(id);
    await sheetRepo.remove(sheet);
    if (this.selectedId === id) {
      this.selectedId = null;
      this.select(this.sheets[Math.min(idx, this.sheets.length - 1)]?.id ?? null);
    }
    this.emit('list');
  }

  /** ลบทุกแผ่นของคนที่เลือกอยู่ (คนอื่นไม่โดน) */
  async removeAll() {
    const mine = this.sheets;
    await Promise.all(mine.map((s) => sheetRepo.remove(s)));
    mine.forEach((s) => this.#dirty.delete(s.id));
    this.all = this.all.filter((s) => s.personId !== this.personId);
    this.#refilter();
    this.selectedId = null;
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
    if (sheet.personId === this.personId) this.emit('list');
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
