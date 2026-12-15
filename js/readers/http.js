// ============================================================
// readers/http.js — เรียก API แบบมีระเบียบ
//   - จำกัดจำนวนคำขอที่ยิงพร้อมกันทั้งแอป (API_MAX_PARALLEL)
//   - โดน 429 (เกินโควตารายนาที) → พัก "ทุกคำขอ" ตามเวลาที่ API บอก แล้วลองต่อเอง
//   - โควตารายวันหมด → หยุดเลย ไม่ลองซ้ำ (ApiError.quota = 'daily')
//   - 5xx / เน็ตหลุด → ลองใหม่ รอนานขึ้นทีละรอบ
// ============================================================

import { API_MAX_PARALLEL } from '../config.js';

const RETRY_STATUS = new Set([408, 429, 500, 502, 503, 504]);
const MAX_RATE_RETRIES = 6; // โดน 429 รายนาทีได้กี่รอบก่อนยอมแพ้

export class ApiError extends Error {
  constructor(message, status, body, quota = null) {
    super(message);
    this.status = status;
    this.body = body;
    this.quota = quota; // 'daily' | 'minute' | null
  }
}

// ---------- คิวกลาง: จำกัดจำนวนคำขอพร้อมกัน + ช่วงพักร่วมกัน ----------
let active = 0;
const waiting = [];
let cooldownUntil = 0;

async function acquire(signal) {
  while (active >= API_MAX_PARALLEL) {
    await new Promise((resolve) => waiting.push(resolve));
    if (signal?.aborted) throw signal.reason;
  }
  active++;
}

function release() {
  active--;
  waiting.shift()?.();
}

/** เวลาพักที่เหลือ (มิลลิวินาที) — หน้าจอใช้โชว์ว่า "รอโควตา" */
export const cooldownLeft = () => Math.max(0, cooldownUntil - Date.now());

/**
 * @param {string} url
 * @param {RequestInit} init
 * @param {{ retries?: number, timeoutMs?: number, signal?: AbortSignal }} [opts]
 */
export async function fetchJson(url, init, { retries = 3, timeoutMs = 120_000, signal } = {}) {
  let rateRetries = 0;
  for (let attempt = 0; ; attempt++) {
    // ถ้ามีคำขออื่นเพิ่งโดน 429 → รอให้พ้นช่วงพักก่อน
    while (cooldownLeft() > 0) await wait(cooldownLeft() + Math.random() * 500, signal);

    await acquire(signal);
    const timeout = AbortSignal.timeout(timeoutMs);
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
    let res, body;
    try {
      res = await fetch(url, { ...init, signal: combined });
      body = await res.json().catch(() => null);
    } catch (err) {
      if (signal?.aborted) throw err;
      if (timeout.aborted) throw new ApiError('AI ตอบช้าเกินไป (หมดเวลา) กดอ่านซ้ำได้', 0); // ไม่ลองซ้ำ ไม่งั้นค้างนาน
      if (attempt >= retries) throw new ApiError('เชื่อมต่อไม่ได้ (เช็กอินเทอร์เน็ต)', 0);
      await wait(backoff(attempt), signal);
      continue;
    } finally {
      release();
    }

    if (res.ok) return body;

    const message = body?.error?.message || `HTTP ${res.status}`;
    if (res.status === 429) {
      const quota = quotaKind(body);
      if (quota === 'daily') throw new ApiError(message, 429, body, 'daily');
      if (rateRetries++ < MAX_RATE_RETRIES) {
        const delay = retryDelayMs(body, res) ?? backoff(rateRetries);
        cooldownUntil = Math.max(cooldownUntil, Date.now() + delay); // พักทุกคำขอ ไม่ใช่แค่อันนี้
        continue;
      }
      throw new ApiError(message, 429, body, 'minute');
    }
    if (RETRY_STATUS.has(res.status) && attempt < retries) {
      await wait(backoff(attempt), signal);
      continue;
    }
    throw new ApiError(message, res.status, body);
  }
}

/** แยกว่าเกินโควตารายวัน หรือรายนาที (ดูจาก QuotaFailure ใน error.details) */
export function quotaKind(body) {
  const details = body?.error?.details || [];
  const ids = details
    .flatMap((d) => d?.violations || [])
    .map((v) => `${v.quotaId || ''} ${v.quotaMetric || ''}`)
    .join(' ');
  const text = `${ids} ${body?.error?.message || ''}`;
  if (/per ?day|PerDay|daily/i.test(text)) return 'daily';
  if (/per ?minute|PerMinute/i.test(text)) return 'minute';
  return null;
}

/** อ่านเวลาที่ API บอกให้รอ (RetryInfo.retryDelay เช่น "23s" หรือ header Retry-After) */
export function retryDelayMs(body, res) {
  const info = (body?.error?.details || []).find((d) => d?.retryDelay);
  const m = String(info?.retryDelay || '').match(/^([\d.]+)s$/);
  if (m) return Math.ceil(Number(m[1]) * 1000) + 500;
  const header = Number(res?.headers?.get?.('retry-after'));
  return header > 0 ? header * 1000 : null;
}

const backoff = (attempt) => Math.min(60_000, 2000 * 2 ** attempt + Math.random() * 1000);

function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => (clearTimeout(t), reject(signal.reason)), { once: true });
  });
}
