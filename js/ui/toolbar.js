// ============================================================
// ui/toolbar.js — ปุ่มด้านบน: เพิ่มรูป, แผ่นเปล่า, ส่งออก, ตั้งค่า + ลากรูปมาวาง
// ============================================================

import { $ } from './dom.js';
import { store } from '../services/sheet-store.js';
import { importImages, isBusy } from '../services/read-service.js';
import { exportSheets } from '../export/index.js';
import { toast } from './toast.js';

export function mountToolbar({ openSettings }) {
  const fileInput = $('#file-input');
  const exportMenu = $('#export-menu');

  const actions = {
    upload: () => fileInput.click(),
    blank: async () => {
      const sheet = await store.add({});
      store.select(sheet.id);
    },
  };

  $('#btn-upload').addEventListener('click', actions.upload);
  $('#btn-blank').addEventListener('click', actions.blank);
  $('#btn-settings').addEventListener('click', openSettings);

  fileInput.addEventListener('change', async () => {
    const files = [...fileInput.files];
    fileInput.value = '';
    await addFiles(files);
  });

  // ---------- ส่งออก ----------
  $('#btn-export').addEventListener('click', (e) => {
    e.stopPropagation();
    exportMenu.hidden = !exportMenu.hidden;
  });
  document.addEventListener('click', () => (exportMenu.hidden = true));
  exportMenu.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-export]');
    if (!btn) return;
    const [scope, format] = btn.dataset.export.split(':');
    await store.flush();
    const sheets = scope === 'all' ? store.sheets : [store.selected].filter(Boolean);
    if (!sheets.length) return toast('ยังไม่มีแผ่นให้ส่งออก', 'warn');
    exportSheets(sheets, format);
  });

  // ---------- ลากรูปมาวาง ----------
  let dragDepth = 0;
  const overlay = $('#drop-overlay');
  window.addEventListener('dragenter', (e) => {
    if (!e.dataTransfer?.types.includes('Files')) return;
    dragDepth++;
    overlay.hidden = false;
  });
  window.addEventListener('dragleave', () => {
    if (--dragDepth <= 0) {
      dragDepth = 0;
      overlay.hidden = true;
    }
  });
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', async (e) => {
    e.preventDefault();
    dragDepth = 0;
    overlay.hidden = true;
    await addFiles([...(e.dataTransfer?.files || [])]);
  });

  async function addFiles(files) {
    if (!files.length) return;
    if (isBusy()) return toast('รอให้งานที่ค้างอยู่เสร็จก่อน', 'warn');
    try {
      const created = await importImages(files);
      if (!created.length) return toast('ไม่พบไฟล์รูป', 'warn');
      const failed = created.filter((s) => store.get(s.id)?.status === 'error').length;
      toast(
        failed ? `เพิ่ม ${created.length} แผ่น (อ่านไม่สำเร็จ ${failed})` : `เพิ่ม ${created.length} แผ่นแล้ว`,
        failed ? 'warn' : 'ok',
      );
    } catch (err) {
      console.error(err);
      toast('เพิ่มรูปไม่สำเร็จ: ' + err.message, 'error', 5000);
    }
  }

  return actions;
}
