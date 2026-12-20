import type { AppState, Lesson } from './types';
import { normalizeLesson } from './study-utils';

export interface SyncResult {
  ok: boolean;
  message: string;
  data?: Partial<AppState>;
  syncedAt?: string;
}

export async function pullFromAppsScript(url: string): Promise<SyncResult> {
  const cleanUrl = url.trim();
  if (!cleanUrl || !cleanUrl.startsWith('https://')) {
    return { ok: false, message: 'Vui lòng nhập URL Google Apps Script Web App hợp lệ (bắt đầu bằng https://).' };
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

    return {
      ok: true,
      message: `Đã tải dữ liệu từ Google Sheet (${lessons?.length ?? 0} bài học).`,
      data: {
        ...(lessons ? { lessons } : {}),
        ...(Array.isArray(json.events) ? { events: json.events } : {}),
        ...(Array.isArray(json.sessions) ? { sessions: json.sessions } : {}),
        ...(json.goals ? { goals: json.goals } : {}),
        ...(Array.isArray(json.pinnedResources) ? { pinnedResources: json.pinnedResources } : {}),
        ...(Array.isArray(json.guides) ? { guides: json.guides } : {}),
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
    // Use text/plain so Google Apps Script does not block on CORS OPTIONS preflight
    const payload = {
      action: 'push',
      updatedAt: new Date().toISOString(),
      lessons: state.lessons,
      events: state.events,
      sessions: state.sessions,
      goals: state.goals,
      pinnedResources: state.pinnedResources,
      guides: state.guides,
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

export async function parseImportedJSON(file: File): Promise<Partial<AppState>> {
  const text = await file.text();
  const parsed = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('File JSON không hợp lệ.');
  }
  // Support both v2 full backup and v1 seed.json ({ records: [...] })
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
    ...(Array.isArray(parsed.events) ? { events: parsed.events } : {}),
    ...(Array.isArray(parsed.sessions) ? { sessions: parsed.sessions } : {}),
    ...(parsed.goals ? { goals: parsed.goals } : {}),
    ...(Array.isArray(parsed.pinnedResources) ? { pinnedResources: parsed.pinnedResources } : {}),
    ...(Array.isArray(parsed.guides) ? { guides: parsed.guides } : {}),
  };
}
