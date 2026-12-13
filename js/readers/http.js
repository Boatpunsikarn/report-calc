// ============================================================
// readers/http.js — เรียก API แบบลองซ้ำอัตโนมัติ
// ลองใหม่เมื่อเจอ 429 (ยิงถี่ไป) / 5xx (เซิร์ฟเวอร์ล่ม) / เน็ตหลุด — รอนานขึ้นทีละรอบ
// ============================================================

const RETRY_STATUS = new Set([408, 429, 500, 502, 503, 504]);

export class ApiError extends Error {
  constructor(message, status, body) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

/**
 * @param {string} url
 * @param {RequestInit} init
 * @param {{ retries?: number, timeoutMs?: number, signal?: AbortSignal }} [opts]
 */
export async function fetchJson(url, init, { retries = 3, timeoutMs = 120_000, signal } = {}) {
  for (let attempt = 0; ; attempt++) {
    const timeout = AbortSignal.timeout(timeoutMs);
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
    let res;
    try {
      res = await fetch(url, { ...init, signal: combined });
    } catch (err) {
      if (signal?.aborted) throw err;
      if (timeout.aborted) throw new ApiError('AI ตอบช้าเกินไป (หมดเวลา) กดอ่านซ้ำได้', 0); // ไม่ลองซ้ำ ไม่งั้นค้างนาน
      if (attempt >= retries) throw new ApiError(timeout.aborted ? 'หมดเวลารอ AI ตอบ' : 'เชื่อมต่อไม่ได้ (เช็กอินเทอร์เน็ต)', 0);
      await wait(backoff(attempt));
      continue;
    }

    const body = await res.json().catch(() => null);
    if (res.ok) return body;

    if (RETRY_STATUS.has(res.status) && attempt < retries) {
      const retryAfter = Number(res.headers.get('retry-after')) * 1000;
      await wait(retryAfter > 0 ? retryAfter : backoff(attempt));
      continue;
    }
    throw new ApiError(body?.error?.message || `HTTP ${res.status}`, res.status, body);
  }
}

const backoff = (attempt) => 2000 * 2 ** attempt + Math.random() * 1000; // ~2s, 4s, 8s
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
