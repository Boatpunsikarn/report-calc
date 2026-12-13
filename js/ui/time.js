// ============================================================
// ui/time.js — แสดงเวลาเป็นภาษาคน
// ============================================================

/** 8 วิ / 1:05 นาที */
export function formatDuration(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} วิ`;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} นาที`;
}
