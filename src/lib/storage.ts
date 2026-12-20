import seedData from '@/data/seed.json';
import type {
  AppState,
  ArchivedSemester,
  Lesson,
  PinnedResource,
  SemesterMeta,
  StudyEvent,
  SubjectGuide,
} from './types';
import {
  addDaysISO,
  calculateGradeInfo,
  computeGroupProgress,
  computeStudyStreak,
  normalizeLesson,
  todayISO,
} from './study-utils';

const STORAGE_KEY = 'so_hoc_tap_v2_state';
const DEFAULT_SHEET_URL =
  'https://docs.google.com/spreadsheets/d/19J_wzBCQsJP8ysZ--MSTrVVUyoF3GisYKryySNd4Jao/edit?gid=243963341';

interface RawSeed {
  records: Array<Partial<Lesson> & { id: string; title: string; subject: string }>;
  pinned: string;
  guides: string[];
}

function buildInitialPinned(rawPinned: string): PinnedResource[] {
  const urls = rawPinned.match(/https?:\/\/[^\s]+/g) || [];
  const items: PinnedResource[] = [];
  if (urls[0]) {
    items.push({
      id: 'pin-gpb-schedule',
      label: 'Lịch thực hành Giải phẫu bệnh',
      url: urls[0],
      category: 'Giải phẫu bệnh',
    });
  }
  if (urls[1]) {
    items.push({
      id: 'pin-gpb-slides',
      label: 'Kho bài giảng Giải phẫu bệnh (OneDrive)',
      url: urls[1],
      category: 'Giải phẫu bệnh',
    });
  }
  items.push({
    id: 'pin-google-sheet',
    label: 'Google Sheet gốc (NĂM 3 - HKI)',
    url: DEFAULT_SHEET_URL,
    category: 'Tổng hợp',
  });
  return items;
}

function buildInitialGuides(rawGuides: string[]): SubjectGuide[] {
  const configs: Array<{
    id: string;
    subject: string;
    weights: [number, number, number];
    weightLabels: [string, string, string];
    matchIndex: number;
  }> = [
    {
      id: 'guide-cdha',
      subject: 'Chẩn đoán hình ảnh',
      weights: [1, 2, 7],
      weightLabels: ['Chuyên cần (HS1)', 'KT + Thi TH (HS2)', 'Thi Lý thuyết (HS7)'],
      matchIndex: 0,
    },
    {
      id: 'guide-duocly',
      subject: 'Dược lý',
      weights: [1, 3, 6],
      weightLabels: ['Quá trình (HS1)', 'Thực hành (HS3)', 'LT Cuối kỳ (HS6)'],
      matchIndex: 1,
    },
    {
      id: 'guide-noicoso',
      subject: 'Nội cơ sở 1 - 2',
      weights: [1, 2, 7],
      weightLabels: ['Quá trình (HS1)', 'Giữa kỳ (HS2)', 'Thi Cuối kỳ (HS7)'],
      matchIndex: 2,
    },
    {
      id: 'guide-gpb',
      subject: 'Giải phẫu bệnh',
      weights: [1, 2, 7],
      weightLabels: ['Quá trình (HS1)', 'Giữa kỳ / TH (HS2)', 'LT Cuối kỳ (HS7)'],
      matchIndex: 3,
    },
  ];

  return configs.map((cfg) => {
    const raw = rawGuides[cfg.matchIndex] || '';
    const firstNewline = raw.indexOf('\n');
    const body = (firstNewline >= 0 ? raw.slice(firstNewline + 1) : raw)
      .replace(/\$\\rightarrow\$/g, '→')
      .trim();
    return {
      id: cfg.id,
      subject: cfg.subject,
      weights: cfg.weights,
      weightLabels: cfg.weightLabels,
      scores: [null, null, null],
      targetGrade: 8.5,
      content: body,
    };
  });
}

function buildStarterEvents(): StudyEvent[] {
  const base = todayISO();
  return [
    {
      id: 'evt-duocly-review',
      title: 'Tổng ôn nhóm thuốc giảm đau & Opioid (MinMin)',
      subject: 'Dược lý',
      date: addDaysISO(base, 3),
      time: '19:30',
      kind: 'review',
      note: 'Ôn lại slide + rà câu sai MinMin phần giảm đau - hạ sốt - kháng viêm & Opioid.',
    },
    {
      id: 'evt-gpb-practical',
      title: 'Thực hành soi tiêu bản Giải phẫu bệnh (Buổi 2)',
      subject: 'TT. Giải phẫu bệnh',
      date: addDaysISO(base, 6),
      time: '07:30',
      kind: 'practical',
      note: 'Chụp ảnh tiêu bản lam rõ nét và ghi chú đặc điểm vi thể theo lời giảng.',
    },
    {
      id: 'evt-cdha-midterm',
      title: 'Kiểm tra thực hành đọc phim X-quang Ngực & Bụng',
      subject: 'Chẩn đoán hình ảnh',
      date: addDaysISO(base, 11),
      time: '13:30',
      kind: 'exam',
      note: 'Thi tự luận — bám sát triệu chứng chuẩn theo mục tiêu bài học.',
    },
    {
      id: 'evt-noi-midterm',
      title: 'Kiểm tra Giữa kỳ Nội cơ sở 1 - 2',
      subject: 'Nội cơ sở 1',
      date: addDaysISO(base, 18),
      time: '08:00',
      kind: 'exam',
      note: 'Trọng tâm Tim mạch, Thận niệu, Thần kinh & Nội tiết.',
    },
  ];
}

export function createDefaultSemesterMeta(): SemesterMeta {
  return {
    id: 'sem-y3-hk1-2026',
    name: 'Năm 3 · Học kỳ I',
    academicYear: '2026',
    startDate: '2026-09-01',
    note: 'Nhập từ bảng tính NĂM 3 - HKI',
  };
}

export function suggestNextSemester(current: SemesterMeta): { name: string; academicYear: string } {
  const name = current.name || '';
  const yearNum = Number.parseInt(current.academicYear, 10) || new Date().getFullYear();

  if (/Học kỳ I\b|HK\s*I\b|HK\s*1\b/i.test(name) && !/Học kỳ II|HK\s*II|HK\s*2/i.test(name)) {
    return {
      name: name
        .replace(/Học kỳ I\b/i, 'Học kỳ II')
        .replace(/HK\s*I\b/i, 'HKII')
        .replace(/HK\s*1\b/i, 'HK2'),
      academicYear: String(yearNum),
    };
  }

  const yearMatch = name.match(/Năm\s*(\d+)/i);
  if (yearMatch && /Học kỳ II|HK\s*II|HK\s*2/i.test(name)) {
    const nextStudyYear = Number(yearMatch[1]) + 1;
    return {
      name: `Năm ${nextStudyYear} · Học kỳ I`,
      academicYear: String(yearNum + 1),
    };
  }

  return {
    name: `Học kỳ mới (${yearNum + 1})`,
    academicYear: String(yearNum + 1),
  };
}

export function buildArchiveFromState(
  state: AppState,
  overrideName?: string,
  overrideYear?: string,
  note?: string
): ArchivedSemester {
  const totalLessons = state.lessons.length;
  const completedLessons = state.lessons.filter((l) => l.status === 'Finish').length;
  const completionPercent = totalLessons ? Math.round((completedLessons / totalLessons) * 100) : 0;
  const totalStudyMinutes =
    state.sessions.reduce((s, x) => s + x.minutes, 0) +
    state.lessons.reduce((s, l) => s + (l.studyMinutes || 0), 0);
  const subjectCount = computeGroupProgress(state.lessons).length;
  const streak = computeStudyStreak(state.sessions, state.lessons, todayISO());

  const gpas = state.guides
    .map((g) => calculateGradeInfo(g.weights, g.scores, g.targetGrade))
    .filter((info) => info.finalScore !== null || info.partialAvg !== null)
    .map((info) => info.gpa4);
  const estimatedGpa4 = gpas.length
    ? Number((gpas.reduce((a, b) => a + b, 0) / gpas.length).toFixed(2))
    : null;

  return {
    id: crypto.randomUUID(),
    name: (overrideName || state.currentSemester.name).trim() || 'Học kỳ đã lưu',
    academicYear: (overrideYear || state.currentSemester.academicYear).trim() || String(new Date().getFullYear()),
    startDate: state.currentSemester.startDate || todayISO(),
    archivedAt: new Date().toISOString(),
    note: note?.trim() || state.currentSemester.note || '',
    summary: {
      totalLessons,
      completedLessons,
      completionPercent,
      totalStudyMinutes,
      subjectCount,
      estimatedGpa4,
      bestStreak: streak.best,
    },
    snapshot: {
      lessons: structuredClone(state.lessons),
      events: structuredClone(state.events),
      sessions: structuredClone(state.sessions),
      goals: structuredClone(state.goals),
      pinnedResources: structuredClone(state.pinnedResources),
      guides: structuredClone(state.guides),
    },
  };
}

export function createDefaultState(): AppState {
  const raw = seedData as RawSeed;
  const lessons = raw.records.map((rec, idx) => {
    const normalized = normalizeLesson(rec);
    if (
      normalized.status !== 'Finish' &&
      (normalized.subject.includes('Dược') ||
        normalized.subject.includes('Giải phẫu') ||
        normalized.subject.includes('Nội')) &&
      idx < 20
    ) {
      normalized.priority = 'high';
    }
    return normalized;
  });

  return {
    version: 3,
    currentSemester: createDefaultSemesterMeta(),
    archivedSemesters: [],
    lessons,
    events: buildStarterEvents(),
    sessions: [],
    goals: {
      weeklyLessonsTarget: 4,
      weeklyMinutesTarget: 300,
      semesterTargetPercent: 100,
      dailyReviewTarget: 3,
    },
    pinnedResources: buildInitialPinned(raw.pinned || ''),
    guides: buildInitialGuides(raw.guides || []),
    sync: {
      appsScriptUrl: '',
      sheetUrl: DEFAULT_SHEET_URL,
      autoSync: false,
      lastSyncedAt: null,
    },
    theme: 'light',
  };
}

export function loadAppState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw) as Partial<AppState>;
    const fallback = createDefaultState();

    return {
      version: 3,
      currentSemester: parsed.currentSemester
        ? { ...fallback.currentSemester, ...parsed.currentSemester }
        : fallback.currentSemester,
      archivedSemesters: Array.isArray(parsed.archivedSemesters)
        ? parsed.archivedSemesters
        : [],
      lessons: Array.isArray(parsed.lessons)
        ? parsed.lessons.map((l) => normalizeLesson(l))
        : fallback.lessons,
      events: Array.isArray(parsed.events) ? parsed.events : fallback.events,
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      goals: { ...fallback.goals, ...(parsed.goals || {}) },
      pinnedResources: Array.isArray(parsed.pinnedResources)
        ? parsed.pinnedResources
        : fallback.pinnedResources,
      guides: Array.isArray(parsed.guides) ? parsed.guides : fallback.guides,
      sync: { ...fallback.sync, ...(parsed.sync || {}) },
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
    };
  } catch {
    return createDefaultState();
  }
}

export function saveAppState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Could not persist state to localStorage:', err);
  }
}

export function clearAppState(): AppState {
  localStorage.removeItem(STORAGE_KEY);
  return createDefaultState();
}
