export type LessonStatus = 'Chưa học' | 'Đang học' | 'Finish';
export type LessonPriority = 'high' | 'medium' | 'low';

export interface Lesson {
  id: string;
  title: string;
  subject: string;
  status: LessonStatus;
  progress: number;
  studyDate: string;
  completedDate: string;
  links: string;
  docs: boolean;
  note: string;
  priority?: LessonPriority;
  srsStage?: number; // 0..5 corresponding to [1, 3, 7, 14, 30] days
  nextReviewDate?: string; // YYYY-MM-DD
  lastReviewedDate?: string; // YYYY-MM-DD
  studyMinutes?: number;
}

export interface StudyEvent {
  id: string;
  title: string;
  subject: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  endTime?: string; // HH:mm
  period?: string; // e.g. "Tiết 3 - 4"
  location?: string; // e.g. "11.RD"
  instructor?: string;
  courseCode?: string;
  kind: 'class' | 'exam' | 'practical' | 'deadline' | 'review';
  note?: string;
  gcalEventId?: string;
  gcalLink?: string;
}

export interface StudySessionLog {
  id: string;
  date: string; // YYYY-MM-DD
  minutes: number;
  lessonId?: string;
  lessonTitle?: string;
  subject?: string;
  type: 'pomodoro' | 'review' | 'complete';
}

export interface StudyGoals {
  weeklyLessonsTarget: number;
  weeklyMinutesTarget: number;
  semesterTargetPercent: number;
  dailyReviewTarget: number;
}

export interface PinnedResource {
  id: string;
  label: string;
  url: string;
  category: string;
}

export interface SubjectGuide {
  id: string;
  subject: string;
  weights: [number, number, number];
  weightLabels: [string, string, string];
  scores: [number | null, number | null, number | null];
  targetGrade: number;
  content: string;
}

export interface ChecklistSubItem {
  id: string;
  text: string;
  done: boolean;
}

export interface TodoTask {
  id: string;
  title: string;
  done: boolean;
  completedAt?: string; // YYYY-MM-DD
  createdAt: string; // ISO string
  dueDate?: string; // YYYY-MM-DD
  priority: LessonPriority;
  category: string;
  pinned?: boolean;
  note?: string;
  subtasks: ChecklistSubItem[];
}

export type QuickNoteColor = 'sky' | 'emerald' | 'amber' | 'rose' | 'slate';

export interface QuickNote {
  id: string;
  title: string;
  content: string;
  color: QuickNoteColor;
  pinned?: boolean;
  updatedAt: string; // ISO string
}

export interface SemesterMeta {
  id: string;
  name: string; // e.g. "Năm 3 · Học kỳ I"
  academicYear: string; // e.g. "2026"
  startDate: string; // YYYY-MM-DD
  note?: string;
}

export interface SemesterSnapshot {
  lessons: Lesson[];
  events: StudyEvent[];
  sessions: StudySessionLog[];
  goals: StudyGoals;
  pinnedResources: PinnedResource[];
  guides: SubjectGuide[];
  todos?: TodoTask[];
  quickNotes?: QuickNote[];
}

export interface ArchivedSemesterSummary {
  totalLessons: number;
  completedLessons: number;
  completionPercent: number;
  totalStudyMinutes: number;
  subjectCount: number;
  estimatedGpa4: number | null;
  bestStreak: number;
}

export interface ArchivedSemester {
  id: string;
  name: string;
  academicYear: string;
  startDate: string;
  archivedAt: string; // ISO string
  note?: string;
  summary: ArchivedSemesterSummary;
  snapshot: SemesterSnapshot;
}

export interface SyncConfig {
  appsScriptUrl: string;
  sheetUrl: string;
  autoSync: boolean;
  lastSyncedAt: string | null;
  lastCalendarSyncedAt?: string | null;
}

export interface AppState {
  version: number;
  updatedAt?: string;
  appliedSyncBatches?: string[];
  currentSemester: SemesterMeta;
  archivedSemesters: ArchivedSemester[];
  lessons: Lesson[];
  events: StudyEvent[];
  sessions: StudySessionLog[];
  goals: StudyGoals;
  pinnedResources: PinnedResource[];
  guides: SubjectGuide[];
  todos: TodoTask[];
  quickNotes: QuickNote[];
  sync: SyncConfig;
  theme: 'light' | 'dark';
  heroCoverUrl?: string;
}
