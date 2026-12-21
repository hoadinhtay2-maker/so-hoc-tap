import { useRef, useState } from 'react';
import {
  CalendarSync,
  CheckCircle2,
  CloudDownload,
  CloudUpload,
  Copy,
  Database,
  Download,
  ExternalLink,
  Link2,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import type { AppState } from '@/lib/types';
import {
  exportStateAsJSON,
  parseImportedJSON,
  pullFromAppsScript,
  pushToAppsScript,
} from '@/lib/sync';
import type { GCalSyncResult } from '@/lib/gcal';
import codeGsSource from '../../google-apps-script/Code.gs?raw';

interface SyncModalProps {
  state: AppState;
  onUpdateSyncUrl: (appsScriptUrl: string, autoSync: boolean) => void;
  onApplySyncedData: (data: Partial<AppState>, syncedAt?: string) => void;
  onSyncGCalWithUrl: (overrideUrl?: string) => Promise<GCalSyncResult>;
  onResetDefault: () => void;
  onClose: () => void;
}

export function SyncModal({
  state,
  onUpdateSyncUrl,
  onApplySyncedData,
  onSyncGCalWithUrl,
  onResetDefault,
  onClose,
}: SyncModalProps) {
  const [url, setUrl] = useState(state.sync.appsScriptUrl);
  const [autoSync, setAutoSync] = useState(state.sync.autoSync);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedMagicLink, setCopiedMagicLink] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const isValidAppsScriptUrl =
    url.trim().startsWith('https://script.google.com/macros/s/') &&
    url.trim().endsWith('/exec');

  const copyMagicConnectLink = () => {
    const clean = url.trim();
    if (!clean) return;
    const base = `${window.location.origin}${window.location.pathname}`;
    const magic = `${base}#connect=${encodeURIComponent(clean)}`;
    navigator.clipboard
      ?.writeText(magic)
      .then(() => {
        setCopiedMagicLink(true);
        setTimeout(() => setCopiedMagicLink(false), 3000);
      })
      .catch(() => {});
  };

  async function handleTestAndSyncCalendar() {
    const clean = url.trim();
    if (!clean) return;
    setBusy(true);
    setFeedback(null);
    onUpdateSyncUrl(clean, autoSync);
    const res = await onSyncGCalWithUrl(clean);
    setFeedback({ ok: res.ok, text: res.message });
    setBusy(false);
  }

  async function handlePush() {
    setBusy(true);
    setFeedback(null);
    onUpdateSyncUrl(url.trim(), autoSync);
    const res = await pushToAppsScript(url, {
      ...state,
      sync: { ...state.sync, appsScriptUrl: url.trim(), autoSync },
    });
    setFeedback({ ok: res.ok, text: res.message });
    if (res.ok) {
      onApplySyncedData({}, res.syncedAt);
    }
    setBusy(false);
  }

  async function handlePull() {
    setBusy(true);
    setFeedback(null);
    onUpdateSyncUrl(url.trim(), autoSync);
    const res = await pullFromAppsScript(url);
    setFeedback({ ok: res.ok, text: res.message });
    if (res.ok && res.data) {
      onApplySyncedData(res.data, res.syncedAt);
    }
    setBusy(false);
  }

  async function handleImportFile(file: File | undefined) {
    if (!file) return;
    try {
      const data = await parseImportedJSON(file);
      onApplySyncedData(data);
      setFeedback({
        ok: true,
        text: `Đã khôi phục thành công ${data.lessons?.length ?? 0} bài học từ file JSON!`,
      });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Không thể đọc file backup.',
      });
    }
  }

  const copyCodeGs = () => {
    navigator.clipboard
      ?.writeText(codeGsSource)
      .then(() => {
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 2500);
      })
      .catch(() => {});
  };

  return (
    <div className="glass-backdrop" onClick={onClose}>
      <div
        className="glass-strong animate-pop-in max-h-[90vh] w-full max-w-2xl overflow-y-auto p-4 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-500/14 text-blue-800 dark:text-sky-300">
              <Database size={21} />
            </span>
            <div>
              <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
                Đám mây (Google Sheet &amp; Calendar)
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Tự động đồng bộ 2 chiều toàn bộ dữ liệu học tập + lịch giữa Máy tính &amp; Điện thoại (miễn phí).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-liquid-glass !h-9 !w-9 !p-0"
            aria-label="Đóng"
          >
            <X size={16} />
          </button>
        </div>

        {/* Google Apps Script Section (Hairline separated, no nested cards!) */}
        <div className="mt-5 space-y-4 border-t border-[var(--glass-border-subtle)] pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              1. Kết nối Google Apps Script Web App
            </h3>
            <a
              href={state.sync.sheetUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-bold text-blue-800 hover:underline dark:text-sky-300"
            >
              Mở Google Sheet gốc
              <ExternalLink size={12} />
            </a>
          </div>

          <label className="block text-xs font-semibold text-[var(--text-secondary)]">
            URL Web App (kết thúc bằng /exec)
            <input
              type="url"
              className="glass-input mt-1.5"
              placeholder="https://script.google.com/macros/s/AKfycb.../exec"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
          </label>

          <label className="flex cursor-pointer items-center gap-2.5 text-xs text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={autoSync}
              onChange={(e) => {
                setAutoSync(e.target.checked);
                onUpdateSyncUrl(url.trim(), e.target.checked);
              }}
              className="h-4 w-4 accent-blue-700"
            />
            <span>Tự động đồng bộ 2 chiều với Google Sheet (Máy tính ↔ Điện thoại)</span>
          </label>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={busy || !url.trim()}
              onClick={handleTestAndSyncCalendar}
              className="btn-liquid-primary !text-xs disabled:opacity-50"
            >
              <CalendarSync size={15} />
              {busy ? 'Đang kết nối...' : 'Lưu & Đồng bộ Google Calendar'}
            </button>
            <button
              type="button"
              disabled={busy || !url.trim()}
              onClick={handlePush}
              className="btn-liquid-glass !text-xs disabled:opacity-50"
            >
              <CloudUpload size={15} />
              Đẩy lên Sheet
            </button>
            <button
              type="button"
              disabled={busy || !url.trim()}
              onClick={handlePull}
              className="btn-liquid-glass !text-xs disabled:opacity-50"
            >
              <CloudDownload size={15} />
              Tải từ Sheet
            </button>
            {isValidAppsScriptUrl && (
              <button
                type="button"
                onClick={copyMagicConnectLink}
                className="btn-liquid-glass !text-xs !text-blue-800 dark:!text-sky-300"
                title="Tạo link 1 chạm để tự lưu URL đồng bộ sang điện thoại hoặc trình duyệt khác mà không lộ lên GitHub"
              >
                <Link2 size={15} />
                {copiedMagicLink ? 'Đã chép link kết nối 1 chạm!' : 'Chép link kết nối 1 chạm'}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-muted)]">
            {state.sync.lastCalendarSyncedAt && (
              <span>
                Google Calendar đồng bộ gần nhất:{' '}
                <strong className="text-[var(--text-primary)]">
                  {new Date(state.sync.lastCalendarSyncedAt).toLocaleString('vi-VN')}
                </strong>
              </span>
            )}
            {state.sync.lastSyncedAt && (
              <span>
                Sheet đồng bộ gần nhất: {new Date(state.sync.lastSyncedAt).toLocaleString('vi-VN')}
              </span>
            )}
          </div>

          <div className="rounded-xl bg-sky-500/10 p-3.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong className="text-[var(--text-primary)]">
                Cách lấy URL Apps Script trong 2 phút (cài 1 lần duy nhất):
              </strong>
              <button
                type="button"
                onClick={copyCodeGs}
                className="inline-flex items-center gap-1 rounded-full bg-blue-700 px-3 py-1 text-xs font-bold text-white transition hover:bg-blue-800"
              >
                <Copy size={12} />
                {copiedCode ? 'Đã sao chép toàn bộ Code.gs!' : 'Sao chép Code.gs'}
              </button>
            </div>
            <ol className="mt-2 list-decimal space-y-1 pl-4">
              <li>
                Bấm nút <b>Sao chép Code.gs</b> ở góc phải, sau đó mở Google Sheet gốc →{' '}
                <b>Tiện ích mở rộng → Apps Script</b> (hoặc mở{' '}
                <a
                  href="https://script.google.com/home/start"
                  target="_blank"
                  rel="noreferrer"
                  className="font-bold text-blue-800 underline dark:text-sky-300"
                >
                  script.google.com
                </a>
                ).
              </li>
              <li>
                Xóa code mặc định, dán <b>Code.gs</b> vào và bấm <b>Lưu (Ctrl+S)</b>.
              </li>
              <li>
                Chọn <b>Triển khai → Tùy chọn triển khai mới → Ứng dụng web</b>, thực thi:{' '}
                <b>Tôi (Me)</b>, quyền truy cập: <b>Bất kỳ ai (Anyone)</b> → Cấp quyền Calendar &amp;
                Sheet.
              </li>
              <li>
                Dán URL Web App (<code>.../exec</code>) vào ô trên rồi bấm{' '}
                <b>Lưu &amp; Đồng bộ Google Calendar</b>. URL chỉ lưu riêng trên máy bạn, không đăng
                công khai.
              </li>
            </ol>
          </div>
        </div>

        {/* Local Backup JSON */}
        <div className="mt-5 space-y-3 border-t border-[var(--glass-border-subtle)] pt-5">
          <h3 className="text-sm font-bold text-[var(--text-primary)]">
            2. Sao lưu & Khôi phục nhanh (File JSON)
          </h3>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => exportStateAsJSON(state)}
              className="btn-liquid-glass !text-xs"
            >
              <Download size={14} />
              Xuất file backup (.json)
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="btn-liquid-glass !text-xs"
            >
              <Upload size={14} />
              Nhập từ file backup
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => handleImportFile(e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => {
                if (
                  window.confirm(
                    'Khôi phục về dữ liệu khởi tạo mặc định Học kỳ II (vẫn giữ bản đóng gói Học kỳ I trong Kho học kỳ)?'
                  )
                ) {
                  onResetDefault();
                  setFeedback({
                    ok: true,
                    text: 'Đã khôi phục về dữ liệu khởi tạo Học kỳ II (kèm Kho lưu trữ Học kỳ I).',
                  });
                }
              }}
              className="btn-liquid-glass ml-auto !text-xs !text-rose-800 dark:!text-rose-300"
            >
              <RotateCcw size={13} />
              Khôi phục gốc
            </button>
          </div>
        </div>

        {feedback && (
          <div
            className={`mt-4 flex items-center gap-2 rounded-2xl px-4 py-3 text-xs font-semibold ${
              feedback.ok
                ? 'bg-emerald-500/14 text-emerald-900 dark:text-emerald-200'
                : 'bg-rose-500/14 text-rose-800 dark:text-rose-200'
            }`}
          >
            <CheckCircle2 size={15} className="shrink-0" />
            <span>{feedback.text}</span>
          </div>
        )}
      </div>
    </div>
  );
}
