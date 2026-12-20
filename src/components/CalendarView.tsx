import { useMemo, useState } from 'react';
import {
  BrainCircuit,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { Lesson, StudyEvent } from '@/lib/types';
import {
  diffDaysISO,
  formatDateVN,
  getEffectiveReviewDate,
  todayISO,
} from '@/lib/study-utils';

interface CalendarViewProps {
  lessons: Lesson[];
  events: StudyEvent[];
  subjects: string[];
  openAddEventInitially?: boolean;
  onAddEvent: (ev: StudyEvent) => void;
  onDeleteEvent: (id: string) => void;
  onOpenLesson: (lesson: Lesson) => void;
  onReviewDone: (lesson: Lesson) => void;
}

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

export function CalendarView({
  lessons,
  events,
  subjects,
  openAddEventInitially = false,
  onAddEvent,
  onDeleteEvent,
  onOpenLesson,
  onReviewDone,
}: CalendarViewProps) {
  const today = todayISO();
  const [cursor, setCursor] = useState(() => {
    const [y, m] = today.split('-').map(Number);
    return { year: y, month: m - 1 };
  });
  const [selectedDate, setSelectedDate] = useState(today);
  const [showAddForm, setShowAddForm] = useState(openAddEventInitially);

  // Add event draft
  const [draftTitle, setDraftTitle] = useState('');
  const [draftSubject, setDraftSubject] = useState(subjects[0] || 'Dược lý');
  const [draftDate, setDraftDate] = useState(today);
  const [draftTime, setDraftTime] = useState('08:00');
  const [draftKind, setDraftKind] = useState<StudyEvent['kind']>('exam');
  const [draftNote, setDraftNote] = useState('');

  // Map date -> items (events + SRS review dates + lesson study dates)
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

    return map;
  }, [events, lessons]);

  // Build calendar month cells (Monday-first)
  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(Date.UTC(cursor.year, cursor.month, 1));
    const daysInMonth = new Date(Date.UTC(cursor.year, cursor.month + 1, 0)).getUTCDate();
    const mondayIndex = (firstOfMonth.getUTCDay() + 6) % 7; // 0 = Mon..6 = Sun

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
    return [...events].sort((a, b) => a.date.localeCompare(b.date));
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
      kind: draftKind,
      note: draftNote.trim() || undefined,
    });
    setDraftTitle('');
    setDraftNote('');
    setSelectedDate(draftDate);
    setShowAddForm(false);
  }

  const kindInfo = (k: StudyEvent['kind']) => {
    if (k === 'exam') return { label: 'Lịch thi', dot: 'bg-rose-500', cls: 'hue-rose' };
    if (k === 'practical') return { label: 'Thực hành', dot: 'bg-blue-500', cls: 'hue-blue' };
    if (k === 'deadline') return { label: 'Hạn nộp', dot: 'bg-amber-500', cls: 'hue-amber' };
    return { label: 'Ôn tập', dot: 'bg-emerald-500', cls: 'hue-green' };
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Interactive Liquid Glass Month Calendar */}
      <section className="glass-surface p-5 sm:p-6 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-500/15 text-blue-600 dark:text-blue-400">
              <CalendarIcon size={19} />
            </span>
            <div>
              <h2 className="text-base font-extrabold capitalize text-[var(--text-primary)]">
                {monthTitle}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Hiển thị lịch thi, thực hành, mốc ôn SRS và lịch sử bài học.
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

        {/* Legend */}
        <div className="mt-4 flex flex-wrap items-center gap-4 text-[11px] font-medium text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
            Lịch thi
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-blue-500" />
            Thực hành
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            Ôn tập SRS
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
            Hạn nộp
          </span>
        </div>

        {/* Grid */}
        <div className="mt-4 grid grid-cols-7 gap-1.5 text-center">
          {WEEKDAYS.map((w) => (
            <div key={w} className="py-1.5 text-[11px] font-bold text-[var(--text-muted)]">
              {w}
            </div>
          ))}
          {calendarCells.map((cell, idx) => {
            if (!cell.iso) {
              return <div key={idx} className="h-16 rounded-2xl sm:h-20" />;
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
                className={`flex h-16 flex-col items-start justify-between rounded-2xl border p-2 text-left transition sm:h-20 ${
                  isSelected
                    ? 'border-blue-500 bg-blue-500/18 shadow-sm'
                    : isToday
                    ? 'border-indigo-400/60 bg-indigo-500/10'
                    : 'border-[var(--glass-border-subtle)] bg-white/30 hover:bg-white/60 dark:bg-white/5 dark:hover:bg-white/10'
                }`}
              >
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                    isToday
                      ? 'bg-blue-600 text-white'
                      : 'text-[var(--text-primary)]'
                  }`}
                >
                  {cell.day}
                </span>

                <div className="flex flex-wrap items-center gap-1">
                  {info?.events.slice(0, 3).map((ev) => (
                    <span
                      key={ev.id}
                      className={`h-2 w-2 rounded-full ${kindInfo(ev.kind).dot}`}
                      title={ev.title}
                    />
                  ))}
                  {srsCount > 0 && (
                    <span
                      className="h-2 w-2 rounded-full bg-emerald-500"
                      title={`${srsCount} bài ôn SRS`}
                    />
                  )}
                  {eventCount + srsCount > 4 && (
                    <span className="text-[9px] font-bold text-[var(--text-muted)]">+</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Day Inspector */}
        <div className="glass-tile mt-5 p-4">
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
              className="btn-liquid-glass !px-3 !py-1 !text-xs"
            >
              <Plus size={13} />
              Thêm lịch ngày này
            </button>
          </div>

          <div className="mt-3 space-y-2">
            {selectedItems.events.length === 0 &&
            selectedItems.srsLessons.length === 0 &&
            selectedItems.studiedLessons.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                Ngày này hiện chưa có lịch thi, mốc ôn tập hay bài học nào.
              </p>
            ) : (
              <>
                {selectedItems.events.map((ev) => {
                  const k = kindInfo(ev.kind);
                  return (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between gap-3 rounded-xl bg-white/50 p-3 dark:bg-white/8"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${k.cls}`}>
                            {k.label}
                          </span>
                          <span className="text-[11px] text-[var(--text-muted)]">{ev.subject}</span>
                          {ev.time && (
                            <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                              · {ev.time}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 text-xs font-bold text-[var(--text-primary)]">
                          {ev.title}
                        </div>
                        {ev.note && (
                          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">{ev.note}</div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteEvent(ev.id)}
                        className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-500/12"
                        title="Xóa sự kiện"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  );
                })}

                {selectedItems.srsLessons.map((l) => (
                  <div
                    key={`srs-${l.id}`}
                    className="flex items-center justify-between gap-3 rounded-xl bg-emerald-500/10 p-3"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenLesson(l)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                        <BrainCircuit size={12} />
                        Mốc ôn tập SRS · {l.subject}
                      </div>
                      <div className="mt-0.5 truncate text-xs font-bold text-[var(--text-primary)]">
                        {l.title}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onReviewDone(l)}
                      className="rounded-full bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white"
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

      {/* Right: Event Creation + Full Upcoming Timeline */}
      <section className="space-y-5 lg:col-span-5">
        <div className="glass-surface p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[var(--text-primary)]">
                Lịch thi & Mốc quan trọng
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Đếm ngược các kỳ thi thực hành, giữa kỳ, cuối kỳ và hạn nộp bài.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="btn-liquid-primary !px-3.5 !py-2 !text-xs"
            >
              {showAddForm ? <X size={14} /> : <Plus size={14} />}
              {showAddForm ? 'Đóng' : 'Tạo lịch mới'}
            </button>
          </div>

          {showAddForm && (
            <form onSubmit={handleCreateEvent} className="glass-tile mt-4 space-y-3 p-4">
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Tên sự kiện / Kỳ thi *
                <input
                  required
                  className="glass-input mt-1 !text-sm"
                  placeholder="Ví dụ: Thi cuối kỳ Dược lý (Trắc nghiệm)"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                  Loại sự kiện
                  <select
                    className="glass-input mt-1 !text-sm"
                    value={draftKind}
                    onChange={(e) => setDraftKind(e.target.value as StudyEvent['kind'])}
                  >
                    <option value="exam">Lịch thi</option>
                    <option value="practical">Thực hành / Lâm sàng</option>
                    <option value="deadline">Hạn nộp bài</option>
                    <option value="review">Lịch tổng ôn</option>
                  </select>
                </label>

                <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                  Môn học
                  <select
                    className="glass-input mt-1 !text-sm"
                    value={draftSubject}
                    onChange={(e) => setDraftSubject(e.target.value)}
                  >
                    {subjects.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                  Ngày *
                  <input
                    required
                    type="date"
                    className="glass-input mt-1 !text-sm"
                    value={draftDate}
                    onChange={(e) => setDraftDate(e.target.value)}
                  />
                </label>
                <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                  Giờ (tuỳ chọn)
                  <input
                    type="time"
                    className="glass-input mt-1 !text-sm"
                    value={draftTime}
                    onChange={(e) => setDraftTime(e.target.value)}
                  />
                </label>
              </div>

              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Ghi chú ôn tập
                <textarea
                  rows={2}
                  className="glass-input mt-1 !text-sm"
                  placeholder="Phòng thi, hình thức thi, tài liệu cần mang..."
                  value={draftNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                />
              </label>

              <button type="submit" className="btn-liquid-primary w-full !py-2 !text-xs">
                Lưu vào lịch học
              </button>
            </form>
          )}

          {/* Full Sorted Timeline */}
          <div className="mt-4 space-y-2.5">
            {upcomingSortedEvents.length === 0 ? (
              <div className="glass-tile p-6 text-center text-xs text-[var(--text-muted)]">
                Chưa có sự kiện nào trong lịch.
              </div>
            ) : (
              upcomingSortedEvents.map((ev) => {
                const daysLeft = diffDaysISO(today, ev.date);
                const k = kindInfo(ev.kind);
                return (
                  <div
                    key={ev.id}
                    className="glass-tile flex items-start justify-between gap-3 p-3.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${k.cls}`}>
                          {k.label}
                        </span>
                        <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                          {ev.subject}
                        </span>
                      </div>
                      <div className="mt-1 text-sm font-bold text-[var(--text-primary)]">
                        {ev.title}
                      </div>
                      {ev.note && (
                        <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                          {ev.note}
                        </p>
                      )}
                      <div className="mt-1.5 flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                        <Clock3 size={11} />
                        <span>
                          {formatDateVN(ev.date)}
                          {ev.time ? ` lúc ${ev.time}` : ''}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-2">
                      <span
                        className={`rounded-xl px-2.5 py-1 text-xs font-extrabold ${
                          daysLeft < 0
                            ? 'bg-slate-500/14 text-slate-500'
                            : daysLeft <= 3
                            ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                            : daysLeft <= 7
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            : 'bg-blue-500/14 text-blue-700 dark:text-blue-300'
                        }`}
                      >
                        {daysLeft < 0
                          ? `Đã qua ${Math.abs(daysLeft)}d`
                          : daysLeft === 0
                          ? 'Hôm nay'
                          : `Còn ${daysLeft}d`}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteEvent(ev.id)}
                        className="rounded-lg p-1 text-[var(--text-muted)] transition hover:bg-rose-500/12 hover:text-rose-600"
                        title="Xóa sự kiện"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
