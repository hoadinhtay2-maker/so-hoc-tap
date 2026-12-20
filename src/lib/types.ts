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
  // Upgraded fields (optional for full backward compatibility with Sheet/seed)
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
  kind: 'exam' | 'practical' | 'deadline' | 'review';
  note?: string;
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
  weights: [number, number, number]; // e.g., [1, 2, 7] or [1, 3, 6]
  weightLabels: [string, string, string];
  scores: [number | null, number | null, number | null];
  targetGrade: number; // e.g., 8.5 for A, 8.0 for B+
  content: string;
}

export interface SyncConfig {
  appsScriptUrl: string;
  sheetUrl: string;
  autoSync: boolean;
  lastSyncedAt: string | null;
}

export interface AppState {
  version: number;
  lessons: Lesson[];
  events: StudyEvent[];
  sessions: StudySessionLog[];
  goals: StudyGoals;
  pinnedResources: PinnedResource[];
  guides: SubjectGuide[];
  sync: SyncConfig;
  theme: 'light' | 'dark';
}
