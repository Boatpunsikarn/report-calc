// ============================================================
// readers/gemini-reader.js — อ่านรูปด้วย Google Gemini
// เรียก API ตรงจากเบราว์เซอร์ด้วย API key ของผู้ใช้เอง (key อยู่ในเครื่อง ไม่อยู่ในโค้ด)
// เอกสาร: https://ai.google.dev/gemini-api/docs
// ============================================================

import { SHEET_PROMPT, SHEET_SCHEMA, parseSheetJson } from './sheet-prompt.js';
import { fetchJson, ApiError } from './http.js';
import { blobToBase64 } from '../core/image.js';

const API = 'https://generativelanguage.googleapis.com/v1beta';

export const geminiReader = {
  id: 'gemini',
  name: 'Gemini (Google)',
  description: 'อ่านลายมือด้วย AI ของ Google — ใช้ API key ของตัวเอง',
  needsApiKey: true,
  keyHelpUrl: 'https://aistudio.google.com/apikey',
  keyHelpText: 'ขอ key ได้ที่ Google AI Studio',
  available: true,
  // fast = ระดับการ "คิด" ที่ต่ำสุดที่รุ่นนั้นรับได้ (คิดน้อย = ตอบเร็ว ถูกลง)
  // ที่มา: https://ai.google.dev/gemini-api/docs/thinking — 3.8 Flash ไม่รับ 'minimal'
  models: [
    { id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash (แม่นสุด)', fast: 'low' },
    { id: 'gemini-3.6-flash', name: 'Gemini 3.6 Flash', fast: 'minimal' },
    { id: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash-Lite (เร็วสุด ถูกสุด)', fast: 'minimal' },
  ],
  defaultModel: 'gemini-3.8-flash',
  /** โหมดความเร็ว: 'fast' = คิดน้อย (ค่าเริ่มต้น), 'careful' = ใช้ค่าเดิมของรุ่น (ช้ากว่า อาจแม่นขึ้น) */
  speedModes: [
    { id: 'fast', name: 'เร็ว (แนะนำ)' },
    { id: 'careful', name: 'ละเอียด (ช้ากว่า)' },
  ],
  defaultSpeed: 'fast',

  /** สร้าง body ของคำขอ (แยกออกมาให้ทดสอบได้) */
  buildRequest(base64, mimeType, { withSchema = true, thinkingLevel = null } = {}) {
    const generationConfig = { responseMimeType: 'application/json' }; // ไม่ตั้ง temperature — รุ่น 3.x แนะนำให้ใช้ค่าเดิม
    if (withSchema) generationConfig.responseJsonSchema = SHEET_SCHEMA;
    if (thinkingLevel) generationConfig.thinkingConfig = { thinkingLevel };
    return {
      contents: [
        {
          role: 'user',
          parts: [{ inlineData: { mimeType, data: base64 } }, { text: SHEET_PROMPT }],
        },
      ],
      generationConfig,
    };
  },

  async read(image, { apiKey, model, speed, signal } = {}) {
    if (!apiKey) throw new Error('ยังไม่ได้ใส่ API key ของ Gemini (ไปที่ ⚙ ตั้งค่า)');
    model = model || this.defaultModel;
    const base64 = await blobToBase64(image);
    const url = `${API}/models/${encodeURIComponent(model)}:generateContent`;
    let thinkingLevel = (speed || this.defaultSpeed) === 'fast' ? this.models.find((m) => m.id === model)?.fast || 'low' : null;
    let withSchema = true;
    const call = () =>
      fetchJson(
        url,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify(this.buildRequest(base64, image.type || 'image/jpeg', { withSchema, thinkingLevel })),
        },
        { signal, retries: 2, timeoutMs: 90_000 },
      );

    let data;
    for (let attempt = 0; ; attempt++) {
      try {
        data = await call();
        break;
      } catch (err) {
        // รุ่นไม่รับการตั้งค่าบางอย่าง → ตัดออกแล้วลองใหม่ (ไม่เสียรอบลองซ้ำของเน็ต)
        const bad400 = err instanceof ApiError && err.status === 400 && attempt < 2;
        if (bad400 && thinkingLevel && /think/i.test(err.message)) thinkingLevel = null;
        else if (bad400 && withSchema && /schema/i.test(err.message)) withSchema = false;
        else throw friendlyError(err);
      }
    }

    const candidate = data?.candidates?.[0];
    const text = candidate?.content?.parts?.filter((p) => p.text && !p.thought).map((p) => p.text).join('');
    if (!text) {
      const reason = candidate?.finishReason || data?.promptFeedback?.blockReason || 'ไม่มีคำตอบ';
      throw new Error(`AI ไม่ตอบ (${reason})`);
    }
    try {
      return parseSheetJson(text);
    } catch {
      throw new Error('AI ตอบกลับมาในรูปแบบที่อ่านไม่ได้ ลองอ่านใหม่อีกครั้ง');
    }
  },

  /** เช็กว่า key ใช้ได้ไหม (ไม่เสียเงิน — แค่ขอรายชื่อรุ่น) */
  async testKey(apiKey) {
    try {
      await fetchJson(`${API}/models?pageSize=1`, { headers: { 'x-goog-api-key': apiKey } }, { retries: 0, timeoutMs: 15_000 });
      return { ok: true };
    } catch (err) {
      return { ok: false, message: friendlyError(err).message };
    }
  },
};

function friendlyError(err) {
  if (!(err instanceof ApiError)) return err;
  if (err.status === 400 && /api key/i.test(err.message)) return new Error('API key ไม่ถูกต้อง');
  if (err.status === 403) return new Error('API key ไม่มีสิทธิ์ใช้งาน (เช็ก key / เปิดใช้ Gemini API)');
  if (err.status === 404) return new Error('ไม่พบรุ่น AI นี้ ลองเปลี่ยนรุ่นในตั้งค่า');
  if (err.status === 429) return new Error('ใช้งานเกินโควตา รอสักพักแล้วกดอ่านซ้ำ');
  return new Error(`Gemini ผิดพลาด: ${err.message}`);
}
