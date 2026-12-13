// ============================================================
// readers/registry.js — รายชื่อตัวอ่านทั้งหมด
// เพิ่มตัวอ่าน AI ใหม่: import แล้วใส่ใน READERS (ดู README.md ในโฟลเดอร์นี้)
// ============================================================

import { manualReader } from './manual-reader.js';
import { demoReader } from './demo-reader.js';
import { geminiReader } from './gemini-reader.js';
import { DEFAULT_READER_ID } from '../config.js';

/** ที่จองไว้สำหรับ AI — ยังใช้ไม่ได้ จะทำในขั้นถัดไป */
const comingSoon = (id, name) => ({
  id,
  name,
  description: 'เร็ว ๆ นี้',
  needsApiKey: true,
  available: false,
  async read() {
    throw new Error('ยังไม่ได้เชื่อมต่อ ' + name);
  },
});

export const READERS = [
  manualReader,
  demoReader,
  geminiReader,
  comingSoon('claude', 'Claude'),
  comingSoon('openai', 'GPT'),
];

export function getReader(id) {
  const r = READERS.find((x) => x.id === id && x.available);
  return r || READERS.find((x) => x.id === DEFAULT_READER_ID);
}
