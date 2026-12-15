// ============================================================
// config.js — ค่าตั้งต้นทั้งหมดของแอปอยู่ที่นี่ที่เดียว
// อยากเปลี่ยนจำนวนแถว จำนวนช่อง หรือชื่อคอลัมน์ ให้แก้ที่ไฟล์นี้
// ============================================================

export const APP_NAME = 'คิดเลขจากตาราง';

/** จำนวนช่องใหญ่ (บล็อก) ต่อกระดาษ 1 แผ่น — แต่ละแผ่นเลือกได้ (ปกติ 3 บางแผ่นมี 4) */
export const BLOCK_COUNT_OPTIONS = [3, 4];
export const DEFAULT_BLOCK_COUNT = 3;
/** เก็บข้อมูลเผื่อไว้สูงสุดกี่ช่อง */
export const MAX_BLOCK_COUNT = Math.max(...BLOCK_COUNT_OPTIONS);

/** จำนวนแถวต่อช่อง (กระดาษปกติมี 28 แถว เผื่อไว้ 35) */
export const ROWS_PER_BLOCK = 35;

/** คอลัมน์ "เลข" — เป็นแค่หัวข้อ ไม่เอามาคิด */
export const LABEL_FIELD = { key: 'num', label: 'เลข' };

/** คอลัมน์จำนวนเงินที่เอามารวมกัน (ช่องว่าง = 0) */
export const AMOUNT_FIELDS = [
  { key: 'b', label: 'บ.' },
  { key: 't', label: 'ต.' },
  { key: 'l', label: 'ล.' },
];

/** ย่อรูปก่อนเก็บ (ประหยัดที่ในเครื่อง และพอดีสำหรับส่งให้ AI อ่านภายหลัง) */
export const IMAGE_MAX_SIDE = 2000;
export const IMAGE_QUALITY = 0.85;

/** จำนวนรูปที่อ่านพร้อมกันตอนอัปโหลดหลายรูป */
export const READ_CONCURRENCY = 2;

/** จำนวนคำขอไป AI ที่ยิงพร้อมกันได้สูงสุด ทั้งแอป (กันโดนโควตารายนาที) */
export const API_MAX_PARALLEL = 4;

/** ตัวอ่านเริ่มต้น (ดูรายชื่อใน js/readers/registry.js) */
export const DEFAULT_READER_ID = 'manual';

/** หน่วงเวลาบันทึกหลังพิมพ์ (มิลลิวินาที) */
export const SAVE_DEBOUNCE_MS = 400;
