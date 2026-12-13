// ============================================================
// core/queue.js — รันงานหลายชิ้นพร้อมกันแบบจำกัดจำนวน + รายงานความคืบหน้า
// ใช้ตอนอ่านรูปทีละ 100–200 รูป ไม่ให้ยิง API พร้อมกันทีเดียวหมด
// ============================================================

/**
 * @template T
 * @param {T[]} items
 * @param {(item: T, index: number) => Promise<any>} worker
 * @param {{ concurrency?: number, signal?: AbortSignal,
 *           onProgress?: (p: {done:number, failed:number, total:number}) => void }} [opts]
 * @returns {Promise<{ results: any[], errors: (Error|null)[] }>}
 */
export async function runQueue(items, worker, { concurrency = 3, signal, onProgress } = {}) {
  const total = items.length;
  const results = new Array(total);
  const errors = new Array(total).fill(null);
  let next = 0;
  let done = 0;
  let failed = 0;

  onProgress?.({ done, failed, total });

  async function lane() {
    while (next < total) {
      if (signal?.aborted) return;
      const i = next++;
      try {
        results[i] = await worker(items[i], i);
      } catch (err) {
        errors[i] = err;
        failed++;
      }
      done++;
      onProgress?.({ done, failed, total });
    }
  }

  const lanes = Array.from({ length: Math.max(1, Math.min(concurrency, total)) }, lane);
  await Promise.all(lanes);
  return { results, errors };
}
