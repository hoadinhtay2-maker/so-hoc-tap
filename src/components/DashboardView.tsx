import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowUpRight,
  BarChart3,
  BookOpenCheck,
  BrainCircuit,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Flame,
  GraduationCap,
  ImagePlus,
  LayoutGrid,
  MapPin,
  Play,
  Plus,
  Quote,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Target,
  Timer,
} from 'lucide-react';
import type { Lesson, StudyEvent, StudyGoals, StudySessionLog } from '@/lib/types';
import {
  SRS_INTERVALS,
  addDaysISO,
  computeGroupProgress,
  computeStudyStreak,
  diffDaysISO,
  formatDateVN,
  formatShortDateVN,
  getEffectiveReviewDate,
  isDueForSRSReview,
  isLessonOverdue,
  todayISO,
} from '@/lib/study-utils';
import { getDailyQuote } from '@/data/quotes';
import { SubjectIcon } from './SubjectIcon';

interface DashboardViewProps {
  semesterLabel: string;
  isArchivePreview?: boolean;
  heroCoverUrl?: string;
  lessons: Lesson[];
  events: StudyEvent[];
  sessions: StudySessionLog[];
  goals: StudyGoals;
  onUpdateGoals: (goals: StudyGoals) => void;
  onUpdateHeroCover: (dataUrl?: string) => void;
  onOpenLesson: (lesson: Lesson) => void;
  onReviewDone: (lesson: Lesson) => void;
  onStartPomodoroForLesson: (lesson?: Lesson) => void;
  onJumpToSubject: (groupName: string) => void;
  onJumpToTab: (tab: 'lessons' | 'calendar' | 'guides') => void;
  onAddEventClick: () => void;
  onOpenSemesterModal: () => void;
  onNewLessonClick: () => void;
}

function RadialGoalRing({
  value,
  target,
  label,
  unit,
  gradientId,
  fromColor,
  toColor,
}: {
  value: number;
  target: number;
  label: string;
  unit: string;
  gradientId: string;
  fromColor: string;
  toColor: string;
}) {
  const pct = target > 0 ? Math.min(100, Math.round((value / target) * 100)) : 0;
  const r = 38;
  const circumference = 2 * Math.PI * r;
  const strokeDashoffset = circumference - (pct / 100) * circumference;

  return (
    <div className="flex flex-col items-center justify-center px-3 py-2 text-center">
      <div className="relative h-24 w-24">
        <svg className="h-full w-full -rotate-90" viewBox="0 0 96 96">
          <defs>
            <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={fromColor} />
              <stop offset="100%" stopColor={toColor} />
            </linearGradient>
          </defs>
          <circle
            cx="48"
            cy="48"
            r={r}
            fill="none"
            stroke="rgba(110, 142, 184, 0.22)"
            strokeWidth="8"
          />
          <circle
            cx="48"
            cy="48"
            r={r}
            fill="none"
            stroke={`url(#${gradientId})`}
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            style={{ transition: 'stroke-dashoffset 0.6s cubic-bezier(0.22,1,0.36,1)' }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-lg font-extrabold tracking-tight text-[var(--text-primary)]">
            {pct}%
          </span>
        </div>
      </div>
      <div className="mt-2.5 text-xs font-bold text-[var(--text-primary)]">{label}</div>
      <div className="mt-0.5 text-xs text-[var(--text-muted)]">
        {value} / {target} {unit}
      </div>
    </div>
  );
}

function parseEventDateTime(dateISO: string, timeHHMM?: string): Date {
  const [y, m, d] = dateISO.split('-').map(Number);
  const [hh, mm] = (timeHHMM || '07:30').split(':').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, Number.isNaN(hh) ? 7 : hh, Number.isNaN(mm) ? 30 : mm, 0);
}

function formatCountdownToEvent(ev: StudyEvent, now: Date): { label: string; isLive: boolean } {
  const start = parseEventDateTime(ev.date, ev.time || '07:30');
  const end = parseEventDateTime(
    ev.date,
    ev.endTime || (ev.time ? `${Math.min(23, Number(ev.time.split(':')[0]) + 1)}:30` : '09:10')
  );

  if (now >= start && now <= end) {
    return { label: 'Đang diễn ra ngay lúc này', isLive: true };
  }

  const diffMs = start.getTime() - now.getTime();
  if (diffMs <= 0) {
    return { label: 'Sắp tới', isLive: false };
  }

  const totalMins = Math.round(diffMs / 60000);
  if (totalMins < 60) {
    return { label: `Còn ${totalMins} phút nữa`, isLive: false };
  }
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours < 24) {
    return { label: mins > 0 ? `Còn ${hours} giờ ${mins} phút` : `Còn ${hours} giờ nữa`, isLive: false };
  }
  const days = Math.floor(hours / 24);
  if (days === 1) {
    return { label: `Ngày mai · ${ev.time || '07:30'}`, isLive: false };
  }
  return { label: `Còn ${days} ngày · ${formatShortDateVN(ev.date)}`, isLive: false };
}

function shortAxisLabel(label: string, max = 22): string {
  if (label.length <= max) return label;
  return `${label.slice(0, max - 1).trim()}…`;
}

function compressCoverImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc ảnh.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Định dạng ảnh không hợp lệ.'));
      img.onload = () => {
        const maxW = 1600;
        const scale = Math.min(1, maxW / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function DashboardView({
  semesterLabel,
  isArchivePreview = false,
  heroCoverUrl,
  lessons,
  events,
  sessions,
  goals,
  onUpdateGoals,
  onUpdateHeroCover,
  onOpenLesson,
  onReviewDone,
  onStartPomodoroForLesson,
  onJumpToSubject,
  onJumpToTab,
  onAddEventClick,
  onOpenSemesterModal,
  onNewLessonClick,
}: DashboardViewProps) {
  const [chartMode, setChartMode] = useState<'semester' | 'weekly'>('semester');
  const [editingGoals, setEditingGoals] = useState(false);
  const [draftGoals, setDraftGoals] = useState<StudyGoals>(goals);
  const [quoteOffset, setQuoteOffset] = useState(0);
  const [nextUpIndex, setNextUpIndex] = useState(0);

  // Dashboard pagination: 0 = Mục tiêu & Biểu đồ, 1 = Tiến độ môn học, 2 = Ôn tập & Lịch sắp tới
  const [pageIdx, setPageIdx] = useState<0 | 1 | 2>(0);
  const [showAllPages, setShowAllPages] = useState(false);
  const [showEdgeArrows, setShowEdgeArrows] = useState(false);
  const pagerRef = useRef<HTMLElement>(null);

  // Live clock for Next-Up countdown (refreshes every 60s)
  const [now, setNow] = useState(() => new Date());
  const coverFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60000);
    return () => window.clearInterval(id);
  }, []);

  // Reveal floating edge arrows only when scrolled down into the paginated Dashboard section
  useEffect(() => {
    const checkScroll = () => {
      if (showAllPages) {
        setShowEdgeArrows(false);
        return;
      }
      const rect = pagerRef.current?.getBoundingClientRect();
      const scrolledIntoPager = Boolean(
        rect && window.scrollY > 140 && rect.top <= window.innerHeight * 0.48
      );
      setShowEdgeArrows(scrolledIntoPager);
    };

    checkScroll();
    window.addEventListener('scroll', checkScroll, { passive: true });
    window.addEventListener('resize', checkScroll);
    return () => {
      window.removeEventListener('scroll', checkScroll);
      window.removeEventListener('resize', checkScroll);
    };
  }, [showAllPages]);

  const today = todayISO();
  const weekAgo = addDaysISO(today, -6);
  const dailyQuote = useMemo(() => getDailyQuote(today, quoteOffset), [today, quoteOffset]);

  const todayDisplayVN = useMemo(() => {
    return now.toLocaleDateString('vi-VN', {
      weekday: 'long',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  }, [now]);

  const stats = useMemo(() => {
    const total = lessons.length;
    const completed = lessons.filter((l) => l.status === 'Finish').length;
    const studying = lessons.filter((l) => l.status === 'Đang học').length;
    const overdue = lessons.filter((l) => isLessonOverdue(l, today));
    const waiting = lessons.filter(
      (l) => l.status === 'Chưa học' && !isLessonOverdue(l, today)
    ).length;
    const completionPct = total ? Math.round((completed / total) * 100) : 0;

    const srsQueue = lessons
      .filter((l) => isDueForSRSReview(l, today))
      .sort((a, b) => {
        const da = getEffectiveReviewDate(a);
        const db = getEffectiveReviewDate(b);
        return da.localeCompare(db);
      });

    const completedThisWeek = lessons.filter(
      (l) => l.status === 'Finish' && l.completedDate && l.completedDate >= weekAgo
    ).length;

    const minutesThisWeek = sessions
      .filter((s) => s.date >= weekAgo)
      .reduce((sum, s) => sum + s.minutes, 0);

    const totalMinutes =
      sessions.reduce((sum, s) => sum + s.minutes, 0) +
      lessons.reduce((sum, l) => sum + (l.studyMinutes || 0), 0);

    const streak = computeStudyStreak(sessions, lessons, today);

    const nextLesson =
      overdue.find((l) => l.priority === 'high') ||
      overdue[0] ||
      lessons.find((l) => l.status === 'Đang học') ||
      lessons.find((l) => l.status !== 'Finish');

    return {
      total,
      completed,
      studying,
      waiting,
      overdue,
      completionPct,
      srsQueue,
      completedThisWeek,
      minutesThisWeek,
      totalMinutes,
      streak,
      nextLesson,
    };
  }, [lessons, sessions, today, weekAgo]);

  const groups = useMemo(() => computeGroupProgress(lessons), [lessons]);

  const donutData = useMemo(() => {
    return [
      { name: 'Hoàn thành', value: stats.completed, color: '#059669' },
      { name: 'Đang học', value: stats.studying, color: '#0284c7' },
      { name: 'Quá hạn 7 ngày', value: stats.overdue.length, color: '#d97706' },
      { name: 'Chưa học', value: stats.waiting, color: '#64748b' },
    ].filter((d) => d.value > 0);
  }, [stats]);

  const semesterChartData = useMemo(() => {
    const dateSet = new Set<string>();
    lessons.forEach((l) => {
      if (l.completedDate) dateSet.add(l.completedDate);
      else if (l.studyDate) dateSet.add(l.studyDate);
    });
    const sortedDates = [...dateSet].sort();
    if (sortedDates.length === 0) {
      return [
        { label: formatShortDateVN(today), completed: stats.completed, planned: stats.total },
      ];
    }

    let cumCompleted = 0;
    let cumStudied = 0;
    return sortedDates.map((d) => {
      const doneOnDay = lessons.filter(
        (l) => l.status === 'Finish' && (l.completedDate || l.studyDate) === d
      ).length;
      const plannedOnDay = lessons.filter(
        (l) => l.studyDate === d || (!l.studyDate && l.completedDate === d)
      ).length;
      cumCompleted += doneOnDay;
      cumStudied += plannedOnDay;
      return {
        label: formatShortDateVN(d),
        completed: cumCompleted,
        planned: Math.max(cumCompleted, cumStudied),
      };
    });
  }, [lessons, stats.completed, stats.total, today]);

  const weeklyActivityData = useMemo(() => {
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const iso = addDaysISO(today, -i);
      const mins = sessions
        .filter((s) => s.date === iso)
        .reduce((acc, s) => acc + s.minutes, 0);
      const actions =
        lessons.filter((l) => l.completedDate === iso || l.lastReviewedDate === iso).length +
        sessions.filter((s) => s.date === iso && s.type !== 'pomodoro').length;
      days.push({
        iso,
        label: formatShortDateVN(iso),
        minutes: mins,
        actions,
      });
    }
    return days;
  }, [lessons, sessions, today]);

  const upcomingEvents = useMemo(() => {
    return [...events]
      .sort((a, b) => {
        const d = a.date.localeCompare(b.date);
        if (d !== 0) return d;
        return (a.time || '00:00').localeCompare(b.time || '00:00');
      })
      .filter((e) => {
        const end = parseEventDateTime(e.date, e.endTime || e.time || '23:59');
        return end.getTime() >= now.getTime() - 30 * 60000;
      });
  }, [events, now]);

  const safeNextUpIdx =
    upcomingEvents.length > 0 ? Math.min(nextUpIndex, Math.min(upcomingEvents.length, 5) - 1) : 0;
  const nextUpEvent = upcomingEvents[safeNextUpIdx] || null;
  const nextUpCount = Math.min(upcomingEvents.length, 5);

  const streakDots = useMemo(() => {
    const arr = [];
    for (let i = 6; i >= 0; i--) {
      const iso = addDaysISO(today, -i);
      arr.push({
        iso,
        short: formatShortDateVN(iso),
        active: stats.streak.activeDays.has(iso),
      });
    }
    return arr;
  }, [stats.streak.activeDays, today]);

  const semesterGoalCount = Math.round((lessons.length * goals.semesterTargetPercent) / 100);

  const eventKindBadge = (kind: StudyEvent['kind']) => {
    if (kind === 'class') return { label: 'Lịch học', cls: 'hue-cyan', bar: 'bg-cyan-600' };
    if (kind === 'exam') return { label: 'Lịch thi', cls: 'hue-rose', bar: 'bg-rose-600' };
    if (kind === 'practical') return { label: 'Thực hành', cls: 'hue-blue', bar: 'bg-blue-600' };
    if (kind === 'deadline') return { label: 'Hạn nộp', cls: 'hue-amber', bar: 'bg-amber-600' };
    return { label: 'Ôn tập', cls: 'hue-green', bar: 'bg-emerald-600' };
  };

  async function handleCoverUpload(file?: File) {
    if (!file) return;
    try {
      const compressed = await compressCoverImage(file);
      onUpdateHeroCover(compressed);
    } catch {
      // ignore invalid file
    }
  }

  const dashboardPages = [
    { id: 0 as const, label: 'Mục tiêu & Biểu đồ', icon: BarChart3 },
    { id: 1 as const, label: `Tiến độ môn học (${groups.length})`, icon: BookOpenCheck },
    {
      id: 2 as const,
      label: `Ôn tập & Lịch (${stats.srsQueue.length + upcomingEvents.length})`,
      icon: CalendarClock,
    },
  ];

  const prevPage = () => setPageIdx((p) => (p === 0 ? 2 : ((p - 1) as 0 | 1 | 2)));
  const nextPage = () => setPageIdx((p) => (p === 2 ? 0 : ((p + 1) as 0 | 1 | 2)));

  // Keyboard ArrowLeft / ArrowRight quick page flip when not typing in an input
  useEffect(() => {
    if (showAllPages) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight') nextPage();
      if (e.key === 'ArrowLeft') prevPage();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showAllPages]);

  const nextPageInfo = dashboardPages[pageIdx === 2 ? 0 : pageIdx + 1];
  const prevPageInfo = dashboardPages[pageIdx === 0 ? 2 : pageIdx - 1];

  return (
    <div className="space-y-6">
      {/* GRAND SCENIC LIQUID GLASS HERO BANNER */}
      <section className="hero-scenic-card flex min-h-[290px] flex-col justify-between sm:min-h-[340px] md:min-h-[368px]">
        {/* Background Cover Image */}
        <img
          src={heroCoverUrl || './hero-bg.jpg'}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
        />
        {/* Calibrated Deep Sapphire Atmospheric Scrim for >8:1 White Text Legibility */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(100deg, rgba(6, 20, 44, 0.80) 0%, rgba(9, 28, 58, 0.56) 52%, rgba(7, 22, 46, 0.76) 100%)',
          }}
        />

        {/* Hidden Cover File Picker */}
        <input
          ref={coverFileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => handleCoverUpload(e.target.files?.[0])}
        />

        {/* Top & Main Editorial Content */}
        <div className="relative z-10 flex flex-1 flex-col justify-between p-4 sm:p-8">
          {/* Top Utility Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200/35 bg-sky-500/25 px-3 py-1 text-xs font-bold tracking-wide text-white uppercase backdrop-blur-md sm:px-3.5">
                <Sparkles size={13} />
                {semesterLabel}
              </span>
              {!isArchivePreview && (
                <button
                  type="button"
                  onClick={onOpenSemesterModal}
                  className="hero-frosted-btn !px-3 !py-1"
                >
                  Đóng gói học kỳ
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span className="hidden text-xs font-semibold capitalize text-sky-100/95 sm:inline">
                {todayDisplayVN}
              </span>
              {!isArchivePreview && (
                <>
                  <button
                    type="button"
                    onClick={() => coverFileRef.current?.click()}
                    className="hero-frosted-btn !px-3 !py-1"
                    title="Tải ảnh nền cá nhân cho khung Hero"
                  >
                    <ImagePlus size={13} />
                    Đổi ảnh nền
                  </button>
                  {heroCoverUrl && (
                    <button
                      type="button"
                      onClick={() => onUpdateHeroCover(undefined)}
                      className="hero-frosted-btn !px-2.5 !py-1"
                      title="Khôi phục ảnh nền mặc định"
                    >
                      <RotateCcw size={13} />
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Center Split: Headline + Daily Quote | Smart Study Suggestion */}
          <div className="mt-4 flex flex-col gap-4 sm:mt-6 sm:gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <h1 className="text-2xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl">
                Mỗi bài học, một bước tiến vững chắc.
              </h1>

              {/* Daily Study Quote */}
              <div className="mt-3 border-l-2 border-sky-300/85 pl-3.5 sm:mt-4 sm:pl-4">
                <p className="text-sm leading-relaxed italic text-sky-50 sm:text-[15px]">
                  “{dailyQuote.text}”
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs font-semibold text-sky-200">
                  <span className="inline-flex items-center gap-1.5">
                    <Quote size={12} />
                    {dailyQuote.author} · Danh ngôn hôm nay
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuoteOffset((n) => n + 1)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-white/90 underline-offset-2 hover:underline"
                    title="Đọc câu danh ngôn khác"
                  >
                    <RefreshCw size={11} />
                    Câu khác
                  </button>
                </div>
              </div>

              <p className="mt-3 text-xs font-medium text-sky-100/95 sm:mt-4 sm:text-sm">
                {stats.total === 0 ? (
                  <>
                    Chào mừng bạn đến với học kỳ mới! Bấm <strong className="text-white">+ Thêm bài</strong> để
                    bắt đầu hành trình chinh phục học kỳ này.
                  </>
                ) : (
                  <>
                    Tiến độ hiện tại:{' '}
                    <strong className="text-white">
                      {stats.completed}/{stats.total} bài học ({stats.completionPct}%)
                    </strong>{' '}
                    · <strong className="text-amber-200">{stats.srsQueue.length} bài cần ôn</strong> ·{' '}
                    <strong className="text-sky-200">{upcomingEvents.length} lịch sắp tới</strong>
                  </>
                )}
              </p>
            </div>

            {/* Right: Seamless Divided Next Lesson Suggestion */}
            <div className="flex flex-col justify-between gap-2.5 border-t border-white/20 pt-3.5 sm:gap-3 sm:pt-5 lg:w-[350px] lg:shrink-0 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
              <div className="flex items-center justify-between gap-2 text-xs font-bold tracking-wide text-sky-200 uppercase">
                <span className="flex items-center gap-1.5">
                  <GraduationCap size={15} />
                  Gợi ý học tiếp ngay
                </span>
                {stats.nextLesson && isLessonOverdue(stats.nextLesson, today) && (
                  <span className="rounded-full bg-amber-400/25 px-2.5 py-0.5 text-xs font-bold normal-case text-amber-100">
                    Qua mốc 7 ngày
                  </span>
                )}
              </div>

              {stats.nextLesson ? (
                <>
                  <div>
                    <div className="line-clamp-2 text-sm font-bold text-white">
                      {stats.nextLesson.title}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-xs text-sky-100/90">
                      <SubjectIcon subject={stats.nextLesson.subject} size={13} />
                      <span className="truncate">{stats.nextLesson.subject}</span>
                      <span>·</span>
                      <span>{stats.nextLesson.progress}%</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="btn-liquid-primary flex-1 !py-2 !text-xs"
                      onClick={() => onOpenLesson(stats.nextLesson!)}
                    >
                      Mở bài học
                      <ArrowUpRight size={14} />
                    </button>
                    <button
                      type="button"
                      className="hero-frosted-btn !px-3.5 !py-2"
                      title="Bắt đầu Pomodoro cho bài này"
                      onClick={() => onStartPomodoroForLesson(stats.nextLesson!)}
                    >
                      <Play size={13} />
                      Focus
                    </button>
                  </div>
                </>
              ) : stats.total === 0 ? (
                <div className="space-y-2.5">
                  <div className="text-sm font-semibold text-sky-100">
                    Chưa có bài học nào trong học kỳ này.
                  </div>
                  {!isArchivePreview && (
                    <button
                      type="button"
                      className="btn-liquid-primary w-full !py-2 !text-xs"
                      onClick={onNewLessonClick}
                    >
                      <Plus size={14} />
                      Thêm bài học đầu tiên
                    </button>
                  )}
                </div>
              ) : (
                <div className="text-sm font-semibold text-emerald-200">
                  Tuyệt vời! Bạn đã hoàn thành toàn bộ bài học trong học kỳ!
                </div>
              )}
            </div>
          </div>
        </div>

        {/* BOTTOM LIVE "NEXT UP FROM GOOGLE CALENDAR" RIBBON */}
        <div className="hero-nextup-bar relative z-10 px-4 py-3.5 sm:px-8">
          {nextUpEvent ? (
            (() => {
              const countdown = formatCountdownToEvent(nextUpEvent, now);
              const badge = eventKindBadge(nextUpEvent.kind);
              return (
                <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between lg:gap-4">
                  {/* Full-width event info on mobile, inline flex on desktop */}
                  <div className="min-w-0 flex-1 space-y-1.5 lg:flex lg:flex-wrap lg:items-center lg:gap-x-3 lg:gap-y-1.5 lg:space-y-0">
                    {/* Row 1 (mobile): Countdown + Kind badges stay single-line! */}
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-emerald-400/20 px-2.5 py-1 text-xs font-bold text-emerald-100">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${
                            countdown.isLive ? 'animate-pulse bg-emerald-300' : 'bg-sky-300'
                          }`}
                        />
                        {countdown.label}
                      </span>

                      <span className="shrink-0 whitespace-nowrap rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-bold text-sky-100">
                        {badge.label}
                      </span>
                    </div>

                    {/* Row 2 (mobile): Full-width title */}
                    <div className="text-sm font-extrabold leading-snug text-white lg:truncate">
                      {nextUpEvent.title}
                    </div>

                    {/* Row 3 (mobile): Date · Time · Room */}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-sky-100/95">
                        <Clock3 size={13} className="shrink-0" />
                        {formatDateVN(nextUpEvent.date)}
                        {nextUpEvent.time
                          ? ` · ${nextUpEvent.time}${nextUpEvent.endTime ? `–${nextUpEvent.endTime}` : ''}`
                          : ''}
                      </span>

                      {nextUpEvent.location && (
                        <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-bold text-amber-200">
                          <MapPin size={13} className="shrink-0" />
                          Phòng {nextUpEvent.location}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Full-width split action bar on mobile, compact right group on desktop */}
                  <div className="flex w-full shrink-0 items-center justify-between gap-2 border-t border-white/15 pt-2.5 lg:w-auto lg:justify-end lg:border-t-0 lg:pt-0">
                    <div className="flex items-center gap-2">
                      {nextUpEvent.gcalLink && (
                        <a
                          href={nextUpEvent.gcalLink}
                          target="_blank"
                          rel="noreferrer"
                          className="hero-frosted-btn !px-3 !py-1.5"
                        >
                          GCal
                          <ArrowUpRight size={12} />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => onJumpToTab('calendar')}
                        className="hero-frosted-btn !px-3 !py-1.5"
                      >
                        TKB tuần
                      </button>
                    </div>

                    {nextUpCount > 1 && (
                      <div className="flex items-center gap-1 pl-1">
                        <button
                          type="button"
                          onClick={() =>
                            setNextUpIndex((i) => (i <= 0 ? nextUpCount - 1 : i - 1))
                          }
                          className="hero-frosted-btn !h-7 !w-7 !p-0"
                          aria-label="Lịch sắp tới trước"
                        >
                          <ChevronLeft size={14} />
                        </button>
                        <span className="min-w-[30px] text-center text-xs font-bold text-sky-100">
                          {safeNextUpIdx + 1}/{nextUpCount}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setNextUpIndex((i) => (i >= nextUpCount - 1 ? 0 : i + 1))
                          }
                          className="hero-frosted-btn !h-7 !w-7 !p-0"
                          aria-label="Lịch sắp tới tiếp theo"
                        >
                          <ChevronRight size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })()
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-sky-100">
              <span className="inline-flex items-center gap-2 font-semibold">
                <CalendarClock size={15} />
                Lịch sắp tới: Hiện chưa có buổi học hay kỳ thi nào trên lịch Calendar.
              </span>
              <button
                type="button"
                onClick={onAddEventClick}
                className="hero-frosted-btn !px-3 !py-1"
              >
                <Plus size={13} />
                Thêm lịch học ngay
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 4 COMPACT KPI LIQUID GLASS CARDS (2x2 on phones, 4 cols on xl desktop) */}
      <section className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {/* KPI 1 */}
        <article className="glass-surface glass-interactive p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">
              Hoàn thành học kỳ
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-800 sm:h-10 sm:w-10 sm:rounded-2xl dark:text-emerald-300">
              <CheckCircle2 size={18} />
            </span>
          </div>
          <div className="mt-2.5 flex flex-wrap items-baseline gap-1 sm:mt-3 sm:gap-1.5">
            <span className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-3xl">
              {stats.completed.toString().padStart(2, '0')}
            </span>
            <span className="text-xs font-medium text-[var(--text-muted)] sm:text-sm">
              / {stats.total} bài
            </span>
            <span className="ml-auto rounded-full bg-emerald-500/16 px-2 py-0.5 text-xs font-bold text-emerald-900 sm:px-2.5 dark:text-emerald-200">
              {stats.completionPct}%
            </span>
          </div>
          <div className="liquid-progress-track mt-2.5 sm:mt-3">
            <div className="liquid-progress-fill" style={{ width: `${stats.completionPct}%` }} />
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-xs text-[var(--text-muted)] sm:mt-2.5">
            <span>Còn {stats.total - stats.completed} bài</span>
            <span>Mục tiêu {goals.semesterTargetPercent}%</span>
          </div>
        </article>

        {/* KPI 2 */}
        <article className="glass-surface glass-interactive p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">
              Ôn tập SRS
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-500/16 text-amber-800 sm:h-10 sm:w-10 sm:rounded-2xl dark:text-amber-300">
              <BrainCircuit size={18} />
            </span>
          </div>
          <div className="mt-2.5 flex flex-wrap items-baseline gap-1.5 sm:mt-3 sm:gap-2">
            <span className="text-2xl font-extrabold tracking-tight text-amber-800 sm:text-3xl dark:text-amber-300">
              {stats.srsQueue.length.toString().padStart(2, '0')}
            </span>
            <span className="text-xs font-medium text-[var(--text-muted)]">
              bài hôm nay
            </span>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1 text-xs text-[var(--text-muted)] sm:mt-3">
            <span>Quá 7d: {stats.overdue.length} bài</span>
            <button
              type="button"
              onClick={() => onJumpToTab('lessons')}
              className="inline-flex items-center gap-0.5 font-bold text-blue-800 hover:underline dark:text-sky-300"
            >
              Kho bài
              <ArrowUpRight size={12} />
            </button>
          </div>
        </article>

        {/* KPI 3 */}
        <article className="glass-surface glass-interactive p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">
              Chuỗi Streak
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-rose-500/14 text-rose-800 sm:h-10 sm:w-10 sm:rounded-2xl dark:text-rose-300">
              <Flame size={18} />
            </span>
          </div>
          <div className="mt-2.5 flex flex-wrap items-baseline gap-1.5 sm:mt-3 sm:gap-2">
            <span className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-3xl">
              {stats.streak.current}
            </span>
            <span className="text-xs font-medium text-[var(--text-muted)]">ngày</span>
            <span className="ml-auto text-xs font-semibold text-[var(--text-muted)]">
              Max {stats.streak.best}d
            </span>
          </div>
          <div className="mt-2.5 flex items-center gap-1 sm:mt-3">
            {streakDots.map((d) => (
              <span
                key={d.iso}
                title={d.short}
                className={`h-2 flex-1 rounded-full transition-all sm:h-2.5 ${
                  d.active
                    ? 'bg-gradient-to-r from-amber-500 to-rose-600'
                    : 'bg-slate-400/25'
                }`}
              />
            ))}
          </div>
          <div className="mt-2 text-xs text-[var(--text-muted)]">
            7 ngày gần nhất
          </div>
        </article>

        {/* KPI 4 */}
        <article className="glass-surface glass-interactive p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">
              Pomodoro
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-800 sm:h-10 sm:w-10 sm:rounded-2xl dark:text-sky-300">
              <Timer size={18} />
            </span>
          </div>
          <div className="mt-2.5 flex flex-wrap items-baseline gap-1 sm:mt-3 sm:gap-1.5">
            <span className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-3xl">
              {stats.minutesThisWeek}
            </span>
            <span className="text-xs font-medium text-[var(--text-muted)]">
              / {goals.weeklyMinutesTarget}p tuần
            </span>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5 sm:mt-3">
            <span className="text-xs text-[var(--text-muted)]">
              Tổng {stats.totalMinutes}p
            </span>
            <button
              type="button"
              onClick={() => onStartPomodoroForLesson(stats.nextLesson)}
              className="inline-flex items-center gap-1 rounded-full bg-sky-500/16 px-2.5 py-1 text-xs font-bold text-sky-900 transition hover:bg-sky-500/26 sm:px-3 dark:text-sky-200"
            >
              <Play size={11} />
              25p
            </button>
          </div>
        </article>
      </section>

      {/* DASHBOARD PAGINATION CONTROL BAR (Swipeable rail on mobile + floating edge arrows on md+) */}
      <section
        ref={pagerRef}
        className="glass-surface flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 sm:gap-3 sm:px-5 sm:py-3"
      >
        <div className="glass-rail no-scrollbar flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto sm:flex-wrap">
          {dashboardPages.map((p) => {
            const Icon = p.icon;
            const active = !showAllPages && pageIdx === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setShowAllPages(false);
                  setPageIdx(p.id);
                }}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold transition sm:px-3.5 ${
                  active
                    ? 'seg-active'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon size={14} />
                <span>{p.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-end sm:gap-2.5">
          {!showAllPages && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={prevPage}
                className="btn-liquid-glass !h-8 !w-8 !p-0 md:hidden"
                aria-label="Trang trước"
              >
                <ChevronLeft size={15} />
              </button>
              <span className="text-xs font-bold text-[var(--text-secondary)]">
                Trang {pageIdx + 1} / 3
              </span>
              <button
                type="button"
                onClick={nextPage}
                className="btn-liquid-glass !h-8 !w-8 !p-0 md:hidden"
                aria-label="Trang sau"
              >
                <ChevronRight size={15} />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowAllPages((v) => !v)}
            className="btn-liquid-glass !px-3 !py-1.5 !text-xs"
            title={
              showAllPages
                ? 'Chuyển về chế độ từng trang gọn gàng'
                : 'Hiển thị toàn bộ các cụm cùng lúc'
            }
          >
            <LayoutGrid size={13} />
            {showAllPages ? 'Chia trang' : 'Xem tất cả'}
          </button>
        </div>
      </section>

      {/* FLOATING LIQUID GLASS EDGE ARROWS (Desktop/Tablet only so they never cover mobile cards) */}
      {!showAllPages && (
        <>
          <div
            aria-hidden={!showEdgeArrows}
            className={`group fixed top-1/2 right-4 z-30 hidden -translate-y-1/2 transition-all duration-300 ease-out md:block ${
              showEdgeArrows
                ? 'pointer-events-auto translate-x-0 scale-100 opacity-100'
                : 'pointer-events-none translate-x-6 scale-90 opacity-0'
            }`}
          >
            <div className="flex items-center gap-2">
              <span className="glass-pill pointer-events-none hidden translate-x-2 px-3 py-1.5 text-xs font-bold whitespace-nowrap text-[var(--text-primary)] opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100 md:inline-block">
                {nextPageInfo.label}
              </span>
              <button
                type="button"
                tabIndex={showEdgeArrows ? 0 : -1}
                onClick={nextPage}
                className="floating-edge-arrow glass-refract"
                aria-label={`Chuyển sang trang tiếp theo: ${nextPageInfo.label}`}
                title={`Trang sau: ${nextPageInfo.label}`}
              >
                <ChevronRight size={24} strokeWidth={2.4} />
              </button>
            </div>
          </div>

          <div
            aria-hidden={!showEdgeArrows}
            className={`group fixed top-1/2 left-4 z-30 hidden -translate-y-1/2 transition-all duration-300 ease-out md:block ${
              showEdgeArrows
                ? 'pointer-events-auto translate-x-0 scale-100 opacity-100'
                : 'pointer-events-none -translate-x-6 scale-90 opacity-0'
            }`}
          >
            <div className="flex items-center gap-2">
              <button
                type="button"
                tabIndex={showEdgeArrows ? 0 : -1}
                onClick={prevPage}
                className="floating-edge-arrow glass-refract opacity-85 hover:opacity-100"
                aria-label={`Quay lại trang trước: ${prevPageInfo.label}`}
                title={`Trang trước: ${prevPageInfo.label}`}
              >
                <ChevronLeft size={24} strokeWidth={2.4} />
              </button>
              <span className="glass-pill pointer-events-none hidden -translate-x-2 px-3 py-1.5 text-xs font-bold whitespace-nowrap text-[var(--text-primary)] opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100 md:inline-block">
                {prevPageInfo.label}
              </span>
            </div>
          </div>
        </>
      )}

      {/* PAGE 1: Mục tiêu & Biểu đồ */}
      {(showAllPages || pageIdx === 0) && (
        <section className="animate-pop-in grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Completion Trajectory & Weekly Activity */}
          <div className="glass-surface p-5 sm:p-6 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  Biểu đồ Mục tiêu & Nhịp độ học tập
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  {chartMode === 'semester'
                    ? `Đường tiến độ hoàn thành thực tế so với mục tiêu ${semesterGoalCount} bài (${goals.semesterTargetPercent}%)`
                    : 'Thời gian tập trung Pomodoro (phút) và lượt ôn/hoàn thành 7 ngày qua'}
                </p>
              </div>
              <div className="glass-rail flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setChartMode('semester')}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    chartMode === 'semester'
                      ? 'seg-active'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Tiến độ học kỳ
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode('weekly')}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    chartMode === 'weekly'
                      ? 'seg-active'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  7 ngày qua
                </button>
              </div>
            </div>

            <div className="mt-5 h-[265px] w-full">
              {chartMode === 'semester' ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={semesterChartData}
                    margin={{ top: 14, right: 16, left: -16, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="gradCompleted" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#059669" stopOpacity={0.38} />
                        <stop offset="95%" stopColor="#059669" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="gradPlanned" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0284c7" stopOpacity={0.26} />
                        <stop offset="95%" stopColor="#0284c7" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="4 4" stroke="var(--chart-grid)" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: 'var(--chart-axis)', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: 'var(--chart-axis)', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                      domain={[0, Math.max(lessons.length, semesterGoalCount) + 2]}
                    />
                    <Tooltip
                      contentStyle={{
                        background: 'var(--tooltip-bg)',
                        border: '1px solid var(--tooltip-border)',
                        borderRadius: '14px',
                        fontSize: '12px',
                        color: 'var(--text-primary)',
                      }}
                    />
                    <ReferenceLine
                      y={semesterGoalCount}
                      stroke="#0b5ed7"
                      strokeDasharray="6 4"
                      label={{
                        value: `Mục tiêu: ${semesterGoalCount} bài`,
                        position: 'insideTopRight',
                        fill: '#0b5ed7',
                        fontSize: 12,
                        fontWeight: 600,
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="planned"
                      name="Tổng bài đã lên lịch"
                      stroke="#0284c7"
                      strokeWidth={2}
                      fill="url(#gradPlanned)"
                    />
                    <Area
                      type="monotone"
                      dataKey="completed"
                      name="Bài đã hoàn thành"
                      stroke="#059669"
                      strokeWidth={2.6}
                      fill="url(#gradCompleted)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="relative h-full w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={weeklyActivityData}
                      margin={{ top: 14, right: 16, left: -16, bottom: 0 }}
                    >
                      <CartesianGrid
                        strokeDasharray="4 4"
                        stroke="var(--chart-grid)"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: 'var(--chart-axis)', fontSize: 12 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fill: 'var(--chart-axis)', fontSize: 12 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          background: 'var(--tooltip-bg)',
                          border: '1px solid var(--tooltip-border)',
                          borderRadius: '14px',
                          fontSize: '12px',
                          color: 'var(--text-primary)',
                        }}
                      />
                      <Bar
                        dataKey="minutes"
                        name="Phút Pomodoro"
                        fill="#0284c7"
                        radius={[10, 10, 4, 4]}
                        maxBarSize={36}
                      />
                      <Bar
                        dataKey="actions"
                        name="Lượt học/ôn"
                        fill="#0d9488"
                        radius={[10, 10, 4, 4]}
                        maxBarSize={36}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                  {weeklyActivityData.every((d) => d.minutes === 0 && d.actions === 0) && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
                      <div className="pointer-events-auto max-w-sm rounded-2xl bg-[var(--tooltip-bg)] px-5 py-4 text-center shadow-sm">
                        <p className="text-xs font-bold text-[var(--text-primary)]">
                          Chưa có hoạt động trong 7 ngày gần đây
                        </p>
                        <p className="mt-1 text-xs text-[var(--text-muted)]">
                          Bấm <strong>Đã ôn ✓</strong> hoặc hoàn thành 1 phiên{' '}
                          <strong>Pomodoro</strong> để biểu đồ tuần tự động cập nhật.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right: Goal Rings + Status Distribution Donut */}
          <div className="glass-surface flex flex-col justify-between p-5 sm:p-6 lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Target size={18} className="text-blue-700 dark:text-sky-400" />
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  Mục tiêu tuần & Trạng thái
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDraftGoals(goals);
                  setEditingGoals((v) => !v);
                }}
                className="btn-liquid-glass !px-3 !py-1.5 !text-xs"
              >
                <SlidersHorizontal size={13} />
                {editingGoals ? 'Đóng' : 'Đặt mục tiêu'}
              </button>
            </div>

            {editingGoals ? (
              <form
                className="mt-4 space-y-3 border-t border-[var(--glass-border-subtle)] pt-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  onUpdateGoals(draftGoals);
                  setEditingGoals(false);
                }}
              >
                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                    Bài học / tuần
                    <input
                      type="number"
                      min={1}
                      max={30}
                      className="glass-input mt-1 !py-1.5 !text-sm"
                      value={draftGoals.weeklyLessonsTarget}
                      onChange={(e) =>
                        setDraftGoals({
                          ...draftGoals,
                          weeklyLessonsTarget: Math.max(1, Number(e.target.value)),
                        })
                      }
                    />
                  </label>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                    Phút Focus / tuần
                    <input
                      type="number"
                      min={25}
                      max={3000}
                      step={25}
                      className="glass-input mt-1 !py-1.5 !text-sm"
                      value={draftGoals.weeklyMinutesTarget}
                      onChange={(e) =>
                        setDraftGoals({
                          ...draftGoals,
                          weeklyMinutesTarget: Math.max(25, Number(e.target.value)),
                        })
                      }
                    />
                  </label>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                    Mục tiêu kỳ (%)
                    <input
                      type="number"
                      min={10}
                      max={100}
                      step={5}
                      className="glass-input mt-1 !py-1.5 !text-sm"
                      value={draftGoals.semesterTargetPercent}
                      onChange={(e) =>
                        setDraftGoals({
                          ...draftGoals,
                          semesterTargetPercent: Math.min(100, Math.max(10, Number(e.target.value))),
                        })
                      }
                    />
                  </label>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                    Ôn SRS / ngày
                    <input
                      type="number"
                      min={1}
                      max={20}
                      className="glass-input mt-1 !py-1.5 !text-sm"
                      value={draftGoals.dailyReviewTarget}
                      onChange={(e) =>
                        setDraftGoals({
                          ...draftGoals,
                          dailyReviewTarget: Math.max(1, Number(e.target.value)),
                        })
                      }
                    />
                  </label>
                </div>
                <button type="submit" className="btn-liquid-primary w-full !py-2 !text-xs">
                  Lưu mục tiêu học tập
                </button>
              </form>
            ) : (
              <div className="mt-4 grid grid-cols-2 divide-x divide-[var(--glass-border-subtle)] py-1">
                <RadialGoalRing
                  value={stats.completedThisWeek}
                  target={goals.weeklyLessonsTarget}
                  label="Bài học tuần này"
                  unit="bài"
                  gradientId="ringLessons"
                  fromColor="#0b5ed7"
                  toColor="#059669"
                />
                <RadialGoalRing
                  value={stats.minutesThisWeek}
                  target={goals.weeklyMinutesTarget}
                  label="Thời gian tập trung"
                  unit="phút"
                  gradientId="ringMinutes"
                  fromColor="#0284c7"
                  toColor="#0d9488"
                />
              </div>
            )}

            {/* Status Donut Breakdown */}
            <div className="mt-4 flex items-center gap-4 border-t border-[var(--glass-border-subtle)] pt-4">
              <div className="h-[110px] w-[110px] shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={32}
                      outerRadius={48}
                      paddingAngle={4}
                      strokeWidth={0}
                    >
                      {donutData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        background: 'var(--tooltip-bg)',
                        border: '1px solid var(--tooltip-border)',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="grid flex-1 grid-cols-2 gap-2.5">
                {donutData.map((d) => (
                  <div key={d.name} className="flex items-center gap-2 text-xs">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ background: d.color }}
                    />
                    <div className="min-w-0">
                      <div className="truncate font-bold text-[var(--text-primary)]">{d.value}</div>
                      <div className="truncate text-xs text-[var(--text-muted)]">{d.name}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* PAGE 2: Tiến độ theo Nhóm môn học (Full-width airy view, crisp non-wrapping labels!) */}
      {(showAllPages || pageIdx === 1) && (
        <section className="animate-pop-in glass-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Tiến độ theo Nhóm môn học
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Tự động gộp Lý thuyết & Thực tập (TT.). Bấm vào một môn để lọc kho bài giảng.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onJumpToTab('guides')}
              className="btn-liquid-glass !px-3.5 !py-1.5 !text-xs"
            >
              Cẩm nang & Tính điểm
              <ArrowUpRight size={13} />
            </button>
          </div>

          {groups.length === 0 ? (
            <div className="py-10 text-center text-sm text-[var(--text-muted)]">
              Chưa có môn học nào trong học kỳ này. Bấm <strong>+ Thêm bài</strong> để tạo môn đầu tiên.
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-1 gap-6 xl:grid-cols-12">
              {/* Horizontal Recharts Bar Chart */}
              <div className="xl:col-span-5" style={{ height: Math.max(260, groups.length * 36) }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={groups}
                    layout="vertical"
                    margin={{ top: 4, right: 24, left: 6, bottom: 4 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="var(--chart-grid)"
                      horizontal={false}
                    />
                    <XAxis
                      type="number"
                      domain={[0, 100]}
                      unit="%"
                      tick={{ fill: 'var(--chart-axis)', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={175}
                      interval={0}
                      tickFormatter={(val: string) => shortAxisLabel(val, 22)}
                      tick={{ fill: 'var(--chart-axis)', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      formatter={(value: number) => [`${value}%`, 'Tiến độ TB']}
                      contentStyle={{
                        background: 'var(--tooltip-bg)',
                        border: '1px solid var(--tooltip-border)',
                        borderRadius: '14px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="average" radius={[0, 10, 10, 0]} barSize={16}>
                      {groups.map((g) => (
                        <Cell key={g.name} fill={g.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Seamless Interactive Subject List Grid */}
              <div className="grid grid-cols-1 content-start gap-x-4 gap-y-1 border-t border-[var(--glass-border-subtle)] pt-4 sm:grid-cols-2 xl:col-span-7 xl:border-t-0 xl:border-l xl:pt-0 xl:pl-6">
                {groups.map((g) => (
                  <button
                    key={g.name}
                    type="button"
                    onClick={() => onJumpToSubject(g.name)}
                    className="glass-row group flex items-center gap-3 px-2.5 py-2.5 text-left"
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl hue-${g.hue}`}
                    >
                      <SubjectIcon subject={g.name} size={17} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-bold text-[var(--text-primary)] group-hover:text-blue-700 dark:group-hover:text-sky-300">
                          {g.name}
                        </span>
                        <span className="text-xs font-bold text-[var(--text-secondary)]">
                          {g.done}/{g.total}
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center gap-2">
                        <div className="liquid-progress-track !h-1.5 flex-1">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{ width: `${g.average}%`, background: g.color }}
                          />
                        </div>
                        <span className="text-xs font-semibold text-[var(--text-muted)]">
                          {g.average}%
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-[var(--text-muted)]">
                        {g.practical
                          ? `${g.total - g.practical} lý thuyết · ${g.practical} thực tập`
                          : `${g.total} bài học`}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* PAGE 3: Hàng đợi ôn tập SRS & Lịch học / Lịch thi sắp tới */}
      {(showAllPages || pageIdx === 2) && (
        <section className="animate-pop-in grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: SRS Today Queue */}
          <div className="glass-surface p-5 sm:p-6 lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <RefreshCw size={17} className="text-amber-800 dark:text-amber-300" />
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  Hàng đợi ôn tập SRS
                </h2>
              </div>
              <span className="rounded-full bg-amber-500/18 px-2.5 py-0.5 text-xs font-bold text-amber-900 dark:text-amber-200">
                {stats.srsQueue.length} bài
              </span>
            </div>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Lặp lại ngắt quãng 1 → 3 → 7 → 14 → 30 ngày giúp nhớ sâu kiến thức Y khoa.
            </p>

            <div className="mt-3 divide-y divide-[var(--glass-border-subtle)]">
              {stats.srsQueue.length === 0 ? (
                <div className="py-8 text-center text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                  Bạn đã hoàn thành toàn bộ lịch ôn tập đến hôm nay!
                </div>
              ) : (
                stats.srsQueue.slice(0, 6).map((l) => {
                  const stage = l.srsStage ?? 0;
                  const nextDate = getEffectiveReviewDate(l);
                  const overdueDays = diffDaysISO(nextDate, today);
                  return (
                    <div
                      key={l.id}
                      className="glass-row -mx-2 flex items-center justify-between gap-3 px-2 py-3"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenLesson(l)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="truncate text-sm font-bold text-[var(--text-primary)] hover:text-blue-700 dark:hover:text-sky-300">
                          {l.title}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-muted)]">
                          <span>{l.subject}</span>
                          <span>·</span>
                          <span className="font-semibold text-amber-800 dark:text-amber-300">
                            {overdueDays > 0 ? `Trễ ${overdueDays} ngày` : 'Đến hạn hôm nay'}
                          </span>
                          <span>·</span>
                          <span>
                            Vòng {stage + 1}/{SRS_INTERVALS.length} (+{SRS_INTERVALS[stage] ?? 7}d)
                          </span>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onReviewDone(l)}
                        className="shrink-0 rounded-full bg-emerald-500/16 px-3 py-1.5 text-xs font-bold whitespace-nowrap text-emerald-900 transition hover:bg-emerald-500/28 dark:text-emerald-200"
                        title="Xác nhận đã ôn xong vòng này và dời sang mốc kế tiếp"
                      >
                        Đã ôn ✓
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Upcoming Events / Classes Timeline */}
          <div className="glass-surface p-5 sm:p-6 lg:col-span-7">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarClock size={17} className="text-blue-700 dark:text-sky-400" />
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  Lịch học & Lịch thi sắp tới
                </h2>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onAddEventClick}
                  className="btn-liquid-glass !px-3 !py-1.5 !text-xs"
                >
                  <Plus size={13} />
                  Thêm
                </button>
                <button
                  type="button"
                  onClick={() => onJumpToTab('calendar')}
                  className="btn-liquid-glass !px-3 !py-1.5 !text-xs"
                >
                  TKB tuần
                </button>
              </div>
            </div>

            <div className="mt-3 divide-y divide-[var(--glass-border-subtle)]">
              {upcomingEvents.length === 0 ? (
                <div className="py-8 text-center text-xs text-[var(--text-muted)]">
                  Chưa có lịch học hoặc sự kiện sắp tới. Bấm "+ Thêm" để tạo lịch.
                </div>
              ) : (
                upcomingEvents.slice(0, 6).map((ev) => {
                  const daysLeft = diffDaysISO(today, ev.date);
                  const badge = eventKindBadge(ev.kind);
                  return (
                    <div
                      key={ev.id}
                      className="glass-row -mx-2 flex items-start justify-between gap-3 px-2 py-3"
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <span
                          className={`mt-1 h-9 w-1 shrink-0 rounded-full ${badge.bar}`}
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${badge.cls}`}
                            >
                              {badge.label}
                            </span>
                            <span className="text-xs font-medium text-[var(--text-muted)]">
                              {ev.subject}
                            </span>
                          </div>
                          <div className="mt-1 text-sm font-bold text-[var(--text-primary)]">
                            {ev.title}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                            <span className="inline-flex items-center gap-1">
                              <Clock3 size={12} />
                              {formatDateVN(ev.date)}
                              {ev.time
                                ? ` · ${ev.time}${ev.endTime ? `–${ev.endTime}` : ''}`
                                : ''}
                            </span>
                            {ev.location && (
                              <span className="font-semibold text-blue-900 dark:text-sky-200">
                                · Phòng {ev.location}
                              </span>
                            )}
                            {ev.gcalLink && (
                              <a
                                href={ev.gcalLink}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-0.5 font-bold text-emerald-800 hover:underline dark:text-emerald-300"
                              >
                                GCal
                                <ArrowUpRight size={11} />
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                      <div
                        className={`shrink-0 rounded-xl px-2.5 py-1.5 text-center text-xs font-extrabold whitespace-nowrap ${
                          daysLeft <= 3
                            ? 'bg-rose-500/15 text-rose-800 dark:text-rose-200'
                            : daysLeft <= 7
                            ? 'bg-amber-500/18 text-amber-900 dark:text-amber-200'
                            : 'bg-blue-500/14 text-blue-900 dark:text-sky-200'
                        }`}
                      >
                        {daysLeft < 0
                          ? 'Hôm qua'
                          : daysLeft === 0
                          ? 'Hôm nay'
                          : `Còn ${daysLeft}d`}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
