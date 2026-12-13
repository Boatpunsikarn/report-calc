# ตัวอ่านรูป (Readers)

โฟลเดอร์นี้คือ "ปลั๊ก" สำหรับอ่านตัวเลขจากรูป ส่วนอื่นของแอปไม่รู้ว่าข้างในใช้อะไรอ่าน
แค่เรียก `reader.read(imageBlob)` แล้วได้ตารางกลับมา

## หน้าตาของตัวอ่าน 1 ตัว

```js
export const myReader = {
  id: 'gemini',               // ไม่ซ้ำกัน
  name: 'Gemini Flash',       // ชื่อที่โชว์ในหน้าตั้งค่า
  description: '...',
  needsApiKey: true,          // ถ้า true หน้าตั้งค่าจะมีช่องใส่ key
  available: true,            // false = โชว์ว่า "เร็ว ๆ นี้" และเลือกไม่ได้

  /**
   * @param {Blob} image  รูปที่ย่อแล้ว (JPEG)
   * @param {{ apiKey?: string, signal?: AbortSignal }} ctx
   * @returns {Promise<{ blocks: Array<{ rows: Array<{num,b,t,l}> }> }>}
   */
  async read(image, ctx) { ... },
};
```

- `blocks` มี 3 ช่อง แต่ละช่องมีแถว `{ num, b, t, l, unsure? }` (เลข, บ., ต., ล.)
- `unsure` (ไม่บังคับ) = รายชื่อช่องที่ AI ไม่แน่ใจ เช่น `['b']` — หน้าจอจะไฮไลต์สีส้มให้คนเช็ก
- ช่องที่อ่านไม่ได้ / ว่าง ให้ส่ง `''`
- ส่งแถวมาน้อยกว่า 35 ได้ ระบบจะเติมแถวว่างให้เอง (`normalizeBlocks`)
- ถ้าอ่านไม่สำเร็จให้ `throw new Error('ข้อความภาษาไทย')` — ระบบจะแสดงสถานะ "ผิดพลาด" ให้กดอ่านใหม่ได้

## ไฟล์ที่ใช้ร่วมกัน

- `sheet-prompt.js` — คำสั่งที่ส่งให้ AI + JSON schema + ตัวแปลงคำตอบ (`parseSheetJson`) **ทุกเจ้าใช้ร่วมกัน** อยากปรับให้อ่านแม่นขึ้น แก้ที่นี่
- `http.js` — `fetchJson` เรียก API แบบลองซ้ำอัตโนมัติ (429 / 5xx / เน็ตหลุด)
- `gemini-reader.js` — ตัวอย่างตัวอ่าน AI ที่ใช้งานจริง ใช้เป็นแบบเวลาเพิ่ม Claude / GPT

ตัวอ่าน AI ใส่ field เพิ่มได้: `models` (รายชื่อรุ่น), `defaultModel`, `keyHelpUrl`, `keyHelpText`, `testKey(apiKey)`
แล้ว `read()` จะได้ `ctx.model` เป็นรุ่นที่ผู้ใช้เลือก

## เพิ่มตัวอ่านใหม่

1. สร้างไฟล์ เช่น `gemini-reader.js` ตามหน้าตาด้านบน
2. import แล้วใส่ใน `READERS` ที่ `registry.js`

แค่นั้น หน้าตั้งค่าและระบบอ่านหลายรูปจะใช้ได้ทันที
