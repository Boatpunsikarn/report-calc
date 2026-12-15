// ============================================================
// services/read-service.js — เอารูปเข้าระบบ และสั่งตัวอ่านอ่านรูป
// ขั้นตอน: เลือกรูป → ย่อ+เก็บรูป → สร้างแผ่น (รออ่าน) → อ่านพร้อมกันทีละ N รูป → ใส่ผลลงตาราง
// ============================================================

import { store } from './sheet-store.js';
import { imageRepo } from '../storage/repository.js';
import { settings } from '../storage/settings.js';
import { getReader } from '../readers/registry.js';
import { StopAllError } from '../readers/errors.js';
import { prepareImage, isImageFile } from '../core/image.js';
import { runQueue } from '../core/queue.js';
import { normalizeBlocks, nameFromFile } from '../models/sheet.js';
import { Emitter } from '../core/events.js';
import { READ_CONCURRENCY } from '../config.js';

/** เหตุการณ์ 'progress' → { label, done, total, failed, startedAt } หรือ null เมื่อเสร็จ */
export const readEvents = new Emitter();

let busy = false;
export const isBusy = () => busy;

/** ตัวอ่านที่เลือกต้องใช้ key แต่ยังไม่ได้ใส่ */
export class MissingKeyError extends Error {
  constructor(reader) {
    super(`ยังไม่ได้ใส่ API key ของ ${reader.name}`);
    this.reader = reader;
  }
}

export function currentReader() {
  const reader = getReader(settings.get('readerId'));
  return {
    reader,
    apiKey: settings.get('apiKeys')?.[reader.id] || '',
    model: settings.get('models')?.[reader.id] || reader.defaultModel,
    speed: settings.get('speeds')?.[reader.id] || reader.defaultSpeed,
    requestMode: settings.get('requestModes')?.[reader.id] || reader.defaultRequestMode,
    blockCount: settings.get('blockMode') === 'auto' ? null : Number(settings.get('blockMode')) || null, // null = ให้ AI นับเอง
  };
}

/** แผ่นที่มีรูปแต่ยังไม่ได้อ่าน หรืออ่านพลาด */
export function unreadSheetIds() {
  return store.sheets.filter((s) => s.imageId && (s.status === 'pending' || s.status === 'error')).map((s) => s.id);
}

/**
 * เพิ่มรูปหลายรูป แล้วอ่านทั้งหมด
 * @param {File[]} files
 */
export async function importImages(files) {
  const images = [...files].filter(isImageFile);
  if (!images.length) return [];
  // เรียงตามชื่อไฟล์ ให้ลำดับแผ่นตรงกับลำดับถ่าย
  images.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

  // ย่อ+เก็บรูปพร้อมกันหลายรูป แล้วค่อยสร้างแผ่นตามลำดับ (ลำดับแผ่นจะได้ไม่สลับ)
  const imageIds = new Array(images.length);
  await withProgress('กำลังเพิ่มรูป', images, async (file, i) => {
    imageIds[i] = await imageRepo.add(await prepareImage(file));
  }, 2);

  const created = [];
  for (let i = 0; i < images.length; i++) {
    if (!imageIds[i]) continue; // รูปที่เก็บไม่สำเร็จ
    created.push(await store.add({ name: nameFromFile(images[i].name) || undefined, imageId: imageIds[i], status: 'pending' }));
  }

  if (created.length) store.select(created[0].id);
  try {
    await readSheets(created.map((s) => s.id));
  } catch (err) {
    err.created = created; // แผ่นถูกสร้างแล้ว (สถานะรออ่าน) แม้อ่านไม่ได้
    throw err;
  }
  return created;
}

/** อ่าน (หรืออ่านใหม่) แผ่นที่ระบุ — โยน MissingKeyError ถ้ายังไม่มี key */
export async function readSheets(ids) {
  const { reader, apiKey, model, speed, requestMode, blockCount } = currentReader();
  if (reader.needsApiKey && !apiKey) throw new MissingKeyError(reader);
  const targets = ids.map((id) => store.get(id)).filter((s) => s && s.imageId);
  for (const s of targets) store.update(s.id, { status: 'pending', error: null });

  // ถ้าเจอปัญหาที่ทำให้รูปถัดไปพังแน่ (เช่น โควตาหมด) → หยุดทั้งชุด รูปที่เหลือกลับไปรออ่าน
  const stop = new AbortController();
  let stopError = null;
  let stopSheetId = null;

  await withProgress(`กำลังอ่าน (${reader.name})`, targets, async (sheet) => {
    const startedAt = Date.now();
    store.update(sheet.id, { status: 'reading', readStartedAt: startedAt });
    try {
      const image = await imageRepo.get(sheet.imageId);
      if (!image) throw new Error('ไม่พบรูปของแผ่นนี้');
      const result = await reader.read(image, { apiKey, model, speed, requestMode, blockCount, signal: stop.signal });
      store.update(sheet.id, {
        blocks: normalizeBlocks(result?.blocks),
        ...(result?.blockCount ? { blockCount: result.blockCount } : {}),
        status: 'done',
        error: null,
        readMs: Date.now() - startedAt,
      });
    } catch (err) {
      if (err instanceof StopAllError && !stopError) {
        stopError = err;
        stopSheetId = sheet.id;
        stop.abort(err);
      }
      if (stop.signal.aborted && sheet.id !== stopSheetId) {
        store.update(sheet.id, { status: 'pending', error: null }); // ถูกหยุดกลางทาง → รออ่าน
      } else {
        store.update(sheet.id, { status: 'error', error: err?.message || String(err), readMs: Date.now() - startedAt });
      }
      throw err;
    }
  }, READ_CONCURRENCY, stop.signal);
  await store.flush();
  if (stopError) throw stopError;
}

async function withProgress(label, items, worker, concurrency, signal) {
  if (!items.length) return;
  busy = true;
  const startedAt = Date.now();
  try {
    await runQueue(items, worker, {
      concurrency,
      signal,
      onProgress: ({ done, total, failed }) => readEvents.emit('progress', { label, done, total, failed, startedAt }),
    });
  } finally {
    busy = false;
    readEvents.emit('progress', null);
  }
}
