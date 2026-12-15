// ============================================================
// readers/gemini-reader.js — อ่านรูปด้วย Google Gemini
// เรียก API ตรงจากเบราว์เซอร์ด้วย API key ของผู้ใช้เอง (key อยู่ในเครื่อง ไม่อยู่ในโค้ด)
// ยิงคำขอพร้อมกัน ช่องละ 1 คำขอ (3 หรือ 4 ช่อง) แล้วรวมเป็นแผ่นเดียว
// ไม่รู้จำนวนช่อง → ถาม 4 ช่อง ช่องที่ 4 ตอบ NONE ได้ = กระดาษ 3 ช่อง
// เอกสาร: https://ai.google.dev/gemini-api/docs
// ============================================================

import { blockPrompt, parseBlockText, isNoneAnswer, sheetPrompt, parseSheetText } from './sheet-prompt.js';
import { fetchJson, ApiError } from './http.js';
import { StopAllError } from './errors.js';
import { blobToBase64 } from '../core/image.js';
import { MAX_BLOCK_COUNT, DEFAULT_BLOCK_COUNT } from '../config.js';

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
  /** วิธีส่ง: 'single' = 1 คำขอต่อรูป (ประหยัดโควตา) · 'perBlock' = แยกช่องละคำขอพร้อมกัน (เร็วกว่า ใช้โควตา 3–4 เท่า) */
  requestModes: [
    { id: 'single', name: 'ประหยัดโควตา — 1 คำขอต่อรูป (แนะนำถ้าใช้ key ฟรี)' },
    { id: 'perBlock', name: 'เร็ว — แยกอ่านทีละช่องพร้อมกัน (ใช้โควตา 3–4 เท่า)' },
  ],
  defaultRequestMode: 'single',

  /** สร้าง body ของคำขอ (blockIndex = null → ทั้งแผ่น) แยกออกมาให้ทดสอบได้ */
  buildRequest(base64, mimeType, blockIndex, { thinkingLevel = null, blockCount = null } = {}) {
    const whole = blockIndex === null;
    const generationConfig = { responseMimeType: 'text/plain', maxOutputTokens: whole ? 12288 : 4096 };
    if (thinkingLevel) generationConfig.thinkingConfig = { thinkingLevel };
    return {
      contents: [{ role: 'user', parts: [{ inlineData: { mimeType, data: base64 } }, { text: whole ? sheetPrompt(blockCount) : blockPrompt(blockIndex, blockCount) }] }],
      generationConfig,
    };
  },

  async read(image, { apiKey, model, speed, requestMode, blockCount = null, signal } = {}) {
    if (!apiKey) throw new Error('ยังไม่ได้ใส่ API key ของ Gemini (ไปที่ ⚙ ตั้งค่า)');
    model = model || this.defaultModel;
    const base64 = await blobToBase64(image);
    const mimeType = image.type || 'image/jpeg';
    const url = `${API}/models/${encodeURIComponent(model)}:generateContent`;
    const ctx = {
      blockCount,
      thinkingLevel: (speed || this.defaultSpeed) === 'fast' ? this.models.find((m) => m.id === model)?.fast || 'low' : null,
    };

    // โหมดประหยัด: ถามทั้งแผ่นในคำขอเดียว
    if ((requestMode || this.defaultRequestMode) === 'single') {
      const data = await callGemini(url, apiKey, signal, () => this.buildRequest(base64, mimeType, null, ctx), ctx);
      const result = parseSheetText(extractText(data), blockCount);
      if (!result.blocks.some((b) => b.rows.some(Boolean))) throw new Error('AI ตอบไม่ตรงรูปแบบ ลองอ่านใหม่');
      return result;
    }

    const readBlock = async (blockIndex) => {
      const data = await callGemini(url, apiKey, signal, () => this.buildRequest(base64, mimeType, blockIndex, ctx), ctx);
      const text = extractText(data);
      if (!blockCount && blockIndex >= DEFAULT_BLOCK_COUNT && isNoneAnswer(text)) return null; // ไม่มีช่องนี้
      const rows = parseBlockText(text);
      if (!blockCount && blockIndex >= DEFAULT_BLOCK_COUNT && !rows.some((r) => r && (r.num || r.b || r.t || r.l))) return null;
      if (!rows.some(Boolean)) throw new Error(`AI ตอบช่อง ${blockIndex + 1} ไม่ตรงรูปแบบ ลองอ่านใหม่`);
      return { rows };
    };

    const blocks = await Promise.all(Array.from({ length: blockCount || MAX_BLOCK_COUNT }, (_, i) => readBlock(i)));
    const found = blocks.findLastIndex(Boolean) + 1;
    return { blocks: blocks.map((b) => b || { rows: [] }), blockCount: blockCount || Math.max(DEFAULT_BLOCK_COUNT, found) };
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

/** เรียก API 1 ครั้ง — ถ้ารุ่นไม่รับการตั้ง thinking ให้ตัดออกแล้วลองใหม่ */
async function callGemini(url, apiKey, signal, makeBody, ctx) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fetchJson(
        url,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify(makeBody()),
        },
        { signal, retries: 2, timeoutMs: 90_000 },
      );
    } catch (err) {
      const bad400 = err instanceof ApiError && err.status === 400 && attempt < 1;
      if (bad400 && ctx.thinkingLevel && /think/i.test(err.message)) ctx.thinkingLevel = null;
      else throw friendlyError(err);
    }
  }
}

function extractText(data) {
  const candidate = data?.candidates?.[0];
  const text = candidate?.content?.parts?.filter((p) => p.text && !p.thought).map((p) => p.text).join('');
  if (!text) {
    const reason = candidate?.finishReason || data?.promptFeedback?.blockReason || 'ไม่มีคำตอบ';
    throw new Error(`AI ไม่ตอบ (${reason})`);
  }
  return text;
}

function friendlyError(err) {
  if (!(err instanceof ApiError)) return err;
  if (err.status === 429 && err.quota === 'daily')
    return new StopAllError('โควตาฟรีของวันนี้หมดแล้ว (รีเซ็ตประมาณบ่าย 3 โมงเวลาไทย) — ถ้าจะใช้เยอะ ต้องผูกบัตรใน Google AI Studio');
  if (err.status === 429)
    return new StopAllError('ยิงถี่เกินโควตารายนาที ลองแล้วหลายรอบยังไม่ผ่าน — รอ 1–2 นาทีแล้วกด "อ่านที่ค้าง" หรือผูกบัตรใน Google AI Studio เพื่อเพิ่มโควตา');
  if (err.status === 400 && /api key/i.test(err.message)) return new Error('API key ไม่ถูกต้อง');
  if (err.status === 403) return new Error('API key ไม่มีสิทธิ์ใช้งาน (เช็ก key / เปิดใช้ Gemini API)');
  if (err.status === 404) return new Error('ไม่พบรุ่น AI นี้ ลองเปลี่ยนรุ่นในตั้งค่า');
  return new Error(`Gemini ผิดพลาด: ${err.message}`);
}
