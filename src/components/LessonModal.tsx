import { useState, type CSSProperties } from 'react';
import {
  ArrowUpRight,
  BrainCircuit,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronLeft,
  Clock3,
  FileText,
  Link as LinkIcon,
  NotebookPen,
  Pencil,
  Play,
  Plus,
  Save,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import type { Lesson, LessonPriority, LessonStatus } from '@/lib/types';
import {
  SRS_INTERVALS,
  STATUSES,
  advanceSRSStage,
  classicDeadline7d,
  extractUrls,
  extractYouTubeId,
  formatDateVN,
  getEffectiveReviewDate,
  isLessonOverdue,
  isPractical,
  priorityLabel,
  statusLabel,
  subjectGroup,
  subjectHue,
  todayISO,
  withProgress,
} from '@/lib/study-utils';
import { SubjectIcon } from './SubjectIcon';

interface LessonModalProps {
  lesson: Lesson;
  existing: boolean;
  subjects: string[];
  onSave: (lesson: Lesson) => void;
  onDelete: (id: string) => void;
  onStartPomodoro: (lesson: Lesson) => void;
  onClose: () => void;
}

export function LessonModal({
  lesson: initialLesson,
  existing,
  subjects,
  onSave,
  onDelete,
  onStartPomodoro,
  onClose,
}: LessonModalProps) {
  const [lesson, setLesson] = useState<Lesson>(initialLesson);
  const [mode, setMode] = useState<'detail' | 'form'>(existing ? 'detail' : 'form');
  const [customSubject, setCustomSubject] = useState(false);
  const [previewVideoId, setPreviewVideoId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const today = todayISO();
  const due7 = classicDeadline7d(lesson);
  const late = isLessonOverdue(lesson, today);
  const nextSRS = getEffectiveReviewDate(lesson);
  const links = extractUrls(lesson.links);
  const hue = subjectHue(lesson.subject);
  const stage = lesson.srsStage ?? 0;

  const patch = (partial: Partial<Lesson>) => setLesson((prev) => ({ ...prev, ...partial }));

  const handleProgress = (value: number) => {
    setLesson((prev) => withProgress(prev, value, today));
  };

  const handleStatusChange = (status: LessonStatus) => {
    if (status === 'Finish') {
      setLesson((prev) => withProgress(prev, 100, today));
    } else if (status === 'Chưa học') {
      setLesson((prev) => withProgress(prev, 0, today));
    } else {
      setLesson((prev) => ({
        ...prev,
        status: 'Đang học',
        progress: prev.progress === 100 || prev.progress === 0 ? 35 : prev.progress,
        completedDate: '',
      }));
    }
  };

  const handleAdvanceSRS = () => {
    setLesson((prev) => advanceSRSStage(prev, today));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lesson.title.trim() || !lesson.subject.trim()) return;
    onSave({
      ...lesson,
      title: lesson.title.trim(),
      subject: lesson.subject.trim(),
    });
  };

  return (
    <div className="glass-backdrop" onClick={onClose}>
      <div
        className={`glass-strong animate-pop-in max-h-[92vh] w-full overflow-y-auto ${
          mode === 'detail' ? 'max-w-4xl' : 'max-w-2xl'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {mode === 'detail' ? (
          <form onSubmit={handleSubmit}>
            {/* Tinted Liquid Hero */}
            <div className="relative border-b border-[var(--glass-border-subtle)] bg-gradient-to-br from-sky-500/12 via-transparent to-teal-400/10 p-6 sm:p-7">
              <button
                type="button"
                onClick={onClose}
                className="btn-liquid-glass absolute top-4 right-4 !h-9 !w-9 !p-0"
                aria-label="Đóng"
              >
                <X size={16} />
              </button>

              <div className="flex items-center gap-3.5 pr-10">
                <span
                  className={`flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl shadow-sm hue-${hue}`}
                >
                  <SubjectIcon subject={lesson.subject} size={26} />
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold tracking-wide text-[var(--text-secondary)]">
                      {subjectGroup(lesson.subject)}
                    </span>
                    <span className="rounded-full bg-black/5 px-2.5 py-0.5 text-xs font-semibold text-[var(--text-secondary)] dark:bg-white/10">
                      {isPractical(lesson.subject) ? 'Thực tập (TT.)' : 'Lý thuyết'}
                    </span>
                    <span className="rounded-full bg-sky-500/16 px-2.5 py-0.5 text-xs font-bold text-sky-900 dark:text-sky-200">
                      {priorityLabel(lesson.priority)}
                    </span>
                  </div>
                  <h2 className="mt-1.5 text-xl font-extrabold leading-snug whitespace-pre-line text-[var(--text-primary)] sm:text-2xl">
                    {lesson.title}
                  </h2>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                      lesson.status === 'Finish'
                        ? 'bg-emerald-500/16 text-emerald-900 dark:text-emerald-200'
                        : lesson.status === 'Đang học'
                        ? 'bg-blue-500/16 text-blue-900 dark:text-sky-200'
                        : 'bg-amber-500/18 text-amber-900 dark:text-amber-200'
                    }`}
                  >
                    {lesson.status === 'Finish' ? <Check size={13} /> : <Clock3 size={13} />}
                    {statusLabel(lesson.status)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onSave(lesson);
                      onStartPomodoro(lesson);
                    }}
                    className="btn-liquid-glass !px-3 !py-1 !text-xs"
                  >
                    <Play size={12} />
                    Học Pomodoro ({lesson.studyMinutes || 0}p đã học)
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setMode('form')}
                  className="btn-liquid-glass !px-3.5 !py-1.5 !text-xs"
                >
                  <Pencil size={13} />
                  Chỉnh sửa thông tin
                </button>
              </div>
            </div>

            {/* 3-column Dates Bar (Hairline divided, no nested boxes) */}
            <div className="grid grid-cols-1 divide-y divide-[var(--glass-border-subtle)] border-b border-[var(--glass-border-subtle)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              <div className="flex items-center gap-3 px-6 py-4">
                <CalendarDays size={18} className="shrink-0 text-blue-700 dark:text-sky-400" />
                <div>
                  <div className="text-xs text-[var(--text-muted)]">Ngày học</div>
                  <div className="text-xs font-bold text-[var(--text-primary)]">
                    {formatDateVN(lesson.studyDate)}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3 px-6 py-4">
                <Clock3
                  size={18}
                  className={`shrink-0 ${
                    late ? 'text-amber-800 dark:text-amber-300' : 'text-teal-700 dark:text-teal-300'
                  }`}
                />
                <div>
                  <div className="text-xs text-[var(--text-muted)]">Mốc 7 ngày / SRS kế tiếp</div>
                  <div
                    className={`text-xs font-bold ${
                      late ? 'text-amber-800 dark:text-amber-300' : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {formatDateVN(nextSRS || due7)}
                    {late ? ' · Quá mốc' : ''}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3 px-6 py-4">
                <CheckCheck size={18} className="shrink-0 text-emerald-800 dark:text-emerald-300" />
                <div>
                  <div className="text-xs text-[var(--text-muted)]">Ngày hoàn thành</div>
                  <div className="text-xs font-bold text-[var(--text-primary)]">
                    {lesson.completedDate
                      ? formatDateVN(lesson.completedDate)
                      : lesson.status === 'Finish'
                      ? 'Đã xong (chưa ghi ngày)'
                      : 'Chưa hoàn thành'}
                  </div>
                </div>
              </div>
            </div>

            {/* Main 2-column Body */}
            <div className="grid grid-cols-1 gap-6 p-6 md:grid-cols-12">
              {/* Left Column: Resources + SRS Track + Notes */}
              <div className="space-y-6 md:col-span-7">
                {/* Resources & Inline YouTube Preview */}
                <section>
                  <div className="flex items-center justify-between">
                    <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
                      <LinkIcon size={16} className="text-blue-700 dark:text-sky-400" />
                      Tài liệu & Video bài giảng
                    </h3>
                    <span className="text-xs text-[var(--text-muted)]">{links.length} liên kết</span>
                  </div>

                  {links.length > 0 ? (
                    <div className="mt-2.5 divide-y divide-[var(--glass-border-subtle)]">
                      {links.map((url, idx) => {
                        let host = 'Tài liệu';
                        try {
                          host = new URL(url).hostname.replace(/^www\./, '');
                        } catch {
                          // fallback
                        }
                        const ytId = extractYouTubeId(url);
                        return (
                          <div key={idx} className="py-3 first:pt-1">
                            <div className="flex items-center justify-between gap-3">
                              <a
                                href={url}
                                target="_blank"
                                rel="noreferrer"
                                className="flex min-w-0 flex-1 items-center gap-3"
                              >
                                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-500/14 text-blue-800 dark:text-sky-300">
                                  {ytId ? <Video size={18} /> : <FileText size={18} />}
                                </span>
                                <div className="min-w-0">
                                  <div className="truncate text-sm font-bold text-[var(--text-primary)] hover:text-blue-700 dark:hover:text-sky-300">
                                    {ytId
                                      ? `Video bài giảng ${links.length > 1 ? idx + 1 : ''}`
                                      : `Tài liệu ${links.length > 1 ? idx + 1 : ''}`}
                                  </div>
                                  <div className="truncate text-xs text-[var(--text-muted)]">
                                    {host}
                                  </div>
                                </div>
                              </a>
                              <div className="flex shrink-0 items-center gap-1.5">
                                {ytId && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPreviewVideoId((cur) => (cur === ytId ? null : ytId))
                                    }
                                    className="rounded-full bg-rose-500/14 px-3 py-1 text-xs font-bold text-rose-800 transition hover:bg-rose-500/24 dark:text-rose-200"
                                  >
                                    {previewVideoId === ytId ? 'Ẩn video' : 'Xem ngay'}
                                  </button>
                                )}
                                <a
                                  href={url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="rounded-full bg-black/5 p-1.5 text-[var(--text-secondary)] hover:text-blue-700 dark:bg-white/10"
                                  title="Mở tab mới"
                                >
                                  <ArrowUpRight size={14} />
                                </a>
                              </div>
                            </div>

                            {ytId && previewVideoId === ytId && (
                              <div className="mt-3 overflow-hidden rounded-xl bg-black">
                                <iframe
                                  className="aspect-video w-full"
                                  src={`https://www.youtube.com/embed/${ytId}`}
                                  title="YouTube lecture preview"
                                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                  allowFullScreen
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="mt-3 rounded-2xl border border-dashed border-[var(--glass-border-subtle)] p-5 text-center">
                      <FileText size={22} className="mx-auto text-[var(--text-muted)]" />
                      <p className="mt-2 text-xs text-[var(--text-secondary)]">
                        {lesson.links || 'Chưa có liên kết bài giảng đính kèm.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => setMode('form')}
                        className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-blue-800 dark:text-sky-300"
                      >
                        <Plus size={13} />
                        Thêm liên kết tài liệu
                      </button>
                    </div>
                  )}
                </section>

                {/* Spaced Repetition Progress */}
                <section className="border-t border-[var(--glass-border-subtle)] pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
                      <BrainCircuit size={16} className="text-cyan-800 dark:text-cyan-300" />
                      Chu kỳ Ôn tập ngắt quãng (SRS)
                    </h3>
                    {stage < SRS_INTERVALS.length ? (
                      <button
                        type="button"
                        onClick={handleAdvanceSRS}
                        className="rounded-full bg-emerald-500/16 px-3 py-1 text-xs font-bold text-emerald-900 transition hover:bg-emerald-500/26 dark:text-emerald-200"
                      >
                        Đã ôn vòng {stage + 1} ✓
                      </button>
                    ) : (
                      <span className="rounded-full bg-emerald-500/16 px-2.5 py-0.5 text-xs font-bold text-emerald-900 dark:text-emerald-200">
                        Đã ghi nhớ vững!
                      </span>
                    )}
                  </div>
                  <div className="mt-3 grid grid-cols-5 gap-2">
                    {SRS_INTERVALS.map((days, idx) => {
                      const passed = idx < stage;
                      const current = idx === stage;
                      return (
                        <div
                          key={days}
                          className={`rounded-xl px-2 py-2 text-center text-xs transition ${
                            passed
                              ? 'bg-emerald-500/16 font-bold text-emerald-900 dark:text-emerald-200'
                              : current
                              ? 'bg-blue-500/16 font-bold text-blue-900 dark:text-sky-200'
                              : 'bg-black/5 text-[var(--text-muted)] dark:bg-white/6'
                          }`}
                        >
                          <div>+{days}d</div>
                          <div className="mt-0.5 text-xs">
                            {passed ? 'Xong' : current ? 'Tới hạn' : `V${idx + 1}`}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* Notes */}
                <section className="border-t border-[var(--glass-border-subtle)] pt-5">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
                    <NotebookPen size={16} className="text-teal-700 dark:text-teal-300" />
                    Ghi chú học tập của bạn
                  </h3>
                  <textarea
                    rows={5}
                    className="glass-input mt-2.5 resize-y leading-relaxed"
                    placeholder="Điểm trọng tâm thầy cô nhắc, mẹo nhớ triệu chứng, phần cần cày MinMin..."
                    value={lesson.note}
                    onChange={(e) => patch({ note: e.target.value })}
                  />
                </section>
              </div>

              {/* Right Column: Progress Ring & Quick Learning Controls (Vertical hairline divider) */}
              <div className="flex flex-col justify-between border-t border-[var(--glass-border-subtle)] pt-5 md:col-span-5 md:border-t-0 md:border-l md:pt-0 md:pl-6">
                <div>
                  <div
                    className="mx-auto flex h-32 w-32 items-center justify-center rounded-full p-2.5 shadow-inner"
                    style={
                      {
                        background: `conic-gradient(#0b5ed7 ${lesson.progress}%, rgba(110,142,184,0.22) 0)`,
                      } as CSSProperties
                    }
                  >
                    <div className="flex h-full w-full flex-col items-center justify-center rounded-full bg-[var(--bg-base)] shadow-sm">
                      <span className="text-2xl font-extrabold text-[var(--text-primary)]">
                        {lesson.progress}%
                      </span>
                      <span className="text-xs font-medium text-[var(--text-muted)]">
                        tiến độ
                      </span>
                    </div>
                  </div>

                  <div className="mt-5 space-y-4">
                    <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                      Trạng thái bài học
                      <select
                        value={lesson.status}
                        onChange={(e) => handleStatusChange(e.target.value as LessonStatus)}
                        className="glass-input mt-1.5 !text-sm"
                      >
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {statusLabel(s)}
                          </option>
                        ))}
                      </select>
                    </label>

                    <div>
                      <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)]">
                        <span>Mức độ nắm bài</span>
                        <span className="text-blue-800 dark:text-sky-300">{lesson.progress}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={lesson.progress}
                        onChange={(e) => handleProgress(Number(e.target.value))}
                        className="liquid-slider mt-2.5"
                      />
                      <div className="mt-2.5 flex justify-between gap-1">
                        {[0, 25, 50, 75, 100].map((v) => (
                          <button
                            key={v}
                            type="button"
                            onClick={() => handleProgress(v)}
                            className={`rounded-lg px-2 py-1 text-xs font-bold transition ${
                              lesson.progress === v
                                ? 'bg-blue-700 text-white'
                                : 'bg-black/5 text-[var(--text-secondary)] hover:bg-black/10 dark:bg-white/10'
                            }`}
                          >
                            {v}%
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="flex cursor-pointer items-center gap-3 border-t border-[var(--glass-border-subtle)] pt-4">
                      <input
                        type="checkbox"
                        checked={lesson.docs}
                        onChange={(e) => patch({ docs: e.target.checked })}
                        className="h-4 w-4 accent-emerald-700"
                      />
                      <div>
                        <div className="text-xs font-bold text-[var(--text-primary)]">
                          Docs – Minmin
                        </div>
                        <div className="text-xs text-[var(--text-muted)]">
                          Đã làm tài liệu & rà câu hỏi ôn tập
                        </div>
                      </div>
                    </label>
                  </div>
                </div>

                {lesson.status !== 'Finish' && (
                  <button
                    type="button"
                    onClick={() => handleProgress(100)}
                    className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500/16 py-2.5 text-xs font-bold text-emerald-900 transition hover:bg-emerald-500/26 dark:text-emerald-200"
                  >
                    <CheckCheck size={16} />
                    Đánh dấu hoàn thành 100%
                  </button>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--glass-border-subtle)] px-6 py-4">
              {existing ? (
                confirmDelete ? (
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-rose-800 dark:text-rose-300">
                      Xác nhận xóa bài này?
                    </span>
                    <button
                      type="button"
                      onClick={() => onDelete(lesson.id)}
                      className="rounded-full bg-rose-700 px-3 py-1 text-xs font-bold text-white"
                    >
                      Xóa luôn
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="text-xs text-[var(--text-muted)] underline"
                    >
                      Hủy
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-800 hover:underline dark:text-rose-300"
                  >
                    <Trash2 size={14} />
                    Xóa bài học
                  </button>
                )
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2.5">
                <button type="button" onClick={onClose} className="btn-liquid-glass !text-xs">
                  Đóng
                </button>
                <button type="submit" className="btn-liquid-primary !text-xs">
                  <Save size={15} />
                  Lưu thay đổi
                </button>
              </div>
            </div>
          </form>
        ) : (
          /* Edit / Create Form View */
          <form onSubmit={handleSubmit}>
            <div className="relative border-b border-[var(--glass-border-subtle)] p-6">
              <button
                type="button"
                onClick={onClose}
                className="btn-liquid-glass absolute top-4 right-4 !h-9 !w-9 !p-0"
                aria-label="Đóng"
              >
                <X size={16} />
              </button>

              {existing && (
                <button
                  type="button"
                  onClick={() => setMode('detail')}
                  className="mb-3 inline-flex items-center gap-1 text-xs font-bold text-blue-800 hover:underline dark:text-sky-300"
                >
                  <ChevronLeft size={14} />
                  Quay lại chi tiết bài học
                </button>
              )}

              <div className="flex items-center gap-3">
                <span className={`flex h-11 w-11 items-center justify-center rounded-2xl hue-${hue}`}>
                  <SubjectIcon subject={lesson.subject} size={22} />
                </span>
                <div>
                  <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
                    {existing ? 'Chỉnh sửa thông tin bài học' : 'Thêm bài học mới'}
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Cập nhật tên bài, môn học, độ ưu tiên, lịch học và liên kết tài liệu.
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-4 p-6">
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Tên bài học *
                <input
                  required
                  maxLength={500}
                  className="glass-input mt-1.5"
                  placeholder="Ví dụ: 7. Thuốc kháng sinh nhóm Beta-lactam"
                  value={lesson.title}
                  onChange={(e) => patch({ title: e.target.value })}
                />
              </label>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                  Môn học *
                  <select
                    className="glass-input mt-1.5"
                    value={customSubject ? '__new' : lesson.subject}
                    onChange={(e) => {
                      if (e.target.value === '__new') {
                        setCustomSubject(true);
                        patch({ subject: '' });
                      } else {
                        setCustomSubject(false);
                        patch({ subject: e.target.value });
                      }
                    }}
                  >
                    {[
                      ...new Set([
                        ...subjects,
                        ...(lesson.subject && !customSubject ? [lesson.subject] : []),
                      ]),
                    ].map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                    <option value="__new">+ Thêm môn học mới...</option>
                  </select>
                  {customSubject && (
                    <input
                      required
                      maxLength={200}
                      className="glass-input mt-2"
                      placeholder="Nhập tên môn mới (ví dụ: TT. Nội cơ sở)"
                      value={lesson.subject}
                      onChange={(e) => patch({ subject: e.target.value })}
                    />
                  )}
                </label>

                <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                  Độ ưu tiên
                  <select
                    className="glass-input mt-1.5"
                    value={lesson.priority || 'medium'}
                    onChange={(e) => patch({ priority: e.target.value as LessonPriority })}
                  >
                    <option value="high">Ưu tiên cao (trọng tâm thi)</option>
                    <option value="medium">Trung bình</option>
                    <option value="low">Thấp</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                  Trạng thái
                  <select
                    className="glass-input mt-1.5"
                    value={lesson.status}
                    onChange={(e) => handleStatusChange(e.target.value as LessonStatus)}
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {statusLabel(s)}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                  Ngày học
                  <input
                    type="date"
                    className="glass-input mt-1.5"
                    value={lesson.studyDate}
                    onChange={(e) => patch({ studyDate: e.target.value })}
                  />
                </label>

                <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                  Ngày hoàn thành
                  <input
                    type="date"
                    disabled={lesson.status !== 'Finish'}
                    className="glass-input mt-1.5 disabled:opacity-50"
                    value={lesson.completedDate}
                    onChange={(e) => patch({ completedDate: e.target.value })}
                  />
                </label>
              </div>

              <div className="border-t border-[var(--glass-border-subtle)] pt-3">
                <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)]">
                  <span>Tiến độ hoàn thành</span>
                  <span className="text-blue-800 dark:text-sky-300">{lesson.progress}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={lesson.progress}
                  onChange={(e) => handleProgress(Number(e.target.value))}
                  className="liquid-slider mt-2"
                />
              </div>

              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Liên kết video / tài liệu (mỗi link một dòng)
                <textarea
                  rows={3}
                  className="glass-input mt-1.5"
                  placeholder="https://www.youtube.com/watch?v=..."
                  value={lesson.links}
                  onChange={(e) => patch({ links: e.target.value })}
                />
              </label>

              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Ghi chú
                <textarea
                  rows={3}
                  className="glass-input mt-1.5"
                  placeholder="Ghi chú bài giảng, slide cần đọc kỹ..."
                  value={lesson.note}
                  onChange={(e) => patch({ note: e.target.value })}
                />
              </label>

              <label className="flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={lesson.docs}
                  onChange={(e) => patch({ docs: e.target.checked })}
                  className="h-4 w-4 accent-emerald-700"
                />
                <span>Đã hoàn thành tài liệu Docs – Minmin</span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-[var(--glass-border-subtle)] px-6 py-4">
              <button type="button" onClick={onClose} className="btn-liquid-glass !text-xs">
                Hủy
              </button>
              <button type="submit" className="btn-liquid-primary !text-xs">
                <Save size={15} />
                {existing ? 'Lưu thay đổi' : 'Thêm bài học'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
