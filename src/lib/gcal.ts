import type { StudyEvent } from './types';

function toGCalCompactStamp(dateISO: string, timeHHMM: string): string {
  const d = dateISO.replace(/-/g, '');
  const t = timeHHMM.replace(/:/g, '') + '00';
  return `${d}T${t}`;
}

function addOneHour(timeHHMM: string): string {
  const [h, m] = timeHHMM.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return '09:00';
  const nextH = Math.min(23, h + 1);
  return `${String(nextH).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function buildGoogleCalendarAddUrl(ev: StudyEvent): string {
  const startTime = ev.time || '07:30';
  const endTime = ev.endTime || addOneHour(startTime);
  const dates = `${toGCalCompactStamp(ev.date, startTime)}/${toGCalCompactStamp(ev.date, endTime)}`;

  const detailsParts = [
    ev.courseCode ? `Mã HP: ${ev.courseCode}` : '',
    ev.period ? `Tiết: ${ev.period}` : '',
    ev.location ? `Phòng: ${ev.location}` : '',
    ev.instructor ? `GV: ${ev.instructor}` : '',
    ev.note || '',
  ].filter(Boolean);

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: ev.title,
    dates,
    ctz: 'Asia/Ho_Chi_Minh',
    details: detailsParts.join('\n'),
    ...(ev.location ? { location: ev.location } : {}),
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function escapeICS(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export function exportEventsAsICS(events: StudyEvent[], filename = 'so-hoc-tap-lich-hoc.ics'): void {
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//So Hoc Tap//Liquid Glass Study Hub//VI',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Sổ học tập · Năm 3',
    'X-WR-TIMEZONE:Asia/Ho_Chi_Minh',
  ];

  events.forEach((ev) => {
    if (!ev.date) return;
    const startTime = ev.time || '07:30';
    const endTime = ev.endTime || addOneHour(startTime);
    const dtStart = toGCalCompactStamp(ev.date, startTime);
    const dtEnd = toGCalCompactStamp(ev.date, endTime);

    const desc = [
      `Môn: ${ev.subject}`,
      ev.courseCode ? `Mã HP: ${ev.courseCode}` : '',
      ev.period ? `Tiết: ${ev.period}` : '',
      ev.instructor ? `GV: ${ev.instructor}` : '',
      ev.note || '',
    ]
      .filter(Boolean)
      .join('\n');

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${ev.id}@so-hoc-tap`);
    lines.push(`DTSTAMP:${nowStamp}`);
    lines.push(`DTSTART;TZID=Asia/Ho_Chi_Minh:${dtStart}`);
    lines.push(`DTEND;TZID=Asia/Ho_Chi_Minh:${dtEnd}`);
    lines.push(`SUMMARY:${escapeICS(ev.title)}`);
    if (ev.location) lines.push(`LOCATION:${escapeICS(ev.location)}`);
    if (desc) lines.push(`DESCRIPTION:${escapeICS(desc)}`);
    lines.push('END:VEVENT');
  });

  lines.push('END:VCALENDAR');

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export interface GCalSyncResult {
  ok: boolean;
  message: string;
  events?: StudyEvent[];
  pushed?: number;
  pulled?: number;
  updated?: number;
  deleted?: number;
  syncedAt?: string;
}

export async function syncCalendarViaAppsScript(
  appsScriptUrl: string,
  localEvents: StudyEvent[]
): Promise<GCalSyncResult> {
  const cleanUrl = appsScriptUrl.trim();
  if (!cleanUrl || !cleanUrl.startsWith('https://')) {
    return {
      ok: false,
      message: 'Hãy dán URL Google Apps Script trong mục Đồng bộ để bật đồng bộ tự động 2 chiều với Google Calendar.',
    };
  }

  try {
    const res = await fetch(cleanUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'gcal_sync',
        events: localEvents,
      }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (!json.ok) {
      return { ok: false, message: String(json.error || 'Đồng bộ Google Calendar thất bại.') };
    }
    const pushed = Number(json.pushed ?? 0);
    const pulled = Number(json.pulled ?? 0);
    const updated = Number(json.updated ?? 0);
    const deleted = Number(json.deleted ?? 0);

    const parts: string[] = [];
    if (pulled > 0) parts.push(`+${pulled} lịch mới từ GCal`);
    if (pushed > 0) parts.push(`+${pushed} đẩy lên GCal`);
    if (updated > 0) parts.push(`${updated} lịch cập nhật`);
    if (deleted > 0) parts.push(`${deleted} lịch đã xóa trên GCal`);

    return {
      ok: true,
      pushed,
      pulled,
      updated,
      deleted,
      syncedAt: typeof json.syncedAt === 'string' ? json.syncedAt : new Date().toISOString(),
      message:
        parts.length > 0
          ? `Đã đồng bộ Google Calendar (${parts.join(', ')}).`
          : 'Google Calendar đã ở trạng thái mới nhất (không có thay đổi mới).',
      events: Array.isArray(json.events) ? json.events : undefined,
    };
  } catch (err) {
    return {
      ok: false,
      message: `Lỗi kết nối Apps Script: ${err instanceof Error ? err.message : 'Lỗi mạng'}`,
    };
  }
}

export async function deleteCalendarEventViaAppsScript(
  appsScriptUrl: string,
  gcalEventId: string,
  date?: string
): Promise<boolean> {
  const cleanUrl = appsScriptUrl.trim();
  if (!cleanUrl || !cleanUrl.startsWith('https://') || !gcalEventId) return false;
  try {
    const res = await fetch(cleanUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'gcal_delete',
        gcalEventId,
        date,
      }),
    });
    if (!res.ok) return false;
    const json = await res.json();
    return Boolean(json.ok);
  } catch {
    return false;
  }
}
