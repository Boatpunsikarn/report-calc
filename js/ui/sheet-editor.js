// ============================================================
// ui/sheet-editor.js — หน้าแก้ไขแผ่นที่เลือก
//   หัว: ชื่อแผ่น สถานะ ปุ่ม (อ่านใหม่ / ล้าง / ลบ)
//   ยอดรวม: ช่อง 1, 2, 3 และรวมทั้งแผ่น
//   ตัว: รูป (ถ้ามี) + ตาราง
// ============================================================

import { h, $ } from './dom.js';
import { store } from '../services/sheet-store.js';
import { isBusy } from '../services/read-service.js';
import { readWithFeedback } from './read-actions.js';
import { settings } from '../storage/settings.js';
import { sheetTotals, formatNumber } from '../core/calc.js';
import { createEmptyBlocks, isSheetEmpty, countUnsure, blockCountOf } from '../models/sheet.js';
import { createSheetTable } from './sheet-table.js';
import { createImagePanel } from './image-panel.js';
import { forgetImage } from './image-urls.js';
import { STATUS_TEXT } from './sheet-list.js';
import { toast } from './toast.js';
import { formatDuration } from './time.js';
import { createRankingPanel } from './ranking-panel.js';
import { BLOCK_COUNT_OPTIONS } from '../config.js';

export function mountSheetEditor({ onEmptyAction }) {
  const root = $('#editor');
  let current = null; // { sheetId, table, totalsEl, statusEl, nameInput }

  function render() {
    const sheet = store.selected;
    if (!sheet) {
      current = null;
      root.replaceChildren(emptyState(onEmptyAction));
      return;
    }
    const table = createSheetTable(sheet, {
      onCell: (b, r, k, v) => store.setCell(sheet.id, b, r, k, v),
      onConfirm: (b, r, k) => store.confirmCell(sheet.id, b, r, k),
    });
    table.setView(settings.get('blockView'));

    const nameInput = h('input', {
      class: 'sheet-name',
      value: sheet.name,
      'aria-label': 'ชื่อแผ่น',
      onchange: (e) => store.update(sheet.id, { name: e.target.value.trim() || sheet.name }),
    });
    const statusEl = h('span', { class: 'badge' });
    const blockCount = blockCountOf(sheet);
    const totalsEl = h('div', { class: 'totals', style: `--blocks: ${blockCount}` });
    const unsureEl = h('div', { class: 'unsure-bar' });

    const head = h(
      'div',
      { class: 'editor-head' },
      nameInput,
      blocksSwitch(sheet),
      statusEl,
      h(
        'div',
        { class: 'editor-actions' },
        sheet.imageId &&
          h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => reread(sheet) }, 'อ่านรูปใหม่'),
        h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => clearSheet(sheet) }, 'ล้างตาราง'),
        h('button', { class: 'btn btn-ghost btn-danger', type: 'button', onclick: () => removeSheet(sheet) }, 'ลบแผ่น'),
        h('button', { class: 'btn btn-ghost btn-danger', type: 'button', onclick: removeAllSheets }, 'ลบทุกแผ่น'),
      ),
    );

    // ตาราง กับ ตัวเลขยอดฮิต สลับกันในช่องขวา (รูปอยู่ซ้ายเหมือนเดิม)
    const ranking = createRankingPanel();
    const tablePanel = (table, blockCount) => {
      const tableArea = h('div', {}, viewSwitch(table, blockCount), h('div', { class: 'table-scroll' }, table.el));
      const show = (mode) => {
        settings.set('panelMode', mode);
        tableArea.hidden = mode !== 'table';
        ranking.el.hidden = mode !== 'rank';
        tabs.forEach((t) => t.classList.toggle('on', t.dataset.mode === mode));
        if (mode === 'rank') ranking.refresh();
      };
      const tabs = [
        ['table', '📋 ตาราง'],
        ['rank', '🏆 ตัวเลขยอดฮิต'],
      ].map(([mode, label]) => h('button', { type: 'button', class: 'tab', dataset: { mode }, onclick: () => show(mode) }, label));
      const panel = h('div', { class: 'table-panel' }, h('div', { class: 'tabs' }, tabs), tableArea, ranking.el);
      show(settings.get('panelMode') === 'rank' ? 'rank' : 'table');
      return panel;
    };

    const body = h(
      'div',
      { class: 'editor-body' + (sheet.imageId ? '' : ' no-image') },
      sheet.imageId && createImagePanel(sheet),
      tablePanel(table, blockCount),
    );

    root.replaceChildren(h('section', { class: 'editor' }, head, totalsEl, unsureEl, body));
    current = { sheetId: sheet.id, table, totalsEl, statusEl, unsureEl, blockCount, ranking };
    refreshUnsure(sheet);
    refreshTotals(sheet);
    refreshStatus(sheet);
  }

  function refreshTotals(sheet) {
    const t = sheetTotals(sheet);
    current.totalsEl.replaceChildren(
      ...t.blocks.map((v, i) =>
        h('div', { class: 'total-card' }, h('div', { class: 'total-label' }, `รวมช่อง ${i + 1}`), h('div', { class: 'total-value' }, formatNumber(v))),
      ),
      h(
        'div',
        { class: 'total-card grand' },
        h('div', { class: 'total-label' }, 'รวมทั้งแผ่น'),
        h('div', { class: 'total-value' }, formatNumber(t.total)),
      ),
    );
  }

  function refreshUnsure(sheet) {
    const n = countUnsure(sheet);
    current.unsureEl.hidden = n === 0;
    if (!n) return;
    current.unsureEl.replaceChildren(
      h('span', {}, `AI ไม่แน่ใจ ${n} ช่อง (สีส้ม) — เช็กกับรูป แล้วแก้ หรือกด Enter ที่ช่องเพื่อยืนยัน`),
      h('button', { class: 'btn btn-sm', type: 'button', onclick: () => confirmAll(sheet) }, 'ยืนยันทั้งหมด'),
    );
  }

  function confirmAll(sheet) {
    sheet.blocks.forEach((block, b) =>
      block.rows.forEach((row, r) => [...(row.unsure || [])].forEach((k) => store.confirmCell(sheet.id, b, r, k))),
    );
    current.table.refreshUnsure();
  }

  function refreshStatus(sheet) {
    let text = sheet.status === 'error' ? `ผิดพลาด: ${sheet.error || ''}` : STATUS_TEXT[sheet.status];
    if (sheet.status === 'done' && sheet.readMs) text = `AI อ่านใช้ ${formatDuration(sheet.readMs)}`;
    current.statusEl.textContent = text;
    current.statusEl.className = `badge badge-${sheet.status}`;
    current.statusEl.hidden = !text;
  }

  // ---------- การกระทำ ----------
  async function reread(sheet) {
    if (isBusy()) return toast('รอให้งานที่ค้างอยู่เสร็จก่อน', 'warn');
    const hasData = !isSheetEmpty(sheet);
    if (hasData && !confirm('อ่านรูปนี้ใหม่? ตัวเลขที่แก้ไว้ในตารางจะถูกแทนที่')) return;
    await readWithFeedback([sheet.id]);
  }

  function clearSheet(sheet) {
    if (!confirm(`ล้างตัวเลขทั้งหมดใน "${sheet.name}"?`)) return;
    store.update(sheet.id, { blocks: createEmptyBlocks() });
  }

  /** ลบทุกแผ่นของคนที่เลือกอยู่ (คนอื่นไม่โดน) */
  async function removeAllSheets() {
    if (isBusy()) return toast('รอให้อ่านรูปเสร็จก่อน', 'warn');
    const n = store.sheets.length;
    const who = store.currentPerson?.name || '';
    if (!confirm(`ลบทุกแผ่นของ "${who}" ทั้งหมด ${n} แผ่น (รวมรูป)?\nกู้คืนไม่ได้ — คนอื่นไม่โดนลบ`)) return;
    store.sheets.forEach((s) => forgetImage(s.imageId));
    await store.removeAll();
    toast(`ลบ ${n} แผ่นของ "${who}" แล้ว`);
  }

  async function removeSheet(sheet) {
    if (!confirm(`ลบ "${sheet.name}" ทั้งรูปและตาราง?`)) return;
    forgetImage(sheet.imageId);
    await store.remove(sheet.id);
    toast('ลบแล้ว');
  }

  // ---------- ฟังเหตุการณ์ ----------
  store.on('select', render);
  // ยอดฮิตนับทุกแผ่นของคนนี้ได้ → แผ่นไหนเปลี่ยนก็คิดใหม่
  const refreshRanking = (sheet) => {
    if (current?.ranking && (!sheet || sheet.personId === store.personId)) current.ranking.refresh();
  };
  store.on('cell', refreshRanking);
  store.on('sheet', refreshRanking);
  store.on('list', () => refreshRanking());

  store.on('cell', (sheet) => {
    if (current?.sheetId !== sheet.id) return;
    current.table.refreshTotals();
    refreshTotals(sheet);
    refreshUnsure(sheet);
  });
  store.on('sheet', (sheet) => {
    if (current?.sheetId !== sheet.id) return;
    if (current.blockCount !== blockCountOf(sheet)) return render(); // จำนวนช่องเปลี่ยน → วาดตารางใหม่
    current.table.refreshValues();
    refreshTotals(sheet);
    refreshUnsure(sheet);
  });
  store.on('list', () => {
    if (!store.selected) return render();
    if (current?.sheetId === store.selectedId) refreshStatus(store.selected);
  });
}

/** เลือกว่าแผ่นนี้มี 3 หรือ 4 ช่อง */
function blocksSwitch(sheet) {
  const current = blockCountOf(sheet);
  const wrap = h('div', { class: 'view-switch blocks-switch', role: 'group', 'aria-label': 'จำนวนช่องของแผ่นนี้', title: 'กระดาษแผ่นนี้มีกี่ช่อง' });
  wrap.append(
    ...BLOCK_COUNT_OPTIONS.map((n) =>
      h(
        'button',
        {
          type: 'button',
          class: 'seg' + (n === current ? ' on' : ''),
          onclick: () => n !== current && store.update(sheet.id, { blockCount: n }),
        },
        `${n} ช่อง`,
      ),
    ),
  );
  return wrap;
}

function viewSwitch(table, blockCount) {
  const options = [['all', 'ทั้งหมด'], ...Array.from({ length: blockCount }, (_, i) => [String(i), `ช่อง ${i + 1}`])];
  const wrap = h('div', { class: 'view-switch', role: 'group', 'aria-label': 'เลือกช่องที่แสดง' });
  const buttons = options.map(([v, label]) =>
    h('button', {
      type: 'button',
      class: 'seg' + ((Number(settings.get('blockView')) < blockCount ? settings.get('blockView') : 'all') === v ? ' on' : ''),
      onclick: () => {
        settings.set('blockView', v);
        table.setView(v);
        buttons.forEach((b) => b.classList.toggle('on', b === buttons[options.findIndex((o) => o[0] === v)]));
      },
    }, label),
  );
  wrap.append(...buttons);
  return wrap;
}

function emptyState(onAction) {
  return h(
    'div',
    { class: 'empty' },
    h('div', { class: 'empty-icon' }, '🧾'),
    h('h2', {}, 'ยังไม่มีแผ่นงาน'),
    h('p', {}, 'เพิ่มรูปกระดาษรายงาน (เลือกได้ทีละหลายรูป) หรือลากรูปมาวางตรงนี้'),
    h(
      'div',
      { class: 'empty-actions' },
      h('button', { class: 'btn btn-primary', type: 'button', onclick: () => onAction('upload') }, '＋ เพิ่มรูป'),
      h('button', { class: 'btn', type: 'button', onclick: () => onAction('blank') }, 'แผ่นเปล่า (กรอกเอง)'),
    ),
  );
}
