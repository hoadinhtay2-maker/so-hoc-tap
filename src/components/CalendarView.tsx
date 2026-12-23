import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BrainCircuit,
  Calendar as CalendarIcon,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  ExternalLink,
  MapPin,
  Plus,
  RefreshCw,
  Sparkles,
  TableProperties,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import type { Lesson, StudyEvent } from '@/lib/types';
import {
  addDaysISO,
  diffDaysISO,
  formatDateVN,
  formatShortDateVN,
  getEffectiveReviewDate,
  todayISO,
} from '@/lib/study-utils';
import {
  buildGoogleCalendarAddUrl,
  exportEventsAsICS,
  type GCalSyncResult,
} from '@/lib/gcal';
import { SubjectIcon } from './SubjectIcon';
import { AIScheduleModal } from './AIScheduleModal';

interface CalendarViewProps {
  lessons: Lesson[];
  events: StudyEvent[];
  subjects: string[];
  semesterName: string;
  appsScriptUrl: string;
  gcalSyncing?: boolean;
  lastCalendarSyncedAt?: string | null;
  openAddEventInitially?: boolean;
  openAIScheduleInitially?: boolean;
  onAddEvent: (ev: StudyEvent) => void;
  onDeleteEvent: (id: string) => void;
  onApplyAIEvents: (events: StudyEvent[], message: string) => void;
  onSyncGCalNow: () => Promise<GCalSyncResult>;
  onOpenSyncModal: () => void;
  onOpenLesson: (lesson: Lesson) => void;
  onReviewDone: (lesson: Lesson) => void;
}

const WEEKDAYS = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];
const WEEKDAYS_SHORT = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function getMondayOfISO(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const mondayOffset = (dt.getUTCDay() + 6) % 7;
  dt.setUTCDate(dt.getUTCDate() - mondayOffset);
  return dt.toISOString().slice(0, 10);
}

function pickInitialWeekMonday(events: StudyEvent[], today: string): string {
  const upcomingClass = [...events]
    .filter((e) => e.kind === 'class' && e.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  if (upcomingClass) {
    return getMondayOfISO(upcomingClass.date);
  }
  return getMondayOfISO(today);
}

function getSessionSlot(time?: string): 'morning' | 'afternoon' | 'evening' {
  if (!time) return 'morning';
  const hour = Number(time.split(':')[0]);
  if (Number.isNaN(hour) || hour < 12) return 'morning';
  if (hour < 18) return 'afternoon';
  return 'evening';
}

interface SubjectColorTheme {
  tint: string;
  accentText: string;
  dot: string;
  pill: string;
}

const SUBJECT_PALETTE: Record<string, SubjectColorTheme> = {
  emerald: {
    tint: 'bg-emerald-500/12 border-l-4 border-l-emerald-600 dark:bg-emerald-500/16',
    accentText: 'text-emerald-900 dark:text-emerald-200',
    dot: 'bg-emerald-600',
    pill: 'bg-emerald-500/14 text-emerald-900 border border-emerald-600/25 dark:bg-emerald-500/20 dark:text-emerald-200',
  },
  cyan: {
    tint: 'bg-cyan-500/12 border-l-4 border-l-cyan-600 dark:bg-cyan-500/16',
    accentText: 'text-cyan-900 dark:text-cyan-200',
    dot: 'bg-cyan-600',
    pill: 'bg-cyan-500/14 text-cyan-900 border border-cyan-600/25 dark:bg-cyan-500/20 dark:text-cyan-200',
  },
  rose: {
    tint: 'bg-rose-500/12 border-l-4 border-l-rose-600 dark:bg-rose-500/16',
    accentText: 'text-rose-900 dark:text-rose-200',
    dot: 'bg-rose-600',
    pill: 'bg-rose-500/14 text-rose-900 border border-rose-600/25 dark:bg-rose-500/20 dark:text-rose-200',
  },
  blue: {
    tint: 'bg-blue-500/12 border-l-4 border-l-blue-600 dark:bg-blue-500/16',
    accentText: 'text-blue-900 dark:text-sky-200',
    dot: 'bg-blue-600',
    pill: 'bg-blue-500/14 text-blue-900 border border-blue-600/25 dark:bg-blue-500/20 dark:text-sky-200',
  },
  amber: {
    tint: 'bg-amber-500/14 border-l-4 border-l-amber-600 dark:bg-amber-500/18',
    accentText: 'text-amber-900 dark:text-amber-200',
    dot: 'bg-amber-600',
    pill: 'bg-amber-500/16 text-amber-900 border border-amber-600/28 dark:bg-amber-500/20 dark:text-amber-200',
  },
  orange: {
    tint: 'bg-orange-500/13 border-l-4 border-l-orange-600 dark:bg-orange-500/17',
    accentText: 'text-orange-900 dark:text-orange-200',
    dot: 'bg-orange-600',
    pill: 'bg-orange-500/15 text-orange-900 border border-orange-600/25 dark:bg-orange-500/20 dark:text-orange-200',
  },
  teal: {
    tint: 'bg-teal-500/13 border-l-4 border-l-teal-600 dark:bg-teal-500/17',
    accentText: 'text-teal-900 dark:text-teal-200',
    dot: 'bg-teal-600',
    pill: 'bg-teal-500/15 text-teal-900 border border-teal-600/25 dark:bg-teal-500/20 dark:text-teal-200',
  },
  lime: {
    tint: 'bg-lime-500/14 border-l-4 border-l-lime-600 dark:bg-lime-500/16',
    accentText: 'text-lime-900 dark:text-lime-200',
    dot: 'bg-lime-600',
    pill: 'bg-lime-500/15 text-lime-900 border border-lime-600/25 dark:bg-lime-500/20 dark:text-lime-200',
  },
};

const PALETTE_KEYS = Object.keys(SUBJECT_PALETTE);

function getSubjectColorTheme(subject: string, title = ''): SubjectColorTheme {
  const s = `${subject} ${title}`.toLocaleLowerCase('vi');
  if (s.includes('môi trường') || s.includes('dược')) return SUBJECT_PALETTE.emerald;
  if (s.includes('hành vi') || s.includes('gdsk') || s.includes('nội')) return SUBJECT_PALETTE.cyan;
  if (s.includes('huyết học')) return SUBJECT_PALETTE.rose;
  if (s.includes('tin học') || s.includes('giải phẫu')) return SUBJECT_PALETTE.blue;
  if (s.includes('lịch sử đảng') || s.includes('hình ảnh') || s.includes('tư tưởng'))
    return SUBJECT_PALETTE.amber;
  if (s.includes('phụ sản ii') || s.includes('sản ii')) return SUBJECT_PALETTE.orange;
  if (s.includes('phụ sản i') || s.includes('sản i') || s.includes('nhi')) return SUBJECT_PALETTE.teal;
  if (s.includes('ngoại') || s.includes('vi sinh')) return SUBJECT_PALETTE.lime;

  // Deterministic non-purple color hash for any custom subject
  let hash = 0;
  for (let i = 0; i < s.length; i++) {
    hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
  }
  return SUBJECT_PALETTE[PALETTE_KEYS[hash % PALETTE_KEYS.length]];
}

export function CalendarView({
  lessons,
  events,
  subjects,
  semesterName,
  appsScriptUrl,
  gcalSyncing = false,
  lastCalendarSyncedAt,
  openAddEventInitially = false,
  openAIScheduleInitially = false,
  onAddEvent,
  onDeleteEvent,
  onApplyAIEvents,
  onSyncGCalNow,
  onOpenSyncModal,
  onOpenLesson,
  onReviewDone,
}: CalendarViewProps) {
  const today = todayISO();
  const [viewMode, setViewMode] = useState<'week' | 'month'>('week');
  const [weekMonday, setWeekMonday] = useState(() => pickInitialWeekMonday(events, today));
  const [cursor, setCursor] = useState(() => {
    const [y, m] = today.split('-').map(Number);
    return { year: y, month: m - 1 };
  });
  const [selectedDate, setSelectedDate] = useState(today);
  const [showAddForm, setShowAddForm] = useState(openAddEventInitially);
  const [aiModalOpen, setAiModalOpen] = useState(openAIScheduleInitially);
  const [weekSubjectFilter, setWeekSubjectFilter] = useState<string | null>(null);
  const [mobileWeekDay, setMobileWeekDay] = useState<'all' | string>('all');

  useEffect(() => {
    if (openAIScheduleInitially) setAiModalOpen(true);
  }, [openAIScheduleInitially]);

  // Google Calendar Apps Script Sync feedback
  const [syncMsg, setSyncMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Add event draft
  const [draftTitle, setDraftTitle] = useState('');
  const [draftSubject, setDraftSubject] = useState(subjects[0] || 'Dược lý');
  const [draftDate, setDraftDate] = useState(today);
  const [draftTime, setDraftTime] = useState('07:30');
  const [draftEndTime, setDraftEndTime] = useState('09:10');
  const [draftLocation, setDraftLocation] = useState('');
  const [draftPeriod, setDraftPeriod] = useState('');
  const [draftInstructor, setDraftInstructor] = useState('');
  const [draftKind, setDraftKind] = useState<StudyEvent['kind']>('class');
  const [draftNote, setDraftNote] = useState('');

  const syncedCount = useMemo(
    () => events.filter((e) => Boolean(e.gcalEventId || e.gcalLink)).length,
    [events]
  );

  // Build 7 dates of the displayed week
  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const iso = addDaysISO(weekMonday, i);
      return {
        iso,
        label: WEEKDAYS[i],
        shortDate: formatDateVN(iso),
        isToday: iso === today,
      };
    });
  }, [weekMonday, today]);

  const weekEnd = addDaysISO(weekMonday, 6);

  // Distinct subjects appearing in the currently displayed week (for interactive color legend)
  const weekSubjects = useMemo(() => {
    const seen = new Map<string, { subject: string; theme: SubjectColorTheme }>();
    weekDays.forEach((day) => {
      events
        .filter((e) => e.date === day.iso)
        .forEach((e) => {
          const key = e.subject || e.title;
          if (!seen.has(key)) {
            seen.set(key, { subject: key, theme: getSubjectColorTheme(e.subject, e.title) });
          }
        });
    });
    return [...seen.values()];
  }, [weekDays, events]);

  // Map date -> items
  const dayMap = useMemo(() => {
    const map = new Map<
      string,
      {
        events: StudyEvent[];
        srsLessons: Lesson[];
        studiedLessons: Lesson[];
      }
    >();

    const ensure = (d: string) => {
      if (!map.has(d)) {
        map.set(d, { events: [], srsLessons: [], studiedLessons: [] });
      }
      return map.get(d)!;
    };

    events.forEach((ev) => {
      if (ev.date) ensure(ev.date).events.push(ev);
    });

    lessons.forEach((l) => {
      const rev = getEffectiveReviewDate(l);
      if (rev) ensure(rev).srsLessons.push(l);
      if (l.studyDate) ensure(l.studyDate).studiedLessons.push(l);
    });

    map.forEach((val) => {
      val.events.sort((a, b) => (a.time || '00:00').localeCompare(b.time || '00:00'));
    });

    return map;
  }, [events, lessons]);

  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(Date.UTC(cursor.year, cursor.month, 1));
    const daysInMonth = new Date(Date.UTC(cursor.year, cursor.month + 1, 0)).getUTCDate();
    const mondayIndex = (firstOfMonth.getUTCDay() + 6) % 7;

    const cells: Array<{ iso: string | null; day: number | null }> = [];
    for (let i = 0; i < mondayIndex; i++) {
      cells.push({ iso: null, day: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${cursor.year}-${String(cursor.month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ iso, day: d });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ iso: null, day: null });
    }
    return cells;
  }, [cursor]);

  const monthTitle = useMemo(() => {
    const dt = new Date(cursor.year, cursor.month, 1);
    return dt.toLocaleDateString('vi-VN', { month: 'long', year: 'numeric' });
  }, [cursor]);

  const selectedItems = dayMap.get(selectedDate) || {
    events: [],
    srsLessons: [],
    studiedLessons: [],
  };

  const upcomingSortedEvents = useMemo(() => {
    return [...events].sort((a, b) => {
      const d = a.date.localeCompare(b.date);
      if (d !== 0) return d;
      return (a.time || '00:00').localeCompare(b.time || '00:00');
    });
  }, [events]);

  function prevMonth() {
    setCursor((c) => (c.month === 0 ? { year: c.year - 1, month: 11 } : { ...c, month: c.month - 1 }));
  }
  function nextMonth() {
    setCursor((c) => (c.month === 11 ? { year: c.year + 1, month: 0 } : { ...c, month: c.month + 1 }));
  }

  function handleCreateEvent(e: React.FormEvent) {
    e.preventDefault();
    if (!draftTitle.trim() || !draftDate) return;
    onAddEvent({
      id: crypto.randomUUID(),
      title: draftTitle.trim(),
      subject: draftSubject,
      date: draftDate,
      time: draftTime || undefined,
      endTime: draftEndTime || undefined,
      location: draftLocation.trim() || undefined,
      period: draftPeriod.trim() || undefined,
      instructor: draftInstructor.trim() || undefined,
      kind: draftKind,
      note: draftNote.trim() || undefined,
    });
    setDraftTitle('');
    setDraftLocation('');
    setDraftPeriod('');
    setDraftInstructor('');
    setDraftNote('');
    setSelectedDate(draftDate);
    setWeekMonday(getMondayOfISO(draftDate));
    setShowAddForm(false);
  }

  async function handleGCalAppsScriptSync() {
    if (!appsScriptUrl.trim()) {
      onOpenSyncModal();
      return;
    }
    setSyncMsg(null);
    const res = await onSyncGCalNow();
    setSyncMsg({ ok: res.ok, text: res.message });
  }

  const lastGcalSyncTime = useMemo(() => {
    if (!lastCalendarSyncedAt) return null;
    try {
      return new Date(lastCalendarSyncedAt).toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return null;
    }
  }, [lastCalendarSyncedAt]);

  const kindInfo = (k: StudyEvent['kind']) => {
    if (k === 'class')
      return {
        label: 'Lịch học',
        dot: 'bg-cyan-600',
        cls: 'hue-cyan',
        bar: 'bg-cyan-600',
        tint: 'bg-sky-500/10 border-l-4 border-l-cyan-600',
      };
    if (k === 'exam')
      return {
        label: 'Lịch thi',
        dot: 'bg-rose-600',
        cls: 'hue-rose',
        bar: 'bg-rose-600',
        tint: 'bg-rose-500/10 border-l-4 border-l-rose-600',
      };
    if (k === 'practical')
      return {
        label: 'Thực hành',
        dot: 'bg-blue-600',
        cls: 'hue-blue',
        bar: 'bg-blue-600',
        tint: 'bg-blue-500/10 border-l-4 border-l-blue-600',
      };
    if (k === 'deadline')
      return {
        label: 'Hạn nộp',
        dot: 'bg-amber-600',
        cls: 'hue-amber',
        bar: 'bg-amber-600',
        tint: 'bg-amber-500/12 border-l-4 border-l-amber-600',
      };
    return {
      label: 'Ôn tập',
      dot: 'bg-emerald-600',
      cls: 'hue-green',
      bar: 'bg-emerald-600',
      tint: 'bg-emerald-500/10 border-l-4 border-l-emerald-600',
    };
  };

  const gcalWeekUrl = `https://calendar.google.com/calendar/u/0/r/week/${weekMonday.replace(/-/g, '/')}`;

  const sessionRows: Array<{
    key: 'morning' | 'afternoon' | 'evening';
    label: string;
    sub: string;
  }> = [
    { key: 'morning', label: 'Sáng', sub: 'Tiết 1–4' },
    { key: 'afternoon', label: 'Chiều', sub: 'Tiết 5–8' },
    { key: 'evening', label: 'Tối', sub: 'Từ 18:00' },
  ];

  return (
    <div className="space-y-6">
      {/* Top Toolbar & Google Calendar Sync Bar */}
      <section className="glass-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="glass-rail inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => setViewMode('week')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  viewMode === 'week'
                    ? 'seg-active'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <TableProperties size={14} />
                Thời khóa biểu tuần
              </button>
              <button
                type="button"
                onClick={() => setViewMode('month')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  viewMode === 'month'
                    ? 'seg-active'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <CalendarDays size={14} />
                Lịch tháng
              </button>
            </div>

            {appsScriptUrl.trim() ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/16 px-3 py-1 text-xs font-bold text-emerald-900 dark:text-emerald-200">
                <span className="h-2 w-2 rounded-full bg-emerald-600" />
                Tự động đồng bộ GCal ({syncedCount} lịch{lastGcalSyncTime ? ` · ${lastGcalSyncTime}` : ''})
              </span>
            ) : (
              <button
                type="button"
                onClick={onOpenSyncModal}
                className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/18 px-3 py-1 text-xs font-bold text-amber-900 transition hover:bg-amber-500/26 dark:text-amber-200"
                title="Bấm để dán URL Apps Script và bật tự động đồng bộ 2 chiều với Google Calendar"
              >
                <CheckCircle2 size={14} />
                {syncedCount} lịch sẵn có · Bấm để bật tự đồng bộ GCal
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={gcalWeekUrl}
              target="_blank"
              rel="noreferrer"
              className="btn-liquid-glass !px-3 !py-1.5 !text-xs"
            >
              Mở Google Calendar
              <ExternalLink size={13} />
            </a>

            <button
              type="button"
              onClick={() => exportEventsAsICS(events)}
              className="btn-liquid-glass !px-3 !py-1.5 !text-xs"
              title="Xuất toàn bộ lịch ra file .ics chuẩn Google Calendar / Apple Calendar"
            >
              <Download size={13} />
              Xuất .ics
            </button>

            <button
              type="button"
              disabled={gcalSyncing}
              onClick={handleGCalAppsScriptSync}
              className="btn-liquid-glass !px-3 !py-1.5 !text-xs"
              title="Đồng bộ 2 chiều Google Calendar qua Google Apps Script"
            >
              <RefreshCw size={13} className={gcalSyncing ? 'animate-spin' : ''} />
              {gcalSyncing ? 'Đang đồng bộ...' : 'Đồng bộ GCal'}
            </button>

            <button
              type="button"
              onClick={() => setAiModalOpen(true)}
              className="btn-liquid-primary !px-3.5 !py-1.5 !text-xs"
              title="Nhập lệnh tiếng Việt, dán ảnh TKB hoặc link Google Sheet để AI tự sắp xếp & cập nhật lịch"
            >
              <Sparkles size={14} />
              Cập nhật lịch AI
            </button>

            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="btn-liquid-glass !px-3.5 !py-1.5 !text-xs"
            >
              {showAddForm ? <X size={14} /> : <Plus size={14} />}
              {showAddForm ? 'Đóng form' : 'Thêm lịch'}
            </button>
          </div>
        </div>

        {syncMsg && (
          <div
            className={`mt-3 rounded-2xl px-4 py-2.5 text-xs font-semibold ${
              syncMsg.ok
                ? 'bg-emerald-500/14 text-emerald-900 dark:text-emerald-200'
                : 'bg-amber-500/18 text-amber-900 dark:text-amber-200'
            }`}
          >
            {syncMsg.text}
          </div>
        )}

        {/* Inline Event Creation Form when toggled */}
        {showAddForm && (
          <form
            onSubmit={handleCreateEvent}
            className="mt-4 space-y-3 border-t border-[var(--glass-border-subtle)] pt-4"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <label className="block text-xs font-semibold text-[var(--text-secondary)] sm:col-span-5">
                Tên buổi học / Kỳ thi *
                <input
                  required
                  className="glass-input mt-1 !text-sm"
                  placeholder="Ví dụ: LT. Phụ sản I — Khung chậu nữ"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                />
              </label>

              <label className="block text-xs font-semibold text-[var(--text-secondary)] sm:col-span-3">
                Loại lịch
                <select
                  className="glass-input mt-1 !text-sm"
                  value={draftKind}
                  onChange={(e) => setDraftKind(e.target.value as StudyEvent['kind'])}
                >
                  <option value="class">Lịch học lý thuyết</option>
                  <option value="practical">Thực hành / Lâm sàng</option>
                  <option value="exam">Lịch thi</option>
                  <option value="review">Lịch tổng ôn</option>
                  <option value="deadline">Hạn nộp bài</option>
                </select>
              </label>

              <label className="block text-xs font-semibold text-[var(--text-secondary)] sm:col-span-4">
                Môn học
                <input
                  list="subject-suggestions"
                  className="glass-input mt-1 !text-sm"
                  value={draftSubject}
                  onChange={(e) => setDraftSubject(e.target.value)}
                  placeholder="Chọn hoặc nhập tên môn"
                />
                <datalist id="subject-suggestions">
                  {subjects.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-12">
              <label className="block text-xs font-semibold text-[var(--text-secondary)] sm:col-span-3">
                Ngày *
                <input
                  required
                  type="date"
                  className="glass-input mt-1 !text-sm"
                  value={draftDate}
                  onChange={(e) => setDraftDate(e.target.value)}
                />
              </label>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] sm:col-span-2">
                Giờ bắt đầu
                <input
                  type="time"
                  className="glass-input mt-1 !text-sm"
                  value={draftTime}
                  onChange={(e) => setDraftTime(e.target.value)}
                />
              </label>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] sm:col-span-2">
                Giờ kết thúc
                <input
                  type="time"
                  className="glass-input mt-1 !text-sm"
                  value={draftEndTime}
                  onChange={(e) => setDraftEndTime(e.target.value)}
                />
              </label>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] sm:col-span-2">
                Phòng học
                <input
                  className="glass-input mt-1 !text-sm"
                  placeholder="VD: 11.RD"
                  value={draftLocation}
                  onChange={(e) => setDraftLocation(e.target.value)}
                />
              </label>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] sm:col-span-3">
                Tiết / Giảng viên
                <input
                  className="glass-input mt-1 !text-sm"
                  placeholder="VD: Tiết 1 - 2"
                  value={draftPeriod}
                  onChange={(e) => setDraftPeriod(e.target.value)}
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <label className="block text-xs font-semibold text-[var(--text-secondary)] sm:col-span-4">
                Giảng viên (tuỳ chọn)
                <input
                  className="glass-input mt-1 !text-sm"
                  placeholder="VD: Võ Châu Quỳnh Anh"
                  value={draftInstructor}
                  onChange={(e) => setDraftInstructor(e.target.value)}
                />
              </label>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] sm:col-span-6">
                Nội dung bài học / Ghi chú
                <input
                  className="glass-input mt-1 !text-sm"
                  placeholder="Bài học, phòng thi, tài liệu cần mang..."
                  value={draftNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                />
              </label>
              <div className="flex items-end sm:col-span-2">
                <button type="submit" className="btn-liquid-primary w-full !py-2.5 !text-xs">
                  Lưu vào lịch
                </button>
              </div>
            </div>
          </form>
        )}
      </section>

      {/* VIEW 1: Weekly University Timetable (Mobile Day-Strip Agenda + Spacious Desktop Grid) */}
      {viewMode === 'week' ? (
        <section className="glass-surface overflow-hidden p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-[var(--text-primary)]">
                Thời khóa biểu tuần · {formatShortDateVN(weekMonday)} – {formatDateVN(weekEnd)}
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Khung giờ chuẩn: Tiết 1–2 (07:30–09:10) · Tiết 3–4 (09:30–11:10) · Tiết 5–6 (13:30–15:10) · Tiết 7–8 (15:30–17:10).
              </p>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setWeekSubjectFilter(null);
                  setMobileWeekDay('all');
                  setWeekMonday(pickInitialWeekMonday(events, today));
                }}
                className="btn-liquid-glass !px-3 !py-1.5 !text-xs"
              >
                Tuần lịch học
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileWeekDay('all');
                  setWeekMonday((w) => addDaysISO(w, -7));
                }}
                className="btn-liquid-glass !h-8 !w-8 !p-0"
                aria-label="Tuần trước"
              >
                <ChevronLeft size={15} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileWeekDay('all');
                  setWeekMonday((w) => addDaysISO(w, 7));
                }}
                className="btn-liquid-glass !h-8 !w-8 !p-0"
                aria-label="Tuần sau"
              >
                <ChevronRight size={15} />
              </button>
            </div>
          </div>

          {/* Interactive Subject Color Legend Strip (Horizontal swipeable on mobile) */}
          {weekSubjects.length > 0 && (
            <div className="no-scrollbar mt-4 flex flex-nowrap items-center gap-2 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible">
              {weekSubjects.map(({ subject: sub, theme }) => {
                const active = weekSubjectFilter === sub;
                const dimmed = weekSubjectFilter !== null && !active;
                return (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => setWeekSubjectFilter((cur) => (cur === sub ? null : sub))}
                    className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold transition ${
                      theme.pill
                    } ${active ? 'ring-2 ring-blue-600/60' : ''} ${dimmed ? 'opacity-45 hover:opacity-80' : ''}`}
                    title={active ? 'Bấm để hiện lại tất cả các môn' : `Chỉ nổi bật môn ${sub}`}
                  >
                    <span className={`h-2 w-2 rounded-full ${theme.dot}`} />
                    <SubjectIcon subject={sub} size={12} />
                    <span>{sub}</span>
                  </button>
                );
              })}
              {weekSubjectFilter && (
                <button
                  type="button"
                  onClick={() => setWeekSubjectFilter(null)}
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-black/6 px-2.5 py-1 text-xs font-bold text-[var(--text-secondary)] hover:bg-black/10 dark:bg-white/10"
                >
                  <X size={12} />
                  Hiện tất cả
                </button>
              )}
            </div>
          )}

          {/* MOBILE WEEKLY AGENDA VIEW (< md): 7-Day Strip + Readable Full-Width Cards (Zero horizontal scroll!) */}
          <div className="mt-4 md:hidden">
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-2">
              <button
                type="button"
                onClick={() => setMobileWeekDay('all')}
                className={`shrink-0 rounded-2xl px-3 py-2 text-xs font-bold transition ${
                  mobileWeekDay === 'all'
                    ? 'bg-blue-700 text-white'
                    : 'bg-black/[0.04] text-[var(--text-secondary)] dark:bg-white/[0.06]'
                }`}
              >
                Cả tuần
              </button>
              {weekDays.map((day, i) => {
                const dayEvents = (dayMap.get(day.iso)?.events || []).filter(
                  (ev) => !weekSubjectFilter || (ev.subject || ev.title) === weekSubjectFilter
                );
                const selected = mobileWeekDay === day.iso;
                const dayNum = day.iso.slice(8, 10);
                return (
                  <button
                    key={day.iso}
                    type="button"
                    onClick={() => setMobileWeekDay(selected ? 'all' : day.iso)}
                    className={`flex min-w-[50px] shrink-0 flex-col items-center rounded-2xl px-2 py-1.5 text-xs font-bold transition ${
                      selected
                        ? 'bg-blue-700 text-white'
                        : day.isToday
                        ? 'bg-sky-500/18 text-blue-900 ring-1 ring-sky-600/40 dark:text-sky-100'
                        : 'bg-black/[0.04] text-[var(--text-secondary)] dark:bg-white/[0.06]'
                    }`}
                  >
                    <span>{WEEKDAYS_SHORT[i]}</span>
                    <span className="mt-0.5 text-sm font-extrabold">{dayNum}</span>
                    <span
                      className={`mt-0.5 h-1.5 w-1.5 rounded-full ${
                        dayEvents.length > 0
                          ? selected
                            ? 'bg-white'
                            : 'bg-emerald-600'
                          : 'bg-transparent'
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            <div className="mt-2 divide-y divide-[var(--glass-border-subtle)]">
              {(() => {
                const daysToShow = weekDays
                  .filter((d) => mobileWeekDay === 'all' || d.iso === mobileWeekDay)
                  .map((d) => ({
                    ...d,
                    items: (dayMap.get(d.iso)?.events || []).filter(
                      (ev) => !weekSubjectFilter || (ev.subject || ev.title) === weekSubjectFilter
                    ),
                  }))
                  .filter((d) => mobileWeekDay !== 'all' || d.items.length > 0);

                if (daysToShow.length === 0) {
                  return (
                    <div className="py-8 text-center text-xs text-[var(--text-muted)]">
                      Tuần này hiện chưa có buổi học nào. Bấm mũi tên <strong>&lt; / &gt;</strong> để xem tuần khác hoặc bấm <strong>+ Thêm lịch</strong>.
                    </div>
                  );
                }

                return daysToShow.map((day) => (
                  <div key={day.iso} className="py-3 first:pt-1">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-extrabold ${
                          day.isToday
                            ? 'text-blue-800 dark:text-sky-300'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {day.label} · {day.shortDate}
                        {day.isToday ? ' (Hôm nay)' : ''}
                      </span>
                      <span className="rounded-full bg-black/6 px-2 py-0.5 text-xs font-bold text-[var(--text-secondary)] dark:bg-white/10">
                        {day.items.length} buổi
                      </span>
                    </div>

                    {day.items.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)]">Ngày này không có lịch học.</p>
                    ) : (
                      <div className="space-y-2.5">
                        {day.items.map((ev) => {
                          const subjectTheme = getSubjectColorTheme(ev.subject, ev.title);
                          const slotName =
                            getSessionSlot(ev.time) === 'morning'
                              ? 'Sáng'
                              : getSessionSlot(ev.time) === 'afternoon'
                              ? 'Chiều'
                              : 'Tối';
                          return (
                            <div key={ev.id} className={`rounded-xl p-3 ${subjectTheme.tint}`}>
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex min-w-0 items-start gap-2">
                                  <SubjectIcon
                                    subject={ev.subject || ev.title}
                                    size={15}
                                    className={`mt-0.5 shrink-0 ${subjectTheme.accentText}`}
                                  />
                                  <div className="min-w-0">
                                    <div className="text-sm font-extrabold leading-snug text-[var(--text-primary)]">
                                      {ev.title}
                                    </div>
                                    {ev.courseCode && (
                                      <div className="mt-0.5 text-xs font-medium text-[var(--text-muted)]">
                                        {ev.courseCode}
                                      </div>
                                    )}
                                  </div>
                                </div>
                                <span className="shrink-0 rounded-full bg-white/70 px-2 py-0.5 text-xs font-bold text-[var(--text-secondary)] dark:bg-black/25">
                                  {slotName}
                                </span>
                              </div>

                              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-[var(--text-secondary)]">
                                <span className="inline-flex items-center gap-1">
                                  <Clock3 size={12} />
                                  {ev.time || '07:30'}
                                  {ev.endTime ? `–${ev.endTime}` : ''}
                                  {ev.period ? ` · ${ev.period}` : ''}
                                </span>
                                {ev.location && (
                                  <span
                                    className={`inline-flex items-center gap-1 font-bold ${subjectTheme.accentText}`}
                                  >
                                    <MapPin size={12} />
                                    Phòng {ev.location}
                                  </span>
                                )}
                              </div>

                              {ev.instructor && (
                                <div className="mt-1 flex items-center gap-1 text-xs text-[var(--text-muted)]">
                                  <UserRound size={12} className="shrink-0" />
                                  <span>{ev.instructor}</span>
                                </div>
                              )}

                              {ev.note && !ev.note.startsWith('Lịch học lý thuyết') && (
                                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                                  {ev.note}
                                </p>
                              )}

                              <div className="mt-2 flex items-center justify-between gap-2 border-t border-black/8 pt-2 dark:border-white/10">
                                <a
                                  href={ev.gcalLink || buildGoogleCalendarAddUrl(ev)}
                                  target="_blank"
                                  rel="noreferrer"
                                  className={`inline-flex items-center gap-1 text-xs font-bold hover:underline ${subjectTheme.accentText}`}
                                >
                                  Mở trên Google Calendar
                                  <ArrowUpRight size={12} />
                                </a>
                                <button
                                  type="button"
                                  onClick={() => onDeleteEvent(ev.id)}
                                  className="rounded-lg p-1 text-[var(--text-muted)] hover:text-rose-700"
                                  title="Xóa buổi học này"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ));
              })()}
            </div>
          </div>

          {/* DESKTOP SPACIOUS WEEKLY TIMETABLE GRID (md+ — preserved intact!) */}
          <div className="mt-5 hidden overflow-x-auto md:block">
            <table className="w-full min-w-[960px] border-collapse text-left">
              <thead>
                <tr className="border-y border-[var(--glass-border-subtle)] bg-sky-500/8">
                  <th className="w-24 px-3 py-3 text-xs font-extrabold text-[var(--text-secondary)]">
                    Ca học
                  </th>
                  {weekDays.map((day) => (
                    <th
                      key={day.iso}
                      className={`px-2.5 py-3 text-center text-xs font-extrabold ${
                        day.isToday
                          ? 'bg-blue-600/12 text-blue-900 dark:text-sky-200'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      <div>{day.label}</div>
                      <div className="mt-0.5 text-xs font-medium text-[var(--text-muted)]">
                        {day.shortDate}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--glass-border-subtle)]">
                {sessionRows.map((slot) => (
                  <tr key={slot.key} className="align-top">
                    <td className="border-r border-[var(--glass-border-subtle)] px-3 py-4">
                      <div className="text-xs font-extrabold text-[var(--text-primary)]">
                        {slot.label}
                      </div>
                      <div className="mt-0.5 text-xs text-[var(--text-muted)]">{slot.sub}</div>
                    </td>
                    {weekDays.map((day) => {
                      const items = (dayMap.get(day.iso)?.events || []).filter(
                        (e) => getSessionSlot(e.time) === slot.key
                      );
                      return (
                        <td
                          key={day.iso}
                          className={`min-w-[135px] border-r border-[var(--glass-border-subtle)] p-2 last:border-r-0 ${
                            day.isToday ? 'bg-blue-500/[0.04]' : ''
                          }`}
                        >
                          {items.length > 0 ? (
                            <div className="space-y-2">
                              {items.map((ev) => {
                                const subjectTheme = getSubjectColorTheme(ev.subject, ev.title);
                                const isDimmed =
                                  weekSubjectFilter !== null &&
                                  (ev.subject || ev.title) !== weekSubjectFilter;
                                return (
                                  <div
                                    key={ev.id}
                                    className={`rounded-xl p-2.5 transition-opacity duration-200 ${subjectTheme.tint} ${
                                      isDimmed ? 'opacity-25' : 'opacity-100'
                                    }`}
                                  >
                                    <div className="flex items-start gap-1.5">
                                      <SubjectIcon
                                        subject={ev.subject || ev.title}
                                        size={14}
                                        className={`mt-0.5 shrink-0 ${subjectTheme.accentText}`}
                                      />
                                      <div className="text-xs font-extrabold leading-snug text-[var(--text-primary)]">
                                        {ev.title}
                                      </div>
                                    </div>
                                    {ev.courseCode && (
                                      <div className="mt-1 text-xs font-medium text-[var(--text-muted)]">
                                        {ev.courseCode}
                                      </div>
                                    )}
                                    <div className="mt-1.5 flex items-center gap-1 text-xs font-semibold text-[var(--text-secondary)]">
                                      <Clock3 size={12} className="shrink-0" />
                                      <span>
                                        {ev.time}
                                        {ev.endTime ? `–${ev.endTime}` : ''}
                                      </span>
                                    </div>
                                    {ev.period && (
                                      <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                                        {ev.period}
                                      </div>
                                    )}
                                    {ev.location && (
                                      <div
                                        className={`mt-1 flex items-center gap-1 text-xs font-bold ${subjectTheme.accentText}`}
                                      >
                                        <MapPin size={12} className="shrink-0" />
                                        <span>Phòng {ev.location}</span>
                                      </div>
                                    )}
                                    {ev.instructor && (
                                      <div className="mt-1 flex items-start gap-1 text-xs text-[var(--text-muted)]">
                                        <UserRound size={12} className="mt-0.5 shrink-0" />
                                        <span className="leading-snug">{ev.instructor}</span>
                                      </div>
                                    )}
                                    {ev.note && !ev.note.startsWith('Lịch học lý thuyết') && (
                                      <div className="mt-1 text-xs leading-snug text-[var(--text-secondary)]">
                                        {ev.note}
                                      </div>
                                    )}
                                    <div className="mt-2 flex items-center justify-between gap-1 border-t border-[var(--glass-border-subtle)] pt-1.5">
                                      <a
                                        href={ev.gcalLink || buildGoogleCalendarAddUrl(ev)}
                                        target="_blank"
                                        rel="noreferrer"
                                        className={`inline-flex items-center gap-1 text-xs font-bold hover:underline ${subjectTheme.accentText}`}
                                      >
                                        {ev.gcalLink ? 'GCal' : '+ GCal'}
                                        <ArrowUpRight size={12} />
                                      </a>
                                      <button
                                        type="button"
                                        onClick={() => onDeleteEvent(ev.id)}
                                        className="rounded p-0.5 text-[var(--text-muted)] hover:text-rose-700"
                                        title="Xóa buổi này"
                                      >
                                        <Trash2 size={12} />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="h-14" />
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        /* VIEW 2: Monthly Calendar + Chronological Timeline */
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="glass-surface p-5 sm:p-6 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-500/14 text-blue-800 dark:text-sky-300">
                  <CalendarIcon size={19} />
                </span>
                <div>
                  <h2 className="text-base font-extrabold capitalize text-[var(--text-primary)]">
                    {monthTitle}
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Hiển thị lịch học, lịch thi, thực hành và mốc ôn tập SRS.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const [y, m] = today.split('-').map(Number);
                    setCursor({ year: y, month: m - 1 });
                    setSelectedDate(today);
                  }}
                  className="btn-liquid-glass !px-3 !py-1.5 !text-xs"
                >
                  Hôm nay
                </button>
                <button
                  type="button"
                  onClick={prevMonth}
                  className="btn-liquid-glass !h-8 !w-8 !p-0"
                  aria-label="Tháng trước"
                >
                  <ChevronLeft size={15} />
                </button>
                <button
                  type="button"
                  onClick={nextMonth}
                  className="btn-liquid-glass !h-8 !w-8 !p-0"
                  aria-label="Tháng sau"
                >
                  <ChevronRight size={15} />
                </button>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-4 text-xs font-medium text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-cyan-600" />
                Lịch học
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-600" />
                Lịch thi
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />
                Thực hành
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
                Ôn tập SRS
              </span>
            </div>

            <div className="mt-4 grid grid-cols-7 gap-1 text-center sm:gap-1.5">
              {WEEKDAYS_SHORT.map((w) => (
                <div key={w} className="py-1 text-xs font-bold text-[var(--text-muted)] sm:py-1.5">
                  {w}
                </div>
              ))}
              {calendarCells.map((cell, idx) => {
                if (!cell.iso) {
                  return <div key={idx} className="h-14 rounded-xl sm:h-20 sm:rounded-2xl" />;
                }
                const info = dayMap.get(cell.iso);
                const isToday = cell.iso === today;
                const isSelected = cell.iso === selectedDate;
                const eventCount = info?.events.length || 0;
                const srsCount = info?.srsLessons.length || 0;

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => setSelectedDate(cell.iso!)}
                    className={`flex h-14 flex-col items-start justify-between rounded-xl p-1.5 text-left transition sm:h-20 sm:rounded-2xl sm:p-2 ${
                      isSelected
                        ? 'bg-blue-600/16 ring-2 ring-blue-600/70'
                        : isToday
                        ? 'bg-sky-500/14 ring-1 ring-sky-500/50'
                        : 'bg-black/[0.03] hover:bg-black/[0.06] dark:bg-white/[0.04] dark:hover:bg-white/[0.09]'
                    }`}
                  >
                    <span
                      className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                        isToday ? 'bg-blue-700 text-white' : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {cell.day}
                    </span>

                    <div className="flex flex-wrap items-center gap-1">
                      {info?.events.slice(0, 4).map((ev) => (
                        <span
                          key={ev.id}
                          className={`h-2 w-2 rounded-full ${kindInfo(ev.kind).dot}`}
                          title={ev.title}
                        />
                      ))}
                      {srsCount > 0 && (
                        <span
                          className="h-2 w-2 rounded-full bg-emerald-600"
                          title={`${srsCount} bài ôn SRS`}
                        />
                      )}
                      {eventCount + srsCount > 5 && (
                        <span className="text-xs font-bold text-[var(--text-muted)]">+</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-5 border-t border-[var(--glass-border-subtle)] pt-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  Chi tiết ngày {formatDateVN(selectedDate)}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setDraftDate(selectedDate);
                    setShowAddForm(true);
                  }}
                  className="btn-liquid-glass !px-3 !py-1.5 !text-xs"
                >
                  <Plus size={13} />
                  Thêm lịch ngày này
                </button>
              </div>

              <div className="mt-3 divide-y divide-[var(--glass-border-subtle)]">
                {selectedItems.events.length === 0 && selectedItems.srsLessons.length === 0 ? (
                  <p className="py-2 text-xs text-[var(--text-muted)]">
                    Ngày này hiện chưa có lịch học, lịch thi hay mốc ôn tập nào.
                  </p>
                ) : (
                  <>
                    {selectedItems.events.map((ev) => {
                      const k = kindInfo(ev.kind);
                      return (
                        <div key={ev.id} className="flex items-start justify-between gap-3 py-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${k.cls}`}
                              >
                                {k.label}
                              </span>
                              {ev.time && (
                                <span className="text-xs font-semibold text-[var(--text-secondary)]">
                                  {ev.time}
                                  {ev.endTime ? ` – ${ev.endTime}` : ''}
                                </span>
                              )}
                              {ev.location && (
                                <span className="text-xs font-bold text-blue-900 dark:text-sky-200">
                                  · Phòng {ev.location}
                                </span>
                              )}
                            </div>
                            <div className="mt-1 text-sm font-bold text-[var(--text-primary)]">
                              {ev.title}
                            </div>
                            {ev.instructor && (
                              <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                                GV: {ev.instructor}
                              </div>
                            )}
                            {ev.note && (
                              <div className="mt-0.5 text-xs text-[var(--text-secondary)]">
                                {ev.note}
                              </div>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <a
                              href={ev.gcalLink || buildGoogleCalendarAddUrl(ev)}
                              target="_blank"
                              rel="noreferrer"
                              className="btn-liquid-glass !px-2.5 !py-1 !text-xs"
                            >
                              {ev.gcalLink ? 'GCal ↗' : '+ GCal'}
                            </a>
                            <button
                              type="button"
                              onClick={() => onDeleteEvent(ev.id)}
                              className="rounded-lg p-1.5 text-rose-700 hover:bg-rose-500/12 dark:text-rose-300"
                              title="Xóa sự kiện"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })}

                    {selectedItems.srsLessons.map((l) => (
                      <div
                        key={`srs-${l.id}`}
                        className="flex items-center justify-between gap-3 py-3"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenLesson(l)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                            <BrainCircuit size={13} />
                            Mốc ôn tập SRS · {l.subject}
                          </div>
                          <div className="mt-0.5 truncate text-sm font-bold text-[var(--text-primary)]">
                            {l.title}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => onReviewDone(l)}
                          className="rounded-full bg-emerald-700 px-3 py-1 text-xs font-bold text-white"
                        >
                          Đã ôn ✓
                        </button>
                      </div>
                    ))}
                  </>
                )}
              </div>
            </div>
          </section>

          {/* Right: Full Sorted Timeline */}
          <section className="glass-surface p-5 sm:p-6 lg:col-span-5">
            <h2 className="text-base font-extrabold text-[var(--text-primary)]">
              Toàn bộ Lịch học & Lịch thi ({upcomingSortedEvents.length})
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Sắp xếp theo thứ tự thời gian, có liên kết mở trực tiếp trên Google Calendar.
            </p>

            <div className="mt-4 max-h-[640px] divide-y divide-[var(--glass-border-subtle)] overflow-y-auto pr-1">
              {upcomingSortedEvents.map((ev) => {
                const daysLeft = diffDaysISO(today, ev.date);
                const k = kindInfo(ev.kind);
                return (
                  <div
                    key={ev.id}
                    className="glass-row -mx-2 flex items-start justify-between gap-3 px-2 py-3.5"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <span
                        className={`mt-1 h-10 w-1 shrink-0 rounded-full ${k.bar}`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${k.cls}`}>
                            {k.label}
                          </span>
                          {ev.location && (
                            <span className="text-xs font-bold text-blue-900 dark:text-sky-200">
                              Phòng {ev.location}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 text-sm font-bold text-[var(--text-primary)]">
                          {ev.title}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                          <span className="inline-flex items-center gap-1">
                            <Clock3 size={12} />
                            {formatDateVN(ev.date)}
                            {ev.time ? ` · ${ev.time}${ev.endTime ? `–${ev.endTime}` : ''}` : ''}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1.5">
                      <span
                        className={`rounded-xl px-2.5 py-1 text-xs font-extrabold whitespace-nowrap ${
                          daysLeft < 0
                            ? 'bg-slate-500/14 text-slate-700 dark:text-slate-300'
                            : daysLeft <= 3
                            ? 'bg-rose-500/15 text-rose-800 dark:text-rose-200'
                            : daysLeft <= 7
                            ? 'bg-amber-500/18 text-amber-900 dark:text-amber-200'
                            : 'bg-blue-500/14 text-blue-900 dark:text-sky-200'
                        }`}
                      >
                        {daysLeft < 0
                          ? `Đã qua ${Math.abs(daysLeft)}d`
                          : daysLeft === 0
                          ? 'Hôm nay'
                          : `Còn ${daysLeft}d`}
                      </span>
                      <a
                        href={ev.gcalLink || buildGoogleCalendarAddUrl(ev)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-bold text-blue-800 hover:underline dark:text-sky-300"
                      >
                        {ev.gcalLink ? 'Mở GCal' : '+ GCal'}
                        <ArrowUpRight size={12} />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {aiModalOpen && (
        <AIScheduleModal
          appsScriptUrl={appsScriptUrl}
          semesterName={semesterName}
          subjects={subjects}
          events={events}
          onAppliedEvents={(nextEvents, msg, focusDate) => {
            onApplyAIEvents(nextEvents, msg);
            setSyncMsg({ ok: true, text: msg });
            if (focusDate && /^\d{4}-\d{2}-\d{2}$/.test(focusDate)) {
              setWeekMonday(getMondayOfISO(focusDate));
              setSelectedDate(focusDate);
              setMobileWeekDay('all');
            }
          }}
          onOpenSyncModal={onOpenSyncModal}
          onClose={() => setAiModalOpen(false)}
        />
      )}
    </div>
  );
}
