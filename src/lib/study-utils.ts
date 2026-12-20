import type { Lesson, LessonPriority, LessonStatus, StudySessionLog } from './types';

export const STATUSES: LessonStatus[] = ['Chưa học', 'Đang học', 'Finish'];
export const SRS_INTERVALS = [1, 3, 7, 14, 30] as const;

export function statusLabel(s: string): string {
  return s === 'Finish' ? 'Hoàn thành' : s;
}

export function priorityLabel(p?: LessonPriority): string {
  if (p === 'high') return 'Ưu tiên cao';
  if (p === 'low') return 'Thấp';
  return 'Trung bình';
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(isoDate: string, days: number): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return '';
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function diffDaysISO(fromISO: string, toISO: string): number {
  if (!fromISO || !toISO) return 0;
  const a = Date.parse(fromISO + 'T00:00:00Z');
  const b = Date.parse(toISO + 'T00:00:00Z');
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round((b - a) / 86400000);
}

export function formatDateVN(isoDate?: string): string {
  if (!isoDate) return 'Chưa đặt';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatShortDateVN(isoDate?: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}`;
}

export function subjectGroup(subject: string): string {
  return subject.replace(/^TT\.\s*/i, '').trim() || 'Chưa phân loại';
}

export function isPractical(subject: string): boolean {
  return /^TT\.\s*/i.test(subject);
}

export type HueName = 'green' | 'amber' | 'blue' | 'cyan' | 'rose' | 'slate';

export function subjectHue(subject: string): HueName {
  const s = subject.toLocaleLowerCase('vi');
  if (s.includes('dược') || s.includes('môi trường')) return 'green';
  if (s.includes('hình ảnh') || s.includes('lịch sử đảng')) return 'amber';
  if (s.includes('giải phẫu') || s.includes('tin học')) return 'blue';
  if (s.includes('nội') || s.includes('hành vi') || s.includes('gdsk')) return 'cyan';
  if (s.includes('huyết học') || s.includes('phụ sản') || s.includes('destination') || s.includes('vstep'))
    return 'rose';
  return 'slate';
}

export function subjectHexColor(subject: string): string {
  const h = subjectHue(subject);
  const map: Record<HueName, string> = {
    green: '#059669',
    amber: '#d97706',
    blue: '#1d4ed8',
    cyan: '#0891b2',
    rose: '#be123c',
    slate: '#475569',
  };
  return map[h];
}

export function classicDeadline7d(lesson: Lesson): string {
  if (!lesson.studyDate) return '';
  return addDaysISO(lesson.studyDate, 7);
}

export function getEffectiveReviewDate(lesson: Lesson): string {
  if (lesson.nextReviewDate) return lesson.nextReviewDate;
  const stage = lesson.srsStage ?? 0;
  if (stage >= SRS_INTERVALS.length) return '';
  const anchor = lesson.lastReviewedDate || lesson.completedDate || lesson.studyDate;
  if (!anchor) return '';
  // Backward compatibility: if lesson is unfinished and hasn't entered SRS reviews yet, use classic 7-day milestone
  if (lesson.status !== 'Finish' && stage === 0) {
    return addDaysISO(anchor, 7);
  }
  return addDaysISO(anchor, SRS_INTERVALS[stage] ?? 7);
}

export function isLessonOverdue(lesson: Lesson, refToday = todayISO()): boolean {
  const due = classicDeadline7d(lesson);
  return lesson.status !== 'Finish' && Boolean(due) && due < refToday;
}

export function isDueForSRSReview(lesson: Lesson, refToday = todayISO()): boolean {
  const stage = lesson.srsStage ?? 0;
  if (stage >= SRS_INTERVALS.length) return false;
  const next = getEffectiveReviewDate(lesson);
  if (!next) return false;
  return next <= refToday;
}

export function advanceSRSStage(lesson: Lesson, refToday = todayISO()): Lesson {
  const currentStage = lesson.srsStage ?? 0;
  const nextStage = Math.min(currentStage + 1, SRS_INTERVALS.length);
  const nextInterval = SRS_INTERVALS[nextStage];
  return {
    ...lesson,
    srsStage: nextStage,
    lastReviewedDate: refToday,
    nextReviewDate: nextInterval ? addDaysISO(refToday, nextInterval) : '',
  };
}

export function normalizeLesson(raw: Partial<Lesson> & { id: string; title: string; subject: string }): Lesson {
  const progress = Math.max(0, Math.min(100, Math.round(Number(raw.progress ?? 0))));
  let status: LessonStatus =
    raw.status === 'Finish' || raw.status === 'Đang học' || raw.status === 'Chưa học'
      ? raw.status
      : progress === 100
      ? 'Finish'
      : progress > 0
      ? 'Đang học'
      : 'Chưa học';

  if (status === 'Finish' && progress < 100) {
    status = 'Finish';
  }

  return {
    id: raw.id,
    title: raw.title ?? '',
    subject: raw.subject || 'Chưa phân loại',
    status,
    progress: status === 'Finish' ? 100 : status === 'Chưa học' ? 0 : progress,
    studyDate: raw.studyDate ?? '',
    completedDate: status === 'Finish' ? raw.completedDate ?? '' : '',
    links: raw.links ?? '',
    docs: Boolean(raw.docs),
    note: raw.note ?? '',
    priority: raw.priority ?? 'medium',
    srsStage: typeof raw.srsStage === 'number' ? raw.srsStage : status === 'Finish' ? 1 : 0,
    nextReviewDate: raw.nextReviewDate ?? '',
    lastReviewedDate: raw.lastReviewedDate ?? '',
    studyMinutes: typeof raw.studyMinutes === 'number' ? raw.studyMinutes : 0,
  };
}

export function withProgress(lesson: Lesson, progress: number, refToday = todayISO()): Lesson {
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));
  const status: LessonStatus = clamped === 100 ? 'Finish' : clamped > 0 ? 'Đang học' : 'Chưa học';
  const wasFinished = lesson.status === 'Finish';
  const nowFinished = status === 'Finish';
  let nextReviewDate = lesson.nextReviewDate ?? '';
  let srsStage = lesson.srsStage ?? 0;

  if (!wasFinished && nowFinished && !nextReviewDate) {
    srsStage = Math.max(srsStage, 0);
    nextReviewDate = addDaysISO(refToday, SRS_INTERVALS[0]);
  }

  return {
    ...lesson,
    progress: clamped,
    status,
    studyDate: lesson.studyDate || (clamped > 0 ? refToday : ''),
    completedDate: nowFinished ? lesson.completedDate || refToday : '',
    srsStage,
    nextReviewDate,
  };
}

export interface GroupProgressItem {
  name: string;
  total: number;
  done: number;
  studying: number;
  waiting: number;
  practical: number;
  average: number;
  studyMinutes: number;
  hue: HueName;
  color: string;
}

export function computeGroupProgress(lessons: Lesson[]): GroupProgressItem[] {
  const names = [...new Set(lessons.map((l) => subjectGroup(l.subject)))];
  return names
    .map((name) => {
      const items = lessons.filter((l) => subjectGroup(l.subject) === name);
      const done = items.filter((l) => l.status === 'Finish').length;
      const studying = items.filter((l) => l.status === 'Đang học').length;
      const waiting = items.filter((l) => l.status === 'Chưa học').length;
      const practical = items.filter((l) => isPractical(l.subject)).length;
      const average = items.length
        ? Math.round(items.reduce((acc, l) => acc + l.progress, 0) / items.length)
        : 0;
      const studyMinutes = items.reduce((acc, l) => acc + (l.studyMinutes ?? 0), 0);
      return {
        name,
        total: items.length,
        done,
        studying,
        waiting,
        practical,
        average,
        studyMinutes,
        hue: subjectHue(name),
        color: subjectHexColor(name),
      };
    })
    .sort((a, b) => b.total - a.total);
}

export function computeStudyStreak(
  sessions: StudySessionLog[],
  lessons: Lesson[],
  refToday = todayISO()
): { current: number; best: number; activeDays: Set<string> } {
  const activeDays = new Set<string>();
  sessions.forEach((s) => {
    if (s.date) activeDays.add(s.date);
  });
  lessons.forEach((l) => {
    if (l.completedDate) activeDays.add(l.completedDate);
    if (l.lastReviewedDate) activeDays.add(l.lastReviewedDate);
  });

  let current = 0;
  let cursor = refToday;
  if (!activeDays.has(cursor)) {
    const yesterday = addDaysISO(refToday, -1);
    if (activeDays.has(yesterday)) {
      cursor = yesterday;
    } else {
      cursor = '';
    }
  }
  while (cursor && activeDays.has(cursor)) {
    current += 1;
    cursor = addDaysISO(cursor, -1);
  }

  // Compute best streak across sorted dates
  const sorted = [...activeDays].sort();
  let best = current;
  let run = 0;
  for (let i = 0; i < sorted.length; i++) {
    if (i === 0 || diffDaysISO(sorted[i - 1], sorted[i]) === 1) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > best) best = run;
  }

  return { current, best, activeDays };
}

export function extractYouTubeId(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes('youtu.be')) {
      return parsed.pathname.replace('/', '') || null;
    }
    if (parsed.hostname.includes('youtube.com')) {
      const v = parsed.searchParams.get('v');
      if (v) return v;
    }
  } catch {
    return null;
  }
  return null;
}

export function extractUrls(text: string): string[] {
  return text.match(/https?:\/\/[^\s]+/g) || [];
}

export function calculateGradeInfo(
  weights: [number, number, number],
  scores: [number | null, number | null, number | null],
  targetGrade: number
) {
  const w0 = Math.max(0, Number(weights[0]) || 0);
  const w1 = Math.max(0, Number(weights[1]) || 0);
  const w2 = Math.max(0, Number(weights[2]) || 0);
  const sumW = w0 + w1 + w2;

  const s0 = w0 > 0 ? scores[0] : null;
  const s1 = w1 > 0 ? scores[1] : null;
  const s2 = w2 > 0 ? scores[2] : null;

  const need0 = w0 > 0;
  const need1 = w1 > 0;
  const need2 = w2 > 0;

  const allEntered =
    sumW > 0 && (!need0 || s0 !== null) && (!need1 || s1 !== null) && (!need2 || s2 !== null);

  const currentWeighted =
    (s0 !== null ? s0 * w0 : 0) + (s1 !== null ? s1 * w1 : 0) + (s2 !== null ? s2 * w2 : 0);
  const enteredWeight =
    (s0 !== null ? w0 : 0) + (s1 !== null ? w1 : 0) + (s2 !== null ? w2 : 0);

  const finalScore = allEntered ? Number((currentWeighted / sumW).toFixed(2)) : null;
  const partialAvg = enteredWeight > 0 ? Number((currentWeighted / enteredWeight).toFixed(2)) : null;

  // Needed final exam score (component 3) when all prior active components are entered
  let neededFinal: number | null = null;
  if (sumW > 0 && w2 > 0 && (!need0 || s0 !== null) && (!need1 || s1 !== null)) {
    const priorWeighted = (s0 !== null ? s0 * w0 : 0) + (s1 !== null ? s1 * w1 : 0);
    neededFinal = Number(((targetGrade * sumW - priorWeighted) / w2).toFixed(2));
  }

  const refScore = finalScore ?? partialAvg;
  let letter = '—';
  let gpa4 = 0;
  if (refScore !== null) {
    if (refScore >= 8.5) {
      letter = 'A';
      gpa4 = 4.0;
    } else if (refScore >= 8.0) {
      letter = 'B+';
      gpa4 = 3.5;
    } else if (refScore >= 7.0) {
      letter = 'B';
      gpa4 = 3.0;
    } else if (refScore >= 6.5) {
      letter = 'C+';
      gpa4 = 2.5;
    } else if (refScore >= 5.5) {
      letter = 'C';
      gpa4 = 2.0;
    } else if (refScore >= 5.0) {
      letter = 'D+';
      gpa4 = 1.5;
    } else if (refScore >= 4.0) {
      letter = 'D';
      gpa4 = 1.0;
    } else {
      letter = 'F';
      gpa4 = 0.0;
    }
  }

  return { finalScore, partialAvg, neededFinal, letter, gpa4 };
}
