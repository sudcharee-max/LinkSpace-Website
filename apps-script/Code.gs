/**
 * LinkSpace Professional API Backend (Google Apps Script)
 * This file is intended for the EXISTING spreadsheet-bound Apps Script project.
 * Set Script Property LINKSPACE_API_SECRET to a long random value.
 * Never paste the secret into GitHub source files.
 *
 * Deployment: Execute as the script owner; access: Anyone.
 * Requests are accepted only with the shared secret from the Cloudflare Worker.
 */
const SHEET_LINKS = 'BookmarkLinks';
const SHEET_CATS = 'BookmarkCategories';

function doGet() {
  return jsonOutput({ app: 'LinkSpace API', status: 'online' });
}

function doPost(e) {
  try {
    const request = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const savedSecret = PropertiesService.getScriptProperties().getProperty('LINKSPACE_API_SECRET');

    if (!savedSecret || !request.secret || !constantTimeEqual(String(request.secret), String(savedSecret))) {
      return jsonOutput({ success: false, message: 'Unauthorized' });
    }

    const data = request.data || {};
    let result;
    switch (String(request.action || '')) {
      case 'getAppData': result = getAppData(); break;
      case 'saveLink': result = saveLink(data); break;
      case 'deleteLink': result = deleteLink(data.id); break;
      case 'saveCategory': result = saveCategory(data); break;
      case 'deleteCategory': result = deleteCategory(data.id); break;
      default: result = { success: false, message: 'Unknown action' };
    }
    return jsonOutput(result);
  } catch (error) {
    return jsonOutput({ success: false, message: safeError(error) });
  }
}

function getAppData() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!spreadsheet) throw new Error('ไม่พบ Google Spreadsheet ที่ผูกกับ Apps Script');
  const links = [];
  const categories = [];
  const linkSheet = spreadsheet.getSheetByName(SHEET_LINKS);
  const categorySheet = spreadsheet.getSheetByName(SHEET_CATS);

  if (linkSheet && linkSheet.getLastRow() >= 2) {
    const values = linkSheet.getDataRange().getValues();
    for (let i = 1; i < values.length; i++) {
      if (values[i][0] !== '' && values[i][0] !== null && values[i][0] !== undefined) {
        links.push({
          id: Number(values[i][0]),
          name: String(values[i][1] || ''),
          url: String(values[i][2] || ''),
          category: String(values[i][3] || ''),
          desc: String(values[i][4] || '')
        });
      }
    }
  }
  if (categorySheet && categorySheet.getLastRow() >= 2) {
    const values = categorySheet.getDataRange().getValues();
    for (let i = 1; i < values.length; i++) {
      if (values[i][0] !== '' && values[i][0] !== null && values[i][0] !== undefined) {
        categories.push({ id: Number(values[i][0]), name: String(values[i][1] || '') });
      }
    }
  }
  return { success: true, links: links, categories: categories };
}

function saveLink(item) {
  if (!item || !String(item.name || '').trim() || String(item.name).length > 160) {
    throw new Error('กรุณาระบุชื่อเว็บไซต์ไม่เกิน 160 ตัวอักษร');
  }
  const url = String(item.url || '').trim();
  if (!/^https?:\/\//i.test(url) || url.length > 2048) {
    throw new Error('URL ต้องขึ้นต้นด้วย http:// หรือ https://');
  }
  if (String(item.desc || '').length > 500) throw new Error('คำอธิบายยาวเกิน 500 ตัวอักษร');

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_LINKS);
    if (!sheet) throw new Error('ไม่พบชีต BookmarkLinks');
    const rows = sheet.getDataRange().getValues();
    const id = item.id ? Number(item.id) : null;

    if (id) {
      for (let i = 1; i < rows.length; i++) {
        if (Number(rows[i][0]) === id) {
          sheet.getRange(i + 1, 2, 1, 4).setValues([[
            String(item.name).trim(), url, String(item.category || ''), String(item.desc || '')
          ]]);
          return { success: true, message: 'อัปเดตข้อมูลเรียบร้อยแล้ว' };
        }
      }
    }
    sheet.appendRow([Date.now(), String(item.name).trim(), url, String(item.category || ''), String(item.desc || ''), new Date()]);
    return { success: true, message: 'เพิ่มข้อมูลเรียบร้อยแล้ว' };
  } finally {
    lock.releaseLock();
  }
}

function deleteLink(id) {
  const targetId = Number(id);
  if (!targetId) throw new Error('รหัสเว็บไซต์ไม่ถูกต้อง');
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_LINKS);
    if (!sheet) throw new Error('ไม่พบชีต BookmarkLinks');
    const rows = sheet.getDataRange().getValues();
    for (let i = 1; i < rows.length; i++) {
      if (Number(rows[i][0]) === targetId) {
        sheet.deleteRow(i + 1);
        return { success: true, message: 'ลบเว็บไซต์เรียบร้อยแล้ว' };
      }
    }
    return { success: false, message: 'ไม่พบรายการที่ต้องการลบ' };
  } finally {
    lock.releaseLock();
  }
}

function saveCategory(item) {
  const name = String(item && item.name || '').trim();
  if (!name || name.length > 80) throw new Error('กรุณาระบุชื่อหมวดหมู่ไม่เกิน 80 ตัวอักษร');
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_CATS);
    if (!sheet) throw new Error('ไม่พบชีต BookmarkCategories');
    const rows = sheet.getDataRange().getValues();
    const id = item.id ? Number(item.id) : null;
    if (id) {
      for (let i = 1; i < rows.length; i++) {
        if (Number(rows[i][0]) === id) {
          sheet.getRange(i + 1, 2).setValue(name);
          return { success: true, message: 'อัปเดตหมวดหมู่เรียบร้อยแล้ว' };
        }
      }
    }
    sheet.appendRow([Date.now(), name]);
    return { success: true, message: 'เพิ่มหมวดหมู่เรียบร้อยแล้ว' };
  } finally {
    lock.releaseLock();
  }
}

function deleteCategory(id) {
  const targetId = Number(id);
  if (!targetId) throw new Error('รหัสหมวดหมู่ไม่ถูกต้อง');
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_CATS);
    if (!sheet) throw new Error('ไม่พบชีต BookmarkCategories');
    const rows = sheet.getDataRange().getValues();
    for (let i = 1; i < rows.length; i++) {
      if (Number(rows[i][0]) === targetId) {
        sheet.deleteRow(i + 1);
        return { success: true, message: 'ลบหมวดหมู่เรียบร้อยแล้ว' };
      }
    }
    return { success: false, message: 'ไม่พบหมวดหมู่ที่ต้องการลบ' };
  } finally {
    lock.releaseLock();
  }
}

function constantTimeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
function safeError(error) {
  return String(error && error.message ? error.message : error).slice(0, 300);
}
function jsonOutput(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}