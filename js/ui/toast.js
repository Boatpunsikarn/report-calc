// ============================================================
// ui/toast.js — ข้อความแจ้งเตือนสั้น ๆ มุมล่าง
// ============================================================

import { h, $ } from './dom.js';

export function toast(message, type = 'info', ms = 3000) {
  const box = $('#toasts');
  const el = h('div', { class: `toast toast-${type}`, role: 'status' }, message);
  box.append(el);
  setTimeout(() => {
    el.classList.add('hide');
    setTimeout(() => el.remove(), 300);
  }, ms);
}
