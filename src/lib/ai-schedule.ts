import type { StudyEvent } from './types';

export interface AIScheduleOpEvent {
  title: string;
  subject: string;
  date: string;
  time?: string;
  endTime?: string;
  location?: string;
  period?: string;
  instructor?: string;
  courseCode?: string;
  kind: StudyEvent['kind'];
  note?: string;
}

export interface AIScheduleOperation {
  op: 'add' | 'update' | 'delete';
  targetId?: string;
  reason: string;
  event?: AIScheduleOpEvent;
}

export interface AIStatusResult {
  ok: boolean;
  configured: boolean;
  supported: boolean;
  model?: string;
  error?: string;
}

export interface AISchedulePlanResult {
  ok: boolean;
  needsApiKey?: boolean;
  error?: string;
  model?: string;
  sheetUsed?: string | null;
  summary?: string;
  warnings?: string[];
  operations?: AIScheduleOperation[];
}

export interface AIApplyOpsResult {
  ok: boolean;
  message: string;
  added?: number;
  updated?: number;
  deleted?: number;
  syncedAt?: string;
  events?: StudyEvent[];
}

export interface CompressedScheduleImage {
  base64: string;
  mimeType: string;
  previewUrl: string;
  sizeKB: number;
}

export async function checkAIStatus(appsScriptUrl: string): Promise<AIStatusResult> {
  const cleanUrl = appsScriptUrl.trim();
  if (!cleanUrl || !cleanUrl.startsWith('https://')) {
    return {
      ok: false,
      configured: false,
      supported: false,
      error: 'Chưa kết nối URL Google Apps Script trong mục Đồng bộ.',
    };
  }
  try {
    const sep = cleanUrl.includes('?') ? '&' : '?';
    const res = await fetch(`${cleanUrl}${sep}action=ai_status`, {
      method: 'GET',
      redirect: 'follow',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (typeof json.configured !== 'boolean') {
      return {
        ok: true,
        configured: false,
        supported: false,
        error: 'Apps Script của bạn đang ở phiên bản cũ (chưa có module AI v3).',
      };
    }
    return {
      ok: true,
      configured: Boolean(json.configured),
      supported: true,
      model: typeof json.model === 'string' ? json.model : 'gemini-2.5-flash',
    };
  } catch (err) {
    return {
      ok: false,
      configured: false,
      supported: false,
      error: `Không kiểm tra được trạng thái AI: ${err instanceof Error ? err.message : 'Lỗi mạng'}`,
    };
  }
}

export async function saveGeminiApiKey(
  appsScriptUrl: string,
  apiKey: string
): Promise<{ ok: boolean; configured?: boolean; message: string }> {
  const cleanUrl = appsScriptUrl.trim();
  if (!cleanUrl || !cleanUrl.startsWith('https://')) {
    return { ok: false, message: 'Chưa kết nối URL Google Apps Script.' };
  }
  try {
    const res = await fetch(cleanUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'ai_set_key', apiKey: apiKey.trim() }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (!json.ok) {
      return { ok: false, message: String(json.error || 'Không lưu được Gemini API Key.') };
    }
    return {
      ok: true,
      configured: Boolean(json.configured),
      message: String(json.message || 'Đã lưu Gemini API Key thành công.'),
    };
  } catch (err) {
    return {
      ok: false,
      message: `Lỗi kết nối Apps Script: ${err instanceof Error ? err.message : 'Lỗi mạng'}`,
    };
  }
}

export async function compressScheduleImage(file: File | Blob): Promise<CompressedScheduleImage> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Tệp ảnh không hợp lệ.'));
      img.onload = () => {
        const MAX_DIM = 1400;
        let { width, height } = img;
        if (width > MAX_DIM || height > MAX_DIM) {
          const scale = Math.min(MAX_DIM / width, MAX_DIM / height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Trình duyệt không hỗ trợ xử lý ảnh.'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
        const base64 = dataUrl.split(',')[1] || '';
        resolve({
          base64,
          mimeType: 'image/jpeg',
          previewUrl: dataUrl,
          sizeKB: Math.max(1, Math.round((base64.length * 3) / 4 / 1024)),
        });
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export async function requestAISchedulePlan(
  appsScriptUrl: string,
  params: {
    prompt: string;
    sheetUrl?: string;
    imageBase64?: string;
    imageMimeType?: string;
    events: StudyEvent[];
    subjects: string[];
    semesterName: string;
  }
): Promise<AISchedulePlanResult> {
  const cleanUrl = appsScriptUrl.trim();
  if (!cleanUrl || !cleanUrl.startsWith('https://')) {
    return {
      ok: false,
      error: 'Hãy kết nối URL Google Apps Script trong mục Đồng bộ trước khi dùng Trợ lý lịch AI.',
    };
  }
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 45_000);
  try {
    const res = await fetch(cleanUrl, {
      method: 'POST',
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'ai_schedule_plan',
        prompt: params.prompt,
        sheetUrl: params.sheetUrl || '',
        imageBase64: params.imageBase64 || '',
        imageMimeType: params.imageMimeType || 'image/jpeg',
        events: params.events,
        subjects: params.subjects,
        semesterName: params.semesterName,
      }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (!json.ok) {
      return {
        ok: false,
        needsApiKey: Boolean(json.needsApiKey),
        error: String(json.error || 'AI không phân tích được yêu cầu.'),
      };
    }
    return {
      ok: true,
      model: typeof json.model === 'string' ? json.model : 'gemini-3.8-flash',
      sheetUsed: json.sheetUsed ? String(json.sheetUsed) : null,
      summary: String(json.summary || 'Đã phân tích xong kế hoạch cập nhật lịch.'),
      warnings: Array.isArray(json.warnings) ? json.warnings.map(String) : [],
      operations: Array.isArray(json.operations) ? json.operations : [],
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return {
        ok: false,
        error: 'Máy chủ Gemini phản hồi quá lâu (>45s). Bạn bấm thử lại để tự chuyển sang model nhanh hơn nhé.',
      };
    }
    return {
      ok: false,
      error: `Lỗi kết nối Apps Script: ${err instanceof Error ? err.message : 'Lỗi mạng'}`,
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function applyAIScheduleOps(
  appsScriptUrl: string,
  ops: AIScheduleOperation[],
  localEvents: StudyEvent[]
): Promise<AIApplyOpsResult> {
  const cleanUrl = appsScriptUrl.trim();
  if (!cleanUrl || !cleanUrl.startsWith('https://')) {
    return { ok: false, message: 'Chưa kết nối URL Google Apps Script.' };
  }
  try {
    const res = await fetch(cleanUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'gcal_apply_ops',
        ops,
        events: localEvents,
      }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (!json.ok) {
      return { ok: false, message: String(json.error || 'Áp dụng thay đổi lịch thất bại.') };
    }
    const added = Number(json.added ?? 0);
    const updated = Number(json.updated ?? 0);
    const deleted = Number(json.deleted ?? 0);
    const parts: string[] = [];
    if (added > 0) parts.push(`+${added} thêm mới`);
    if (updated > 0) parts.push(`${updated} cập nhật`);
    if (deleted > 0) parts.push(`${deleted} xóa`);
    return {
      ok: true,
      added,
      updated,
      deleted,
      syncedAt: typeof json.syncedAt === 'string' ? json.syncedAt : new Date().toISOString(),
      message:
        parts.length > 0
          ? `AI đã cập nhật lịch & đồng bộ Google Calendar (${parts.join(', ')})!`
          : 'Đã hoàn tất áp dụng thay đổi.',
      events: Array.isArray(json.events) ? json.events : undefined,
    };
  } catch (err) {
    return {
      ok: false,
      message: `Lỗi khi áp dụng lên Google Calendar: ${err instanceof Error ? err.message : 'Lỗi mạng'}`,
    };
  }
}
