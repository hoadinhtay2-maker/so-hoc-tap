import type { AppState, ArchivedSemester, Lesson } from './types';
import { normalizeLesson } from './study-utils';

export interface SyncResult {
  ok: boolean;
  message: string;
  data?: Partial<AppState>;
  syncedAt?: string;
  cloudUpdatedAt?: string | null;
  hasCloudData?: boolean;
}

export async function pullFromAppsScript(url: string): Promise<SyncResult> {
  const cleanUrl = url.trim();
  if (!cleanUrl || !cleanUrl.startsWith('https://')) {
    return {
      ok: false,
      message: 'Vui lòng nhập URL Google Apps Script Web App hợp lệ (bắt đầu bằng https://).',
    };
  }

  try {
    const res = await fetch(`${cleanUrl}${cleanUrl.includes('?') ? '&' : '?'}action=pull`, {
      method: 'GET',
      redirect: 'follow',
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const json = await res.json();
    if (json.error) {
      return { ok: false, message: String(json.error) };
    }

    const lessons: Lesson[] | undefined = Array.isArray(json.lessons)
      ? json.lessons.map((l: Lesson) => normalizeLesson(l))
      : undefined;
    const cloudUpdatedAt: string | null =
      typeof json.updatedAt === 'string' && json.updatedAt.trim() ? json.updatedAt.trim() : null;
    const hasCloudData = Boolean(
      cloudUpdatedAt || json.currentSemester || (lessons && lessons.length > 0)
    );

    return {
      ok: true,
      hasCloudData,
      cloudUpdatedAt,
      message: `Đã tải dữ liệu từ Google Sheet (${lessons?.length ?? 0} bài học).`,
      data: {
        ...(cloudUpdatedAt ? { updatedAt: cloudUpdatedAt } : {}),
        ...(lessons ? { lessons } : {}),
        ...(json.currentSemester ? { currentSemester: json.currentSemester } : {}),
        ...(Array.isArray(json.archivedSemesters)
          ? { archivedSemesters: json.archivedSemesters }
          : {}),
        ...(Array.isArray(json.events) ? { events: json.events } : {}),
        ...(Array.isArray(json.sessions) ? { sessions: json.sessions } : {}),
        ...(json.goals ? { goals: json.goals } : {}),
        ...(Array.isArray(json.pinnedResources) ? { pinnedResources: json.pinnedResources } : {}),
        ...(Array.isArray(json.guides) ? { guides: json.guides } : {}),
        ...(Array.isArray(json.todos) ? { todos: json.todos } : {}),
        ...(Array.isArray(json.quickNotes) ? { quickNotes: json.quickNotes } : {}),
      },
      syncedAt: new Date().toISOString(),
    };
  } catch (err) {
    return {
      ok: false,
      message: `Không kết nối được Google Apps Script: ${err instanceof Error ? err.message : 'Lỗi mạng'}. Kiểm tra quyền triển khai "Anyone" của Web App.`,
    };
  }
}

export async function pushToAppsScript(url: string, state: AppState): Promise<SyncResult> {
  const cleanUrl = url.trim();
  if (!cleanUrl || !cleanUrl.startsWith('https://')) {
    return { ok: false, message: 'URL Google Apps Script chưa hợp lệ.' };
  }

  try {
    const stamp = state.updatedAt || new Date().toISOString();
    const payload = {
      action: 'push',
      updatedAt: stamp,
      currentSemester: state.currentSemester,
      archivedSemesters: state.archivedSemesters,
      lessons: state.lessons,
      events: state.events,
      sessions: state.sessions,
      goals: state.goals,
      pinnedResources: state.pinnedResources,
      guides: state.guides,
      todos: state.todos,
      quickNotes: state.quickNotes,
    };

    const res = await fetch(cleanUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const json = await res.json();
    if (json.error) {
      return { ok: false, message: String(json.error) };
    }

    return {
      ok: true,
      cloudUpdatedAt: typeof json.updatedAt === 'string' ? json.updatedAt : stamp,
      message: `Đã đồng bộ ${state.lessons.length} bài học lên Google Sheet thành công.`,
      syncedAt: new Date().toISOString(),
    };
  } catch (err) {
    return {
      ok: false,
      message: `Đồng bộ lên Google Sheet thất bại: ${err instanceof Error ? err.message : 'Lỗi mạng'}.`,
    };
  }
}

export function exportStateAsJSON(state: AppState): void {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `so-hoc-tap-backup-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportSemesterPackageJSON(pkg: ArchivedSemester): void {
  const slug = pkg.name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const blob = new Blob(
    [JSON.stringify({ kind: 'so-hoc-tap-semester-package', version: 1, package: pkg }, null, 2)],
    { type: 'application/json' }
  );
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = pkg.archivedAt.slice(0, 10);
  a.href = url;
  a.download = `goi-hoc-ky-${slug || 'archive'}-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function parseSemesterPackageJSON(file: File): Promise<ArchivedSemester> {
  const text = await file.text();
  const parsed = JSON.parse(text);
  const pkg: ArchivedSemester | undefined =
    parsed?.kind === 'so-hoc-tap-semester-package' && parsed?.package
      ? parsed.package
      : parsed?.snapshot && Array.isArray(parsed.snapshot.lessons)
      ? parsed
      : undefined;

  if (!pkg || !pkg.snapshot || !Array.isArray(pkg.snapshot.lessons)) {
    throw new Error('File không phải định dạng Gói học kỳ hợp lệ (.json).');
  }

  return {
    ...pkg,
    id: crypto.randomUUID(),
    snapshot: {
      ...pkg.snapshot,
      lessons: pkg.snapshot.lessons.map((l) => normalizeLesson(l)),
    },
  };
}

export async function parseImportedJSON(file: File): Promise<Partial<AppState>> {
  const text = await file.text();
  const parsed = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('File JSON không hợp lệ.');
  }
  if (Array.isArray(parsed.records) && !Array.isArray(parsed.lessons)) {
    return {
      lessons: parsed.records.map((r: Lesson) => normalizeLesson(r)),
    };
  }
  if (!Array.isArray(parsed.lessons)) {
    throw new Error('Không tìm thấy danh sách bài học (lessons) trong file backup.');
  }
  return {
    lessons: parsed.lessons.map((l: Lesson) => normalizeLesson(l)),
    ...(parsed.currentSemester ? { currentSemester: parsed.currentSemester } : {}),
    ...(Array.isArray(parsed.archivedSemesters)
      ? { archivedSemesters: parsed.archivedSemesters }
      : {}),
    ...(Array.isArray(parsed.events) ? { events: parsed.events } : {}),
    ...(Array.isArray(parsed.sessions) ? { sessions: parsed.sessions } : {}),
    ...(parsed.goals ? { goals: parsed.goals } : {}),
    ...(Array.isArray(parsed.pinnedResources) ? { pinnedResources: parsed.pinnedResources } : {}),
    ...(Array.isArray(parsed.guides) ? { guides: parsed.guides } : {}),
    ...(Array.isArray(parsed.todos) ? { todos: parsed.todos } : {}),
    ...(Array.isArray(parsed.quickNotes) ? { quickNotes: parsed.quickNotes } : {}),
  };
}
