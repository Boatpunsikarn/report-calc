// ============================================================
// ui/read-actions.js — สั่งอ่านรูป + แจ้งผลบนหน้าจอ (ใช้ร่วมกันทุกปุ่ม)
// ============================================================

import { store } from '../services/sheet-store.js';
import { importImages, readSheets, isBusy, MissingKeyError } from '../services/read-service.js';
import { StopAllError } from '../readers/errors.js';
import { openSettings } from './settings-dialog.js';
import { toast } from './toast.js';

/** เพิ่มรูปแล้วอ่าน */
export async function addImagesWithFeedback(files) {
  if (!files.length) return;
  if (isBusy()) return toast('รอให้งานที่ค้างอยู่เสร็จก่อน', 'warn');
  try {
    const created = await importImages(files);
    if (!created.length) return toast('ไม่พบไฟล์รูป', 'warn');
    report(created.map((s) => s.id), `เพิ่ม ${created.length} แผ่นแล้ว`);
  } catch (err) {
    handleError(err, err.created?.length ? `เพิ่ม ${err.created.length} แผ่นแล้ว แต่ยังไม่ได้อ่าน` : '');
  }
}

/** อ่าน (ใหม่) แผ่นที่ระบุ */
export async function readWithFeedback(ids) {
  if (!ids.length) return;
  if (isBusy()) return toast('รอให้งานที่ค้างอยู่เสร็จก่อน', 'warn');
  try {
    await readSheets(ids);
    report(ids, ids.length === 1 ? 'อ่านเสร็จแล้ว' : `อ่านเสร็จ ${ids.length} แผ่น`);
  } catch (err) {
    handleError(err, '');
  }
}

function report(ids, okText) {
  const failed = ids.filter((id) => store.get(id)?.status === 'error');
  if (!failed.length) return toast(okText, 'ok');
  const first = store.get(failed[0])?.error || '';
  toast(`${okText} — อ่านไม่สำเร็จ ${failed.length} แผ่น: ${first}`, 'warn', 7000);
}

function handleError(err, prefix) {
  if (err instanceof MissingKeyError) {
    toast(`${prefix ? prefix + ' — ' : ''}ใส่ API key ก่อน แล้วกด "อ่านที่ค้าง"`, 'warn', 6000);
    openSettings();
    return;
  }
  if (err instanceof StopAllError) {
    const left = store.sheets.filter((s) => s.status === 'pending').length;
    toast(`${prefix ? prefix + ' — ' : ''}หยุดอ่าน: ${err.message}${left ? ` (ค้าง ${left} แผ่น กด "อ่านที่ค้าง" ทีหลังได้)` : ''}`, 'error', 12000);
    return;
  }
  console.error(err);
  toast(`${prefix ? prefix + ' — ' : ''}ผิดพลาด: ${err.message}`, 'error', 6000);
}
