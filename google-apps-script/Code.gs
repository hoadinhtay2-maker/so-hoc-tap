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

function handleGoogleCalendarDelete(gcalEventId, originalDateISO) {
  if (!gcalEventId) return { ok: false, error: 'Missing gcalEventId' };
  const cal = CalendarApp.getDefaultCalendar();
  const ev = findCalendarEventInstance(cal, gcalEventId, originalDateISO);
  if (ev) {
    ev.deleteEvent();
    return { ok: true, deleted: true };
  }
  return { ok: true, deleted: false };
}

function findCalendarEventInstance(cal, gcalEventId, dateISO) {
  const cleanTarget = String(gcalEventId || '').replace(/@google\.com$/, '').trim();
  if (!cleanTarget) return null;

  // Prefer date-scoped lookup first so recurring event instances only touch THAT exact day
  if (dateISO && /^\d{4}-\d{2}-\d{2}$/.test(dateISO)) {
    try {
      const dayEvents = cal.getEventsForDay(new Date(dateISO + 'T12:00:00+07:00'));
      for (let i = 0; i < dayEvents.length; i++) {
        const cid = dayEvents[i].getId().replace(/@google\.com$/, '');
        if (cid === cleanTarget) return dayEvents[i];
      }
    } catch (e) {
      // fall through to getEventById
    }
  }

  const idWithDomain = cleanTarget.indexOf('@') > -1 ? cleanTarget : cleanTarget + '@google.com';
  let ev = cal.getEventById(idWithDomain);
  if (!ev) ev = cal.getEventById(cleanTarget);
  return ev || null;
}

function buildEventDescription(ev) {
  return [
    ev.courseCode ? 'Mã HP: ' + ev.courseCode : '',
    ev.period ? 'Tiết: ' + ev.period : '',
    ev.location ? 'Phòng: ' + ev.location : '',
    ev.instructor ? 'GV: ' + ev.instructor : '',
    ev.note || '',
  ]
    .filter(Boolean)
    .join('\n');
}

function parseEventStartEndDates(ev) {
  const startTime = ev.time && /^\d{2}:\d{2}$/.test(ev.time) ? ev.time : '07:30';
  let endTime = ev.endTime && /^\d{2}:\d{2}$/.test(ev.endTime) ? ev.endTime : '';
  if (!endTime) {
    const parts = startTime.split(':');
    const nextH = Math.min(23, Number(parts[0] || 7) + 1);
    endTime = String(nextH).padStart(2, '0') + ':' + (parts[1] || '30');
  }
  const startObj = new Date(ev.date + 'T' + startTime + ':00+07:00');
  let endObj = new Date(ev.date + 'T' + endTime + ':00+07:00');
  if (endObj.getTime() <= startObj.getTime()) {
    endObj = new Date(startObj.getTime() + 60 * 60000);
  }
  return { startTime: startTime, endTime: endTime, startObj: startObj, endObj: endObj };
}

/* ===== AI Schedule Assistant (Gemini API + External Google Sheet Reader + GCal Batch Apply) ===== */

function getGeminiApiKey() {
  return String(PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY') || '').trim();
}

function handleAIStatus() {
  const key = getGeminiApiKey();
  const cachedModel = CacheService.getScriptCache().get('GEMINI_ACTIVE_MODEL') || 'gemini-3.8-flash';
  return {
    ok: true,
    configured: Boolean(key),
    model: cachedModel,
    version: 5,
  };
}

function handleAISetKey(rawKey) {
  const clean = String(rawKey || '').trim();
  if (!clean) {
    PropertiesService.getScriptProperties().deleteProperty('GEMINI_API_KEY');
    return { ok: true, configured: false, message: 'Đã xóa Gemini API Key khỏi Apps Script.' };
  }
  if (clean.length < 20) {
    return { ok: false, error: 'Gemini API Key có vẻ chưa hợp lệ (quá ngắn).' };
  }
  PropertiesService.getScriptProperties().setProperty('GEMINI_API_KEY', clean);
  return {
    ok: true,
    configured: true,
    message: 'Đã lưu Gemini API Key an toàn trong Script Properties (dùng chung mọi thiết bị).',
  };
}

function extractSheetUrlInfo(rawSheetUrl, promptText) {
  const combined = String(rawSheetUrl || '') + '\n' + String(promptText || '');
  const idMatch = combined.match(/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/i);
  if (!idMatch) return null;
  const gidMatch = combined.match(/[?&#]gid=(\d+)/i);
  return {
    spreadsheetId: idMatch[1],
    gid: gidMatch ? Number(gidMatch[1]) : null,
  };
}

function readExternalSheetContext(rawSheetUrl, promptText) {
  const info = extractSheetUrlInfo(rawSheetUrl, promptText);
  if (!info) return null;

  try {
    const ss = SpreadsheetApp.openById(info.spreadsheetId);
    const allSheets = ss.getSheets();
    let targetSheet = null;

    if (info.gid !== null) {
      for (let i = 0; i < allSheets.length; i++) {
        if (allSheets[i].getSheetId() === info.gid) {
          targetSheet = allSheets[i];
          break;
        }
      }
    }

    if (!targetSheet && promptText) {
      const lowerPrompt = String(promptText).toLowerCase();
      for (let i = 0; i < allSheets.length; i++) {
        const name = allSheets[i].getName().toLowerCase();
        if (name.length >= 3 && lowerPrompt.indexOf(name) > -1) {
          targetSheet = allSheets[i];
          break;
        }
      }
    }

    if (!targetSheet) targetSheet = allSheets[0];
    if (!targetSheet) return { error: 'Không tìm thấy tab nào trong Google Sheet.' };

    const maxRows = Math.min(targetSheet.getLastRow(), 220);
    const maxCols = Math.min(targetSheet.getLastColumn(), 16);
    if (maxRows < 1 || maxCols < 1) {
      return {
        sheetName: ss.getName(),
        tabName: targetSheet.getName(),
        rowCount: 0,
        text: '(Tab trống)',
      };
    }

    const values = targetSheet.getRange(1, 1, maxRows, maxCols).getDisplayValues();
    const lines = [];
    let totalChars = 0;
    const CHAR_CAP = 26000;

    for (let r = 0; r < values.length; r++) {
      const cleanedRow = values[r].map((cell) => String(cell || '').replace(/\s+/g, ' ').trim());
      const nonEmpty = cleanedRow.some((c) => c.length > 0);
      if (!nonEmpty) continue;
      // Trim trailing empty cells
      while (cleanedRow.length > 0 && cleanedRow[cleanedRow.length - 1] === '') {
        cleanedRow.pop();
      }
      const line = 'R' + (r + 1) + ': ' + cleanedRow.join(' | ');
      if (totalChars + line.length > CHAR_CAP) break;
      lines.push(line);
      totalChars += line.length + 1;
    }

    return {
      sheetName: ss.getName(),
      tabName: targetSheet.getName(),
      rowCount: lines.length,
      text: lines.join('\n'),
    };
  } catch (err) {
    return {
      error:
        'Không đọc được Google Sheet ngoài (' +
        String(err) +
        '). Hãy kiểm tra quyền xem của tài khoản Google của bạn trên file Sheet đó.',
    };
  }
}

function discoverBestGeminiModels(apiKey) {
  const fallbackList = ['gemini-3.8-flash', 'gemini-flash-latest', 'gemini-2.5-flash'];
  try {
    const res = UrlFetchApp.fetch(
      'https://generativelanguage.googleapis.com/v1beta/models?key=' + encodeURIComponent(apiKey),
      { method: 'get', muteHttpExceptions: true }
    );
    if (res.getResponseCode() !== 200) return fallbackList;
    const json = JSON.parse(res.getContentText());
    const models = Array.isArray(json.models) ? json.models : [];
    const candidates = [];

    models.forEach((m) => {
      if (!m || !m.name) return;
      const methods = Array.isArray(m.supportedGenerationMethods) ? m.supportedGenerationMethods : [];
      if (methods.indexOf('generateContent') === -1) return;
      const shortName = String(m.name).replace(/^models\//, '');
      const lower = shortName.toLowerCase();
      if (lower.indexOf('gemini') === -1) return;
      if (
        lower.indexOf('embed') > -1 ||
        lower.indexOf('tts') > -1 ||
        lower.indexOf('audio') > -1 ||
        lower.indexOf('image') > -1 ||
        lower.indexOf('vision') > -1 ||
        lower.indexOf('thinking') > -1 ||
        lower.indexOf('robotics') > -1 ||
        lower.indexOf('computer') > -1
      ) {
        return;
      }
      // Score: prefer flash (fast + free tier), higher version numbers, stable over exp/preview, non-lite over lite
      let score = 0;
      if (lower.indexOf('flash') > -1) score += 1000;
      if (lower.indexOf('lite') === -1) score += 80;
      if (lower.indexOf('exp') === -1 && lower.indexOf('preview') === -1) score += 40;
      const verMatch = lower.match(/gemini-(\d+)(?:\.(\d+))?/);
      if (verMatch) {
        score += Number(verMatch[1]) * 100 + Number(verMatch[2] || 0) * 10;
      }
      if (lower === 'gemini-flash-latest') score += 500;
      candidates.push({ name: shortName, score: score });
    });

    candidates.sort((a, b) => b.score - a.score);
    const ordered = [];
    const seen = {};
    // Always try gemini-3.8-flash first if present, then top discovered candidates
    candidates.forEach((c) => {
      if (!seen[c.name]) {
        seen[c.name] = true;
        ordered.push(c.name);
      }
    });
    fallbackList.forEach((name) => {
      if (!seen[name]) {
        seen[name] = true;
        ordered.push(name);
      }
    });
    return ordered.slice(0, 6);
  } catch (e) {
    return fallbackList;
  }
}

function callGeminiJSON(apiKey, parts) {
  const cache = CacheService.getScriptCache();
  const cached = cache.get('GEMINI_ACTIVE_MODEL');
  const models = [];
  const seen = {};
  const pushModel = (m) => {
    if (m && !seen[m]) {
      seen[m] = true;
      models.push(m);
    }
  };

  if (cached) pushModel(cached);
  pushModel('gemini-3.8-flash');
  pushModel('gemini-flash-lite-latest');
  pushModel('gemini-flash-latest');

  let discovered = false;
  let lastError = 'Không gọi được Gemini API.';

  for (let m = 0; m < models.length; m++) {
    const model = models[m];
    const endpoint =
      'https://generativelanguage.googleapis.com/v1beta/models/' +
      model +
      ':generateContent?key=' +
      encodeURIComponent(apiKey);

    // Keep thinking minimal for ultra-fast 2-4s JSON responses; retry cleanly without thinkingConfig if a model rejects it
    const genCfg = {
      temperature: 0.1,
      maxOutputTokens: 2048,
      responseMimeType: 'application/json',
      thinkingConfig: { thinkingBudget: 0 },
    };

    let res = UrlFetchApp.fetch(endpoint, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify({
        contents: [{ role: 'user', parts: parts }],
        generationConfig: genCfg,
      }),
      muteHttpExceptions: true,
    });

    let code = res.getResponseCode();
    let bodyText = res.getContentText();

    // Some models (e.g. Gemini 3.x using thinkingLevel or models without thinkingBudget=0) return 400 on thinkingConfig
    if (code === 400 && /thinking|budget|unknown name/i.test(bodyText)) {
      const retryCfg = {
        temperature: 0.1,
        maxOutputTokens: 2048,
        responseMimeType: 'application/json',
      };
      if (/thinkingLevel/i.test(bodyText)) {
        retryCfg.thinkingConfig = { thinkingLevel: 'MINIMAL' };
      }
      res = UrlFetchApp.fetch(endpoint, {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify({
          contents: [{ role: 'user', parts: parts }],
          generationConfig: retryCfg,
        }),
        muteHttpExceptions: true,
      });
      code = res.getResponseCode();
      bodyText = res.getContentText();
    }

    if (code < 200 || code >= 300) {
      let msg = 'HTTP ' + code;
      try {
        const errJson = JSON.parse(bodyText);
        if (errJson && errJson.error && errJson.error.message) {
          msg = errJson.error.message;
        }
      } catch (e) {}
      lastError = 'Lỗi Gemini API (' + model + '): ' + msg;

      // Auto-discover & switch to another fast available model on 404, deprecated 400, 503 high demand, or 429 rate limit
      if (
        code === 404 ||
        code === 503 ||
        code === 429 ||
        code === 500 ||
        (code === 400 && /no longer available|not found|deprecated|not supported/i.test(msg))
      ) {
        if (cached && model === cached) {
          cache.remove('GEMINI_ACTIVE_MODEL');
        }
        if (!discovered) {
          discovered = true;
          discoverBestGeminiModels(apiKey).forEach(pushModel);
        }
        continue;
      }
      return { ok: false, error: lastError };
    }

    try {
      const parsedRes = JSON.parse(bodyText);
      const rawText =
        parsedRes &&
        parsedRes.candidates &&
        parsedRes.candidates[0] &&
        parsedRes.candidates[0].content &&
        parsedRes.candidates[0].content.parts &&
        parsedRes.candidates[0].content.parts[0] &&
        parsedRes.candidates[0].content.parts[0].text
          ? String(parsedRes.candidates[0].content.parts[0].text)
          : '';
      const cleaned = rawText
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/```\s*$/i, '')
        .trim();
      const data = JSON.parse(cleaned);
      cache.put('GEMINI_ACTIVE_MODEL', model, 21600);
      return { ok: true, model: model, data: data };
    } catch (e) {
      lastError = 'Không đọc được JSON trả về từ Gemini: ' + String(e);
    }
  }

  return { ok: false, error: lastError };
}

function handleAISchedulePlan(body) {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    return {
      ok: false,
      needsApiKey: true,
      error: 'Chưa cài đặt Gemini API Key trong Apps Script. Hãy nhập khóa miễn phí từ Google AI Studio.',
    };
  }

  const promptText = String(body.prompt || '').trim();
  const hasImage = Boolean(body.imageBase64);
  const rawSheetUrl = String(body.sheetUrl || '').trim();
  if (!promptText && !hasImage && !rawSheetUrl) {
    return { ok: false, error: 'Hãy nhập yêu cầu, đính kèm ảnh TKB hoặc dán link Google Sheet.' };
  }

  const tz = 'Asia/Ho_Chi_Minh';
  const now = new Date();
  const todayStr = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  const dayNames = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
  const weekdayStr = dayNames[Number(Utilities.formatDate(now, tz, 'u')) % 7];

  const sheetCtx = readExternalSheetContext(rawSheetUrl, promptText);
  if (sheetCtx && sheetCtx.error) {
    return { ok: false, error: sheetCtx.error };
  }

  const existingEvents = Array.isArray(body.events) ? body.events.slice(0, 140) : [];
  // Ultra-compact pipe lines cut input tokens by ~75% for much faster AI response
  const compactEventLines = existingEvents.map((ev) =>
    [
      ev.id,
      ev.date,
      (ev.time || '') + (ev.endTime ? '-' + ev.endTime : ''),
      ev.location || '-',
      ev.title,
      ev.instructor || '-',
    ].join(' | ')
  );

  const subjectsHint = Array.isArray(body.subjects) ? body.subjects.join(', ') : '';
  const semesterHint = String(body.semesterName || 'Năm 3 · Học kỳ II');

  const systemText = [
    'Bạn là trợ lý AI chuyên quản lý thời khóa biểu cho sinh viên Y khoa Việt Nam.',
    'Hôm nay là: ' + weekdayStr + ', ngày ' + todayStr + ' (múi giờ Asia/Ho_Chi_Minh).',
    'Học kỳ hiện tại: ' + semesterHint + '. Lớp mặc định của sinh viên: Y-I2 K50 (mã lớp 245301I2).',
    subjectsHint ? 'Các môn học hiện có: ' + subjectsHint : '',
    'Quy đổi tiết học chuẩn:',
    '- Tiết 1-2: 07:30 đến 09:10 (Sáng)',
    '- Tiết 3-4: 09:30 đến 11:10 (Sáng)',
    '- Tiết 1-4: 07:30 đến 11:10 (Sáng)',
    '- Tiết 5-6: 13:30 đến 15:10 (Chiều)',
    '- Tiết 7-8: 15:30 đến 17:10 (Chiều)',
    '- Tiết 5-8: 13:30 đến 17:10 (Chiều)',
    '- Tối: 18:00 đến 20:00',
    '',
    'NHIỆM VỤ: Dựa trên yêu cầu của sinh viên, lịch hiện có bên dưới (và ảnh chụp TKB hoặc dữ liệu Google Sheet nếu có), hãy trả về DUY NHẤT một đối tượng JSON đúng cấu trúc sau:',
    '{',
    '  "summary": "Tóm tắt ngắn gọn tiếng Việt những thay đổi đã lên kế hoạch",',
    '  "warnings": ["Cảnh báo nếu có trùng giờ, thiếu thông tin hoặc giả định cần lưu ý"],',
    '  "operations": [',
    '    {',
    '      "op": "add" | "update" | "delete",',
    '      "targetId": "BẮT BUỘC điền chính xác id từ danh sách LỊCH HIỆN CÓ nếu op là update hoặc delete",',
    '      "reason": "Giải thích ngắn gọn lý do",',
    '      "event": {',
    '        "title": "Tên buổi học ngắn gọn, rõ bài học",',
    '        "subject": "Tên môn học (vd: LT. Phụ sản I, Huyết học cơ sở...)",',
    '        "date": "YYYY-MM-DD",',
    '        "time": "HH:MM",',
    '        "endTime": "HH:MM",',
    '        "location": "Phòng học (vd: 09.KT, 03.RD)",',
    '        "period": "vd: Tiết 5 - 6 (Chiều)",',
    '        "instructor": "Giảng viên",',
    '        "courseCode": "Mã học phần nếu biết",',
    '        "kind": "class" | "exam" | "practical" | "deadline" | "review",',
    '        "note": "Ghi chú thêm nếu có"',
    '      }',
    '    }',
    '  ]',
    '}',
    '',
    'QUY TẮC NGHIÊM NGẶT:',
    '1. Nếu dữ liệu Google Sheet có nhiều lớp, tự động lọc đúng lớp Y-I2 K50 (trừ khi sinh viên yêu cầu lớp khác).',
    '2. Nếu buổi học đã có trong LỊCH HIỆN CÓ (cùng môn cùng ngày/giờ), dùng "update" kèm đúng "targetId" thay vì "add" để tránh tạo trùng lặp.',
    '3. Chỉ xuất các thao tác thực sự có thay đổi; không tạo "update" vô nghĩa nếu mọi trường đã khớp.',
    '4. Với "delete", chỉ cần "op", "targetId" và "reason".',
    '5. Luôn dùng định dạng ngày YYYY-MM-DD và giờ 24h HH:MM.',
    '',
    'LỊCH HIỆN CÓ (định dạng: id | YYYY-MM-DD | HH:MM-HH:MM | Phòng | Tiêu đề | GV):',
    compactEventLines.join('\n'),
  ];

  if (sheetCtx && sheetCtx.text) {
    systemText.push(
      '',
      'DỮ LIỆU TỪ GOOGLE SHEET "' + sheetCtx.sheetName + '" (Tab: "' + sheetCtx.tabName + '"):',
      sheetCtx.text
    );
  }

  systemText.push(
    '',
    'YÊU CẦU CỦA SINH VIÊN:',
    promptText || 'Hãy đọc toàn bộ lịch học trong ảnh/sheet đính kèm và lập kế hoạch cập nhật vào thời khóa biểu.'
  );

  const parts = [{ text: systemText.join('\n') }];
  if (hasImage) {
    parts.push({
      inline_data: {
        mime_type: String(body.imageMimeType || 'image/jpeg'),
        data: String(body.imageBase64),
      },
    });
  }

  const aiRes = callGeminiJSON(apiKey, parts);
  if (!aiRes.ok) {
    return { ok: false, error: aiRes.error };
  }

  const rawPlan = aiRes.data || {};
  const validKinds = { class: true, exam: true, practical: true, deadline: true, review: true };
  const rawOps = Array.isArray(rawPlan.operations) ? rawPlan.operations : [];
  const cleanOps = [];

  rawOps.forEach((item) => {
    if (!item || typeof item !== 'object') return;
    const op = item.op === 'add' || item.op === 'update' || item.op === 'delete' ? item.op : null;
    if (!op) return;
    if ((op === 'update' || op === 'delete') && !item.targetId) return;

    if (op === 'delete') {
      cleanOps.push({
        op: 'delete',
        targetId: String(item.targetId),
        reason: String(item.reason || 'Xóa theo yêu cầu'),
      });
      return;
    }

    const ev = item.event || {};
    if (!ev.date || !/^\d{4}-\d{2}-\d{2}$/.test(String(ev.date))) return;
    const title = String(ev.title || ev.subject || 'Buổi học').trim();
    const kind = validKinds[ev.kind] ? ev.kind : inferEventKind(title, String(ev.note || ''));
    cleanOps.push({
      op: op,
      targetId: item.targetId ? String(item.targetId) : undefined,
      reason: String(item.reason || (op === 'add' ? 'Thêm buổi mới' : 'Cập nhật thông tin')),
      event: {
        title: title,
        subject: String(ev.subject || inferSubjectFromTitle(title)).trim(),
        date: String(ev.date).trim(),
        time: ev.time && /^\d{2}:\d{2}$/.test(String(ev.time)) ? String(ev.time) : '07:30',
        endTime: ev.endTime && /^\d{2}:\d{2}$/.test(String(ev.endTime)) ? String(ev.endTime) : '',
        location: String(ev.location || '').trim(),
        period: String(ev.period || '').trim(),
        instructor: String(ev.instructor || '').trim(),
        courseCode: String(ev.courseCode || '').trim(),
        kind: kind,
        note: String(ev.note || '').trim(),
      },
    });
  });

  return {
    ok: true,
    model: aiRes.model,
    sheetUsed: sheetCtx && sheetCtx.tabName ? sheetCtx.sheetName + ' · ' + sheetCtx.tabName : null,
    summary: String(rawPlan.summary || 'Đã phân tích xong yêu cầu lịch học.'),
    warnings: Array.isArray(rawPlan.warnings) ? rawPlan.warnings.map(String) : [],
    operations: cleanOps,
  };
}

function handleGoogleCalendarApplyOps(body) {
  const cal = CalendarApp.getDefaultCalendar();
  const ops = Array.isArray(body.ops) ? body.ops : [];
  let events = Array.isArray(body.events) ? body.events.slice() : [];

  let added = 0;
  let updated = 0;
  let deleted = 0;

  ops.forEach((opItem) => {
    if (!opItem || !opItem.op) return;

    if (opItem.op === 'delete' && opItem.targetId) {
      const idx = events.findIndex((e) => e && e.id === opItem.targetId);
      if (idx >= 0) {
        const target = events[idx];
        if (target.gcalEventId) {
          const gEv = findCalendarEventInstance(cal, target.gcalEventId, target.date);
          if (gEv) gEv.deleteEvent();
        }
        events.splice(idx, 1);
        deleted += 1;
      }
      return;
    }

    if (opItem.op === 'update' && opItem.targetId && opItem.event) {
      const idx = events.findIndex((e) => e && e.id === opItem.targetId);
      if (idx < 0) return;
      const oldEv = events[idx];
      const merged = Object.assign({}, oldEv, opItem.event, { id: oldEv.id });
      const dt = parseEventStartEndDates(merged);
      merged.time = dt.startTime;
      merged.endTime = dt.endTime;
      const desc = buildEventDescription(merged);

      let gEv = oldEv.gcalEventId
        ? findCalendarEventInstance(cal, oldEv.gcalEventId, oldEv.date)
        : null;
      if (gEv) {
        gEv.setTitle(merged.title);
        gEv.setTime(dt.startObj, dt.endObj);
        gEv.setLocation(merged.location || '');
        gEv.setDescription(desc);
        merged.gcalLink =
          'https://calendar.google.com/calendar/u/0/r/day/' + merged.date.replace(/-/g, '/');
      } else {
        const created = cal.createEvent(merged.title, dt.startObj, dt.endObj, {
          location: merged.location || '',
          description: desc,
        });
        merged.gcalEventId = created.getId().replace(/@google\.com$/, '');
        merged.gcalLink =
          'https://calendar.google.com/calendar/u/0/r/day/' + merged.date.replace(/-/g, '/');
      }
      events[idx] = merged;
      updated += 1;
      return;
    }

    if (opItem.op === 'add' && opItem.event && opItem.event.date) {
      const newEv = Object.assign(
        {
          id: 'ai-' + Utilities.getUuid(),
          kind: 'class',
        },
        opItem.event
      );
      const dt = parseEventStartEndDates(newEv);
      newEv.time = dt.startTime;
      newEv.endTime = dt.endTime;
      const desc = buildEventDescription(newEv);
      const created = cal.createEvent(newEv.title, dt.startObj, dt.endObj, {
        location: newEv.location || '',
        description: desc,
      });
      newEv.gcalEventId = created.getId().replace(/@google\.com$/, '');
      newEv.gcalLink =
        'https://calendar.google.com/calendar/u/0/r/day/' + newEv.date.replace(/-/g, '/');
      events.push(newEv);
      added += 1;
    }
  });

  events.sort((a, b) => {
    const d = String(a.date || '').localeCompare(String(b.date || ''));
    if (d !== 0) return d;
    return String(a.time || '00:00').localeCompare(String(b.time || '00:00'));
  });

  return {
    ok: true,
    added: added,
    updated: updated,
    deleted: deleted,
    syncedAt: new Date().toISOString(),
    events: events,
  };
}

function doGet(e) {
  try {
    const action = e && e.parameter ? e.parameter.action : '';
    if (action === 'gcal_pull') {
      return jsonOut(handleGoogleCalendarSync([]));
    }
    if (action === 'ai_status') {
      return jsonOut(handleAIStatus());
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
      return jsonOut(handleGoogleCalendarDelete(body.gcalEventId, body.date));
    }
    if (body.action === 'ai_status') {
      return jsonOut(handleAIStatus());
    }
    if (body.action === 'ai_set_key') {
      return jsonOut(handleAISetKey(body.apiKey));
    }
    if (body.action === 'ai_schedule_plan') {
      return jsonOut(handleAISchedulePlan(body));
    }
    if (body.action === 'gcal_apply_ops') {
      return jsonOut(handleGoogleCalendarApplyOps(body));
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
