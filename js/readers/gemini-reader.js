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
  models: [
    { id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash (แนะนำ)' },
    { id: 'gemini-3.6-flash', name: 'Gemini 3.6 Flash' },
    { id: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash-Lite (ถูกสุด เร็วสุด)' },
  ],
  defaultModel: 'gemini-3.8-flash',

  /** สร้าง body ของคำขอ (แยกออกมาให้ทดสอบได้) */
  buildRequest(base64, mimeType, { withSchema = true } = {}) {
    const generationConfig = { responseMimeType: 'application/json' }; // ไม่ตั้ง temperature — รุ่น 3.x แนะนำให้ใช้ค่าเดิม
    if (withSchema) generationConfig.responseJsonSchema = SHEET_SCHEMA;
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

  async read(image, { apiKey, model, signal } = {}) {
    if (!apiKey) throw new Error('ยังไม่ได้ใส่ API key ของ Gemini (ไปที่ ⚙ ตั้งค่า)');
    const base64 = await blobToBase64(image);
    const url = `${API}/models/${encodeURIComponent(model || this.defaultModel)}:generateContent`;
    const call = (withSchema) =>
      fetchJson(
        url,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify(this.buildRequest(base64, image.type || 'image/jpeg', { withSchema })),
        },
        { signal },
      );

    let data;
    try {
      data = await call(true);
    } catch (err) {
      // ถ้ารุ่นนั้นไม่รับ schema แบบนี้ ลองใหม่โดยให้ตอบ JSON ตามคำสั่งอย่างเดียว
      if (err instanceof ApiError && err.status === 400 && /schema/i.test(err.message)) data = await call(false);
      else throw friendlyError(err);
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
