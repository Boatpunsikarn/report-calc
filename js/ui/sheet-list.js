// ============================================================
// ui/sheet-list.js — แถบรายชื่อแผ่นทั้งหมด (รูปย่อ + ชื่อ + ยอดรวม + สถานะ)
// ============================================================

import { h, $ } from './dom.js';
import { store } from '../services/sheet-store.js';
import { sheetTotals, formatNumber } from '../core/calc.js';
import { imageUrl } from './image-urls.js';
import { unreadSheetIds, readEvents } from '../services/read-service.js';
import { readWithFeedback } from './read-actions.js';
import { formatDuration } from './time.js';

export const STATUS_TEXT = {
  pending: 'รออ่าน',
  reading: 'กำลังอ่าน…',
  done: '',
  error: 'ผิดพลาด',
};

export function mountSheetList() {
  const root = $('#sheet-list');

  function render() {
    root.replaceChildren(...store.sheets.map(item), pendingButton());
    root.hidden = store.sheets.length === 0;
    markSelected();
  }

  function item(sheet) {
    const thumb = h('div', { class: 'chip-thumb' });
    imageUrl(sheet.imageId).then((url) => {
      if (url) thumb.style.backgroundImage = `url("${url}")`;
      else thumb.textContent = '✎';
    });
    const status = STATUS_TEXT[sheet.status];
    return h(
      'button',
      { class: `chip status-${sheet.status}`, dataset: { id: sheet.id }, onclick: () => store.select(sheet.id), title: sheet.name },
      thumb,
      h(
        'div',
        { class: 'chip-text' },
        h('div', { class: 'chip-name' }, sheet.name),
        h('div', { class: 'chip-total' }, status || formatNumber(sheetTotals(sheet).total)),
      ),
    );
  }

  /** ปุ่ม "อ่านที่ค้าง" — โชว์เมื่อมีแผ่นรออ่าน/อ่านพลาด และไม่ได้กำลังอ่านอยู่ */
  function pendingButton() {
    const ids = unreadSheetIds();
    if (!ids.length || store.sheets.some((s) => s.status === 'reading')) return '';
    return h('button', { class: 'chip chip-action', type: 'button', onclick: () => readWithFeedback(unreadSheetIds()) }, `↻ อ่านที่ค้าง (${ids.length})`);
  }

  function markSelected() {
    root.querySelectorAll('.chip').forEach((el) => {
      const on = el.dataset.id === store.selectedId;
      el.classList.toggle('active', on);
      if (on) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
  }

  // นับเวลาให้แผ่นที่กำลังอ่าน ให้เห็นว่ายังทำงานอยู่
  setInterval(() => {
    root.querySelectorAll('.chip.status-reading').forEach((el) => {
      const s = store.get(el.dataset.id);
      const t = el.querySelector('.chip-total');
      if (s?.readStartedAt && t) t.textContent = `กำลังอ่าน… ${formatDuration(Date.now() - s.readStartedAt)}`;
    });
  }, 1000);

  store.on('list', render);
  readEvents.on('progress', (p) => p || render());
  store.on('select', markSelected);
  const updateTotal = (sheet) => {
    const el = root.querySelector(`.chip[data-id="${sheet.id}"] .chip-total`);
    if (el && sheet.status === 'done') el.textContent = formatNumber(sheetTotals(sheet).total);
  };
  store.on('cell', updateTotal);
  store.on('sheet', updateTotal);
}
