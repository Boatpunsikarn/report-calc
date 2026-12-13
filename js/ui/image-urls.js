// ============================================================
// ui/image-urls.js — แปลงรูปใน IndexedDB เป็น URL สำหรับแสดง (มีแคช)
// ============================================================

import { imageRepo } from '../storage/repository.js';

const cache = new Map(); // imageId → Promise<string|null>

export function imageUrl(imageId) {
  if (!imageId) return Promise.resolve(null);
  if (!cache.has(imageId)) {
    cache.set(
      imageId,
      imageRepo.get(imageId).then((blob) => (blob ? URL.createObjectURL(blob) : null)),
    );
  }
  return cache.get(imageId);
}

export function forgetImage(imageId) {
  const p = cache.get(imageId);
  cache.delete(imageId);
  p?.then((url) => url && URL.revokeObjectURL(url));
}
