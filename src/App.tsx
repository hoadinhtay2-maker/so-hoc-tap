import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  ArrowUpRight,
  BookMarked,
  BookOpen,
  CalendarDays,
  Check,
  Cloud,
  Command,
  Eye,
  LayoutDashboard,
  Library,
  ListChecks,
  Moon,
  Plus,
  Sun,
} from 'lucide-react';
import type {
  AppState,
  ArchivedSemester,
  Lesson,
  PinnedResource,
  QuickNote,
  SemesterMeta,
  StudyEvent,
  StudyGoals,
  SubjectGuide,
  TodoTask,
} from '@/lib/types';
import { buildArchiveFromState, clearAppState, loadAppState, saveAppState } from '@/lib/storage';
import { advanceSRSStage, todayISO } from '@/lib/study-utils';
import { exportSemesterPackageJSON, pullFromAppsScript, pushToAppsScript } from '@/lib/sync';
import {
  deleteCalendarEventViaAppsScript,
  syncCalendarViaAppsScript,
  type GCalSyncResult,
} from '@/lib/gcal';
import { DashboardView } from './components/DashboardView';
import { LessonsView } from './components/LessonsView';
import { ChecklistView } from './components/ChecklistView';
import { CalendarView } from './components/CalendarView';
import { GuidesAndGradesView } from './components/GuidesAndGradesView';
import { LessonModal } from './components/LessonModal';
import { SyncModal } from './components/SyncModal';
import {
  SemesterModal,
  buildStarterDataFromSubjects,
  type StartNewSemesterPayload,
} from './components/SemesterModal';
import { PomodoroDock } from './components/PomodoroDock';
import { CommandPalette } from './components/CommandPalette';

type TabKey = 'dashboard' | 'lessons' | 'checklist' | 'calendar' | 'guides';

export default function App() {
  const [state, setState] = useState<AppState>(() => loadAppState());
  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');
  const [groupFilter, setGroupFilter] = useState<string | null>(null);
  const [editingLesson, setEditingLesson] = useState<Lesson | null>(null);
  const [syncOpen, setSyncOpen] = useState(false);
  const [semesterOpen, setSemesterOpen] = useState(false);
  const [viewingArchiveId, setViewingArchiveId] = useState<string | null>(null);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [calendarOpenAdd, setCalendarOpenAdd] = useState(false);
  const [calendarOpenAI, setCalendarOpenAI] = useState(false);

  const [pomoExpanded, setPomoExpanded] = useState(false);
  const [pomoLessonId, setPomoLessonId] = useState('');
  const [gcalSyncing, setGcalSyncing] = useState(false);

  const gcalSyncLockRef = useRef(false);
  const cloudSyncLockRef = useRef(false);
  const lastAutoGcalRef = useRef(0);
  const latestStateRef = useRef(state);
  latestStateRef.current = state;

  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3500);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', state.theme === 'dark');
  }, [state.theme]);

  useEffect(() => {
    saveAppState(state);
  }, [state]);

  // 1-Click Magic Auto-Connect Link (#connect=https%3A%2F%2Fscript.google.com%2Fmacros%2Fs%2F...%2Fexec)
  useEffect(() => {
    const applyHashConnect = () => {
      const hash = window.location.hash || '';
      if (!hash.includes('connect=')) return;
      const params = new URLSearchParams(hash.replace(/^#/, ''));
      const rawUrl = (params.get('connect') || '').trim();
      if (
        !rawUrl ||
        !rawUrl.startsWith('https://script.google.com/macros/s/') ||
        !rawUrl.endsWith('/exec')
      ) {
        return;
      }
      // Immediately clear secret URL from address bar & history
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      setState((prev) => ({
        ...prev,
        sync: {
          ...prev.sync,
          appsScriptUrl: rawUrl,
          autoSync: true,
        },
      }));
      showToast('Đã kết nối Đám mây thành công! Đang tải dữ liệu Học kỳ & Lịch mới nhất...');
    };

    applyHashConnect();
    window.addEventListener('hashchange', applyHashConnect);
    return () => window.removeEventListener('hashchange', applyHashConnect);
  }, [showToast]);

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
        const next: AppState = {
          ...updater(prev),
          updatedAt: new Date().toISOString(),
        };
        triggerAutoSync(next);
        return next;
      });
    },
    [triggerAutoSync]
  );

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

  // Determine whether we're viewing an archived semester (read-only) or the active semester
  const viewingArchive = useMemo(
    () =>
      viewingArchiveId
        ? state.archivedSemesters.find((a) => a.id === viewingArchiveId) ?? null
        : null,
    [state.archivedSemesters, viewingArchiveId]
  );

  const isArchivePreview = Boolean(viewingArchive);

  const displayedSemesterLabel = viewingArchive
    ? `${viewingArchive.name} · ${viewingArchive.academicYear}`
    : `${state.currentSemester.name} · ${state.currentSemester.academicYear}`;

  const displayedLessons = viewingArchive ? viewingArchive.snapshot.lessons : state.lessons;
  const displayedEvents = viewingArchive ? viewingArchive.snapshot.events : state.events;
  const displayedSessions = viewingArchive ? viewingArchive.snapshot.sessions : state.sessions;
  const displayedGoals = viewingArchive ? viewingArchive.snapshot.goals : state.goals;
  const displayedPinned = viewingArchive
    ? viewingArchive.snapshot.pinnedResources
    : state.pinnedResources;
  const displayedGuides = viewingArchive ? viewingArchive.snapshot.guides : state.guides;
  const displayedTodos = viewingArchive ? viewingArchive.snapshot.todos || [] : state.todos;
  const displayedQuickNotes = viewingArchive
    ? viewingArchive.snapshot.quickNotes || []
    : state.quickNotes;

  const openTodoCount = useMemo(
    () => displayedTodos.filter((t) => !t.done).length,
    [displayedTodos]
  );

  const subjects = useMemo(
    () => [...new Set(displayedLessons.map((l) => l.subject))],
    [displayedLessons]
  );

  const guardWritable = useCallback(() => {
    if (isArchivePreview) {
      showToast('Đang xem lại học kỳ cũ (chỉ đọc). Hãy quay về kỳ hiện tại để chỉnh sửa.');
      return false;
    }
    return true;
  }, [isArchivePreview, showToast]);

  const handleSaveLesson = useCallback(
    (item: Lesson) => {
      if (!guardWritable()) return;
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
    [guardWritable, updateState, showToast]
  );

  const handleDeleteLesson = useCallback(
    (id: string) => {
      if (!guardWritable()) return;
      updateState((prev) => ({
        ...prev,
        lessons: prev.lessons.filter((l) => l.id !== id),
      }));
      setEditingLesson(null);
      showToast('Đã xóa bài học');
    },
    [guardWritable, updateState, showToast]
  );

  const handleReviewDone = useCallback(
    (lesson: Lesson) => {
      if (!guardWritable()) return;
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
    [guardWritable, updateState, showToast]
  );

  const handleLogFocusSession = useCallback(
    (minutes: number, lesson?: Lesson) => {
      if (!guardWritable()) return;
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
    [guardWritable, updateState, showToast]
  );

  const handleStartPomodoro = useCallback((lesson?: Lesson) => {
    if (lesson) setPomoLessonId(lesson.id);
    setPomoExpanded(true);
  }, []);

  const handleNewLesson = useCallback(
    (defaultSubject?: string) => {
      if (!guardWritable()) return;
      setEditingLesson({
        id: crypto.randomUUID(),
        title: '',
        subject: defaultSubject || subjects[0] || 'Môn học mới',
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
    [guardWritable, subjects]
  );

  const handleUpdateGoals = useCallback(
    (goals: StudyGoals) => {
      if (!guardWritable()) return;
      updateState((prev) => ({ ...prev, goals }));
      showToast('Đã cập nhật mục tiêu học tập');
    },
    [guardWritable, updateState, showToast]
  );

  const handleUpdateHeroCover = useCallback(
    (heroCoverUrl?: string) => {
      setState((prev) => ({ ...prev, heroCoverUrl }));
      showToast(heroCoverUrl ? 'Đã cập nhật ảnh nền Hero!' : 'Đã khôi phục ảnh nền mặc định');
    },
    [showToast]
  );

  const syncGCalNow = useCallback(
    async (
      silent = false,
      overrideEvents?: StudyEvent[],
      overrideUrl?: string
    ): Promise<GCalSyncResult> => {
      const current = latestStateRef.current;
      const targetUrl = (overrideUrl ?? current.sync.appsScriptUrl ?? '').trim();
      if (!targetUrl) {
        return {
          ok: false,
          message:
            'Hãy dán URL Google Apps Script trong mục Đồng bộ để bật đồng bộ tự động 2 chiều với Google Calendar.',
        };
      }
      if (isArchivePreview) {
        return {
          ok: false,
          message: 'Đang xem lại học kỳ cũ (chỉ đọc). Hãy quay về kỳ hiện tại để đồng bộ lịch.',
        };
      }
      if (gcalSyncLockRef.current) {
        return { ok: true, message: 'Đang đồng bộ Google Calendar...' };
      }

      gcalSyncLockRef.current = true;
      lastAutoGcalRef.current = Date.now();
      setGcalSyncing(true);
      try {
        const eventsPayload = overrideEvents ?? current.events;
        const res = await syncCalendarViaAppsScript(targetUrl, eventsPayload);
        if (res.ok) {
          setState((prev) => ({
            ...prev,
            events: res.events ?? prev.events,
            sync: {
              ...prev.sync,
              lastCalendarSyncedAt: res.syncedAt ?? new Date().toISOString(),
            },
          }));
          const changes =
            (res.pulled ?? 0) + (res.pushed ?? 0) + (res.updated ?? 0) + (res.deleted ?? 0);
          if (!silent || changes > 0) {
            showToast(res.message);
          }
        } else if (!silent) {
          showToast(res.message);
        }
        return res;
      } finally {
        gcalSyncLockRef.current = false;
        setGcalSyncing(false);
      }
    },
    [isArchivePreview, showToast]
  );

  // Automatic 2-Way Cloud Database Sync (Google Sheets DB across Laptop & Phone)
  const syncCloudDatabase = useCallback(
    async (silent = true, overrideUrl?: string): Promise<StudyEvent[] | undefined> => {
      const current = latestStateRef.current;
      const targetUrl = (overrideUrl ?? current.sync.appsScriptUrl ?? '').trim();
      if (!targetUrl || isArchivePreview) return undefined;
      if (cloudSyncLockRef.current) return undefined;

      cloudSyncLockRef.current = true;
      try {
        const pullRes = await pullFromAppsScript(targetUrl);
        if (!pullRes.ok) {
          if (!silent) showToast(pullRes.message);
          return undefined;
        }

        const latestLocal = latestStateRef.current;
        const localStamp = latestLocal.updatedAt || '';
        const cloudStamp = pullRes.cloudUpdatedAt || '';

        // Cloud has newer data OR this device is fresh (no local edits yet) -> pull from Cloud DB!
        if (pullRes.hasCloudData && (!localStamp || (cloudStamp && cloudStamp > localStamp))) {
          const pulled = pullRes.data || {};
          const nextEvents = Array.isArray(pulled.events) ? pulled.events : latestLocal.events;
          setState((prev) => ({
            ...prev,
            ...pulled,
            updatedAt: cloudStamp || prev.updatedAt || new Date().toISOString(),
            sync: {
              ...prev.sync,
              lastSyncedAt: pullRes.syncedAt ?? new Date().toISOString(),
            },
          }));
          const semName = pulled.currentSemester?.name || 'Google Sheet';
          showToast(`Đã đồng bộ dữ liệu mới nhất (${semName}) từ Đám mây!`);
          return nextEvents;
        }

        // Local has newer edits OR cloud is still empty -> push local state to Cloud DB!
        if (
          latestLocal.sync.autoSync &&
          (!pullRes.hasCloudData || (localStamp && (!cloudStamp || localStamp > cloudStamp)))
        ) {
          const pushRes = await pushToAppsScript(targetUrl, latestLocal);
          if (pushRes.ok) {
            setState((prev) => ({
              ...prev,
              sync: {
                ...prev.sync,
                lastSyncedAt: pushRes.syncedAt ?? new Date().toISOString(),
              },
            }));
          }
          return latestLocal.events;
        }

        // Timestamps match -> just refresh lastSyncedAt quietly
        setState((prev) => ({
          ...prev,
          sync: {
            ...prev.sync,
            lastSyncedAt: pullRes.syncedAt ?? new Date().toISOString(),
          },
        }));
        return latestLocal.events;
      } finally {
        cloudSyncLockRef.current = false;
      }
    },
    [isArchivePreview, showToast]
  );

  // Real-time Automatic Cloud DB + Google Calendar Sync: on app open, tab focus/return, and every 90s
  useEffect(() => {
    const url = state.sync.appsScriptUrl.trim();
    if (!url || isArchivePreview) return;

    const runFullAutoSync = async () => {
      const syncedEvents = await syncCloudDatabase(true, url);
      await syncGCalNow(true, syncedEvents, url);
    };

    // Immediate sync on mount / when Apps Script URL is connected
    void runFullAutoSync();

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastAutoGcalRef.current < 20_000) return;
      void runFullAutoSync();
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void runFullAutoSync();
      }
    }, 90_000);

    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.clearInterval(intervalId);
    };
  }, [state.sync.appsScriptUrl, isArchivePreview, syncCloudDatabase, syncGCalNow]);

  const handleAddEvent = useCallback(
    (ev: StudyEvent) => {
      if (!guardWritable()) return;
      const nextEvents = [...latestStateRef.current.events, ev];
      updateState((prev) => ({ ...prev, events: [...prev.events, ev] }));
      if (latestStateRef.current.sync.appsScriptUrl.trim()) {
        showToast('Đã thêm lịch mới & đang đẩy lên Google Calendar...');
        void syncGCalNow(true, nextEvents);
      } else {
        showToast('Đã thêm lịch mới');
      }
    },
    [guardWritable, updateState, syncGCalNow, showToast]
  );

  const handleDeleteEvent = useCallback(
    (id: string) => {
      if (!guardWritable()) return;
      const target = latestStateRef.current.events.find((e) => e.id === id);
      updateState((prev) => ({ ...prev, events: prev.events.filter((e) => e.id !== id) }));
      const url = latestStateRef.current.sync.appsScriptUrl.trim();
      if (target?.gcalEventId && url) {
        void deleteCalendarEventViaAppsScript(url, target.gcalEventId, target.date);
        showToast('Đã xóa lịch trên web & Google Calendar');
      } else {
        showToast('Đã xóa lịch sự kiện');
      }
    },
    [guardWritable, updateState, showToast]
  );

  const handleApplyAIEvents = useCallback(
    (nextEvents: StudyEvent[], message: string) => {
      if (!guardWritable()) return;
      updateState((prev) => ({
        ...prev,
        events: nextEvents,
        sync: {
          ...prev.sync,
          lastCalendarSyncedAt: new Date().toISOString(),
        },
      }));
      showToast(message);
    },
    [guardWritable, updateState, showToast]
  );

  const handleAddPinned = useCallback(
    (item: PinnedResource) => {
      if (!guardWritable()) return;
      updateState((prev) => ({ ...prev, pinnedResources: [...prev.pinnedResources, item] }));
      showToast('Đã ghim tài liệu mới');
    },
    [guardWritable, updateState, showToast]
  );

  const handleDeletePinned = useCallback(
    (id: string) => {
      if (!guardWritable()) return;
      updateState((prev) => ({
        ...prev,
        pinnedResources: prev.pinnedResources.filter((p) => p.id !== id),
      }));
      showToast('Đã gỡ tài liệu ghim');
    },
    [guardWritable, updateState, showToast]
  );

  const handleUpdateGuide = useCallback(
    (guide: SubjectGuide) => {
      if (!guardWritable()) return;
      updateState((prev) => ({
        ...prev,
        guides: prev.guides.map((g) => (g.id === guide.id ? guide : g)),
      }));
    },
    [guardWritable, updateState]
  );

  const handleAddGuide = useCallback(
    (guide: SubjectGuide) => {
      if (!guardWritable()) return;
      updateState((prev) => ({ ...prev, guides: [...prev.guides, guide] }));
      showToast('Đã thêm cẩm nang môn học mới');
    },
    [guardWritable, updateState, showToast]
  );

  // ===== Checklist & Quick Notes Handlers =====
  const handleAddTodo = useCallback(
    (task: TodoTask) => {
      if (!guardWritable()) return;
      updateState((prev) => ({ ...prev, todos: [task, ...prev.todos] }));
      showToast('Đã thêm việc cần làm mới');
    },
    [guardWritable, updateState, showToast]
  );

  const handleUpdateTodo = useCallback(
    (task: TodoTask) => {
      if (!guardWritable()) return;
      updateState((prev) => ({
        ...prev,
        todos: prev.todos.map((t) => (t.id === task.id ? task : t)),
      }));
    },
    [guardWritable, updateState]
  );

  const handleDeleteTodo = useCallback(
    (id: string) => {
      if (!guardWritable()) return;
      updateState((prev) => ({
        ...prev,
        todos: prev.todos.filter((t) => t.id !== id),
      }));
      showToast('Đã xóa việc cần làm');
    },
    [guardWritable, updateState, showToast]
  );

  const handleReorderTodos = useCallback(
    (nextTodos: TodoTask[]) => {
      if (!guardWritable()) return;
      updateState((prev) => ({ ...prev, todos: nextTodos }));
    },
    [guardWritable, updateState]
  );

  const handleClearCompletedTodos = useCallback(() => {
    if (!guardWritable()) return;
    updateState((prev) => ({
      ...prev,
      todos: prev.todos.filter((t) => !t.done),
    }));
    showToast('Đã dọn sạch các việc đã hoàn thành');
  }, [guardWritable, updateState, showToast]);

  const handleAddQuickNote = useCallback(
    (note: QuickNote) => {
      if (!guardWritable()) return;
      updateState((prev) => ({ ...prev, quickNotes: [note, ...prev.quickNotes] }));
      showToast('Đã lưu ghi chú nhanh');
    },
    [guardWritable, updateState, showToast]
  );

  const handleUpdateQuickNote = useCallback(
    (note: QuickNote) => {
      if (!guardWritable()) return;
      updateState((prev) => ({
        ...prev,
        quickNotes: prev.quickNotes.map((n) => (n.id === note.id ? note : n)),
      }));
    },
    [guardWritable, updateState]
  );

  const handleDeleteQuickNote = useCallback(
    (id: string) => {
      if (!guardWritable()) return;
      updateState((prev) => ({
        ...prev,
        quickNotes: prev.quickNotes.filter((n) => n.id !== id),
      }));
      showToast('Đã xóa ghi chú');
    },
    [guardWritable, updateState, showToast]
  );

  const handleConvertNoteToTodos = useCallback(
    (note: QuickNote) => {
      if (!guardWritable()) return;
      const lines = note.content
        .split('\n')
        .map((line) =>
          line
            .trim()
            .replace(/^[•\-–*\u2022]+\s*/, '')
            .replace(/^\d+[.)]\s*/, '')
            .replace(/\*\*([^*]+)\*\*/g, '$1')
            .trim()
        )
        .filter(Boolean);
      const titles = lines.length > 0 ? lines : [note.title.trim() || 'Việc từ ghi chú'];
      const category = note.title.trim().slice(0, 28) || 'Ghi chú';
      const nowISO = new Date().toISOString();
      const today = todayISO();
      const newTasks: TodoTask[] = titles.map((title) => ({
        id: crypto.randomUUID(),
        title,
        done: false,
        priority: 'medium',
        category,
        dueDate: today,
        note: '',
        subtasks: [],
        createdAt: nowISO,
      }));
      updateState((prev) => ({ ...prev, todos: [...newTasks, ...prev.todos] }));
      showToast(`Đã chuyển ${newTasks.length} việc từ "${note.title}" sang Checklist!`);
    },
    [guardWritable, updateState, showToast]
  );

  // ===== Semester Packaging & Lifecycle Handlers =====
  const handleUpdateCurrentMeta = useCallback(
    (meta: SemesterMeta) => {
      updateState((prev) => ({ ...prev, currentSemester: meta }));
      showToast(`Đã cập nhật tên học kỳ: ${meta.name}`);
    },
    [updateState, showToast]
  );

  const handleSnapshotOnly = useCallback(
    (archiveName: string, archiveYear: string, archiveNote: string, downloadJson: boolean) => {
      const pkg = buildArchiveFromState(state, archiveName, archiveYear, archiveNote);
      updateState((prev) => ({
        ...prev,
        archivedSemesters: [pkg, ...prev.archivedSemesters],
      }));
      if (downloadJson) {
        exportSemesterPackageJSON(pkg);
      }
      showToast(`Đã đóng gói "${pkg.name}" vào Kho lưu trữ!`);
    },
    [state, updateState, showToast]
  );

  const handleArchiveAndStartNew = useCallback(
    (payload: StartNewSemesterPayload) => {
      const archivedPkg = buildArchiveFromState(
        state,
        payload.archiveName,
        payload.archiveYear,
        payload.archiveNote
      );

      if (payload.downloadArchiveJson) {
        exportSemesterPackageJSON(archivedPkg);
      }

      const carriedLessons: Lesson[] = payload.carryUnfinishedLessons
        ? state.lessons
            .filter((l) => l.status !== 'Finish')
            .map((l) => ({ ...structuredClone(l), id: crypto.randomUUID() }))
        : [];

      const starter = buildStarterDataFromSubjects(
        payload.starterSubjects,
        payload.createStarterLessonPerSubject,
        payload.newSemester.startDate
      );

      const carriedGuides: SubjectGuide[] = payload.keepOldGuides
        ? state.guides.map((g) => ({
            ...structuredClone(g),
            id: crypto.randomUUID(),
            scores: [null, null, null],
          }))
        : [];

      const carriedTodos: TodoTask[] = payload.carryUnfinishedLessons
        ? state.todos
            .filter((t) => !t.done)
            .map((t) => ({ ...structuredClone(t), id: crypto.randomUUID() }))
        : [];

      updateState((prev) => ({
        ...prev,
        currentSemester: payload.newSemester,
        archivedSemesters: [archivedPkg, ...prev.archivedSemesters],
        lessons: [...starter.lessons, ...carriedLessons],
        events: [],
        sessions: [],
        pinnedResources: payload.keepPinnedResources ? prev.pinnedResources : [],
        guides: [...starter.guides, ...carriedGuides],
        todos: carriedTodos,
        quickNotes: payload.keepPinnedResources
          ? prev.quickNotes.filter((n) => n.pinned)
          : [],
      }));

      setViewingArchiveId(null);
      setGroupFilter(null);
      setPomoLessonId('');
      setActiveTab('dashboard');
      setSemesterOpen(false);
      showToast(`Đã đóng gói "${archivedPkg.name}" và khởi tạo kỳ mới "${payload.newSemester.name}"!`);
    },
    [state, updateState, showToast]
  );

  const handleViewArchive = useCallback(
    (archive: ArchivedSemester) => {
      setViewingArchiveId(archive.id);
      setGroupFilter(null);
      setActiveTab('dashboard');
      setSemesterOpen(false);
      showToast(`Đang xem lại gói học kỳ: ${archive.name} (chế độ chỉ đọc)`);
    },
    [showToast]
  );

  const handleRestoreArchive = useCallback(
    (archive: ArchivedSemester) => {
      // Automatically archive current active semester first if it has any lessons/events/guides so nothing is lost
      const hasCurrentData =
        state.lessons.length > 0 ||
        state.events.length > 0 ||
        state.guides.length > 0 ||
        state.todos.length > 0;
      const safetyArchive = hasCurrentData
        ? buildArchiveFromState(
            state,
            state.currentSemester.name,
            state.currentSemester.academicYear,
            state.currentSemester.note || 'Tự động lưu trước khi khôi phục kỳ khác'
          )
        : null;

      updateState((prev) => ({
        ...prev,
        currentSemester: {
          id: archive.id,
          name: archive.name,
          academicYear: archive.academicYear,
          startDate: archive.startDate || todayISO(),
          note: archive.note,
        },
        archivedSemesters: [
          ...(safetyArchive ? [safetyArchive] : []),
          ...prev.archivedSemesters.filter((a) => a.id !== archive.id),
        ],
        lessons: structuredClone(archive.snapshot.lessons),
        events: structuredClone(archive.snapshot.events),
        sessions: structuredClone(archive.snapshot.sessions),
        goals: structuredClone(archive.snapshot.goals),
        pinnedResources: structuredClone(archive.snapshot.pinnedResources),
        guides: structuredClone(archive.snapshot.guides),
        todos: structuredClone(archive.snapshot.todos || []),
        quickNotes: structuredClone(archive.snapshot.quickNotes || []),
      }));

      setViewingArchiveId(null);
      setGroupFilter(null);
      setActiveTab('dashboard');
      setSemesterOpen(false);
      showToast(`Đã khôi phục "${archive.name}" làm học kỳ hiện tại!`);
    },
    [state, updateState, showToast]
  );

  const handleDeleteArchive = useCallback(
    (id: string) => {
      if (viewingArchiveId === id) setViewingArchiveId(null);
      updateState((prev) => ({
        ...prev,
        archivedSemesters: prev.archivedSemesters.filter((a) => a.id !== id),
      }));
      showToast('Đã xóa gói học kỳ khỏi Kho lưu trữ');
    },
    [viewingArchiveId, updateState, showToast]
  );

  const handleImportArchive = useCallback(
    (pkg: ArchivedSemester) => {
      updateState((prev) => ({
        ...prev,
        archivedSemesters: [pkg, ...prev.archivedSemesters],
      }));
    },
    [updateState]
  );

  const navItems: Array<{
    id: TabKey;
    label: string;
    shortLabel: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }> = [
    { id: 'dashboard', label: 'Tổng quan', shortLabel: 'Trang chủ', icon: LayoutDashboard },
    { id: 'lessons', label: 'Kho bài giảng', shortLabel: 'Bài học', icon: Library },
    {
      id: 'checklist',
      label: 'Việc cần làm',
      shortLabel: 'Việc làm',
      icon: ListChecks,
      badge: openTodoCount,
    },
    { id: 'calendar', label: 'Lịch & Thi', shortLabel: 'Lịch', icon: CalendarDays },
    { id: 'guides', label: 'Cẩm nang & Điểm', shortLabel: 'Sổ điểm', icon: BookMarked },
  ];

  return (
    <div className="relative min-h-screen pb-32 md:pb-24">
      {/* Living Crystalline Aurora Canvas */}
      <div className="liquid-canvas" aria-hidden="true">
        <div className="liquid-orb liquid-orb-1" />
        <div className="liquid-orb liquid-orb-2" />
        <div className="liquid-orb liquid-orb-3" />
      </div>

      {/* Floating Liquid Glass Top Header */}
      <header className="sticky top-2.5 z-30 mx-auto max-w-[1440px] px-3 sm:top-3 sm:px-6">
        <div className="glass-pill glass-refract flex items-center justify-between gap-2 px-3 py-2 sm:gap-2.5 sm:px-5 sm:py-2.5">
          {/* Brand + Active Semester Trigger */}
          <div className="flex min-w-0 shrink items-center gap-2 sm:shrink-0 sm:gap-2.5">
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-700 to-sky-600 text-white shadow-sm sm:h-10 sm:w-10"
              aria-label="Về trang tổng quan"
            >
              <BookOpen size={19} />
            </button>
            <div className="min-w-0">
              <button
                type="button"
                onClick={() => setActiveTab('dashboard')}
                className="block whitespace-nowrap text-left text-sm font-extrabold tracking-tight text-[var(--text-primary)]"
              >
                Sổ học tập
              </button>
              <button
                type="button"
                onClick={() => setSemesterOpen(true)}
                className="block max-w-[130px] truncate text-left text-xs font-medium text-[var(--text-muted)] hover:text-blue-700 sm:max-w-[155px] 2xl:max-w-[180px] dark:hover:text-sky-300"
                title="Quản lý & Đóng gói học kỳ"
              >
                {displayedSemesterLabel}
              </button>
            </div>
          </div>

          {/* Desktop Center Navigation Pills */}
          <nav
            aria-label="Điều hướng chính"
            className="glass-rail hidden shrink-0 items-center gap-0.5 xl:flex"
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
                    if (item.id !== 'calendar') {
                      setCalendarOpenAdd(false);
                      setCalendarOpenAI(false);
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-xs font-bold transition ${
                    active
                      ? 'seg-active'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon size={14} />
                  {item.label}
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <span className="rounded-full bg-blue-500/16 px-1.5 py-0.5 text-xs font-extrabold leading-none text-blue-900 dark:bg-sky-400/24 dark:text-sky-100">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Quick Actions */}
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="btn-liquid-glass !hidden shrink-0 whitespace-nowrap !px-2.5 !py-1.5 !text-xs 2xl:!inline-flex"
              title="Tìm kiếm nhanh (Ctrl+K)"
            >
              <Command size={13} />
              <kbd className="rounded bg-black/6 px-1.5 py-0.5 text-xs font-bold text-[var(--text-secondary)] dark:bg-white/10">
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setSemesterOpen(true)}
              className="btn-liquid-glass shrink-0 whitespace-nowrap !px-2.5 !py-1.5 !text-xs"
              title="Đóng gói học kỳ hiện tại & bắt đầu kỳ mới"
            >
              <Archive size={14} />
              <span className="hidden md:inline">Học kỳ</span>
              {state.archivedSemesters.length > 0 && (
                <span className="rounded-full bg-blue-500/16 px-1.5 py-0.5 text-xs font-extrabold leading-none text-blue-900 dark:text-sky-200">
                  {state.archivedSemesters.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setSyncOpen(true)}
              className="btn-liquid-glass shrink-0 whitespace-nowrap !px-2.5 !py-1.5 !text-xs"
              title="Đồng bộ Google Calendar, Sheet & Sao lưu JSON"
            >
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  state.sync.appsScriptUrl ? 'bg-emerald-600' : 'bg-amber-600'
                }`}
              />
              <Cloud size={14} />
              <span className="hidden 2xl:inline">Đồng bộ</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setState((prev) => ({
                  ...prev,
                  theme: prev.theme === 'light' ? 'dark' : 'light',
                }))
              }
              className="btn-liquid-glass shrink-0 !h-9 !w-9 !p-0"
              aria-label="Chuyển chế độ Sáng/Tối"
              title={
                state.theme === 'light'
                  ? 'Chuyển sang Dark Liquid Glass'
                  : 'Chuyển sang Light Liquid Glass'
              }
            >
              {state.theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
            </button>

            <button
              type="button"
              onClick={() => handleNewLesson()}
              disabled={isArchivePreview}
              className="btn-liquid-primary shrink-0 whitespace-nowrap !px-3 !py-2 !text-xs disabled:opacity-50 sm:!px-3.5"
              aria-label="Thêm bài học mới"
            >
              <Plus size={15} />
              <span className="hidden sm:inline">Thêm bài</span>
            </button>
          </div>
        </div>

        {/* Tablet Nav Tabs (md..lg) */}
        <nav
          aria-label="Điều hướng máy tính bảng"
          className="glass-pill mt-2.5 hidden items-center justify-between gap-1 p-1 md:flex xl:hidden"
        >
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
                <span>{item.label}</span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span className="rounded-full bg-blue-500/16 px-1.5 py-0.5 text-xs font-extrabold leading-none text-blue-900 dark:bg-sky-400/24 dark:text-sky-100">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Mobile Floating Liquid Glass Bottom Tab Bar (< md) */}
      <nav
        aria-label="Điều hướng điện thoại"
        className="mobile-bottom-dock fixed inset-x-2.5 bottom-2.5 z-40 grid grid-cols-5 items-center gap-0.5 rounded-[24px] p-1 md:hidden"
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
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`relative flex flex-col items-center justify-center gap-0.5 rounded-[18px] px-0.5 py-2 text-xs font-bold tracking-tight transition ${
                active
                  ? 'seg-active'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span className="relative inline-flex">
                <Icon size={17} />
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span className="absolute -top-1.5 -right-3 flex min-w-[18px] items-center justify-center rounded-full bg-blue-700 px-1 text-xs font-extrabold leading-tight text-white">
                    {item.badge > 9 ? '9+' : item.badge}
                  </span>
                )}
              </span>
              <span className="max-w-full truncate text-xs leading-tight">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Main Content Workspace */}
      <main className="relative z-10 mx-auto max-w-[1440px] px-3 pt-4 sm:px-6 sm:pt-6">
        {/* Read-Only Archive Time-Machine Banner */}
        {viewingArchive && (
          <div className="glass-surface mb-6 flex flex-wrap items-center justify-between gap-3 border-amber-500/40 px-5 py-3.5">
            <div className="flex items-center gap-2.5 text-sm">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-500/18 text-amber-900 dark:text-amber-200">
                <Eye size={16} />
              </span>
              <div>
                <span className="font-bold text-[var(--text-primary)]">
                  Đang xem lại gói học kỳ đã lưu: {viewingArchive.name} ({viewingArchive.academicYear})
                </span>
                <span className="ml-2 text-xs text-[var(--text-muted)]">
                  Chế độ chỉ đọc — dữ liệu kỳ hiện tại được bảo toàn.
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSemesterOpen(true)}
                className="btn-liquid-glass !px-3 !py-1.5 !text-xs"
              >
                Mở Kho học kỳ
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewingArchiveId(null);
                  setGroupFilter(null);
                }}
                className="btn-liquid-primary !px-3.5 !py-1.5 !text-xs"
              >
                <ArrowLeft size={14} />
                Quay về kỳ hiện tại ({state.currentSemester.name})
              </button>
            </div>
          </div>
        )}

        {activeTab === 'dashboard' && (
          <DashboardView
            semesterLabel={displayedSemesterLabel}
            isArchivePreview={isArchivePreview}
            heroCoverUrl={state.heroCoverUrl}
            lessons={displayedLessons}
            events={displayedEvents}
            sessions={displayedSessions}
            goals={displayedGoals}
            onUpdateGoals={handleUpdateGoals}
            onUpdateHeroCover={handleUpdateHeroCover}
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
            onOpenSemesterModal={() => setSemesterOpen(true)}
            onNewLessonClick={() => handleNewLesson()}
          />
        )}

        {activeTab === 'lessons' && (
          <LessonsView
            lessons={displayedLessons}
            groupFilter={groupFilter}
            onClearGroupFilter={() => setGroupFilter(null)}
            onOpenLesson={setEditingLesson}
            onNewLesson={handleNewLesson}
            onQuickSaveLesson={handleSaveLesson}
            onReviewDone={handleReviewDone}
            onStartPomodoroForLesson={handleStartPomodoro}
          />
        )}

        {activeTab === 'checklist' && (
          <ChecklistView
            todos={displayedTodos}
            quickNotes={displayedQuickNotes}
            subjects={subjects}
            onAddTodo={handleAddTodo}
            onUpdateTodo={handleUpdateTodo}
            onDeleteTodo={handleDeleteTodo}
            onReorderTodos={handleReorderTodos}
            onClearCompletedTodos={handleClearCompletedTodos}
            onAddQuickNote={handleAddQuickNote}
            onUpdateQuickNote={handleUpdateQuickNote}
            onDeleteQuickNote={handleDeleteQuickNote}
            onConvertNoteToTodos={handleConvertNoteToTodos}
            onStartPomodoro={() => handleStartPomodoro()}
          />
        )}

        {activeTab === 'calendar' && (
          <CalendarView
            lessons={displayedLessons}
            events={displayedEvents}
            subjects={subjects}
            semesterName={displayedSemesterLabel}
            appsScriptUrl={state.sync.appsScriptUrl}
            gcalSyncing={gcalSyncing}
            lastCalendarSyncedAt={state.sync.lastCalendarSyncedAt}
            openAddEventInitially={calendarOpenAdd}
            openAIScheduleInitially={calendarOpenAI}
            onAddEvent={handleAddEvent}
            onDeleteEvent={handleDeleteEvent}
            onApplyAIEvents={handleApplyAIEvents}
            onSyncGCalNow={() => syncGCalNow(false)}
            onOpenSyncModal={() => setSyncOpen(true)}
            onOpenLesson={setEditingLesson}
            onReviewDone={handleReviewDone}
          />
        )}

        {activeTab === 'guides' && (
          <GuidesAndGradesView
            pinnedResources={displayedPinned}
            guides={displayedGuides}
            onAddPinned={handleAddPinned}
            onDeletePinned={handleDeletePinned}
            onUpdateGuide={handleUpdateGuide}
            onAddGuide={handleAddGuide}
          />
        )}

        {/* Footer */}
        <footer className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--glass-border-subtle)] pt-5 text-xs text-[var(--text-secondary)]">
          <span>
            Sổ học tập · {displayedSemesterLabel} — Lưu trữ cục bộ & sẵn sàng đồng bộ Google Sheet
          </span>
          <a
            href={state.sync.sheetUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-bold text-blue-800 hover:underline dark:text-sky-300"
          >
            Mở Google Sheet gốc
            <ArrowUpRight size={13} />
          </a>
        </footer>
      </main>

      {/* Floating Liquid Glass Pomodoro Dock */}
      <PomodoroDock
        lessons={displayedLessons}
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
          existing={displayedLessons.some((x) => x.id === editingLesson.id)}
          subjects={subjects}
          onSave={handleSaveLesson}
          onDelete={handleDeleteLesson}
          onStartPomodoro={handleStartPomodoro}
          onClose={() => setEditingLesson(null)}
        />
      )}

      {/* Semester Packaging & Archive Manager Modal */}
      {semesterOpen && (
        <SemesterModal
          state={state}
          viewingArchiveId={viewingArchiveId}
          onUpdateCurrentMeta={handleUpdateCurrentMeta}
          onSnapshotOnly={handleSnapshotOnly}
          onArchiveAndStartNew={handleArchiveAndStartNew}
          onViewArchive={handleViewArchive}
          onRestoreArchive={handleRestoreArchive}
          onDeleteArchive={handleDeleteArchive}
          onImportArchive={handleImportArchive}
          onClose={() => setSemesterOpen(false)}
        />
      )}

      {/* Google Sheet & Calendar Sync Modal */}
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
          onSyncGCalWithUrl={(overrideUrl) => syncGCalNow(false, undefined, overrideUrl)}
          onResetDefault={() => {
            const fresh = clearAppState();
            setViewingArchiveId(null);
            setState(fresh);
          }}
          onClose={() => setSyncOpen(false)}
        />
      )}

      {/* Command Palette (Ctrl+K) */}
      {cmdOpen && (
        <CommandPalette
          lessons={displayedLessons}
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
          onOpenSemester={() => setSemesterOpen(true)}
          onOpenSync={() => setSyncOpen(true)}
          onOpenPomodoro={() => setPomoExpanded(true)}
          onOpenAISchedule={() => {
            setCalendarOpenAI(true);
            setActiveTab('calendar');
          }}
          onClose={() => setCmdOpen(false)}
        />
      )}

      {/* Liquid Glass Toast */}
      {toast && (
        <div
          role="status"
          className="glass-pill animate-pop-in fixed bottom-24 left-1/2 z-50 flex max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-2 border-emerald-400/45 bg-emerald-700/95 px-4 py-2.5 text-xs font-bold text-white shadow-xl md:bottom-6"
        >
          <Check size={15} className="shrink-0" />
          <span className="truncate">{toast}</span>
        </div>
      )}
    </div>
  );
}
