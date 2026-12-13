// ============================================================
// ui/progress-bar.js — แถบความคืบหน้าตอนเพิ่ม/อ่านรูปหลายรูป
// ============================================================

import { $ } from './dom.js';
import { readEvents } from '../services/read-service.js';

export function mountProgressBar() {
  const root = $('#progress');
  const label = $('.progress-label', root);
  const fill = $('.progress-fill', root);

  readEvents.on('progress', (p) => {
    root.hidden = !p;
    if (!p) return;
    const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
    label.textContent = `${p.label} ${p.done}/${p.total}` + (p.failed ? ` (ผิดพลาด ${p.failed})` : '');
    fill.style.width = pct + '%';
  });
}
