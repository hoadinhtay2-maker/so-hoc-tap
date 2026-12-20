import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BookMarked,
  BookOpen,
  CalendarDays,
  Check,
  Cloud,
  Command,
  LayoutDashboard,
  Library,
  Moon,
  Plus,
  Sun,
} from 'lucide-react';
import type {
  AppState,
  Lesson,
  PinnedResource,
  StudyEvent,
  StudyGoals,
  SubjectGuide,
} from '@/lib/types';
import { clearAppState, loadAppState, saveAppState } from '@/lib/storage';
import { advanceSRSStage, todayISO } from '@/lib/study-utils';
import { pushToAppsScript } from '@/lib/sync';
import { DashboardView } from './components/DashboardView';
import { LessonsView } from './components/LessonsView';
import { CalendarView } from './components/CalendarView';
import { GuidesAndGradesView } from './components/GuidesAndGradesView';
import { LessonModal } from './components/LessonModal';
import { SyncModal } from './components/SyncModal';
import { PomodoroDock } from './components/PomodoroDock';
import { CommandPalette } from './components/CommandPalette';

type TabKey = 'dashboard' | 'lessons' | 'calendar' | 'guides';

export default function App() {
  const [state, setState] = useState<AppState>(() => loadAppState());
  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');
  const [groupFilter, setGroupFilter] = useState<string | null>(null);
  const [editingLesson, setEditingLesson] = useState<Lesson | null>(null);
  const [syncOpen, setSyncOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [calendarOpenAdd, setCalendarOpenAdd] = useState(false);

  // Pomodoro state
  const [pomoExpanded, setPomoExpanded] = useState(false);
  const [pomoLessonId, setPomoLessonId] = useState('');

  // Toast
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Sync theme to <html class="dark">
  useEffect(() => {
    document.documentElement.classList.toggle('dark', state.theme === 'dark');
  }, [state.theme]);

  // Persist to localStorage automatically
  useEffect(() => {
    saveAppState(state);
  }, [state]);

  // Optional background auto-sync to Google Apps Script (debounced)
  const syncTimeout = useRef<number | null>(null);
  const triggerAutoSync = useCallback((nextState: AppState) => {
    if (!nextState.sync.autoSync || !nextState.sync.appsScriptUrl) return;
    if (syncTimeout.current) window.clearTimeout(syncTimeout.current);
    syncTimeout.current = window.setTimeout(() => {
      pushToAppsScript(nextState.sync.appsScriptUrl, nextState).then((res) => {
        if (res.ok && res.syncedAt) {
          setState((prev) => ({
            ...prev,
            sync: { ...prev.sync, lastSyncedAt: res.syncedAt ?? prev.sync.lastSyncedAt },
          }));
        }
      });
    }, 1500);
  }, []);

  const updateState = useCallback(
    (updater: (prev: AppState) => AppState) => {
      setState((prev) => {
        const next = updater(prev);
        triggerAutoSync(next);
        return next;
      });
    },
    [triggerAutoSync]
  );

  // Ctrl+K / Cmd+K Command Palette shortcut
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const subjects = useMemo(
    () => [...new Set(state.lessons.map((l) => l.subject))],
    [state.lessons]
  );

  const handleSaveLesson = useCallback(
    (item: Lesson) => {
      updateState((prev) => {
        const exists = prev.lessons.some((x) => x.id === item.id);
        const lessons = exists
          ? prev.lessons.map((x) => (x.id === item.id ? item : x))
          : [item, ...prev.lessons];
        return { ...prev, lessons };
      });
      setEditingLesson(null);
      showToast('Đã lưu bài học thành công');
    },
    [updateState, showToast]
  );

  const handleDeleteLesson = useCallback(
    (id: string) => {
      updateState((prev) => ({
        ...prev,
        lessons: prev.lessons.filter((l) => l.id !== id),
      }));
      setEditingLesson(null);
      showToast('Đã xóa bài học');
    },
    [updateState, showToast]
  );

  const handleReviewDone = useCallback(
    (lesson: Lesson) => {
      const today = todayISO();
      const updated = advanceSRSStage(lesson, today);
      updateState((prev) => ({
        ...prev,
        lessons: prev.lessons.map((l) => (l.id === lesson.id ? updated : l)),
        sessions: [
          ...prev.sessions,
          {
            id: crypto.randomUUID(),
            date: today,
            minutes: 10,
            lessonId: lesson.id,
            lessonTitle: lesson.title,
            subject: lesson.subject,
            type: 'review',
          },
        ],
      }));
      showToast(
        updated.nextReviewDate
          ? `Đã hoàn thành ôn tập SRS! Lần ôn tiếp: ${updated.nextReviewDate.split('-').reverse().join('/')}`
          : 'Tuyệt vời! Bài học đã hoàn tất đủ 5 vòng SRS!'
      );
    },
    [updateState, showToast]
  );

  const handleLogFocusSession = useCallback(
    (minutes: number, lesson?: Lesson) => {
      const today = todayISO();
      updateState((prev) => ({
        ...prev,
        lessons: lesson
          ? prev.lessons.map((l) =>
              l.id === lesson.id ? { ...l, studyMinutes: (l.studyMinutes || 0) + minutes } : l
            )
          : prev.lessons,
        sessions: [
          ...prev.sessions,
          {
            id: crypto.randomUUID(),
            date: today,
            minutes,
            lessonId: lesson?.id,
            lessonTitle: lesson?.title,
            subject: lesson?.subject,
            type: 'pomodoro',
          },
        ],
      }));
      showToast(`Đã ghi nhận +${minutes} phút tập trung Pomodoro!`);
    },
    [updateState, showToast]
  );

  const handleStartPomodoro = useCallback((lesson?: Lesson) => {
    if (lesson) setPomoLessonId(lesson.id);
    setPomoExpanded(true);
  }, []);

  const handleNewLesson = useCallback(
    (defaultSubject?: string) => {
      setEditingLesson({
        id: crypto.randomUUID(),
        title: '',
        subject: defaultSubject || subjects[0] || 'Dược lý',
        status: 'Chưa học',
        progress: 0,
        studyDate: todayISO(),
        completedDate: '',
        links: '',
        docs: false,
        note: '',
        priority: 'medium',
        srsStage: 0,
        nextReviewDate: '',
        lastReviewedDate: '',
        studyMinutes: 0,
      });
    },
    [subjects]
  );

  const handleUpdateGoals = useCallback(
    (goals: StudyGoals) => {
      updateState((prev) => ({ ...prev, goals }));
      showToast('Đã cập nhật mục tiêu học tập');
    },
    [updateState, showToast]
  );

  const handleAddEvent = useCallback(
    (ev: StudyEvent) => {
      updateState((prev) => ({ ...prev, events: [...prev.events, ev] }));
      showToast('Đã thêm lịch mới');
    },
    [updateState, showToast]
  );

  const handleDeleteEvent = useCallback(
    (id: string) => {
      updateState((prev) => ({ ...prev, events: prev.events.filter((e) => e.id !== id) }));
      showToast('Đã xóa lịch sự kiện');
    },
    [updateState, showToast]
  );

  const handleAddPinned = useCallback(
    (item: PinnedResource) => {
      updateState((prev) => ({ ...prev, pinnedResources: [...prev.pinnedResources, item] }));
      showToast('Đã ghim tài liệu mới');
    },
    [updateState, showToast]
  );

  const handleDeletePinned = useCallback(
    (id: string) => {
      updateState((prev) => ({
        ...prev,
        pinnedResources: prev.pinnedResources.filter((p) => p.id !== id),
      }));
      showToast('Đã gỡ tài liệu ghim');
    },
    [updateState, showToast]
  );

  const handleUpdateGuide = useCallback(
    (guide: SubjectGuide) => {
      updateState((prev) => ({
        ...prev,
        guides: prev.guides.map((g) => (g.id === guide.id ? guide : g)),
      }));
    },
    [updateState]
  );

  const handleAddGuide = useCallback(
    (guide: SubjectGuide) => {
      updateState((prev) => ({ ...prev, guides: [...prev.guides, guide] }));
      showToast('Đã thêm cẩm nang môn học mới');
    },
    [updateState, showToast]
  );

  const navItems: Array<{ id: TabKey; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'dashboard', label: 'Tổng quan', icon: LayoutDashboard },
    { id: 'lessons', label: 'Kho bài giảng', icon: Library },
    { id: 'calendar', label: 'Lịch & Thi', icon: CalendarDays },
    { id: 'guides', label: 'Cẩm nang & Điểm', icon: BookMarked },
  ];

  return (
    <div className="relative min-h-screen pb-24">
      {/* Living Liquid Glass Aurora Mesh Canvas */}
      <div className="liquid-canvas" aria-hidden="true">
        <div className="liquid-orb liquid-orb-1" />
        <div className="liquid-orb liquid-orb-2" />
        <div className="liquid-orb liquid-orb-3" />
      </div>

      {/* Subtle SVG Liquid Refraction Filter definition */}
      <svg className="pointer-events-none fixed h-0 w-0" aria-hidden="true">
        <defs>
          <filter id="liquid-refraction">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.014"
              numOctaves="2"
              seed="3"
              result="noise"
            />
            <feGaussianBlur in="noise" stdDeviation="3" result="softNoise" />
            <feDisplacementMap
              in="SourceGraphic"
              in2="softNoise"
              scale="6"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>
      </svg>

      {/* Floating Liquid Glass Top Header */}
      <header className="sticky top-3 z-30 mx-auto max-w-[1440px] px-4 sm:px-6">
        <div className="glass-pill glass-refract flex items-center justify-between gap-3 px-4 py-2.5 sm:px-5">
          {/* Brand */}
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            className="flex items-center gap-2.5 text-left"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-600/30">
              <BookOpen size={20} />
            </span>
            <div className="hidden sm:block">
              <div className="text-sm font-extrabold tracking-tight text-[var(--text-primary)]">
                Sổ học tập
              </div>
              <div className="text-[11px] font-medium text-[var(--text-muted)]">
                Năm 3 · HKI 2026
              </div>
            </div>
          </button>

          {/* Desktop Center Navigation Pills */}
          <nav
            aria-label="Điều hướng chính"
            className="hidden items-center gap-1 rounded-full bg-white/35 p-1 lg:flex dark:bg-white/6"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    if (item.id !== 'calendar') setCalendarOpenAdd(false);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition ${
                    active
                      ? 'seg-active'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon size={14} />
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right Quick Actions */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="btn-liquid-glass hidden !px-3 !py-1.5 !text-xs md:inline-flex"
              title="Tìm kiếm nhanh (Ctrl+K)"
            >
              <Command size={13} />
              <span className="text-[var(--text-muted)]">Tìm nhanh</span>
              <kbd className="rounded bg-black/6 px-1.5 py-0.5 text-[10px] font-bold dark:bg-white/10">
                Ctrl K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setSyncOpen(true)}
              className="btn-liquid-glass !px-3 !py-1.5 !text-xs"
              title="Đồng bộ Google Sheet & Sao lưu JSON"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  state.sync.appsScriptUrl ? 'bg-emerald-500' : 'bg-amber-400'
                }`}
              />
              <Cloud size={14} />
              <span className="hidden sm:inline">Đồng bộ Sheet</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setState((prev) => ({
                  ...prev,
                  theme: prev.theme === 'light' ? 'dark' : 'light',
                }))
              }
              className="btn-liquid-glass !h-9 !w-9 !p-0"
              aria-label="Chuyển chế độ Sáng/Tối"
              title={state.theme === 'light' ? 'Chuyển sang Dark Liquid Glass' : 'Chuyển sang Light Liquid Glass'}
            >
              {state.theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
            </button>

            <button
              type="button"
              onClick={() => handleNewLesson()}
              className="btn-liquid-primary !px-3.5 !py-2 !text-xs"
            >
              <Plus size={15} />
              <span className="hidden sm:inline">Thêm bài</span>
            </button>
          </div>
        </div>

        {/* Mobile / Tablet Nav Tabs */}
        <nav className="glass-pill mt-2.5 flex items-center justify-between gap-1 p-1 lg:hidden">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-xs font-bold transition ${
                  active ? 'seg-active' : 'text-[var(--text-secondary)]'
                }`}
              >
                <Icon size={14} />
                <span className="hidden xs:inline sm:inline">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content Workspace */}
      <main className="relative z-10 mx-auto max-w-[1440px] px-4 pt-6 sm:px-6">
        {activeTab === 'dashboard' && (
          <DashboardView
            lessons={state.lessons}
            events={state.events}
            sessions={state.sessions}
            goals={state.goals}
            onUpdateGoals={handleUpdateGoals}
            onOpenLesson={setEditingLesson}
            onReviewDone={handleReviewDone}
            onStartPomodoroForLesson={handleStartPomodoro}
            onJumpToSubject={(groupName) => {
              setGroupFilter(groupName);
              setActiveTab('lessons');
            }}
            onJumpToTab={(tab) => setActiveTab(tab)}
            onAddEventClick={() => {
              setCalendarOpenAdd(true);
              setActiveTab('calendar');
            }}
          />
        )}

        {activeTab === 'lessons' && (
          <LessonsView
            lessons={state.lessons}
            groupFilter={groupFilter}
            onClearGroupFilter={() => setGroupFilter(null)}
            onOpenLesson={setEditingLesson}
            onNewLesson={handleNewLesson}
            onQuickSaveLesson={handleSaveLesson}
            onReviewDone={handleReviewDone}
            onStartPomodoroForLesson={handleStartPomodoro}
          />
        )}

        {activeTab === 'calendar' && (
          <CalendarView
            lessons={state.lessons}
            events={state.events}
            subjects={subjects}
            openAddEventInitially={calendarOpenAdd}
            onAddEvent={handleAddEvent}
            onDeleteEvent={handleDeleteEvent}
            onOpenLesson={setEditingLesson}
            onReviewDone={handleReviewDone}
          />
        )}

        {activeTab === 'guides' && (
          <GuidesAndGradesView
            pinnedResources={state.pinnedResources}
            guides={state.guides}
            onAddPinned={handleAddPinned}
            onDeletePinned={handleDeletePinned}
            onUpdateGuide={handleUpdateGuide}
            onAddGuide={handleAddGuide}
          />
        )}

        {/* Footer */}
        <footer className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--glass-border-subtle)] pt-5 text-xs text-[var(--text-muted)]">
          <span>
            Sổ học tập · Năm 3 — Liquid Glass Edition · Lưu trữ cục bộ & sẵn sàng đồng bộ Google Sheet
          </span>
          <a
            href={state.sync.sheetUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline dark:text-blue-400"
          >
            Mở Google Sheet gốc
            <ArrowUpRight size={13} />
          </a>
        </footer>
      </main>

      {/* Floating Liquid Glass Pomodoro Dock */}
      <PomodoroDock
        lessons={state.lessons}
        activeLessonId={pomoLessonId}
        expanded={pomoExpanded}
        onExpandedChange={setPomoExpanded}
        onSelectLesson={setPomoLessonId}
        onLogFocusSession={handleLogFocusSession}
      />

      {/* Lesson Detail / Form Modal */}
      {editingLesson && (
        <LessonModal
          key={editingLesson.id}
          lesson={editingLesson}
          existing={state.lessons.some((x) => x.id === editingLesson.id)}
          subjects={subjects}
          onSave={handleSaveLesson}
          onDelete={handleDeleteLesson}
          onStartPomodoro={handleStartPomodoro}
          onClose={() => setEditingLesson(null)}
        />
      )}

      {/* Google Sheet Sync & Backup Modal */}
      {syncOpen && (
        <SyncModal
          state={state}
          onUpdateSyncUrl={(appsScriptUrl, autoSync) => {
            setState((prev) => ({
              ...prev,
              sync: { ...prev.sync, appsScriptUrl, autoSync },
            }));
          }}
          onApplySyncedData={(data, syncedAt) => {
            setState((prev) => ({
              ...prev,
              ...data,
              sync: {
                ...prev.sync,
                lastSyncedAt: syncedAt ?? prev.sync.lastSyncedAt,
              },
            }));
          }}
          onResetDefault={() => {
            const fresh = clearAppState();
            setState(fresh);
          }}
          onClose={() => setSyncOpen(false)}
        />
      )}

      {/* Command Palette (Ctrl+K) */}
      {cmdOpen && (
        <CommandPalette
          lessons={state.lessons}
          theme={state.theme}
          onSelectLesson={setEditingLesson}
          onNavigate={(tab) => setActiveTab(tab)}
          onNewLesson={() => handleNewLesson()}
          onToggleTheme={() =>
            setState((prev) => ({
              ...prev,
              theme: prev.theme === 'light' ? 'dark' : 'light',
            }))
          }
          onOpenSync={() => setSyncOpen(true)}
          onOpenPomodoro={() => setPomoExpanded(true)}
          onClose={() => setCmdOpen(false)}
        />
      )}

      {/* Liquid Glass Toast */}
      {toast && (
        <div
          role="status"
          className="glass-pill animate-pop-in fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 border-emerald-400/45 bg-emerald-600/90 px-4 py-2.5 text-xs font-bold text-white shadow-xl"
        >
          <Check size={15} />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
