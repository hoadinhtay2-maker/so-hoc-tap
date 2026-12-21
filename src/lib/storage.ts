import seedData from '@/data/seed.json';
import type {
  AppState,
  ArchivedSemester,
  Lesson,
  PinnedResource,
  QuickNote,
  SemesterMeta,
  StudyEvent,
  SubjectGuide,
  TodoTask,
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
export const SYNCED_TIMETABLE_BATCH_ID = 'gcal-2026-w52';

export function buildStarterTodos(): TodoTask[] {
  const today = todayISO();
  const tomorrow = addDaysISO(today, 1);
  const in3Days = addDaysISO(today, 3);
  const nowIso = new Date().toISOString();

  return [
    {
      id: 'todo-starter-1',
      title: 'Chuẩn bị bài & tài liệu cho các buổi học tuần này',
      done: false,
      createdAt: nowIso,
      dueDate: today,
      priority: 'high',
      category: 'Học tập',
      pinned: true,
      note: 'Kiểm tra slide bài giảng và phòng học trên Thời khóa biểu tuần trước khi lên lớp.',
      subtasks: [
        { id: 'st-1', text: 'Xem trước slide Khoa học môi trường (Phòng 11.RD)', done: false },
        { id: 'st-2', text: 'Tải tài liệu Huyết học cơ sở & Khoa học hành vi', done: false },
        { id: 'st-3', text: 'Đọc trước bài Sinh khó & Khung chậu nữ (Phụ sản)', done: false },
      ],
    },
    {
      id: 'todo-starter-2',
      title: 'Lên kế hoạch quay video nhóm Khoa học hành vi & GDSK',
      done: false,
      createdAt: nowIso,
      dueDate: in3Days,
      priority: 'medium',
      category: 'Bài tập nhóm',
      pinned: false,
      note: 'Chốt chủ đề môi trường, phân công quay dựng và kiểm tra hạn nộp với cô.',
      subtasks: [
        { id: 'st-4', text: 'Thống nhất kịch bản ngắn với nhóm', done: false },
        { id: 'st-5', text: 'Quay và dựng clip hoàn chỉnh', done: false },
      ],
    },
    {
      id: 'todo-starter-3',
      title: 'Ôn câu hỏi MinMin & ghi chú lại các câu hay sai',
      done: false,
      createdAt: nowIso,
      dueDate: tomorrow,
      priority: 'medium',
      category: 'Ôn thi',
      pinned: false,
      note: 'Dành ít nhất 1 phiên Pomodoro 25 phút để rà lại câu sai và cập nhật vào Cẩm nang môn.',
      subtasks: [],
    },
  ];
}

export function buildStarterQuickNotes(): QuickNote[] {
  const nowIso = new Date().toISOString();
  return [
    {
      id: 'qnote-starter-1',
      title: 'Ghi chú nhanh tuần học mới',
      content:
        '• Giờ học chuẩn: Sáng T1-2 (07:30), T3-4 (09:30) · Chiều T5-6 (13:30), T7-8 (15:30)\n• Vật dụng cần mang: Áo blouse (ngày thực hành), sổ tay ghi chú, sạc laptop\n• Nhắc nhở: Chụp lại các mốc kiểm tra đột xuất thầy cô báo trên lớp để thêm vào Lịch & Thi.',
      color: 'sky',
      pinned: true,
      updatedAt: nowIso,
    },
    {
      id: 'qnote-starter-2',
      title: 'Ý tưởng & Việc lặt vặt',
      content:
        'Tổng hợp file đề cương các môn học kỳ mới\nHỏi anh chị khóa trước bộ câu hỏi ôn tập Phụ sản & Huyết học\nSắp xếp lại thư mục tài liệu OneDrive theo từng môn',
      color: 'amber',
      pinned: false,
      updatedAt: nowIso,
    },
  ];
}

export function buildSyncedTimetableEvents(): StudyEvent[] {
  return [
    {
      id: 'gcal-2026-w52-1',
      title: 'Khoa học môi trường và Sức khỏe môi trường',
      subject: 'Khoa học môi trường',
      date: '2026-12-21',
      time: '09:30',
      endTime: '11:10',
      period: 'Tiết 3 - 4 (Sáng)',
      location: '11.RD',
      courseCode: '245301I2 - YT032312',
      kind: 'class',
      note: 'Lịch học lý thuyết · Phòng 11.RD',
      gcalEventId: '53digagjg5i70d7jk1jepesvnc',
      gcalLink:
        'https://www.google.com/calendar/event?eid=NTNkaWdhZ2pnNWk3MGQ3amsxamVwZXN2bmMgdGlubGllbnF1YW50dkBt',
    },
    {
      id: 'gcal-2026-w52-2',
      title: 'Khoa học hành vi và GDSK',
      subject: 'Khoa học hành vi & GDSK',
      date: '2026-12-23',
      time: '07:30',
      endTime: '09:10',
      period: 'Tiết 1 - 2 (Sáng)',
      location: '11.RD',
      instructor: 'Nguyễn Ngọc Huyền, Phạm Trung Tín',
      courseCode: '245301I2 - YT043015',
      kind: 'class',
      note: 'Lịch học lý thuyết · Phòng 11.RD',
      gcalEventId: '580g6o03svn230s2ou3nf5msqs',
      gcalLink:
        'https://www.google.com/calendar/event?eid=NTgwZzZvMDNzdm4yMzBzMm91M25mNW1zcXMgdGlubGllbnF1YW50dkBt',
    },
    {
      id: 'gcal-2026-w52-3',
      title: 'Huyết học cơ sở',
      subject: 'Huyết học cơ sở',
      date: '2026-12-23',
      time: '09:30',
      endTime: '11:10',
      period: 'Tiết 3 - 4 (Sáng)',
      location: '10.KT',
      instructor: 'Võ Hoài Nhân',
      courseCode: '245301G2 - YY104707',
      kind: 'class',
      note: 'Lịch học lý thuyết · Phòng 10.KT',
      gcalEventId: 'q155klsiam5hi05gaq79rkhu3c',
      gcalLink:
        'https://www.google.com/calendar/event?eid=cTE1NWtsc2lhbTVoaTA1Z2FxNzlya2h1M2MgdGlubGllbnF1YW50dkBt',
    },
    {
      id: 'gcal-2026-w52-4',
      title: 'Tin học ứng dụng',
      subject: 'Tin học ứng dụng',
      date: '2026-12-24',
      time: '07:30',
      endTime: '09:10',
      period: 'Tiết 1 - 2 (Sáng)',
      location: '04.YT',
      instructor: 'Dương Quốc Thanh, Nguyễn Ngọc Huyền, Nguyễn Tấn Đạt',
      courseCode: '245301I2 - CB040614',
      kind: 'class',
      note: 'Lịch học lý thuyết · Phòng 04.YT',
      gcalEventId: 'mqcph2hb5sti9epbl0fh6prqeg',
      gcalLink:
        'https://www.google.com/calendar/event?eid=bXFjcGgyaGI1c3RpOWVwYmwwZmg2cHJxZWcgdGlubGllbnF1YW50dkBt',
    },
    {
      id: 'gcal-2026-w52-5',
      title: 'Khoa học hành vi và GDSK',
      subject: 'Khoa học hành vi & GDSK',
      date: '2026-12-24',
      time: '09:30',
      endTime: '11:10',
      period: 'Tiết 3 - 4 (Sáng)',
      location: '04.YT',
      instructor: 'Nguyễn Ngọc Huyền, Phạm Trung Tín',
      courseCode: '245301I2 - YT043015',
      kind: 'class',
      note: 'Lịch học lý thuyết · Phòng 04.YT',
      gcalEventId: 'uvelh2iqkq8hnm629tc56fh3mc',
      gcalLink:
        'https://www.google.com/calendar/event?eid=dXZlbGgyaXFrcThobm02Mjl0YzU2ZmgzbWMgdGlubGllbnF1YW50dkBt',
    },
    {
      id: 'gcal-2026-w52-6',
      title: 'Lịch sử Đảng Cộng sản Việt Nam',
      subject: 'Lịch sử Đảng CSVN',
      date: '2026-12-24',
      time: '13:30',
      endTime: '17:10',
      period: 'Tiết 5 - 8 (Chiều)',
      location: '05.YT',
      courseCode: '245301H1 - CB031302',
      kind: 'class',
      note: 'Lịch học lý thuyết · Phòng 05.YT',
      gcalEventId: '8kcqrbm2caslme07k7vpcjbuqo',
      gcalLink:
        'https://www.google.com/calendar/event?eid=OGtjcXJibTJjYXNsbWUwN2s3dnBjamJ1cW8gdGlubGllbnF1YW50dkBt',
    },
    {
      id: 'gcal-2026-w52-7',
      title: 'Khoa học môi trường và Sức khỏe môi trường',
      subject: 'Khoa học môi trường',
      date: '2026-12-25',
      time: '07:30',
      endTime: '09:10',
      period: 'Tiết 1 - 2 (Sáng)',
      location: '13.RD',
      courseCode: '245301I2 - YT032312',
      kind: 'class',
      note: 'Lịch học lý thuyết · Phòng 13.RD',
      gcalEventId: '2qgf1d8vjsik7hfgkpp8unhpng',
      gcalLink:
        'https://www.google.com/calendar/event?eid=MnFnZjFkOHZqc2lrN2hmZ2twcDh1bmhwbmcgdGlubGllbnF1YW50dkBt',
    },
    {
      id: 'gcal-2026-w52-8',
      title: 'LT. Phụ sản II — Sinh khó',
      subject: 'Phụ sản II',
      date: '2026-12-25',
      time: '13:30',
      endTime: '15:10',
      period: 'Tiết 5 - 6 (Chiều)',
      location: '09.KT',
      instructor: 'Võ Châu Quỳnh Anh',
      courseCode: '245301I2 - YY160306',
      kind: 'class',
      note: 'Bài: Sinh khó',
      gcalEventId: 'ihup98l10kvnmc4bn8uu1l6ivc',
      gcalLink:
        'https://www.google.com/calendar/event?eid=aWh1cDk4bDEwa3ZubWM0Ym44dXUxbDZpdmMgdGlubGllbnF1YW50dkBt',
    },
    {
      id: 'gcal-2026-w52-9',
      title: 'LT. Phụ sản I — Khung chậu & Sự thụ tinh',
      subject: 'Phụ sản I',
      date: '2026-12-25',
      time: '15:30',
      endTime: '17:10',
      period: 'Tiết 7 - 8 (Chiều)',
      location: '09.KT',
      instructor: 'Võ Châu Quỳnh Anh',
      courseCode: '245301I2 - YY160106',
      kind: 'class',
      note: 'Bài: Giới thiệu các học phần Phụ sản. Khung chậu nữ về phương diện sản khoa. Sự thụ tinh, làm tổ và phát triển của trứng.',
      gcalEventId: '7as8bdpgmib2857vovfl380qpg',
      gcalLink:
        'https://www.google.com/calendar/event?eid=N2FzOGJkcGdtaWIyODU3dm92ZmwzODBxcGcgdGlubGllbnF1YW50dkBt',
    },
  ];
}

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

const HK2_DEFAULT_SUBJECTS = [
  {
    id: 'hk2-l1',
    subject: 'Khoa học môi trường và Sức khỏe môi trường',
    title: '1. Bài 1: Môi trường và sức khỏe',
  },
  {
    id: 'hk2-l2',
    subject: 'Khoa học hành vi và GDSK',
    title: '1. Bài mở đầu — Khoa học hành vi và GDSK',
  },
  {
    id: 'hk2-l3',
    subject: 'Tin học ứng dụng',
    title: '1. Thực hành Tin học ứng dụng buổi 1 - SPSS',
  },
  {
    id: 'hk2-l4',
    subject: 'Huyết học cơ sở',
    title: '1. Đại cương về huyết học - truyền máu',
  },
  {
    id: 'hk2-l5',
    subject: 'Lịch sử Đảng Cộng sản Việt Nam',
    title: '1. Bài mở đầu — Lịch sử Đảng Cộng sản Việt Nam',
  },
  {
    id: 'hk2-l6',
    subject: 'LT.Phụ sản I',
    title: '1. Bài mở đầu — LT.Phụ sản I',
  },
  {
    id: 'hk2-l7',
    subject: 'LT.Phụ sản II',
    title: '1. Bài mở đầu — LT.Phụ sản II',
  },
];

function buildHK2StarterLessons(): Lesson[] {
  return HK2_DEFAULT_SUBJECTS.map((item) =>
    normalizeLesson({
      id: item.id,
      title: item.title,
      subject: item.subject,
      status: 'Chưa học',
      progress: 0,
      studyDate: '2026-12-21',
      completedDate: '',
      links: '',
      docs: false,
      note: '',
      priority: 'medium',
      srsStage: 0,
      nextReviewDate: '',
      lastReviewedDate: '',
      studyMinutes: 0,
    })
  );
}

function buildHK2StarterGuides(): SubjectGuide[] {
  return HK2_DEFAULT_SUBJECTS.map((item, idx) => ({
    id: `guide-hk2-${idx + 1}`,
    subject: item.subject,
    weights: [1, 2, 7] as [number, number, number],
    weightLabels: ['Quá trình (HS1)', 'Giữa kỳ / TH (HS2)', 'Thi Cuối kỳ (HS7)'] as [
      string,
      string,
      string,
    ],
    scores: [null, null, null] as [number | null, number | null, number | null],
    targetGrade: 8.5,
    content: `Cẩm nang môn ${item.subject}\n\n• Tài liệu chính & giáo trình:\n• Trọng tâm kiểm tra giữa kỳ / thực hành:\n• Kinh nghiệm ôn thi cuối kỳ:`,
  }));
}

export function createDefaultSemesterMeta(): SemesterMeta {
  return {
    id: 'sem-y3-hk2-2026',
    name: 'Năm 3 · Học kỳ II',
    academicYear: '2026',
    startDate: '2026-12-21',
    note: 'Học kỳ II · Năm 3 (7 học phần chính)',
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
      todos: structuredClone(state.todos || []),
      quickNotes: structuredClone(state.quickNotes || []),
    },
  };
}

export function createDefaultState(): AppState {
  const raw = seedData as RawSeed;
  const hk1Lessons = raw.records.map((rec, idx) => {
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

  const hk1Guides = buildInitialGuides(raw.guides || []);
  const hk1Pinned = buildInitialPinned(raw.pinned || '');
  const hk1Completed = hk1Lessons.filter((l) => l.status === 'Finish').length;

  const hk1Archive: ArchivedSemester = {
    id: 'archive-y3-hk1-2026',
    name: 'Năm 3 · Học kỳ I',
    academicYear: '2026',
    startDate: '2026-09-01',
    archivedAt: '2026-12-20T10:53:09.016Z',
    note: 'Nhập từ bảng tính NĂM 3 - HKI (đã đóng gói khi chuyển sang Học kỳ II)',
    summary: {
      totalLessons: hk1Lessons.length,
      completedLessons: hk1Completed,
      completionPercent: hk1Lessons.length
        ? Math.round((hk1Completed / hk1Lessons.length) * 100)
        : 0,
      totalStudyMinutes: 0,
      subjectCount: computeGroupProgress(hk1Lessons).length,
      estimatedGpa4: null,
      bestStreak: 2,
    },
    snapshot: {
      lessons: hk1Lessons,
      events: buildStarterEvents(),
      sessions: [],
      goals: {
        weeklyLessonsTarget: 4,
        weeklyMinutesTarget: 300,
        semesterTargetPercent: 100,
        dailyReviewTarget: 3,
      },
      pinnedResources: hk1Pinned,
      guides: hk1Guides,
      todos: [],
      quickNotes: [],
    },
  };

  return {
    version: 5,
    updatedAt: undefined,
    appliedSyncBatches: [SYNCED_TIMETABLE_BATCH_ID],
    currentSemester: createDefaultSemesterMeta(),
    archivedSemesters: [hk1Archive],
    lessons: buildHK2StarterLessons(),
    events: buildSyncedTimetableEvents(),
    sessions: [],
    goals: {
      weeklyLessonsTarget: 4,
      weeklyMinutesTarget: 300,
      semesterTargetPercent: 100,
      dailyReviewTarget: 3,
    },
    pinnedResources: hk1Pinned,
    guides: buildHK2StarterGuides(),
    todos: buildStarterTodos(),
    quickNotes: buildStarterQuickNotes(),
    sync: {
      appsScriptUrl: '',
      sheetUrl: DEFAULT_SHEET_URL,
      autoSync: true,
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

    // Auto-upgrade untouched legacy v4 default HK1 browsers (e.g. phones opened before HK2 became default)
    const isUntouchedLegacyHK1 =
      (parsed.version ?? 0) < 5 &&
      !parsed.updatedAt &&
      !parsed.sync?.appsScriptUrl &&
      (!parsed.archivedSemesters || parsed.archivedSemesters.length === 0) &&
      parsed.currentSemester?.id === 'sem-y3-hk1-2026';

    if (isUntouchedLegacyHK1) {
      return {
        ...fallback,
        theme: parsed.theme === 'dark' ? 'dark' : 'light',
        heroCoverUrl: typeof parsed.heroCoverUrl === 'string' ? parsed.heroCoverUrl : undefined,
      };
    }

    const applied = Array.isArray(parsed.appliedSyncBatches) ? [...parsed.appliedSyncBatches] : [];
    let mergedEvents = Array.isArray(parsed.events) ? [...parsed.events] : fallback.events;
    if (!applied.includes(SYNCED_TIMETABLE_BATCH_ID)) {
      const existingIds = new Set(mergedEvents.map((e) => e.id));
      const newSynced = buildSyncedTimetableEvents().filter((e) => !existingIds.has(e.id));
      mergedEvents = [...newSynced, ...mergedEvents];
      applied.push(SYNCED_TIMETABLE_BATCH_ID);
    }

    return {
      version: 5,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : undefined,
      appliedSyncBatches: applied,
      currentSemester: parsed.currentSemester
        ? { ...fallback.currentSemester, ...parsed.currentSemester }
        : fallback.currentSemester,
      archivedSemesters: Array.isArray(parsed.archivedSemesters)
        ? parsed.archivedSemesters
        : fallback.archivedSemesters,
      lessons: Array.isArray(parsed.lessons)
        ? parsed.lessons.map((l) => normalizeLesson(l))
        : fallback.lessons,
      events: mergedEvents,
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      goals: { ...fallback.goals, ...(parsed.goals || {}) },
      pinnedResources: Array.isArray(parsed.pinnedResources)
        ? parsed.pinnedResources
        : fallback.pinnedResources,
      guides: Array.isArray(parsed.guides) ? parsed.guides : fallback.guides,
      todos: Array.isArray(parsed.todos) ? parsed.todos : fallback.todos,
      quickNotes: Array.isArray(parsed.quickNotes) ? parsed.quickNotes : fallback.quickNotes,
      sync: { ...fallback.sync, ...(parsed.sync || {}) },
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
      heroCoverUrl: typeof parsed.heroCoverUrl === 'string' ? parsed.heroCoverUrl : undefined,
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
