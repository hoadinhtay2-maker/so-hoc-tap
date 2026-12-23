import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  BookOpen,
  CalendarDays,
  Cloud,
  LayoutDashboard,
  ListChecks,
  Moon,
  Plus,
  Search,
  Sparkles,
  Sun,
  Timer,
  X,
} from 'lucide-react';
import type { Lesson } from '@/lib/types';
import { SubjectIcon } from './SubjectIcon';

interface CommandPaletteProps {
  lessons: Lesson[];
  theme: 'light' | 'dark';
  onSelectLesson: (lesson: Lesson) => void;
  onNavigate: (tab: 'dashboard' | 'lessons' | 'checklist' | 'calendar' | 'guides') => void;
  onNewLesson: () => void;
  onToggleTheme: () => void;
  onOpenSemester: () => void;
  onOpenSync: () => void;
  onOpenPomodoro: () => void;
  onOpenAISchedule: () => void;
  onClose: () => void;
}

export function CommandPalette({
  lessons,
  theme,
  onSelectLesson,
  onNavigate,
  onNewLesson,
  onToggleTheme,
  onOpenSemester,
  onOpenSync,
  onOpenPomodoro,
  onOpenAISchedule,
  onClose,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const matchedLessons = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('vi');
    if (!q) return lessons.slice(0, 6);
    return lessons
      .filter((l) => `${l.title} ${l.subject} ${l.note}`.toLocaleLowerCase('vi').includes(q))
      .slice(0, 8);
  }, [lessons, query]);

  const quickActions = [
    {
      label: 'Thêm bài học mới',
      icon: Plus,
      run: () => {
        onClose();
        onNewLesson();
      },
    },
    {
      label: 'Đi tới Tổng quan Dashboard',
      icon: LayoutDashboard,
      run: () => {
        onClose();
        onNavigate('dashboard');
      },
    },
    {
      label: 'Đi tới Việc cần làm & Ghi chú nhanh',
      icon: ListChecks,
      run: () => {
        onClose();
        onNavigate('checklist');
      },
    },
    {
      label: 'Cập nhật lịch học bằng AI (Lệnh / Ảnh / Sheet)',
      icon: Sparkles,
      run: () => {
        onClose();
        onOpenAISchedule();
      },
    },
    {
      label: 'Đi tới Lịch thi & Ôn tập SRS',
      icon: CalendarDays,
      run: () => {
        onClose();
        onNavigate('calendar');
      },
    },
    {
      label: 'Mở đồng hồ Pomodoro Focus',
      icon: Timer,
      run: () => {
        onClose();
        onOpenPomodoro();
      },
    },
    {
      label: 'Đóng gói học kỳ & Tạo kỳ mới',
      icon: Archive,
      run: () => {
        onClose();
        onOpenSemester();
      },
    },
    {
      label: 'Đồng bộ Google Sheet / Backup JSON',
      icon: Cloud,
      run: () => {
        onClose();
        onOpenSync();
      },
    },
    {
      label: theme === 'light' ? 'Chuyển sang Dark Liquid Glass' : 'Chuyển sang Light Liquid Glass',
      icon: theme === 'light' ? Moon : Sun,
      run: () => {
        onToggleTheme();
        onClose();
      },
    },
  ];

  return (
    <div className="glass-backdrop items-start pt-[10vh]" onClick={onClose}>
      <div
        className="glass-strong animate-pop-in w-full max-w-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[var(--glass-border-subtle)] px-4 py-3.5">
          <Search size={18} className="text-[var(--text-muted)]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm nhanh bài học, môn học hoặc hành động..."
            className="w-full bg-transparent text-sm font-medium text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X size={16} />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-3">
          <div className="px-2 pb-1.5 text-xs font-bold tracking-wide text-[var(--text-muted)] uppercase">
            Bài học ({matchedLessons.length})
          </div>
          <div className="space-y-1">
            {matchedLessons.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => {
                  onClose();
                  onSelectLesson(l);
                }}
                className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition hover:bg-sky-500/12"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <SubjectIcon
                    subject={l.subject}
                    size={15}
                    className="shrink-0 text-blue-700 dark:text-sky-400"
                  />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-[var(--text-primary)]">
                      {l.title.replace(/\n+/g, ' · ')}
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">{l.subject}</div>
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-black/5 px-2.5 py-0.5 text-xs font-bold text-[var(--text-secondary)] dark:bg-white/10">
                  {l.progress}%
                </span>
              </button>
            ))}
          </div>

          <div className="mt-4 px-2 pb-1.5 text-xs font-bold tracking-wide text-[var(--text-muted)] uppercase">
            Hành động nhanh
          </div>
          <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
            {quickActions.map((act) => {
              const Icon = act.icon;
              return (
                <button
                  key={act.label}
                  type="button"
                  onClick={act.run}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-[var(--text-secondary)] transition hover:bg-sky-500/12 hover:text-[var(--text-primary)]"
                >
                  <Icon size={14} className="shrink-0 text-blue-700 dark:text-sky-400" />
                  <span className="truncate">{act.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[var(--glass-border-subtle)] px-4 py-2.5 text-xs text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <BookOpen size={13} />
            Sổ học tập · Năm 3
          </span>
          <span>ESC để đóng</span>
        </div>
      </div>
    </div>
  );
}
