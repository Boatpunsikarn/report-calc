// ============================================================
// core/image.js — จัดการรูป: ย่อขนาด + แปลงเป็น JPEG ก่อนเก็บ
// ============================================================

import { IMAGE_MAX_SIDE, IMAGE_QUALITY } from '../config.js';

/**
 * ย่อรูปให้ด้านยาวสุดไม่เกิน IMAGE_MAX_SIDE (ไม่ขยายรูปเล็ก)
 * @param {Blob} file
 * @returns {Promise<Blob>}
 */
export async function prepareImage(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return file; // เบราว์เซอร์อ่านไม่ได้ (เช่น HEIC บางเครื่อง) — เก็บไฟล์เดิมไว้ก่อน
  }
  const scale = Math.min(1, IMAGE_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d').drawImage(bitmap, 0, 0, w, h);
  bitmap.close?.();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', IMAGE_QUALITY));
  return blob || file;
}

export function isImageFile(file) {
  return file && (file.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name));
}

/** แปลง Blob เป็น base64 (ไว้ส่งให้ AI ภายหลัง) */
export function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
