// ============================================================
// app.js — จุดเริ่มของแอป: ประกอบทุกส่วนเข้าด้วยกัน
//
// โครงสร้าง (อ่านจากล่างขึ้นบน):
//   config.js          ค่าตั้งต้น (จำนวนช่อง/แถว/คอลัมน์)
//   models/            รูปแบบข้อมูลของกระดาษ 1 แผ่น
//   core/              สูตรคำนวณ, คิวงาน, จัดการรูป (ไม่ยุ่งกับหน้าจอ)
//   storage/           บันทึกลงเครื่อง (IndexedDB + localStorage)
//   readers/           ตัวอ่านรูป ← จุดเสียบ AI
//   services/          สถานะแอป + ขั้นตอนเพิ่ม/อ่านรูป
//   export/            ส่งออก CSV / Excel
//   ui/                หน้าจอแต่ละส่วน
// ============================================================

import { store } from './services/sheet-store.js';
import { mountToolbar } from './ui/toolbar.js';
import { mountSheetList } from './ui/sheet-list.js';
import { mountSheetEditor } from './ui/sheet-editor.js';
import { mountSettingsDialog } from './ui/settings-dialog.js';
import { mountProgressBar } from './ui/progress-bar.js';
import { mountPeopleBar } from './ui/people-bar.js';
import { toast } from './ui/toast.js';

async function main() {
  const settingsDialog = mountSettingsDialog();
  const actions = mountToolbar({ openSettings: settingsDialog.open });
  mountPeopleBar();
  mountSheetList();
  mountSheetEditor({ onEmptyAction: (name) => actions[name]?.() });
  mountProgressBar();

  // บันทึกที่ค้างก่อนปิดหน้า / สลับแอป
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && store.flush());
  window.addEventListener('pagehide', () => store.flush());

  await store.load();
  registerServiceWorker();
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('./sw.js').catch((err) => console.warn('SW', err));
  }
}

main().catch((err) => {
  console.error(err);
  toast('เปิดแอปไม่สำเร็จ: ' + err.message, 'error', 8000);
});
