// ============================================================
// storage/settings.js — การตั้งค่าเล็ก ๆ เก็บใน localStorage ของเบราว์เซอร์
// (API key ของ AI ในอนาคตจะเก็บที่นี่ — อยู่แค่ในเครื่องผู้ใช้ ไม่อยู่ในโค้ด)
// ============================================================

import { DEFAULT_READER_ID } from '../config.js';

const KEY = 'report-calc:settings';

const DEFAULTS = {
  readerId: DEFAULT_READER_ID,
  people: [], // [{ id, name }] — แยกข้อมูลตามคน
  personId: null, // คนที่เลือกอยู่
  selectedByPerson: {}, // { [personId]: sheetId } — จำแผ่นที่เปิดค้างของแต่ละคน
  blockMode: 'auto', // จำนวนช่องในกระดาษ: 'auto' (ให้ AI นับ) | '3' | '4'
  hideImage: false,
  panelMode: 'table', // ช่องขวา: 'table' | 'rank' (ตัวเลขยอดฮิต)
  rankScope: 'all', // ยอดฮิตนับจาก: 'sheet' แผ่นนี้ | 'all' ทุกแผ่นของคนนี้
  rankShowAll: true, // แสดงทุกเลข 00–99 / 000–999 แม้มูลค่า 0 // ซ่อนรูปข้างตาราง
  blockView: 'all', // 'all' | '0' | '1' | '2' — ดูทีละช่องบนจอเล็ก
  apiKeys: {}, // { [readerId]: 'key' } — API key ของ AI แต่ละเจ้า (อยู่ในเครื่องนี้เท่านั้น)
  models: {}, // { [readerId]: 'model-id' } — รุ่น AI ที่เลือก
  speeds: {}, // { [readerId]: 'fast' | 'careful' } — โหมดความเร็ว
};

function load() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return { ...DEFAULTS };
  }
}

let current = load();

export const settings = {
  get(key) {
    return current[key];
  },
  set(key, value) {
    current = { ...current, [key]: value };
    localStorage.setItem(KEY, JSON.stringify(current));
  },
};
