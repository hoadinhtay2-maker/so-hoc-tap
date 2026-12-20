import { useMemo, useState } from 'react';
import {
  BrainCircuit,
  Check,
  Clock3,
  FileCheck2,
  Flag,
  Kanban,
  ListFilter,
  Play,
  Plus,
  Search,
  Table as TableIcon,
  Timer,
  X,
} from 'lucide-react';
import type { Lesson, LessonPriority, LessonStatus } from '@/lib/types';
import {
  SRS_INTERVALS,
  classicDeadline7d,
  formatDateVN,
  getEffectiveReviewDate,
  isDueForSRSReview,
  isLessonOverdue,
  priorityLabel,
  statusLabel,
  subjectGroup,
  subjectHue,
  todayISO,
  withProgress,
} from '@/lib/study-utils';
import { SubjectIcon } from './SubjectIcon';

interface LessonsViewProps {
  lessons: Lesson[];
  groupFilter: string | null;
  onClearGroupFilter: () => void;
  onOpenLesson: (lesson: Lesson) => void;
  onNewLesson: (defaultSubject?: string) => void;
  onQuickSaveLesson: (lesson: Lesson) => void;
  onReviewDone: (lesson: Lesson) => void;
  onStartPomodoroForLesson: (lesson: Lesson) => void;
}

type FilterKey = 'Tất cả' | 'Cần học' | 'Đang học' | 'Hoàn thành' | 'Quá hạn' | 'Ôn SRS';

export function LessonsView({
  lessons,
  groupFilter,
  onClearGroupFilter,
  onOpenLesson,
  onNewLesson,
  onQuickSaveLesson,
  onReviewDone,
  onStartPomodoroForLesson,
}: LessonsViewProps) {
  const [viewMode, setViewMode] = useState<'table' | 'kanban'>('table');
  const [query, setQuery] = useState('');
  const [subject, setSubject] = useState('Tất cả môn');
  const [statusFilter, setStatusFilter] = useState<FilterKey>('Tất cả');
  const [priorityFilter, setPriorityFilter] = useState<'all' | LessonPriority>('all');
  const [sortBy, setSortBy] = useState<'default' | 'progress-desc' | 'progress-asc' | 'priority'>('default');
  const [dragId, setDragId] = useState<string | null>(null);

  const today = todayISO();
  const subjects = useMemo(() => [...new Set(lessons.map((l) => l.subject))], [lessons]);

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('vi');
    const priorityRank: Record<string, number> = { high: 0, medium: 1, low: 2 };

    const list = lessons.filter((l) => {
      const matchSubject = groupFilter
        ? subjectGroup(l.subject) === groupFilter
        : subject === 'Tất cả môn' || l.subject === subject;

      const matchStatus =
        statusFilter === 'Tất cả' ||
        (statusFilter === 'Cần học' && l.status !== 'Finish') ||
        (statusFilter === 'Đang học' && l.status === 'Đang học') ||
        (statusFilter === 'Hoàn thành' && l.status === 'Finish') ||
        (statusFilter === 'Quá hạn' && isLessonOverdue(l, today)) ||
        (statusFilter === 'Ôn SRS' && isDueForSRSReview(l, today));

      const matchPriority =
        priorityFilter === 'all' || (l.priority || 'medium') === priorityFilter;

      const matchQuery =
        !q ||
        `${l.title} ${l.subject} ${l.note}`.toLocaleLowerCase('vi').includes(q);

      return matchSubject && matchStatus && matchPriority && matchQuery;
    });

    if (sortBy === 'progress-desc') {
      return [...list].sort((a, b) => b.progress - a.progress);
    }
    if (sortBy === 'progress-asc') {
      return [...list].sort((a, b) => a.progress - b.progress);
    }
    if (sortBy === 'priority') {
      return [...list].sort(
        (a, b) =>
          (priorityRank[a.priority || 'medium'] ?? 1) -
          (priorityRank[b.priority || 'medium'] ?? 1)
      );
    }
    return list;
  }, [lessons, groupFilter, subject, statusFilter, priorityFilter, query, sortBy, today]);

  const counts = useMemo(() => {
    return {
      all: lessons.length,
      todo: lessons.filter((l) => l.status !== 'Finish').length,
      studying: lessons.filter((l) => l.status === 'Đang học').length,
      done: lessons.filter((l) => l.status === 'Finish').length,
      overdue: lessons.filter((l) => isLessonOverdue(l, today)).length,
      srs: lessons.filter((l) => isDueForSRSReview(l, today)).length,
    };
  }, [lessons, today]);

  function moveLessonToStatus(lesson: Lesson, targetStatus: LessonStatus) {
    if (targetStatus === 'Finish') {
      onQuickSaveLesson(withProgress(lesson, 100, today));
    } else if (targetStatus === 'Chưa học') {
      onQuickSaveLesson(withProgress(lesson, 0, today));
    } else {
      const nextProg = lesson.progress === 0 || lesson.progress === 100 ? 50 : lesson.progress;
      onQuickSaveLesson(withProgress(lesson, nextProg, today));
    }
  }

  function handleDropColumn(targetStatus: LessonStatus) {
    if (!dragId) return;
    const found = lessons.find((l) => l.id === dragId);
    setDragId(null);
    if (found && found.status !== targetStatus) {
      moveLessonToStatus(found, targetStatus);
    }
  }

  const priorityPill = (p?: LessonPriority) => {
    if (p === 'high') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/14 px-2 py-0.5 text-[10.5px] font-bold text-rose-600 dark:text-rose-300">
          <Flag size={10} />
          Cao
        </span>
      );
    }
    if (p === 'low') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-500/12 px-2 py-0.5 text-[10.5px] font-semibold text-slate-500 dark:text-slate-300">
          Thấp
        </span>
      );
    }
    return null;
  };

  const kanbanColumns: Array<{
    status: LessonStatus;
    title: string;
    accent: string;
    badgeCls: string;
  }> = [
    {
      status: 'Chưa học',
      title: 'Chưa học',
      accent: 'from-amber-400/30 to-orange-500/10',
      badgeCls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
    },
    {
      status: 'Đang học',
      title: 'Đang học',
      accent: 'from-blue-400/30 to-indigo-500/10',
      badgeCls: 'bg-blue-500/15 text-blue-700 dark:text-blue-300',
    },
    {
      status: 'Finish',
      title: 'Hoàn thành',
      accent: 'from-emerald-400/30 to-teal-500/10',
      badgeCls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header & Controls Glass Panel */}
      <section className="glass-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-[var(--text-primary)]">
              Kho bài giảng
              <span className="rounded-full bg-blue-500/15 px-2.5 py-0.5 text-xs font-bold text-blue-700 dark:text-blue-300">
                {filtered.length} / {lessons.length}
              </span>
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Quản lý toàn bộ bài giảng lý thuyết, thực tập (TT.), Docs – Minmin và chu kỳ ôn tập SRS.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Table / Kanban Switcher */}
            <div className="glass-tile flex items-center gap-1 rounded-full p-1">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  viewMode === 'table'
                    ? 'seg-active'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <TableIcon size={14} />
                Bảng
              </button>
              <button
                type="button"
                onClick={() => setViewMode('kanban')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  viewMode === 'kanban'
                    ? 'seg-active'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Kanban size={14} />
                Kanban
              </button>
            </div>

            <button
              type="button"
              onClick={() => onNewLesson(groupFilter || (subject !== 'Tất cả môn' ? subject : undefined))}
              className="btn-liquid-primary !py-2 !text-xs"
            >
              <Plus size={15} />
              Thêm bài học
            </button>
          </div>
        </div>

        {/* Search & Dropdowns */}
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="glass-input flex items-center gap-2.5 !py-0 md:col-span-5">
            <Search size={16} className="shrink-0 text-[var(--text-secondary)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm tên bài học, môn học, ghi chú..."
              className="w-full bg-transparent py-2.5 text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
            />
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Lọc môn học"
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value);
                onClearGroupFilter();
              }}
              className="glass-input !text-sm"
            >
              <option value="Tất cả môn">Tất cả môn học</option>
              {subjects.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Lọc ưu tiên"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as 'all' | LessonPriority)}
              className="glass-input !text-sm"
            >
              <option value="all">Mọi ưu tiên</option>
              <option value="high">Ưu tiên cao</option>
              <option value="medium">Trung bình</option>
              <option value="low">Thấp</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Sắp xếp"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="glass-input !text-sm"
            >
              <option value="default">Sắp xếp: Mặc định</option>
              <option value="priority">Ưu tiên cao nhất</option>
              <option value="progress-desc">Tiến độ cao → thấp</option>
              <option value="progress-asc">Tiến độ thấp → cao</option>
            </select>
          </div>
        </div>

        {/* Status Pills */}
        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <span className="mr-1 inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-muted)]">
            <ListFilter size={13} />
            Lọc nhanh:
          </span>
          {(
            [
              { key: 'Tất cả', count: counts.all },
              { key: 'Cần học', count: counts.todo },
              { key: 'Đang học', count: counts.studying },
              { key: 'Hoàn thành', count: counts.done },
              { key: 'Quá hạn', count: counts.overdue },
              { key: 'Ôn SRS', count: counts.srs },
            ] as Array<{ key: FilterKey; count: number }>
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setStatusFilter(item.key)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                statusFilter === item.key
                  ? 'seg-active'
                  : 'glass-tile text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span>{item.key}</span>
              <span className="rounded-full bg-black/6 px-1.5 py-0.2 text-[10.5px] dark:bg-white/10">
                {item.count}
              </span>
            </button>
          ))}
        </div>

        {/* Active Grouped Subject Banner */}
        {groupFilter && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl border border-blue-400/30 bg-blue-500/10 px-4 py-2.5 text-xs font-semibold text-blue-700 dark:text-blue-300">
            <span className="flex items-center gap-2">
              <SubjectIcon subject={groupFilter} size={15} />
              Đang lọc nhóm môn: <strong>{groupFilter}</strong> (gồm cả Lý thuyết & Thực tập TT.)
            </span>
            <button
              type="button"
              onClick={onClearGroupFilter}
              className="inline-flex items-center gap-1 rounded-full bg-white/60 px-2.5 py-1 text-[11px] hover:bg-white dark:bg-white/10 dark:hover:bg-white/20"
            >
              <X size={12} />
              Bỏ lọc
            </button>
          </div>
        )}
      </section>

      {/* Main Content: Table OR Kanban */}
      {filtered.length === 0 ? (
        <div className="glass-surface p-12 text-center">
          <p className="text-sm font-semibold text-[var(--text-secondary)]">
            Không tìm thấy bài học nào phù hợp với bộ lọc hiện tại.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSubject('Tất cả môn');
              setStatusFilter('Tất cả');
              setPriorityFilter('all');
              onClearGroupFilter();
            }}
            className="btn-liquid-glass mt-4 !text-xs"
          >
            Xóa toàn bộ bộ lọc
          </button>
        </div>
      ) : viewMode === 'table' ? (
        <section className="glass-surface overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[var(--glass-border-subtle)] bg-white/30 text-[11px] font-bold tracking-wider text-[var(--text-muted)] uppercase dark:bg-white/5">
                  <th className="py-3.5 pr-3 pl-5">Bài học & Môn</th>
                  <th className="px-3 py-3.5">Trạng thái</th>
                  <th className="px-3 py-3.5">Tiến độ</th>
                  <th className="px-3 py-3.5">Lịch ôn SRS / Mốc 7d</th>
                  <th className="px-3 py-3.5 text-center">Docs</th>
                  <th className="py-3.5 pr-5 pl-3 text-right">Thao tác nhanh</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--glass-border-subtle)]">
                {filtered.map((l) => {
                  const due7 = classicDeadline7d(l);
                  const overdue = isLessonOverdue(l, today);
                  const dueSRS = isDueForSRSReview(l, today);
                  const nextRev = getEffectiveReviewDate(l);
                  const stage = l.srsStage ?? 0;

                  return (
                    <tr
                      key={l.id}
                      className="transition-colors hover:bg-white/45 dark:hover:bg-white/6"
                    >
                      <td className="max-w-[340px] py-3.5 pr-3 pl-5">
                        <button
                          type="button"
                          onClick={() => onOpenLesson(l)}
                          className="block text-left text-sm font-bold whitespace-pre-line text-[var(--text-primary)] transition hover:text-blue-600 dark:hover:text-blue-400"
                        >
                          {l.title}
                        </button>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold hue-${subjectHue(l.subject)}`}
                          >
                            <SubjectIcon subject={l.subject} size={11} />
                            {l.subject}
                          </span>
                          {priorityPill(l.priority)}
                          {(l.studyMinutes || 0) > 0 && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                              <Timer size={11} />
                              {l.studyMinutes}p
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-3 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${
                            l.status === 'Finish'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : l.status === 'Đang học'
                              ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300'
                              : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {l.status === 'Finish' && <Check size={12} />}
                          {statusLabel(l.status)}
                        </span>
                      </td>

                      <td className="px-3 py-3.5">
                        <div className="flex w-28 items-center gap-2">
                          <div className="liquid-progress-track !h-2 flex-1">
                            <div
                              className="liquid-progress-fill"
                              style={{ width: `${l.progress}%` }}
                            />
                          </div>
                          <span className="w-9 text-right text-xs font-bold text-[var(--text-secondary)]">
                            {l.progress}%
                          </span>
                        </div>
                      </td>

                      <td className="px-3 py-3.5 text-xs whitespace-nowrap">
                        <div
                          className={`font-semibold ${
                            overdue || dueSRS
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {nextRev ? formatDateVN(nextRev) : due7 ? formatDateVN(due7) : 'Chưa đặt'}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                          <span>Học: {formatDateVN(l.studyDate)}</span>
                          {stage > 0 && (
                            <span className="rounded bg-indigo-500/12 px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap text-indigo-600 dark:text-indigo-300">
                              SRS {stage}/{SRS_INTERVALS.length}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-3 py-3.5 text-center">
                        <button
                          type="button"
                          onClick={() => onQuickSaveLesson({ ...l, docs: !l.docs })}
                          title={`Docs - Minmin: ${l.docs ? 'Đã xong' : 'Chưa xong'}`}
                          className={`inline-flex h-8 w-8 items-center justify-center rounded-xl border transition ${
                            l.docs
                              ? 'border-emerald-500/40 bg-emerald-500/18 text-emerald-600 dark:text-emerald-300'
                              : 'border-[var(--glass-border-subtle)] bg-white/30 text-[var(--text-muted)] hover:border-blue-400 dark:bg-white/5'
                          }`}
                        >
                          <FileCheck2 size={15} />
                        </button>
                      </td>

                      <td className="py-3.5 pr-5 pl-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                          {dueSRS && (
                            <button
                              type="button"
                              onClick={() => onReviewDone(l)}
                              className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap text-emerald-700 transition hover:bg-emerald-500/25 dark:text-emerald-300"
                              title="Xác nhận ôn xong vòng SRS này"
                            >
                              <BrainCircuit size={12} />
                              Ôn ✓
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onStartPomodoroForLesson(l)}
                            className="btn-liquid-glass !px-2.5 !py-1.5 !text-[11px] whitespace-nowrap"
                            title="Bắt đầu đồng hồ Pomodoro cho bài này"
                          >
                            <Play size={11} />
                            Focus
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="border-t border-[var(--glass-border-subtle)] px-5 py-3 text-xs text-[var(--text-muted)]">
            Mẹo: Bấm vào tên bài học để mở chi tiết, xem video YouTube nhúng, ghi chú & điều chỉnh tiến độ.
          </div>
        </section>
      ) : (
        /* Kanban Board View */
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {kanbanColumns.map((col) => {
            const colLessons = filtered.filter((l) => l.status === col.status);
            return (
              <div
                key={col.status}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDropColumn(col.status)}
                className="glass-surface flex min-h-[420px] flex-col p-4"
              >
                <div
                  className={`flex items-center justify-between rounded-2xl bg-gradient-to-r ${col.accent} px-3.5 py-2.5`}
                >
                  <span className="text-sm font-extrabold text-[var(--text-primary)]">
                    {col.title}
                  </span>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${col.badgeCls}`}>
                    {colLessons.length}
                  </span>
                </div>

                <div className="mt-3.5 flex flex-1 flex-col gap-3">
                  {colLessons.length === 0 ? (
                    <div className="flex flex-1 items-center justify-center rounded-2xl border border-dashed border-[var(--glass-border-subtle)] p-6 text-center text-xs text-[var(--text-muted)]">
                      Kéo thả bài học vào cột này
                    </div>
                  ) : (
                    colLessons.map((l) => {
                      const overdue = isLessonOverdue(l, today);
                      return (
                        <article
                          key={l.id}
                          draggable
                          onDragStart={() => setDragId(l.id)}
                          onDragEnd={() => setDragId(null)}
                          className="glass-tile cursor-grab p-3.5 active:cursor-grabbing"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold hue-${subjectHue(l.subject)}`}
                            >
                              <SubjectIcon subject={l.subject} size={11} />
                              {l.subject}
                            </span>
                            {priorityPill(l.priority)}
                          </div>

                          <button
                            type="button"
                            onClick={() => onOpenLesson(l)}
                            className="mt-2 block text-left text-sm font-bold whitespace-pre-line text-[var(--text-primary)] hover:text-blue-600 dark:hover:text-blue-400"
                          >
                            {l.title}
                          </button>

                          <div className="mt-2.5 flex items-center gap-2">
                            <div className="liquid-progress-track !h-1.5 flex-1">
                              <div
                                className="liquid-progress-fill"
                                style={{ width: `${l.progress}%` }}
                              />
                            </div>
                            <span className="text-[11px] font-bold text-[var(--text-secondary)]">
                              {l.progress}%
                            </span>
                          </div>

                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--glass-border-subtle)] pt-2.5 text-[11px] text-[var(--text-muted)]">
                            <span
                              className={`inline-flex items-center gap-1 ${
                                overdue ? 'font-bold text-amber-600 dark:text-amber-400' : ''
                              }`}
                            >
                              <Clock3 size={11} />
                              {l.studyDate ? formatDateVN(l.studyDate) : 'Chưa đặt ngày'}
                            </span>

                            <div className="flex items-center gap-1">
                              {col.status !== 'Đang học' && (
                                <button
                                  type="button"
                                  onClick={() => moveLessonToStatus(l, 'Đang học')}
                                  className="rounded-full bg-blue-500/12 px-2 py-0.5 text-[10.5px] font-bold text-blue-700 hover:bg-blue-500/22 dark:text-blue-300"
                                >
                                  Đang học
                                </button>
                              )}
                              {col.status !== 'Finish' && (
                                <button
                                  type="button"
                                  onClick={() => moveLessonToStatus(l, 'Finish')}
                                  className="rounded-full bg-emerald-500/14 px-2 py-0.5 text-[10.5px] font-bold text-emerald-700 hover:bg-emerald-500/24 dark:text-emerald-300"
                                >
                                  Xong ✓
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onStartPomodoroForLesson(l)}
                                className="rounded-full bg-indigo-500/14 p-1 text-indigo-600 hover:bg-indigo-500/24 dark:text-indigo-300"
                                title="Focus Pomodoro"
                              >
                                <Play size={10} />
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}
