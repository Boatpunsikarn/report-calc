// ============================================================
// readers/manual-reader.js — ไม่อ่านอะไร คืนตารางว่างให้กรอกเอง
// ใช้เป็นค่าเริ่มต้นจนกว่าจะเชื่อม AI
// ============================================================

export const manualReader = {
  id: 'manual',
  name: 'กรอกเอง (ยังไม่ใช้ AI)',
  description: 'เพิ่มรูปแล้วได้ตารางว่างไว้กรอกเองข้างรูป',
  needsApiKey: false,
  available: true,

  async read() {
    return { blocks: [] }; // ว่าง → normalizeBlocks เติมให้ครบ 35 แถว
  },
};
