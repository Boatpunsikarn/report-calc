// ============================================================
// ui/people-bar.js — เลือกคน / เพิ่มคน / เปลี่ยนชื่อ / ลบคน (แถบบน)
// แต่ละคนมีแผ่นของตัวเอง ไม่ปนกัน (ตั้งค่า AI / API key ใช้ร่วมกันทั้งเครื่อง)
// ============================================================

import { h, $ } from './dom.js';
import { store } from '../services/sheet-store.js';
import { toast } from './toast.js';

const ADD = '__add__';

export function mountPeopleBar() {
  const root = $('#people');
  const select = h('select', { class: 'person-select', 'aria-label': 'เลือกคน' });
  const editBtn = h('button', { class: 'btn btn-icon', type: 'button', title: 'จัดการคน', 'aria-label': 'จัดการคน' }, '✎');
  const menu = h(
    'div',
    { class: 'menu', role: 'menu', hidden: true },
    h('button', { type: 'button', onclick: addPerson }, '＋ เพิ่มคน'),
    h('button', { type: 'button', onclick: rename }, 'เปลี่ยนชื่อคนนี้'),
    h('button', { type: 'button', class: 'danger', onclick: remove }, 'ลบคนนี้ (รวมแผ่นทั้งหมด)'),
  );
  root.append(h('span', { class: 'person-icon', 'aria-hidden': true }, '👤'), select, h('div', { class: 'menu-wrap' }, editBtn, menu));

  editBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    menu.hidden = !menu.hidden;
  });
  document.addEventListener('click', () => (menu.hidden = true));

  select.addEventListener('change', () => {
    if (select.value === ADD) {
      select.value = store.personId;
      return addPerson();
    }
    store.switchPerson(select.value);
    toast(`สลับเป็น "${store.currentPerson.name}"`);
  });

  function addPerson() {
    const name = prompt('ชื่อคนใหม่', `คนที่ ${store.people.length + 1}`);
    if (name === null) return;
    store.addPerson(name);
    toast(`เพิ่ม "${store.currentPerson.name}" แล้ว`, 'ok');
  }

  function rename() {
    const p = store.currentPerson;
    const name = prompt('เปลี่ยนชื่อ', p.name);
    if (name) store.renamePerson(p.id, name);
  }

  async function remove() {
    const p = store.currentPerson;
    if (store.people.length <= 1) return toast('ต้องมีอย่างน้อย 1 คน', 'warn');
    const n = store.countFor(p.id);
    if (!confirm(`ลบ "${p.name}" และแผ่นทั้งหมดของคนนี้ ${n} แผ่น (รวมรูป)? กู้คืนไม่ได้`)) return;
    await store.removePerson(p.id);
    toast(`ลบ "${p.name}" แล้ว`);
  }

  function render() {
    select.replaceChildren(
      ...store.people.map((p) =>
        h('option', { value: p.id, selected: p.id === store.personId }, `${p.name} (${store.countFor(p.id)})`),
      ),
      h('option', { value: ADD }, '＋ เพิ่มคน…'),
    );
  }

  store.on('people', render);
  store.on('list', render); // จำนวนแผ่นในวงเล็บ
}
