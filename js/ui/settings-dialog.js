// ============================================================
// ui/settings-dialog.js — หน้าตั้งค่า
//   - เลือกวิธีอ่านรูป (กรอกเอง / ตัวอย่าง / AI)
//   - AI: ใส่ API key (เก็บในเครื่องนี้เท่านั้น), เลือกรุ่น, ทดสอบ key
//   - ลบข้อมูลทั้งหมด
// ============================================================

import { h, $ } from './dom.js';
import { READERS, getReader } from '../readers/registry.js';
import { settings } from '../storage/settings.js';
import { store } from '../services/sheet-store.js';
import { toast } from './toast.js';

let openFn = () => {};
/** เปิดหน้าตั้งค่าจากที่ไหนก็ได้ */
export const openSettings = () => openFn();

export function mountSettingsDialog() {
  const dialog = $('#settings');
  const body = $('.dialog-body', dialog);

  function render() {
    const selected = getReader(settings.get('readerId')).id;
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
            render();
          },
        }),
        h('span', { class: 'reader-name' }, r.name),
        h('span', { class: 'reader-desc' }, r.description),
      ),
    );

    const reader = getReader(selected);
    body.replaceChildren(
      h('h3', {}, 'วิธีอ่านรูป'),
      h('div', { class: 'reader-list' }, options),
      reader.needsApiKey && aiSection(reader),
      h('h3', {}, 'จำนวนช่องในกระดาษ'),
      h(
        'select',
        { class: 'text-input', onchange: (e) => settings.set('blockMode', e.target.value) },
        [
          ['auto', 'อัตโนมัติ — ให้ AI นับเอง (3 หรือ 4 ช่อง)'],
          ['3', '3 ช่องทุกแผ่น'],
          ['4', '4 ช่องทุกแผ่น'],
        ].map(([v, label]) => h('option', { value: v, selected: settings.get('blockMode') === v }, label)),
      ),
      h('p', { class: 'hint' }, 'ถ้ารู้แน่ว่าเป็นแบบไหน เลือก 3 หรือ 4 จะแม่นกว่าและประหยัดกว่า · แผ่นไหนผิด กดเปลี่ยน "3 ช่อง / 4 ช่อง" ข้างชื่อแผ่นได้'),
      h('h3', {}, 'ข้อมูล'),
      h('p', { class: 'hint' }, `"${store.currentPerson?.name}" มี ${store.sheets.length} แผ่น · ทั้งเครื่อง ${store.all.length} แผ่น (เก็บในเบราว์เซอร์เครื่องนี้ ไม่ได้ส่งขึ้นเซิร์ฟเวอร์)`),
      h(
        'button',
        {
          class: 'btn btn-danger',
          type: 'button',
          onclick: async () => {
            if (!store.sheets.length) return;
            if (!confirm(`ลบแผ่นทั้งหมดของ "${store.currentPerson?.name}" ${store.sheets.length} แผ่น (รวมรูป)? กู้คืนไม่ได้`)) return;
            await store.removeAll();
            dialog.close();
            toast('ลบข้อมูลทั้งหมดแล้ว');
          },
        },
        'ลบแผ่นทั้งหมดของคนนี้',
      ),
    );
  }

  /** ส่วนตั้งค่า AI: key + รุ่น */
  function aiSection(reader) {
    const keys = settings.get('apiKeys') || {};
    const models = settings.get('models') || {};
    const status = h('span', { class: 'key-status' });

    const keyInput = h('input', {
      class: 'text-input',
      type: 'password',
      placeholder: 'วาง API key ตรงนี้',
      value: keys[reader.id] || '',
      autocomplete: 'off',
      spellcheck: false,
      oninput: (e) => {
        settings.set('apiKeys', { ...settings.get('apiKeys'), [reader.id]: e.target.value.trim() });
        status.textContent = e.target.value.trim() ? 'บันทึกแล้ว' : '';
        status.className = 'key-status';
      },
    });

    const showBtn = h('button', { class: 'btn btn-sm', type: 'button' }, 'แสดง');
    showBtn.addEventListener('click', () => {
      keyInput.type = keyInput.type === 'password' ? 'text' : 'password';
      showBtn.textContent = keyInput.type === 'password' ? 'แสดง' : 'ซ่อน';
    });

    const testBtn = h('button', { class: 'btn btn-sm', type: 'button' }, 'ทดสอบ key');
    testBtn.addEventListener('click', async () => {
      const key = keyInput.value.trim();
      if (!key) return;
      testBtn.disabled = true;
      status.textContent = 'กำลังเช็ก…';
      status.className = 'key-status';
      const res = await reader.testKey(key);
      testBtn.disabled = false;
      status.textContent = res.ok ? '✓ ใช้ได้' : `✕ ${res.message}`;
      status.className = 'key-status ' + (res.ok ? 'ok' : 'bad');
    });

    const modelSelect = h(
      'select',
      {
        class: 'text-input',
        onchange: (e) => settings.set('models', { ...settings.get('models'), [reader.id]: e.target.value }),
      },
      reader.models.map((m) =>
        h('option', { value: m.id, selected: (models[reader.id] || reader.defaultModel) === m.id }, m.name),
      ),
    );

    const reqModes = settings.get('requestModes') || {};
    const requestSelect =
      reader.requestModes &&
      h(
        'select',
        {
          class: 'text-input',
          onchange: (e) => settings.set('requestModes', { ...settings.get('requestModes'), [reader.id]: e.target.value }),
        },
        reader.requestModes.map((m) =>
          h('option', { value: m.id, selected: (reqModes[reader.id] || reader.defaultRequestMode) === m.id }, m.name),
        ),
      );
    const speeds = settings.get('speeds') || {};
    const speedSelect =
      reader.speedModes &&
      h(
        'select',
        {
          class: 'text-input',
          onchange: (e) => settings.set('speeds', { ...settings.get('speeds'), [reader.id]: e.target.value }),
        },
        reader.speedModes.map((m) =>
          h('option', { value: m.id, selected: (speeds[reader.id] || reader.defaultSpeed) === m.id }, m.name),
        ),
      );

    return h(
      'div',
      { class: 'ai-section' },
      h('h3', {}, `ตั้งค่า ${reader.name}`),
      h('label', { class: 'field-label' }, 'API key'),
      h('div', { class: 'key-row' }, keyInput, showBtn, testBtn),
      status,
      h(
        'p',
        { class: 'hint' },
        'key เก็บไว้ในเบราว์เซอร์เครื่องนี้เท่านั้น ส่งตรงไปที่ Google ตอนอ่านรูป ไม่ผ่านที่อื่น · ',
        h('a', { href: reader.keyHelpUrl, target: '_blank', rel: 'noopener' }, reader.keyHelpText),
      ),
      h('label', { class: 'field-label' }, 'รุ่น AI'),
      modelSelect,
      speedSelect && h('label', { class: 'field-label' }, 'ความเร็ว'),
      speedSelect,
      speedSelect && h('p', { class: 'hint' }, '"เร็ว" ให้ AI คิดน้อยลง ตอบไวกว่า ถ้าอ่านผิดเยอะค่อยลอง "ละเอียด"'),
      requestSelect && h('label', { class: 'field-label' }, 'วิธีส่งรูป'),
      requestSelect,
      requestSelect &&
        h(
          'p',
          { class: 'hint' },
          'key ฟรีมีโควตาจำกัดต่อนาที/ต่อวัน (นับรวมทุก key ในโปรเจกต์เดียวกัน เปลี่ยน key ไม่ช่วย) · ผูกบัตรแล้วโควตาเพิ่มทันที ค่อยเปลี่ยนเป็นโหมด "เร็ว" · ',
          h('a', { href: 'https://ai.google.dev/gemini-api/docs/rate-limits', target: '_blank', rel: 'noopener' }, 'อ่านเรื่องโควตา'),
        ),
    );
  }

  openFn = () => {
    render();
    if (!dialog.open) dialog.showModal();
  };
  return { open: openFn };
}
