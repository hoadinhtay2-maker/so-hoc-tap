/**
 * Sổ học tập · Năm 3 — Google Apps Script Backend Sync (2 chiều với Google Sheets)
 *
 * HƯỚNG DẪN CÀI ĐẶT NHANH (2 phút):
 * 1. Mở Google Sheet "NĂM 3 - HKI" của bạn.
 * 2. Chọn menu: Tiện ích mở rộng (Extensions) -> Apps Script.
 * 3. Xóa code mặc định, dán toàn bộ nội dung file Code.gs này vào và bấm Lưu (Ctrl+S).
 * 4. Chọn Triển khai (Deploy) -> Tùy chọn triển khai mới (New deployment):
 *    - Loại: Ứng dụng web (Web app)
 *    - Thực thi với tư cách: Tôi (Me)
 *    - Ai có quyền truy cập: Bất kỳ ai (Anyone)
 * 5. Cấp quyền Google Sheet -> Sao chép URL Web App (dạng https://script.google.com/macros/s/.../exec).
 * 6. Mở app Sổ học tập trên GitHub Pages -> bấm nút "Đồng bộ Sheet" -> dán URL vào và bấm "Đồng bộ lên Sheet" hoặc "Tải từ Sheet".
 *
 * Lưu ý an toàn:
 * - Script tự tạo 2 sheet riêng là "App_Lessons" (dạng bảng dễ đọc, xem trực tiếp trên Sheet)
 *   và "App_State_JSON" (lưu toàn bộ lịch thi, mục tiêu, Pomodoro, cẩm nang).
 * - KHÔNG làm hỏng định dạng tab "NĂM 3 - HKI" gốc của bạn!
 */

const LESSONS_SHEET_NAME = 'App_Lessons';
const STATE_SHEET_NAME = 'App_State_JSON';

const LESSON_HEADERS = [
  'id',
  'title',
  'subject',
  'status',
  'progress',
  'priority',
  'studyDate',
  'completedDate',
  'srsStage',
  'nextReviewDate',
  'lastReviewedDate',
  'studyMinutes',
  'docs',
  'links',
  'note',
];

function jsonOut(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

function getOrCreateSheet(ss, name) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  return sheet;
}

function readLessonsFromSheet(ss) {
  const sheet = ss.getSheetByName(LESSONS_SHEET_NAME);
  if (!sheet || sheet.getLastRow() < 2) return null;

  const values = sheet.getDataRange().getValues();
  const headers = values[0].map(String);
  const lessons = [];

  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    if (!row[0] && !row[1]) continue;
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = row[idx];
    });
    lessons.push({
      id: String(obj.id || Utilities.getUuid()),
      title: String(obj.title || ''),
      subject: String(obj.subject || 'Chưa phân loại'),
      status: String(obj.status || 'Chưa học'),
      progress: Number(obj.progress || 0),
      priority: String(obj.priority || 'medium'),
      studyDate: formatCellDate(obj.studyDate),
      completedDate: formatCellDate(obj.completedDate),
      srsStage: Number(obj.srsStage || 0),
      nextReviewDate: formatCellDate(obj.nextReviewDate),
      lastReviewedDate: formatCellDate(obj.lastReviewedDate),
      studyMinutes: Number(obj.studyMinutes || 0),
      docs: obj.docs === true || String(obj.docs).toLowerCase() === 'true',
      links: String(obj.links || ''),
      note: String(obj.note || ''),
    });
  }
  return lessons;
}

function formatCellDate(val) {
  if (!val) return '';
  if (val instanceof Date) {
    return Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  return String(val).trim();
}

function writeLessonsToSheet(ss, lessons) {
  const sheet = getOrCreateSheet(ss, LESSONS_SHEET_NAME);
  sheet.clearContents();

  const rows = [LESSON_HEADERS];
  (lessons || []).forEach((l) => {
    rows.push([
      l.id || '',
      l.title || '',
      l.subject || '',
      l.status || 'Chưa học',
      Number(l.progress || 0),
      l.priority || 'medium',
      l.studyDate || '',
      l.completedDate || '',
      Number(l.srsStage || 0),
      l.nextReviewDate || '',
      l.lastReviewedDate || '',
      Number(l.studyMinutes || 0),
      Boolean(l.docs),
      l.links || '',
      l.note || '',
    ]);
  });

  sheet.getRange(1, 1, rows.length, LESSON_HEADERS.length).setValues(rows);
  sheet.setFrozenRows(1);
}

function readExtraState(ss) {
  const sheet = ss.getSheetByName(STATE_SHEET_NAME);
  if (!sheet || sheet.getLastRow() < 1) return {};
  const raw = sheet.getRange(1, 1).getValue();
  if (!raw) return {};
  try {
    return JSON.parse(String(raw));
  } catch (e) {
    return {};
  }
}

function writeExtraState(ss, payload) {
  const sheet = getOrCreateSheet(ss, STATE_SHEET_NAME);
  const compact = {
    updatedAt: payload.updatedAt || new Date().toISOString(),
    currentSemester: payload.currentSemester || null,
    archivedSemesters: payload.archivedSemesters || [],
    events: payload.events || [],
    sessions: payload.sessions || [],
    goals: payload.goals || null,
    pinnedResources: payload.pinnedResources || [],
    guides: payload.guides || [],
    todos: payload.todos || [],
    quickNotes: payload.quickNotes || [],
  };
  sheet.getRange(1, 1).setValue(JSON.stringify(compact));
  sheet.getRange(2, 1).setValue('Cập nhật gần nhất: ' + new Date().toLocaleString('vi-VN'));
}

function doGet() {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const lessons = readLessonsFromSheet(ss);
    const extra = readExtraState(ss);
    return jsonOut({
      ok: true,
      currentSemester: extra.currentSemester || null,
      archivedSemesters: extra.archivedSemesters || [],
      lessons: lessons || [],
      events: extra.events || [],
      sessions: extra.sessions || [],
      goals: extra.goals || null,
      pinnedResources: extra.pinnedResources || [],
      guides: extra.guides || [],
      todos: extra.todos || [],
      quickNotes: extra.quickNotes || [],
      updatedAt: extra.updatedAt || null,
    });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}

function handleGoogleCalendarSync(localEvents) {
  const cal = CalendarApp.getDefaultCalendar();
  const tz = Session.getScriptTimeZone() || 'Asia/Ho_Chi_Minh';
  const resultEvents = [];
  let pushed = 0;

  (localEvents || []).forEach((ev) => {
    if (!ev || !ev.date) return;
    if (ev.gcalEventId) {
      resultEvents.push(ev);
      return;
    }
    const startStr = ev.date + 'T' + (ev.time || '07:30') + ':00+07:00';
    const endHour = ev.endTime || (ev.time ? String(Math.min(23, Number(ev.time.split(':')[0]) + 1)).padStart(2, '0') + ':' + ev.time.split(':')[1] : '09:00');
    const endStr = ev.date + 'T' + endHour + ':00+07:00';
    const desc = [
      ev.courseCode ? 'Mã HP: ' + ev.courseCode : '',
      ev.period ? 'Tiết: ' + ev.period : '',
      ev.location ? 'Phòng: ' + ev.location : '',
      ev.instructor ? 'GV: ' + ev.instructor : '',
      ev.note || '',
    ].filter(Boolean).join('\n');

    const created = cal.createEvent(ev.title, new Date(startStr), new Date(endStr), {
      location: ev.location || '',
      description: desc,
    });
    pushed += 1;
    resultEvents.push(Object.assign({}, ev, {
      gcalEventId: created.getId().replace(/@google\.com$/, ''),
      gcalLink: 'https://calendar.google.com/calendar/u/0/r/day/' + ev.date.replace(/-/g, '/'),
    }));
  });

  // Also pull upcoming 30-day events from default Google Calendar
  const now = new Date();
  const future = new Date(now.getTime() + 30 * 86400000);
  const gEvents = cal.getEvents(now, future);
  const existingGcalIds = new Set(resultEvents.map((e) => e.gcalEventId).filter(Boolean));
  let pulled = 0;

  gEvents.forEach((ge) => {
    const cleanId = ge.getId().replace(/@google\.com$/, '');
    const title = ge.getTitle();
    if (existingGcalIds.has(cleanId) || title === 'Dậy sớm' || title === 'Ngủ sớm (<23h)') return;
    const start = ge.getStartTime();
    const end = ge.getEndTime();
    const dateISO = Utilities.formatDate(start, tz, 'yyyy-MM-dd');
    resultEvents.push({
      id: 'gcal-pull-' + cleanId,
      title: title,
      subject: title,
      date: dateISO,
      time: Utilities.formatDate(start, tz, 'HH:mm'),
      endTime: Utilities.formatDate(end, tz, 'HH:mm'),
      location: ge.getLocation() || '',
      note: ge.getDescription() || '',
      kind: 'class',
      gcalEventId: cleanId,
      gcalLink: 'https://calendar.google.com/calendar/u/0/r/day/' + dateISO.replace(/-/g, '/'),
    });
    pulled += 1;
  });

  return { ok: true, pushed: pushed, pulled: pulled, events: resultEvents };
}

function doPost(e) {
  try {
    const body = e && e.postData && e.postData.contents ? JSON.parse(e.postData.contents) : {};
    if (body.action === 'gcal_sync') {
      return jsonOut(handleGoogleCalendarSync(body.events));
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();

    if (Array.isArray(body.lessons)) {
      writeLessonsToSheet(ss, body.lessons);
    }
    writeExtraState(ss, body);

    return jsonOut({
      ok: true,
      savedLessons: Array.isArray(body.lessons) ? body.lessons.length : 0,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}
