// ============================================================
// ui/ranking-panel.js — หน้า "ตัวเลขยอดฮิต"
//   ซ้าย: เลข 2 ตัว · ขวา: เลข 3 ตัว — อันดับ | เลข | มูลค่า (บ+ต+ล รวม)
//   เลือกได้: นับเฉพาะแผ่นนี้ / ทุกแผ่นของคนนี้ · แสดงทุกเลข (รวมที่เป็น 0) หรือเฉพาะที่มีในตาราง
//   อัปเดตเองเมื่อแก้ตาราง (sheet-editor เรียก refresh)
// ============================================================

import { h } from './dom.js';
import { store } from '../services/sheet-store.js';
import { settings } from '../storage/settings.js';
import { rankNumbers } from '../core/ranking.js';
import { formatNumber } from '../core/calc.js';
import { debounce } from '../core/events.js';
import { exportRanking } from '../export/index.js';
import { toast } from './toast.js';

/** แผ่นที่ยอดฮิตใช้คิด ตามที่เลือก (แผ่นนี้ / ทุกแผ่นของคนนี้) */
export function rankingSheets() {
  return settings.get('rankScope') === 'sheet' ? [store.selected].filter(Boolean) : store.sheets;
}

/** ส่งออกยอดฮิตตามที่เลือกอยู่ในแท็บยอดฮิต */
export async function exportCurrentRanking(format) {
  await store.flush();
  const sheets = rankingSheets();
  if (!sheets.length) return toast('ยังไม่มีแผ่นให้ส่งออก', 'warn');
  const scopeLabel = settings.get('rankScope') === 'sheet' ? `แผ่น ${sheets[0].name}` : `ทุกแผ่น (${sheets.length} แผ่น)`;
  exportRanking(sheets, format, { personName: store.currentPerson?.name, scopeLabel, showAll: settings.get('rankShowAll') });
}

export function createRankingPanel() {
  const body = h('div', { class: 'rank-groups' });
  const note = h('p', { class: 'hint rank-note' });

  const scopeSwitch = segmented(
    [
      ['sheet', 'แผ่นนี้'],
      ['all', 'ทุกแผ่นของคนนี้'],
    ],
    () => settings.get('rankScope'),
    (v) => settings.set('rankScope', v),
  );
  const zeroSwitch = segmented(
    [
      ['all', 'ทุกเลข (รวม 0)'],
      ['used', 'เฉพาะเลขที่มี'],
    ],
    () => (settings.get('rankShowAll') ? 'all' : 'used'),
    (v) => settings.set('rankShowAll', v === 'all'),
  );

  function refresh() {
    const sheets = rankingSheets();
    const { groups, skipped } = rankNumbers(sheets, { showAll: settings.get('rankShowAll') });
    body.replaceChildren(...groups.map(groupTable));
    note.textContent =
      `คิดจาก ${sheets.length} แผ่น · มูลค่า = บ. + ต. + ล. ของทุกแถวที่มีเลขนั้น` +
      (skipped ? ` · ข้ามเลขที่ไม่ใช่ 2–3 หลัก ${skipped} แถว` : '');
  }

  function segmented(options, get, set) {
    const wrap = h('div', { class: 'view-switch' });
    const draw = () =>
      wrap.replaceChildren(
        ...options.map(([v, label]) =>
          h('button', { type: 'button', class: 'seg' + (get() === v ? ' on' : ''), onclick: () => (set(v), draw(), refresh()) }, label),
        ),
      );
    draw();
    return wrap;
  }

  const exportBtns = h(
    'div',
    { class: 'rank-export' },
    h('button', { class: 'btn btn-sm', type: 'button', onclick: () => exportCurrentRanking('xlsx') }, '⇩ Excel'),
    h('button', { class: 'btn btn-sm', type: 'button', onclick: () => exportCurrentRanking('csv') }, '⇩ CSV'),
  );
  const el = h('div', { class: 'rank-panel' }, h('div', { class: 'rank-tools' }, scopeSwitch, zeroSwitch, exportBtns), note, body);
  refresh();
  return { el, refresh: debounce(refresh, 150) };
}

function groupTable(group) {
  const rows = group.items.map((item) => {
    return h(
      'tr',
      { class: item.total === 0 ? 'zero' : '' },
      h('td', { class: 'rank-no' }, String(item.rank)),
      h('td', { class: 'rank-num' }, item.num),
      h('td', { class: 'rank-val' }, formatNumber(item.total)),
    );
  });
  return h(
    'section',
    { class: 'rank-group' },
    h('h3', {}, group.label, h('span', { class: 'rank-sum' }, `รวม ${formatNumber(group.sum)}`)),
    h(
      'div',
      { class: 'rank-scroll' },
      h(
        'table',
        { class: 'rank-table' },
        h('thead', {}, h('tr', {}, h('th', {}, 'อันดับ'), h('th', {}, 'เลข'), h('th', {}, 'มูลค่า'))),
        h('tbody', {}, rows.length ? rows : h('tr', {}, h('td', { colspan: 3, class: 'rank-empty' }, 'ยังไม่มีเลข'))),
      ),
    ),
  );
}
