/**
 * Sổ học tập · Năm 3 — Google Apps Script Backend Sync (2 chiều Google Sheets + Google Calendar)
 *
 * HƯỚNG DẪN CÀI ĐẶT NHANH (1 lần duy nhất):
 * 1. Mở Google Sheet gốc -> Tiện ích mở rộng (Extensions) -> Apps Script (hoặc tạo dự án mới tại script.google.com).
 * 2. Xóa code mặc định, dán toàn bộ file Code.gs này vào và bấm Lưu (Ctrl+S).
 * 3. Chọn Triển khai (Deploy) -> Tùy chọn triển khai mới (New deployment):
 *    - Loại: Ứng dụng web (Web app)
 *    - Thực thi với tư cách: Tôi (Me)
 *    - Ai có quyền truy cập: Bất kỳ ai (Anyone)
 * 4. Cấp quyền Google Sheet + Google Calendar -> Sao chép URL Web App (dạng https://script.google.com/macros/s/.../exec).
 * 5. Mở Sổ học tập -> bấm "Đồng bộ" -> dán URL Web App vào -> lưu lại.
 *    Từ lúc này web sẽ TỰ ĐỘNG đồng bộ 2 chiều với Google Calendar khi mở trang, quay lại tab và mỗi 2 phút!
 */

const LESSONS_SHEET_NAME = 'App_Lessons';
const STATE_SHEET_NAME = 'App_State_JSON';
const FALLBACK_SHEET_ID = '19J_wzBCQsJP8ysZ--MSTrVVUyoF3GisYKryySNd4Jao';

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

function getTargetSpreadsheet() {
  try {
    const active = SpreadsheetApp.getActiveSpreadsheet();
    if (active) return active;
  } catch (e) {
    // Standalone script falls back to sheet ID
  }
  if (FALLBACK_SHEET_ID) {
    try {
      return SpreadsheetApp.openById(FALLBACK_SHEET_ID);
    } catch (e) {
      return null;
    }
  }
  return null;
}

function getOrCreateSheet(ss, name) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  return sheet;
}

function formatCellDate(val) {
  if (!val) return '';
  if (val instanceof Date) {
    return Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  return String(val).trim();
}

function readLessonsFromSheet(ss) {
  if (!ss) return null;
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

function writeLessonsToSheet(ss, lessons) {
  if (!ss) return;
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

const JSON_CHUNK_SIZE = 40000;

function readExtraState(ss) {
  if (!ss) return {};
  const sheet = ss.getSheetByName(STATE_SHEET_NAME);
  if (!sheet || sheet.getLastRow() < 1) return {};
  const lastRow = sheet.getLastRow();
  const colA = sheet.getRange(1, 1, lastRow, 1).getValues();
  const parts = [];
  for (let i = 0; i < colA.length; i++) {
    const val = String(colA[i][0] || '');
    if (!val) continue;
    // Skip legacy timestamp line previously stored in A2
    if (i > 0 && val.indexOf('Cập nhật gần nhất:') === 0) continue;
    parts.push(val);
  }
  const raw = parts.join('');
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch (e) {
    return {};
  }
}

function writeExtraState(ss, payload) {
  if (!ss) return;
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
  const serialized = JSON.stringify(compact);
  const rows = [];
  for (let offset = 0; offset < serialized.length; offset += JSON_CHUNK_SIZE) {
    rows.push([serialized.slice(offset, offset + JSON_CHUNK_SIZE)]);
  }
  if (rows.length === 0) rows.push(['{}']);

  sheet.clearContents();
  sheet.getRange(1, 1, rows.length, 1).setValues(rows);
  sheet.getRange(1, 2).setValue('Cập nhật gần nhất: ' + new Date().toLocaleString('vi-VN'));
  sheet.getRange(2, 2).setValue('Kích thước JSON: ' + serialized.length + ' ký tự (' + rows.length + ' khối)');
}

/* ===== Smart Google Calendar Parsing & 2-Way Sync ===== */

function inferEventKind(title, desc) {
  const hay = (title + ' ' + desc).toLowerCase();
  if (/(^|\s)(thi|kiểm tra|midterm|final|quiz|exam)(\s|$|\.|,|:|-)/i.test(hay)) return 'exam';
  if (/(thực hành|thực tập|\btt\.|lâm sàng|\blab\b)/i.test(hay)) return 'practical';
  if (/(nộp|deadline|hạn chót|báo cáo)/i.test(hay)) return 'deadline';
  if (/(ôn tập|review|\bsrs\b)/i.test(hay)) return 'review';
  return 'class';
}

function inferSubjectFromTitle(title) {
  const clean = String(title || '').trim();
  const dashSplit = clean.split(/\s+[—–-]\s+/);
  if (dashSplit.length >= 2 && dashSplit[0].trim().length >= 3) {
    return dashSplit[0].trim();
  }
  return clean || 'Lịch học';
}

function parseDescriptionMetadata(desc) {
  const meta = { courseCode: '', period: '', instructor: '', cleanNote: '' };
  if (!desc) return meta;
  const remaining = [];
  String(desc)
    .split(/\r?\n/)
    .forEach((rawLine) => {
      const line = rawLine.trim();
      if (!line) return;
      const mCode = line.match(/^Mã\s*(?:HP|LHP|học phần)\s*:\s*(.+)$/i);
      if (mCode) {
        meta.courseCode = mCode[1].trim();
        return;
      }
      const mPeriod = line.match(/^Tiết\s*:\s*(.+)$/i);
      if (mPeriod) {
        meta.period = mPeriod[1].trim();
        return;
      }
      const mGv = line.match(/^(?:GV|Giảng viên)\s*:\s*(.+)$/i);
      if (mGv) {
        meta.instructor = mGv[1].trim();
        return;
      }
      if (/^Phòng\s*:/i.test(line)) {
        return;
      }
      remaining.push(line);
    });
  meta.cleanNote = remaining.join('\n');
  return meta;
}

function convertGCalEvent(ge, tz) {
  const cleanId = ge.getId().replace(/@google\.com$/, '');
  const title = String(ge.getTitle() || 'Sự kiện lịch').trim();
  const desc = String(ge.getDescription() || '').trim();
  const location = String(ge.getLocation() || '').trim();
  const isAllDay = ge.isAllDayEvent();
  const start = isAllDay ? ge.getAllDayStartDate() : ge.getStartTime();
  const end = isAllDay ? ge.getAllDayEndDate() : ge.getEndTime();
  const dateISO = Utilities.formatDate(start, tz, 'yyyy-MM-dd');
  const timeStr = isAllDay ? '07:30' : Utilities.formatDate(start, tz, 'HH:mm');
  const endTimeStr = isAllDay ? '09:00' : Utilities.formatDate(end, tz, 'HH:mm');
  const meta = parseDescriptionMetadata(desc);

  return {
    id: 'gcal-' + cleanId + '-' + dateISO,
    title: title,
    subject: inferSubjectFromTitle(title),
    date: dateISO,
    time: timeStr,
    endTime: endTimeStr,
    location: location,
    courseCode: meta.courseCode,
    period: meta.period,
    instructor: meta.instructor,
    note: isAllDay ? (meta.cleanNote ? 'Cả ngày · ' + meta.cleanNote : 'Sự kiện cả ngày') : meta.cleanNote,
    kind: inferEventKind(title, desc),
    gcalEventId: cleanId,
    gcalLink: 'https://calendar.google.com/calendar/u/0/r/day/' + dateISO.replace(/-/g, '/'),
  };
}

function makeDedupeKey(ev) {
  return (
    String(ev.title || '').trim().toLowerCase() +
    '|' +
    String(ev.date || '').trim() +
    '|' +
    String(ev.time || '07:30').trim()
  );
}

function shouldSkipHabitEvent(title) {
  const t = String(title || '').trim().toLowerCase();
  return t === 'dậy sớm' || t === 'ngủ sớm (<23h)' || t === 'ngủ sớm';
}

function handleGoogleCalendarSync(localEvents) {
  const cal = CalendarApp.getDefaultCalendar();
  const tz = 'Asia/Ho_Chi_Minh';
  const now = new Date();
  const startWindow = new Date(now.getTime() - 7 * 86400000);
  const endWindow = new Date(now.getTime() + 90 * 86400000);
  const startISO = Utilities.formatDate(startWindow, tz, 'yyyy-MM-dd');
  const endISO = Utilities.formatDate(endWindow, tz, 'yyyy-MM-dd');

  // 1. Read Google Calendar events in window [-7d, +90d]
  const gEvents = cal.getEvents(startWindow, endWindow);
  const gByInstanceKey = {}; // cleanId + '|' + dateISO -> parsed event
  const gById = {}; // cleanId -> parsed event (first occurrence)
  const gByDedupe = {}; // title|date|time -> parsed event
  const gList = [];

  gEvents.forEach((ge) => {
    const title = ge.getTitle();
    if (shouldSkipHabitEvent(title)) return;
    const parsed = convertGCalEvent(ge, tz);
    const instKey = parsed.gcalEventId + '|' + parsed.date;
    gByInstanceKey[instKey] = parsed;
    if (!gById[parsed.gcalEventId]) gById[parsed.gcalEventId] = parsed;
    gByDedupe[makeDedupeKey(parsed)] = parsed;
    gList.push(parsed);
  });

  const resultEvents = [];
  const matchedGcalKeys = {};
  let pushed = 0;
  let updated = 0;
  let deleted = 0;
  let pulled = 0;

  // 2. Reconcile local events against Google Calendar
  (localEvents || []).forEach((ev) => {
    if (!ev || !ev.date) return;

    if (ev.gcalEventId) {
      const instKey = ev.gcalEventId + '|' + ev.date;
      const gMatch = gByInstanceKey[instKey] || gById[ev.gcalEventId];
      if (gMatch) {
        const matchKey = gMatch.gcalEventId + '|' + gMatch.date;
        matchedGcalKeys[matchKey] = true;
        const merged = Object.assign({}, ev, {
          title: gMatch.title,
          date: gMatch.date,
          time: gMatch.time,
          endTime: gMatch.endTime,
          location: gMatch.location || ev.location || '',
          courseCode: gMatch.courseCode || ev.courseCode || '',
          period: gMatch.period || ev.period || '',
          instructor: gMatch.instructor || ev.instructor || '',
          note: gMatch.note || ev.note || '',
          gcalEventId: gMatch.gcalEventId,
          gcalLink: gMatch.gcalLink,
        });
        if (
          merged.title !== ev.title ||
          merged.date !== ev.date ||
          merged.time !== ev.time ||
          merged.endTime !== ev.endTime ||
          (merged.location || '') !== (ev.location || '')
        ) {
          updated += 1;
        }
        resultEvents.push(merged);
        return;
      }

      // If within pulled window and missing on GCal -> deleted on GCal
      if (ev.date >= startISO && ev.date <= endISO) {
        deleted += 1;
        return;
      }

      // Outside window (old or >90d ahead) -> keep as-is
      resultEvents.push(ev);
      return;
    }

    // Unsynced local event -> check dedupe first before creating on Google Calendar
    const dKey = makeDedupeKey(ev);
    if (gByDedupe[dKey]) {
      const existing = gByDedupe[dKey];
      matchedGcalKeys[existing.gcalEventId + '|' + existing.date] = true;
      resultEvents.push(
        Object.assign({}, ev, {
          gcalEventId: existing.gcalEventId,
          gcalLink: existing.gcalLink,
        })
      );
      return;
    }

    // Create new event on Google Calendar
    const startTime = ev.time || '07:30';
    let endTime = ev.endTime;
    if (!endTime) {
      const parts = startTime.split(':');
      const nextH = Math.min(23, Number(parts[0] || 7) + 1);
      endTime = String(nextH).padStart(2, '0') + ':' + (parts[1] || '30');
    }
    const startDateObj = new Date(ev.date + 'T' + startTime + ':00+07:00');
    const endDateObj = new Date(ev.date + 'T' + endTime + ':00+07:00');
    const desc = [
      ev.courseCode ? 'Mã HP: ' + ev.courseCode : '',
      ev.period ? 'Tiết: ' + ev.period : '',
      ev.location ? 'Phòng: ' + ev.location : '',
      ev.instructor ? 'GV: ' + ev.instructor : '',
      ev.note || '',
    ]
      .filter(Boolean)
      .join('\n');

    const created = cal.createEvent(ev.title, startDateObj, endDateObj, {
      location: ev.location || '',
      description: desc,
    });
    const newCleanId = created.getId().replace(/@google\.com$/, '');
    matchedGcalKeys[newCleanId + '|' + ev.date] = true;
    pushed += 1;
    resultEvents.push(
      Object.assign({}, ev, {
        gcalEventId: newCleanId,
        gcalLink: 'https://calendar.google.com/calendar/u/0/r/day/' + ev.date.replace(/-/g, '/'),
      })
    );
  });

  // 3. Add newly created Google Calendar events that aren't on web yet
  gList.forEach((ge) => {
    const key = ge.gcalEventId + '|' + ge.date;
    if (matchedGcalKeys[key]) return;
    matchedGcalKeys[key] = true;
    resultEvents.push(ge);
    pulled += 1;
  });

  // Sort chronologically
  resultEvents.sort((a, b) => {
    const d = String(a.date || '').localeCompare(String(b.date || ''));
    if (d !== 0) return d;
    return String(a.time || '00:00').localeCompare(String(b.time || '00:00'));
  });

  return {
    ok: true,
    pushed: pushed,
    pulled: pulled,
    updated: updated,
    deleted: deleted,
    syncedAt: new Date().toISOString(),
    events: resultEvents,
  };
}

function handleGoogleCalendarDelete(gcalEventId) {
  if (!gcalEventId) return { ok: false, error: 'Missing gcalEventId' };
  const cal = CalendarApp.getDefaultCalendar();
  const idWithDomain = gcalEventId.indexOf('@') > -1 ? gcalEventId : gcalEventId + '@google.com';
  let ev = cal.getEventById(idWithDomain);
  if (!ev) ev = cal.getEventById(gcalEventId);
  if (ev) {
    ev.deleteEvent();
    return { ok: true, deleted: true };
  }
  return { ok: true, deleted: false };
}

function doGet(e) {
  try {
    const action = e && e.parameter ? e.parameter.action : '';
    if (action === 'gcal_pull') {
      return jsonOut(handleGoogleCalendarSync([]));
    }
    const ss = getTargetSpreadsheet();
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

function doPost(e) {
  try {
    const body = e && e.postData && e.postData.contents ? JSON.parse(e.postData.contents) : {};
    if (body.action === 'gcal_sync') {
      return jsonOut(handleGoogleCalendarSync(body.events));
    }
    if (body.action === 'gcal_delete') {
      return jsonOut(handleGoogleCalendarDelete(body.gcalEventId));
    }

    const ss = getTargetSpreadsheet();
    if (!ss) {
      return jsonOut({ ok: false, error: 'Không tìm thấy Google Sheet đích để lưu dữ liệu.' });
    }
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
