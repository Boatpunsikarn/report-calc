// ============================================================
// readers/demo-reader.js — สุ่มตัวเลขตัวอย่าง ใช้ทดสอบระบบ
// (ทดสอบการอัปโหลดหลายรูป แถบความคืบหน้า การคำนวณ และการส่งออก)
// ============================================================

import { BLOCK_COUNT } from '../config.js';

const AMOUNTS = ['', '', '12', '20', '24', '30', '36', '40', '60', '120'];
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

function randomRow() {
  const digits = Math.random() < 0.3 ? 3 : 2;
  const num = String(Math.floor(Math.random() * 10 ** digits)).padStart(digits, '0');
  return { num, b: pick(AMOUNTS.slice(2)), t: pick(AMOUNTS), l: pick(AMOUNTS) };
}

export const demoReader = {
  id: 'demo',
  name: 'ตัวอย่าง (สุ่มตัวเลข)',
  description: 'ไม่ได้อ่านรูปจริง สุ่มตัวเลขมาให้ทดลองระบบ',
  needsApiKey: false,
  available: true,

  async read(_image, { signal } = {}) {
    await new Promise((r) => setTimeout(r, 300 + Math.random() * 700)); // จำลองเวลาเรียก API
    if (signal?.aborted) throw new Error('ยกเลิกแล้ว');
    return {
      blocks: Array.from({ length: BLOCK_COUNT }, () => ({
        rows: Array.from({ length: 28 }, randomRow),
      })),
    };
  },
};
