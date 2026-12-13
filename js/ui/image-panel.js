// ============================================================
// ui/image-panel.js — แสดงรูปกระดาษข้างตาราง ซูมเข้า/ออกได้ (ไว้เทียบตัวเลข)
// ============================================================

import { h } from './dom.js';
import { imageUrl } from './image-urls.js';
import { settings } from '../storage/settings.js';

const ZOOMS = [100, 150, 200, 300];

export function createImagePanel(sheet) {
  let zi = 0;
  const img = h('img', { alt: `รูป ${sheet.name}`, draggable: false });
  const frame = h('div', { class: 'image-frame' }, img);
  const zoomLabel = h('span', { class: 'zoom-label' }, '100%');

  const setZoom = (i) => {
    zi = Math.max(0, Math.min(ZOOMS.length - 1, i));
    img.style.width = ZOOMS[zi] + '%';
    zoomLabel.textContent = ZOOMS[zi] + '%';
  };

  img.addEventListener('click', () => setZoom(zi === ZOOMS.length - 1 ? 0 : zi + 1));

  imageUrl(sheet.imageId).then((url) => {
    if (url) img.src = url;
  });

  const openBtn = h('button', { class: 'btn btn-ghost btn-sm', type: 'button', title: 'เปิดรูปในแท็บใหม่' }, 'เต็มจอ');
  openBtn.addEventListener('click', async () => {
    const url = await imageUrl(sheet.imageId);
    if (url) window.open(url, '_blank');
  });

  const panel = h('aside', { class: 'image-panel' + (settings.get('hideImage') ? ' collapsed' : '') });
  const toggleBtn = h('button', { class: 'btn btn-ghost btn-sm', type: 'button' });
  const syncToggle = () => (toggleBtn.textContent = panel.classList.contains('collapsed') ? 'แสดงรูป' : 'ซ่อนรูป');
  toggleBtn.addEventListener('click', () => {
    panel.classList.toggle('collapsed');
    settings.set('hideImage', panel.classList.contains('collapsed'));
    syncToggle();
  });
  syncToggle();

  panel.append(
    h(
      'div',
      { class: 'image-tools' },
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => setZoom(zi - 1), 'aria-label': 'ซูมออก' }, '−'),
      zoomLabel,
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => setZoom(zi + 1), 'aria-label': 'ซูมเข้า' }, '+'),
      toggleBtn,
      openBtn,
    ),
    frame,
  );
  return panel;
}
