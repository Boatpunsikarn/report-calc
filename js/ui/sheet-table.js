// ============================================================
// ui/sheet-table.js — ตารางกรอกเลข หน้าตาเหมือนกระดาษ
//   ลำดับ | เลข บ. ต. ล. | เลข บ. ต. ล. | เลข บ. ต. ล.
//   แถวล่างสุด: รวม ของแต่ละช่อง
// ใช้งานคีย์บอร์ด: Enter / ↓ ลงแถวถัดไป, ↑ ขึ้น, ← → ข้ามช่องเมื่อเคอร์เซอร์อยู่สุดขอบ
// ============================================================

import { h } from './dom.js';
import { LABEL_FIELD, AMOUNT_FIELDS, ROWS_PER_BLOCK } from '../config.js';
import { sheetTotals, isInvalidAmount, formatNumber } from '../core/calc.js';
import { blockCountOf } from '../models/sheet.js';

const FIELDS = [LABEL_FIELD, ...AMOUNT_FIELDS];

/**
 * @param {object} sheet
 * @param {{ onCell: (b:number, r:number, key:string, value:string) => void,
 *           onConfirm: (b:number, r:number, key:string) => void }} handlers
 * @returns {{ el: HTMLElement, refreshTotals: () => void, refreshValues: () => void, setView: (v:string)=>void }}
 */
export function createSheetTable(sheet, { onCell, onConfirm }) {
  const blockCount = blockCountOf(sheet); // 3 หรือ 4 ช่อง ตามแผ่น

  // ---------- หัวตาราง ----------
  const groupRow = h('tr', {}, h('th', { class: 'col-idx', rowspan: 2 }, 'ลำดับ'));
  const fieldRow = h('tr');
  for (let b = 0; b < blockCount; b++) {
    groupRow.append(h('th', { class: `b${b} block-head`, colspan: FIELDS.length }, `ช่อง ${b + 1}`));
    FIELDS.forEach((f, fi) =>
      fieldRow.append(h('th', { class: `b${b} col-${f.key}` + (fi === 0 ? ' block-start' : '') }, f.label)),
    );
  }

  // ---------- เนื้อตาราง ----------
  const tbody = h('tbody');
  for (let r = 0; r < ROWS_PER_BLOCK; r++) {
    const tr = h('tr', {}, h('th', { class: 'col-idx', scope: 'row' }, String(r + 1)));
    for (let b = 0; b < blockCount; b++) {
      FIELDS.forEach((f, fi) => {
        const isLabel = f.key === LABEL_FIELD.key;
        tr.append(
          h(
            'td',
            { class: `b${b} col-${f.key}` + (fi === 0 ? ' block-start' : '') },
            h('input', {
              type: 'text',
              inputmode: isLabel ? 'numeric' : 'decimal',
              autocomplete: 'off',
              'aria-label': `ช่อง ${b + 1} แถว ${r + 1} ${f.label}`,
              dataset: { b, r, k: f.key },
            }),
          ),
        );
      });
    }
    tbody.append(tr);
  }

  // ---------- แถวรวม ----------
  const totalCells = [];
  const footRow = h('tr', { class: 'total-row' }, h('th', { class: 'col-idx' }, 'รวม'));
  for (let b = 0; b < blockCount; b++) {
    const td = h('td', { class: `b${b} block-start`, colspan: FIELDS.length });
    totalCells.push(td);
    footRow.append(td);
  }

  const table = h(
    'table',
    { class: 'sheet-table', dataset: { view: 'all' } },
    h('thead', {}, groupRow, fieldRow),
    tbody,
    h('tfoot', {}, footRow),
  );

  const inputs = [...table.querySelectorAll('input')];
  // ทุกเซลล์ของแต่ละช่องมี class b0, b1, … ไว้ซ่อนตอนดูทีละช่อง
  const blockCells = Array.from({ length: blockCount }, (_, b) => [...table.querySelectorAll(`.b${b}`)]);

  function setView(v) {
    const only = v === 'all' || Number(v) >= blockCount ? null : Number(v);
    blockCells.forEach((cells, b) => cells.forEach((c) => c.classList.toggle('off', only !== null && b !== only)));
    table.dataset.view = only === null ? 'all' : String(only);
  }
  const inputAt = (b, r, k) => table.querySelector(`input[data-b="${b}"][data-r="${r}"][data-k="${k}"]`);

  function refreshValues() {
    for (const input of inputs) {
      const { b, r, k } = input.dataset;
      input.value = sheet.blocks[b].rows[r][k];
      markInvalid(input);
      markUnsure(input);
    }
    refreshTotals();
  }

  function refreshTotals() {
    const totals = sheetTotals(sheet);
    totals.blocks.forEach((t, b) => (totalCells[b].textContent = formatNumber(t)));
  }

  /** ช่องที่ AI ไม่แน่ใจ → สีส้ม จนกว่าจะแก้หรือกด Enter ยืนยัน */
  function markUnsure(input) {
    const { b, r, k } = input.dataset;
    const on = !!sheet.blocks[b].rows[r].unsure?.includes(k);
    input.classList.toggle('unsure', on);
    input.title = on ? 'AI ไม่แน่ใจช่องนี้ — เช็กกับรูป แล้วแก้หรือกด Enter เพื่อยืนยัน' : '';
  }

  function markInvalid(input) {
    const bad = input.dataset.k !== LABEL_FIELD.key && isInvalidAmount(input.value);
    input.classList.toggle('invalid', bad);
  }

  // ---------- เหตุการณ์ ----------
  table.addEventListener('input', (e) => {
    const input = e.target;
    if (input.tagName !== 'INPUT') return;
    const { b, r, k } = input.dataset;
    markInvalid(input);
    onCell(Number(b), Number(r), k, input.value);
    markUnsure(input);
  });

  table.addEventListener('focusin', (e) => {
    if (e.target.tagName === 'INPUT') e.target.select();
  });

  table.addEventListener('keydown', (e) => {
    const input = e.target;
    if (input.tagName !== 'INPUT') return;
    const b = Number(input.dataset.b);
    const r = Number(input.dataset.r);
    const fi = FIELDS.findIndex((f) => f.key === input.dataset.k);
    let target = null;

    const atStart = input.selectionStart === 0 && input.selectionEnd === 0;
    const atEnd = input.selectionStart === input.value.length;
    const allSelected = input.selectionStart === 0 && input.selectionEnd === input.value.length;

    if (e.key === 'Enter' && input.classList.contains('unsure')) {
      onConfirm?.(b, r, input.dataset.k);
      markUnsure(input);
    }

    if (e.key === 'Enter' || e.key === 'ArrowDown') target = inputAt(b, r + 1, FIELDS[fi].key);
    else if (e.key === 'ArrowUp') target = inputAt(b, r - 1, FIELDS[fi].key);
    else if (e.key === 'ArrowRight' && (atEnd || allSelected)) target = neighbour(b, r, fi, +1);
    else if (e.key === 'ArrowLeft' && (atStart || allSelected)) target = neighbour(b, r, fi, -1);
    else return;

    if (target) {
      e.preventDefault();
      target.focus();
    } else if (e.key === 'Enter') {
      e.preventDefault();
    }
  });

  function neighbour(b, r, fi, dir) {
    let nfi = fi + dir;
    let nb = b;
    if (nfi >= FIELDS.length) [nb, nfi] = [b + 1, 0];
    if (nfi < 0) [nb, nfi] = [b - 1, FIELDS.length - 1];
    if (nb < 0 || nb >= blockCount) return null;
    const el = inputAt(nb, r, FIELDS[nfi].key);
    return el && el.offsetParent !== null ? el : null; // ข้ามช่องที่ซ่อนอยู่ (โหมดดูทีละช่อง)
  }

  refreshValues();

  return {
    el: table,
    refreshTotals,
    refreshValues,
    refreshUnsure: () => inputs.forEach(markUnsure),
    setView,
  };
}
