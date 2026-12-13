// ============================================================
// ui/settings-dialog.js — หน้าตั้งค่า: เลือกตัวอ่าน, (อนาคต) ใส่ API key, ลบข้อมูลทั้งหมด
// ============================================================

import { h, $ } from './dom.js';
import { READERS } from '../readers/registry.js';
import { settings } from '../storage/settings.js';
import { store } from '../services/sheet-store.js';
import { toast } from './toast.js';

export function mountSettingsDialog() {
  const dialog = $('#settings');
  const body = $('.dialog-body', dialog);

  function render() {
    const selected = settings.get('readerId');
    const options = READERS.map((r) =>
      h(
        'label',
        { class: 'reader-option' + (r.available ? '' : ' disabled') },
        h('input', {
          type: 'radio',
          name: 'reader',
          value: r.id,
          checked: r.id === selected,
          disabled: !r.available,
          onchange: () => {
            settings.set('readerId', r.id);
            toast(`ใช้ตัวอ่าน: ${r.name}`, 'ok');
          },
        }),
        h('span', { class: 'reader-name' }, r.name),
        h('span', { class: 'reader-desc' }, r.description),
      ),
    );

    body.replaceChildren(
      h('h3', {}, 'วิธีอ่านรูป'),
      h('div', { class: 'reader-list' }, options),
      h('p', { class: 'hint' }, 'ตัวอ่าน AI (Gemini / Claude / GPT) จะเพิ่มในขั้นถัดไป — API key จะเก็บไว้ในเครื่องนี้เท่านั้น'),
      h('h3', {}, 'ข้อมูล'),
      h('p', { class: 'hint' }, `เก็บไว้ในเบราว์เซอร์เครื่องนี้ ${store.sheets.length} แผ่น (ไม่ได้ส่งขึ้นเซิร์ฟเวอร์)`),
      h(
        'button',
        {
          class: 'btn btn-danger',
          type: 'button',
          onclick: async () => {
            if (!store.sheets.length) return;
            if (!confirm(`ลบทั้งหมด ${store.sheets.length} แผ่น (รวมรูป)? กู้คืนไม่ได้`)) return;
            await store.removeAll();
            dialog.close();
            toast('ลบข้อมูลทั้งหมดแล้ว');
          },
        },
        'ลบข้อมูลทั้งหมด',
      ),
    );
  }

  return {
    open() {
      render();
      dialog.showModal();
    },
  };
}
