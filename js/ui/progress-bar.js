// ============================================================
// ui/progress-bar.js — แถบความคืบหน้าตอนเพิ่ม/อ่านรูปหลายรูป
// โชว์: จำนวนที่เสร็จ, เวลาที่ผ่านไป, เวลาที่เหลือโดยประมาณ (อัปเดตทุกวินาที)
// ============================================================

import { $ } from './dom.js';
import { readEvents } from '../services/read-service.js';
import { formatDuration } from './time.js';
import { cooldownLeft } from '../readers/http.js';

export function mountProgressBar() {
  const root = $('#progress');
  const label = $('.progress-label', root);
  const fill = $('.progress-fill', root);
  let last = null;
  let timer = null;

  function draw() {
    if (!last) return;
    const p = last;
    const elapsed = Date.now() - p.startedAt;
    const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
    let text = `${p.label} ${p.done}/${p.total} · ผ่านไป ${formatDuration(elapsed)}`;
    if (p.done > 0 && p.done < p.total) {
      const eta = (elapsed / p.done) * (p.total - p.done);
      text += ` · เหลือประมาณ ${formatDuration(eta)}`;
    }
    if (p.failed) text += ` · ผิดพลาด ${p.failed}`;
    const cool = cooldownLeft();
    if (cool > 0) text += ` · ⏳ ติดโควตารายนาที รอ ${formatDuration(cool)} แล้วอ่านต่อเอง`;
    label.textContent = text;
    fill.style.width = Math.max(pct, 2) + '%';
  }

  readEvents.on('progress', (p) => {
    last = p;
    root.hidden = !p;
    if (p && !timer) timer = setInterval(draw, 1000);
    if (!p) {
      clearInterval(timer);
      timer = null;
    }
    draw();
  });
}
