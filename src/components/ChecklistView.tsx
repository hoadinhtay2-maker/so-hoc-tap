import { Fragment, useMemo, useState, type ReactNode } from 'react';
import {
  Calendar,
  Check,
  ChevronDown,
  Edit3,
  FileText,
  Flag,
  GripVertical,
  ListChecks,
  ListPlus,
  NotebookPen,
  Pin,
  Play,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ChecklistSubItem,
  LessonPriority,
  QuickNote,
  QuickNoteColor,
  TodoTask,
} from '@/lib/types';
import {
  addDaysISO,
  diffDaysISO,
  formatShortDateVN,
  todayISO,
} from '@/lib/study-utils';

interface ChecklistViewProps {
  todos: TodoTask[];
  quickNotes: QuickNote[];
  subjects: string[];
  onAddTodo: (task: TodoTask) => void;
  onUpdateTodo: (task: TodoTask) => void;
  onDeleteTodo: (id: string) => void;
  onReorderTodos: (nextTodos: TodoTask[]) => void;
  onClearCompletedTodos: () => void;
  onAddQuickNote: (note: QuickNote) => void;
  onUpdateQuickNote: (note: QuickNote) => void;
  onDeleteQuickNote: (id: string) => void;
  onConvertNoteToTodos: (note: QuickNote) => void;
  onStartPomodoro: () => void;
}

type SmartFilter = 'all' | 'today' | 'important' | 'upcoming' | 'done';

const DEFAULT_CATEGORIES = ['Học tập', 'Bài tập nhóm', 'Ôn thi', 'Thực hành', 'Cá nhân'];

const NOTE_COLORS: Array<{
  key: QuickNoteColor;
  label: string;
  bar: string;
  dot: string;
}> = [
  { key: 'sky', label: 'Xanh biển', bar: 'bg-sky-600', dot: 'bg-sky-600' },
  { key: 'emerald', label: 'Xanh ngọc', bar: 'bg-emerald-600', dot: 'bg-emerald-600' },
  { key: 'amber', label: 'Hổ phách', bar: 'bg-amber-600', dot: 'bg-amber-600' },
  { key: 'rose', label: 'Đỏ san hô', bar: 'bg-rose-600', dot: 'bg-rose-600' },
  { key: 'slate', label: 'Xám đá', bar: 'bg-slate-600', dot: 'bg-slate-600' },
];

function renderNoteInlineBold(text: string): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-bold text-[var(--text-primary)]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

function renderFormattedNote(content: string): ReactNode {
  const lines = content.split('\n');
  return (
    <div className="space-y-1 text-xs leading-relaxed text-[var(--text-secondary)]">
      {lines.map((raw, i) => {
        const line = raw.trim();
        if (!line) return <div key={i} className="h-1" aria-hidden="true" />;
        const colonMatch = line.match(/^([•\-–*]?\s*[^:\n]{2,48}:)(.*)$/);
        if (colonMatch && !/^https?:$/i.test(colonMatch[1].trim())) {
          return (
            <p key={i} className="m-0">
              <strong className="font-bold text-[var(--text-primary)]">{colonMatch[1]}</strong>
              {colonMatch[2] ? renderNoteInlineBold(colonMatch[2]) : null}
            </p>
          );
        }
        return (
          <p key={i} className="m-0">
            {renderNoteInlineBold(line)}
          </p>
        );
      })}
    </div>
  );
}

export function ChecklistView({
  todos,
  quickNotes,
  subjects,
  onAddTodo,
  onUpdateTodo,
  onDeleteTodo,
  onReorderTodos,
  onClearCompletedTodos,
  onAddQuickNote,
  onUpdateQuickNote,
  onDeleteQuickNote,
  onConvertNoteToTodos,
  onStartPomodoro,
}: ChecklistViewProps) {
  const today = todayISO();
  const tomorrow = addDaysISO(today, 1);

  // Filters & search
  const [smartFilter, setSmartFilter] = useState<SmartFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState('Tất cả nhãn');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);

  // Quick Add Task state (Todoist-inspired)
  const [newTitle, setNewTitle] = useState('');
  const [newDueDate, setNewDueDate] = useState<string>(today);
  const [newPriority, setNewPriority] = useState<LessonPriority>('medium');
  const [newCategory, setNewCategory] = useState('Học tập');

  // Inline subtask draft per expanded task
  const [subtaskDraft, setSubtaskDraft] = useState('');

  // Quick Note form state
  const [creatingNote, setCreatingNote] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteColor, setNoteColor] = useState<QuickNoteColor>('sky');

  const allCategories = useMemo(
    () => [
      ...new Set([
        ...DEFAULT_CATEGORIES,
        ...subjects,
        ...todos.map((t) => t.category).filter(Boolean),
      ]),
    ],
    [subjects, todos]
  );

  const counts = useMemo(() => {
    const active = todos.filter((t) => !t.done);
    const done = todos.filter((t) => t.done);
    const dueToday = active.filter((t) => t.dueDate && t.dueDate <= today);
    const important = active.filter((t) => t.priority === 'high' || t.pinned);
    const upcoming = active.filter((t) => t.dueDate && t.dueDate > today);
    const pct = todos.length ? Math.round((done.length / todos.length) * 100) : 0;
    return {
      total: todos.length,
      activeCount: active.length,
      doneCount: done.length,
      todayCount: dueToday.length,
      importantCount: important.length,
      upcomingCount: upcoming.length,
      pct,
    };
  }, [todos, today]);

  const filteredTodos = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('vi');
    return todos
      .filter((t) => {
        if (smartFilter === 'today') return !t.done && Boolean(t.dueDate && t.dueDate <= today);
        if (smartFilter === 'important') return !t.done && (t.priority === 'high' || t.pinned);
        if (smartFilter === 'upcoming') return !t.done && Boolean(t.dueDate && t.dueDate > today);
        if (smartFilter === 'done') return t.done;
        return true;
      })
      .filter((t) => categoryFilter === 'Tất cả nhãn' || t.category === categoryFilter)
      .filter((t) => {
        if (!q) return true;
        const subText = t.subtasks.map((s) => s.text).join(' ');
        return `${t.title} ${t.category} ${t.note || ''} ${subText}`
          .toLocaleLowerCase('vi')
          .includes(q);
      })
      .sort((a, b) => {
        // Keep active above completed on "Tất cả", and pinned active tasks first
        if (smartFilter === 'all' && a.done !== b.done) return a.done ? 1 : -1;
        if (!a.done && !b.done && Boolean(a.pinned) !== Boolean(b.pinned)) {
          return a.pinned ? -1 : 1;
        }
        return 0;
      });
  }, [todos, smartFilter, categoryFilter, query, today]);

  const sortedNotes = useMemo(() => {
    return [...quickNotes].sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }, [quickNotes]);

  function handleQuickAdd(e: React.FormEvent) {
    e.preventDefault();
    const clean = newTitle.trim();
    if (!clean) return;
    onAddTodo({
      id: crypto.randomUUID(),
      title: clean,
      done: false,
      createdAt: new Date().toISOString(),
      dueDate: newDueDate || undefined,
      priority: newPriority,
      category: newCategory || 'Học tập',
      pinned: newPriority === 'high',
      note: '',
      subtasks: [],
    });
    setNewTitle('');
    if (smartFilter === 'done') setSmartFilter('all');
  }

  function toggleTodoDone(task: TodoTask) {
    const nextDone = !task.done;
    onUpdateTodo({
      ...task,
      done: nextDone,
      completedAt: nextDone ? today : undefined,
    });
  }

  function addSubtask(task: TodoTask) {
    const clean = subtaskDraft.trim();
    if (!clean) return;
    const item: ChecklistSubItem = {
      id: crypto.randomUUID(),
      text: clean,
      done: false,
    };
    onUpdateTodo({
      ...task,
      subtasks: [...task.subtasks, item],
    });
    setSubtaskDraft('');
  }

  function toggleSubtask(task: TodoTask, subId: string) {
    const nextSubs = task.subtasks.map((s) => (s.id === subId ? { ...s, done: !s.done } : s));
    onUpdateTodo({ ...task, subtasks: nextSubs });
  }

  function removeSubtask(task: TodoTask, subId: string) {
    onUpdateTodo({
      ...task,
      subtasks: task.subtasks.filter((s) => s.id !== subId),
    });
  }

  function handleDropTask(targetId: string) {
    if (!dragId || dragId === targetId) return;
    const fromIdx = todos.findIndex((t) => t.id === dragId);
    const toIdx = todos.findIndex((t) => t.id === targetId);
    setDragId(null);
    if (fromIdx < 0 || toIdx < 0) return;
    const copy = [...todos];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    onReorderTodos(copy);
  }

  function startEditNote(note: QuickNote) {
    setCreatingNote(false);
    setEditingNoteId(note.id);
    setNoteTitle(note.title);
    setNoteContent(note.content);
    setNoteColor(note.color);
  }

  function saveNoteForm(e: React.FormEvent) {
    e.preventDefault();
    if (!noteTitle.trim() && !noteContent.trim()) return;
    const nowIso = new Date().toISOString();
    if (editingNoteId) {
      const existing = quickNotes.find((n) => n.id === editingNoteId);
      if (existing) {
        onUpdateQuickNote({
          ...existing,
          title: noteTitle.trim() || 'Ghi chú nhanh',
          content: noteContent.trim(),
          color: noteColor,
          updatedAt: nowIso,
        });
      }
      setEditingNoteId(null);
    } else {
      onAddQuickNote({
        id: crypto.randomUUID(),
        title: noteTitle.trim() || 'Ghi chú nhanh',
        content: noteContent.trim(),
        color: noteColor,
        pinned: false,
        updatedAt: nowIso,
      });
      setCreatingNote(false);
    }
    setNoteTitle('');
    setNoteContent('');
  }

  function dueBadge(dueDate?: string, done?: boolean) {
    if (!dueDate) return null;
    const diff = diffDaysISO(today, dueDate);
    if (done) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-500/12 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
          <Calendar size={11} />
          {formatShortDateVN(dueDate)}
        </span>
      );
    }
    if (diff < 0) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-xs font-bold text-rose-800 dark:text-rose-200">
          <Calendar size={11} />
          Trễ {Math.abs(diff)}d ({formatShortDateVN(dueDate)})
        </span>
      );
    }
    if (diff === 0) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/18 px-2 py-0.5 text-xs font-bold text-amber-900 dark:text-amber-200">
          <Calendar size={11} />
          Hôm nay
        </span>
      );
    }
    if (diff === 1) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2 py-0.5 text-xs font-bold text-sky-900 dark:text-sky-200">
          <Calendar size={11} />
          Ngày mai
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-black/5 px-2 py-0.5 text-xs font-semibold text-[var(--text-secondary)] dark:bg-white/10">
        <Calendar size={11} />
        {formatShortDateVN(dueDate)}
      </span>
    );
  }

  const priorityRingCls = (p: LessonPriority) => {
    if (p === 'high') return 'border-rose-600 hover:bg-rose-500/12';
    if (p === 'low') return 'border-slate-400 hover:bg-slate-500/12';
    return 'border-blue-600 hover:bg-blue-500/12';
  };

  const smartTabs: Array<{ id: SmartFilter; label: string; count: number }> = [
    { id: 'all', label: 'Tất cả', count: counts.total },
    { id: 'today', label: 'Hôm nay', count: counts.todayCount },
    { id: 'important', label: 'Quan trọng', count: counts.importantCount },
    { id: 'upcoming', label: 'Sắp tới', count: counts.upcomingCount },
    { id: 'done', label: 'Đã xong', count: counts.doneCount },
  ];

  return (
    <div className="space-y-5">
      {/* Top Progress + Todoist-style Quick Add Bar */}
      <section className="glass-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-800 dark:text-emerald-300">
              <ListChecks size={20} />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
                  Checklist & Ghi chú công việc
                </h2>
                <span className="rounded-full bg-emerald-500/16 px-2.5 py-0.5 text-xs font-bold text-emerald-900 dark:text-emerald-200">
                  {counts.doneCount}/{counts.total} xong ({counts.pct}%)
                </span>
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                Lên việc nhanh, chia bước nhỏ (sub-checklist), ghi chú chi tiết và bấm Focus Pomodoro ngay khi bắt tay làm.
              </p>
            </div>
          </div>

          <div className="w-full sm:w-52">
            <div className="flex items-center justify-between text-xs font-bold text-[var(--text-secondary)]">
              <span>Tiến độ hoàn thành</span>
              <span>{counts.pct}%</span>
            </div>
            <div className="liquid-progress-track mt-1.5 !h-2">
              <div className="liquid-progress-fill" style={{ width: `${counts.pct}%` }} />
            </div>
          </div>
        </div>

        {/* Lightning Quick-Add Bar */}
        <form onSubmit={handleQuickAdd} className="mt-4 space-y-2.5">
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="glass-input flex flex-1 items-center gap-2.5 !py-0">
              <Plus size={17} className="shrink-0 text-blue-700 dark:text-sky-400" />
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Thêm việc cần làm... (VD: In slide Dược lý, Quay video nhóm KHHV — nhấn Enter)"
                className="w-full bg-transparent py-2.5 text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
              />
            </div>
            <button type="submit" className="btn-liquid-primary shrink-0 !px-5 !py-2.5 !text-xs">
              <Plus size={15} />
              Thêm việc
            </button>
          </div>

          {/* Inline Quick Chips (Date + Priority + Category) */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setNewDueDate(today)}
                className={`rounded-full px-2.5 py-1 font-bold transition ${
                  newDueDate === today
                    ? 'bg-blue-700 text-white'
                    : 'bg-black/5 text-[var(--text-secondary)] hover:bg-black/10 dark:bg-white/8'
                }`}
              >
                Hôm nay
              </button>
              <button
                type="button"
                onClick={() => setNewDueDate(tomorrow)}
                className={`rounded-full px-2.5 py-1 font-bold transition ${
                  newDueDate === tomorrow
                    ? 'bg-blue-700 text-white'
                    : 'bg-black/5 text-[var(--text-secondary)] hover:bg-black/10 dark:bg-white/8'
                }`}
              >
                Ngày mai
              </button>
              <button
                type="button"
                onClick={() => setNewDueDate('')}
                className={`rounded-full px-2.5 py-1 font-bold transition ${
                  newDueDate === ''
                    ? 'bg-blue-700 text-white'
                    : 'bg-black/5 text-[var(--text-secondary)] hover:bg-black/10 dark:bg-white/8'
                }`}
              >
                Không hạn
              </button>
              <input
                type="date"
                aria-label="Chọn hạn công việc"
                value={newDueDate}
                onChange={(e) => setNewDueDate(e.target.value)}
                className="glass-input !w-auto !rounded-full !px-2.5 !py-1 !text-xs"
              />
            </div>

            <select
              aria-label="Mức ưu tiên"
              value={newPriority}
              onChange={(e) => setNewPriority(e.target.value as LessonPriority)}
              className="glass-input !w-auto !rounded-full !px-3 !py-1 !text-xs font-semibold"
            >
              <option value="high">Ưu tiên: Cao</option>
              <option value="medium">Ưu tiên: Trung bình</option>
              <option value="low">Ưu tiên: Thấp</option>
            </select>

            <select
              aria-label="Nhãn / Môn học"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              className="glass-input !w-auto !max-w-[200px] !rounded-full !px-3 !py-1 !text-xs font-semibold"
            >
              {allCategories.map((c) => (
                <option key={c} value={c}>
                  Nhãn: {c}
                </option>
              ))}
            </select>
          </div>
        </form>
      </section>

      {/* Main 2-Column Workspace: Checklist (Left) + Quick Notes Scratchpad (Right) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* LEFT: Smart Lists & Checklist */}
        <section className="glass-surface p-4 sm:p-5 lg:col-span-8">
          {/* Smart Lists Switcher + Search/Filter */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
            <div className="glass-rail no-scrollbar flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto sm:flex-wrap">
              {smartTabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSmartFilter(t.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold transition ${
                    smartFilter === t.id
                      ? 'seg-active'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span>{t.label}</span>
                  <span className="rounded-full bg-black/8 px-1.5 py-0.5 text-xs dark:bg-white/12">
                    {t.count}
                  </span>
                </button>
              ))}
            </div>

            {counts.doneCount > 0 && (
              <button
                type="button"
                onClick={onClearCompletedTodos}
                className="btn-liquid-glass !px-3 !py-1.5 !text-xs !text-rose-800 dark:!text-rose-300"
              >
                <Trash2 size={13} />
                Dọn {counts.doneCount} việc xong
              </button>
            )}
          </div>

          {/* Search + Category Filter */}
          <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-12">
            <div className="glass-input flex items-center gap-2 !py-0 sm:col-span-7">
              <Search size={15} className="shrink-0 text-[var(--text-muted)]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm việc cần làm, bước nhỏ, ghi chú..."
                className="w-full bg-transparent py-2 text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
              />
            </div>
            <div className="sm:col-span-5">
              <select
                aria-label="Lọc theo nhãn"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="glass-input !py-2 !text-xs font-semibold"
              >
                <option value="Tất cả nhãn">Tất cả nhãn / môn</option>
                {allCategories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Checklist Items (Hairline-divided, drag-and-drop, inline Things-3 expansion) */}
          <div className="mt-4 divide-y divide-[var(--glass-border-subtle)]">
            {filteredTodos.length === 0 ? (
              <div className="py-12 text-center">
                <Sparkles size={26} className="mx-auto text-blue-700 dark:text-sky-400" />
                <p className="mt-2.5 text-sm font-bold text-[var(--text-primary)]">
                  {smartFilter === 'done'
                    ? 'Chưa có công việc nào được đánh dấu hoàn thành.'
                    : 'Không còn việc nào trong mục này — thật gọn gàng!'}
                </p>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Gõ vào ô phía trên và nhấn Enter để thêm việc mới ngay lập tức.
                </p>
              </div>
            ) : (
              filteredTodos.map((task) => {
                const isExpanded = expandedId === task.id;
                const subDone = task.subtasks.filter((s) => s.done).length;
                const subTotal = task.subtasks.length;

                return (
                  <div
                    key={task.id}
                    draggable
                    onDragStart={() => setDragId(task.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => handleDropTask(task.id)}
                    onDragEnd={() => setDragId(null)}
                    className="py-3 first:pt-1"
                  >
                    {/* Main Task Row */}
                    <div className="glass-row -mx-2 flex items-start gap-2.5 px-2 py-1.5">
                      <span
                        className="mt-1 hidden cursor-grab text-[var(--text-muted)] opacity-50 hover:opacity-100 active:cursor-grabbing sm:inline"
                        title="Kéo để sắp xếp thứ tự"
                      >
                        <GripVertical size={15} />
                      </span>

                      {/* Things-3 Circular Priority Checkbox */}
                      <button
                        type="button"
                        onClick={() => toggleTodoDone(task)}
                        aria-label={task.done ? 'Bỏ đánh dấu hoàn thành' : 'Đánh dấu hoàn thành'}
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition ${
                          task.done
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : priorityRingCls(task.priority)
                        }`}
                      >
                        {task.done && <Check size={12} strokeWidth={3} />}
                      </button>

                      {/* Task Content Clickable to Expand */}
                      <button
                        type="button"
                        onClick={() => {
                          setExpandedId(isExpanded ? null : task.id);
                          setSubtaskDraft('');
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div
                          className={`text-sm font-bold leading-snug ${
                            task.done
                              ? 'text-[var(--text-muted)] line-through'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {task.title}
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full bg-blue-500/12 px-2.5 py-0.5 text-xs font-semibold text-blue-900 dark:text-sky-200">
                            {task.category}
                          </span>
                          {dueBadge(task.dueDate, task.done)}
                          {task.priority === 'high' && !task.done && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/14 px-2 py-0.5 text-xs font-bold text-rose-800 dark:text-rose-200">
                              <Flag size={11} />
                              Cao
                            </span>
                          )}
                          {subTotal > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-teal-500/14 px-2 py-0.5 text-xs font-bold text-teal-900 dark:text-teal-200">
                              <ListChecks size={12} />
                              {subDone}/{subTotal} bước
                            </span>
                          )}
                          {task.note && (
                            <span
                              className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)]"
                              title="Có ghi chú chi tiết"
                            >
                              <FileText size={12} />
                              Ghi chú
                            </span>
                          )}
                        </div>
                      </button>

                      {/* Right Quick Actions */}
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onUpdateTodo({ ...task, pinned: !task.pinned })}
                          className={`rounded-lg p-1.5 transition ${
                            task.pinned
                              ? 'text-amber-700 dark:text-amber-300'
                              : 'text-[var(--text-muted)] hover:text-amber-700'
                          }`}
                          title={task.pinned ? 'Bỏ đánh dấu quan trọng' : 'Đánh dấu quan trọng'}
                        >
                          <Star size={15} fill={task.pinned ? 'currentColor' : 'none'} />
                        </button>

                        {!task.done && (
                          <button
                            type="button"
                            onClick={onStartPomodoro}
                            className="rounded-lg p-1.5 text-blue-800 hover:bg-blue-500/12 dark:text-sky-300"
                            title="Bật đồng hồ Pomodoro Focus để làm việc này"
                          >
                            <Play size={14} />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setExpandedId(isExpanded ? null : task.id);
                            setSubtaskDraft('');
                          }}
                          className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-black/5 dark:hover:bg-white/10"
                          aria-label="Mở chi tiết đầu việc"
                        >
                          <ChevronDown
                            size={15}
                            className={`transition-transform duration-200 ${
                              isExpanded ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    {/* Expanded Inline Details (Title + Subtasks + Note + Metadata) */}
                    {isExpanded && (
                      <div className="animate-pop-in mt-2.5 ml-0 space-y-4 border-t border-[var(--glass-border-subtle)] pt-3.5 sm:ml-10">
                        {/* Inline Title Edit */}
                        <div>
                          <label className="block text-xs font-bold text-[var(--text-primary)]">
                            Tên công việc
                            <input
                              type="text"
                              value={task.title}
                              onChange={(e) => onUpdateTodo({ ...task, title: e.target.value })}
                              className="glass-input mt-1 !py-1.5 !text-xs font-bold"
                            />
                          </label>
                        </div>

                        {/* Sub-checklist */}
                        <div>
                          <div className="text-xs font-bold text-[var(--text-primary)]">
                            Các bước nhỏ ({subDone}/{subTotal})
                          </div>
                          {task.subtasks.length > 0 && (
                            <div className="mt-2 space-y-1.5">
                              {task.subtasks.map((sub) => (
                                <div key={sub.id} className="flex items-center gap-2.5 text-xs">
                                  <button
                                    type="button"
                                    onClick={() => toggleSubtask(task, sub.id)}
                                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                                      sub.done
                                        ? 'border-emerald-600 bg-emerald-600 text-white'
                                        : 'border-slate-400 hover:border-blue-600'
                                    }`}
                                  >
                                    {sub.done && <Check size={10} strokeWidth={3} />}
                                  </button>
                                  <span
                                    className={`flex-1 ${
                                      sub.done
                                        ? 'text-[var(--text-muted)] line-through'
                                        : 'text-[var(--text-primary)]'
                                    }`}
                                  >
                                    {sub.text}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => removeSubtask(task, sub.id)}
                                    className="rounded p-0.5 text-[var(--text-muted)] hover:text-rose-700"
                                    title="Xóa bước nhỏ"
                                  >
                                    <X size={13} />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}

                          <div className="mt-2 flex items-center gap-2">
                            <input
                              type="text"
                              value={subtaskDraft}
                              onChange={(e) => setSubtaskDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  addSubtask(task);
                                }
                              }}
                              placeholder="+ Thêm bước nhỏ rồi nhấn Enter..."
                              className="glass-input !py-1.5 !text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => addSubtask(task)}
                              className="btn-liquid-glass shrink-0 !px-3 !py-1.5 !text-xs"
                            >
                              Thêm
                            </button>
                          </div>
                        </div>

                        {/* Task Note */}
                        <div>
                          <label className="block text-xs font-bold text-[var(--text-primary)]">
                            Ghi chú chi tiết
                            <textarea
                              rows={3}
                              value={task.note || ''}
                              onChange={(e) => onUpdateTodo({ ...task, note: e.target.value })}
                              placeholder="Ghi link tài liệu, yêu cầu giảng viên, thành viên nhóm..."
                              className="glass-input mt-1.5 resize-y !text-xs leading-relaxed"
                            />
                          </label>
                        </div>

                        {/* Inline Metadata + Delete */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="date"
                              aria-label="Sửa hạn hoàn thành"
                              value={task.dueDate || ''}
                              onChange={(e) =>
                                onUpdateTodo({ ...task, dueDate: e.target.value || undefined })
                              }
                              className="glass-input !w-auto !py-1 !text-xs"
                            />
                            <select
                              aria-label="Sửa mức ưu tiên"
                              value={task.priority}
                              onChange={(e) =>
                                onUpdateTodo({
                                  ...task,
                                  priority: e.target.value as LessonPriority,
                                })
                              }
                              className="glass-input !w-auto !py-1 !text-xs font-semibold"
                            >
                              <option value="high">Ưu tiên cao</option>
                              <option value="medium">Trung bình</option>
                              <option value="low">Thấp</option>
                            </select>
                            <select
                              aria-label="Sửa nhãn"
                              value={task.category}
                              onChange={(e) => onUpdateTodo({ ...task, category: e.target.value })}
                              className="glass-input !w-auto !max-w-[180px] !py-1 !text-xs font-semibold"
                            >
                              {allCategories.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                          </div>

                          <button
                            type="button"
                            onClick={() => onDeleteTodo(task.id)}
                            className="inline-flex items-center gap-1 text-xs font-bold text-rose-800 hover:underline dark:text-rose-300"
                          >
                            <Trash2 size={13} />
                            Xóa việc này
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* RIGHT: Quick Notes Scratchpad (Apple Notes / Google Keep style + 1-click Convert to Checklist) */}
        <section className="glass-surface flex flex-col p-4 sm:p-5 lg:col-span-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <NotebookPen size={18} className="text-blue-700 dark:text-sky-400" />
              <div>
                <h2 className="text-base font-extrabold text-[var(--text-primary)]">
                  Ghi chú nhanh
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Note nhanh ý tưởng & chuyển thành Checklist 1 chạm.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingNoteId(null);
                setNoteTitle('');
                setNoteContent('');
                setNoteColor('sky');
                setCreatingNote((v) => !v);
              }}
              className="btn-liquid-primary !px-3 !py-1.5 !text-xs"
            >
              {creatingNote ? <X size={13} /> : <Plus size={13} />}
              {creatingNote ? 'Đóng' : 'Tạo note'}
            </button>
          </div>

          {/* Create / Edit Quick Note Form */}
          {(creatingNote || editingNoteId) && (
            <form
              onSubmit={saveNoteForm}
              className="animate-pop-in mt-4 space-y-2.5 border-y border-[var(--glass-border-subtle)] py-4"
            >
              <input
                type="text"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Tiêu đề ghi chú..."
                className="glass-input !py-2 !text-sm font-bold"
              />
              <textarea
                rows={4}
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="Gõ mỗi dòng 1 ý — có thể bấm '→ Checklist' để biến toàn bộ thành các việc cần làm..."
                className="glass-input resize-y !text-xs leading-relaxed"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-[var(--text-muted)]">Màu:</span>
                  {NOTE_COLORS.map((c) => (
                    <button
                      key={c.key}
                      type="button"
                      onClick={() => setNoteColor(c.key)}
                      title={c.label}
                      className={`h-5 w-5 rounded-full transition ${c.dot} ${
                        noteColor === c.key ? 'ring-2 ring-blue-700 ring-offset-2' : 'opacity-65 hover:opacity-100'
                      }`}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCreatingNote(false);
                      setEditingNoteId(null);
                    }}
                    className="btn-liquid-glass !px-3 !py-1 !text-xs"
                  >
                    Hủy
                  </button>
                  <button type="submit" className="btn-liquid-primary !px-3 !py-1 !text-xs">
                    Lưu note
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Notes List (Hairline-divided with vertical color bars, ZERO nested cards!) */}
          <div className="mt-4 divide-y divide-[var(--glass-border-subtle)]">
            {sortedNotes.length === 0 ? (
              <div className="py-8 text-center text-xs text-[var(--text-muted)]">
                Chưa có ghi chú nhanh nào. Bấm <strong>+ Tạo note</strong> để lưu nhanh ý tưởng!
              </div>
            ) : (
              sortedNotes.map((note) => {
                const colorMeta =
                  NOTE_COLORS.find((c) => c.key === note.color) || NOTE_COLORS[0];
                return (
                  <article key={note.id} className="py-3.5 first:pt-1">
                    <div className="flex items-start gap-3">
                      <span
                        className={`mt-1 w-1 shrink-0 self-stretch rounded-full ${colorMeta.bar}`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-extrabold text-[var(--text-primary)]">
                            {note.title}
                          </h3>
                          <div className="flex shrink-0 items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => onUpdateQuickNote({ ...note, pinned: !note.pinned })}
                              className={`rounded p-1 transition ${
                                note.pinned
                                  ? 'text-blue-800 dark:text-sky-300'
                                  : 'text-[var(--text-muted)] hover:text-blue-700'
                              }`}
                              title={note.pinned ? 'Bỏ ghim' : 'Ghim lên đầu'}
                            >
                              <Pin size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => startEditNote(note)}
                              className="rounded p-1 text-[var(--text-muted)] hover:text-blue-700"
                              title="Chỉnh sửa ghi chú"
                            >
                              <Edit3 size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteQuickNote(note.id)}
                              className="rounded p-1 text-[var(--text-muted)] hover:text-rose-700"
                              title="Xóa ghi chú"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>

                        <div className="mt-1.5">{renderFormattedNote(note.content)}</div>

                        <div className="mt-2.5 flex items-center justify-between gap-2">
                          <span className="text-xs text-[var(--text-muted)]">
                            {formatShortDateVN(note.updatedAt.slice(0, 10))}
                          </span>
                          <button
                            type="button"
                            onClick={() => onConvertNoteToTodos(note)}
                            className="inline-flex items-center gap-1 rounded-full bg-emerald-500/14 px-2.5 py-1 text-xs font-bold text-emerald-900 transition hover:bg-emerald-500/24 dark:text-emerald-200"
                            title="Chuyển các dòng trong ghi chú này thành việc cần làm bên cột Checklist"
                          >
                            <ListPlus size={13} />
                            → Checklist
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
