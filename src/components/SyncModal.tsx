import { useRef, useState } from 'react';
import {
  CheckCircle2,
  CloudDownload,
  CloudUpload,
  Copy,
  Database,
  Download,
  ExternalLink,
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

interface SyncModalProps {
  state: AppState;
  onUpdateSyncUrl: (appsScriptUrl: string, autoSync: boolean) => void;
  onApplySyncedData: (data: Partial<AppState>, syncedAt?: string) => void;
  onResetDefault: () => void;
  onClose: () => void;
}

export function SyncModal({
  state,
  onUpdateSyncUrl,
  onApplySyncedData,
  onResetDefault,
  onClose,
}: SyncModalProps) {
  const [url, setUrl] = useState(state.sync.appsScriptUrl);
  const [autoSync, setAutoSync] = useState(state.sync.autoSync);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedHelp, setCopiedHelp] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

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

  const copySteps = () => {
    navigator.clipboard
      ?.writeText(
        'Mở Google Sheet -> Tiện ích mở rộng -> Apps Script -> dán file google-apps-script/Code.gs -> Triển khai -> Ứng dụng web (Quyền: Bất kỳ ai) -> dán URL vào Sổ học tập.'
      )
      .then(() => {
        setCopiedHelp(true);
        setTimeout(() => setCopiedHelp(false), 2000);
      })
      .catch(() => {});
  };

  return (
    <div className="glass-backdrop" onClick={onClose}>
      <div
        className="glass-strong animate-pop-in max-h-[90vh] w-full max-w-2xl overflow-y-auto p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-500/14 text-blue-800 dark:text-sky-300">
              <Database size={21} />
            </span>
            <div>
              <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
                Đồng bộ Google Sheet & Sao lưu dữ liệu
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Lưu tức thì trên trình duyệt + đồng bộ 2 chiều qua Google Apps Script (miễn phí).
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
            <span>Tự động đẩy lên Google Sheet sau mỗi thay đổi (chạy nền)</span>
          </label>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={busy || !url.trim()}
              onClick={handlePush}
              className="btn-liquid-primary !text-xs disabled:opacity-50"
            >
              <CloudUpload size={15} />
              {busy ? 'Đang đồng bộ...' : 'Đẩy dữ liệu lên Sheet'}
            </button>
            <button
              type="button"
              disabled={busy || !url.trim()}
              onClick={handlePull}
              className="btn-liquid-glass !text-xs disabled:opacity-50"
            >
              <CloudDownload size={15} />
              Tải dữ liệu từ Sheet về
            </button>
            <button
              type="button"
              onClick={() => onUpdateSyncUrl(url.trim(), autoSync)}
              className="btn-liquid-glass !text-xs"
            >
              Lưu cấu hình
            </button>
          </div>

          {state.sync.lastSyncedAt && (
            <div className="text-xs text-[var(--text-muted)]">
              Đồng bộ gần nhất: {new Date(state.sync.lastSyncedAt).toLocaleString('vi-VN')}
            </div>
          )}

          <div className="rounded-xl bg-sky-500/10 p-3.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            <div className="flex items-center justify-between gap-2">
              <strong className="text-[var(--text-primary)]">Cách lấy URL trong 2 phút:</strong>
              <button
                type="button"
                onClick={copySteps}
                className="inline-flex items-center gap-1 text-xs font-bold text-blue-800 dark:text-sky-300"
              >
                <Copy size={12} />
                {copiedHelp ? 'Đã chép' : 'Chép hướng dẫn'}
              </button>
            </div>
            <ol className="mt-1.5 list-decimal space-y-1 pl-4">
              <li>
                Mở Google Sheet của bạn → <b>Tiện ích mở rộng → Apps Script</b>.
              </li>
              <li>
                Dán nội dung file <code>google-apps-script/Code.gs</code> trong repo này vào và bấm{' '}
                <b>Lưu</b>.
              </li>
              <li>
                Chọn <b>Triển khai → Tùy chọn triển khai mới → Ứng dụng web</b>, quyền truy cập:{' '}
                <b>Bất kỳ ai (Anyone)</b>.
              </li>
              <li>
                Dán URL Web App nhận được vào ô trên. Script tạo tab riêng <code>App_Lessons</code>{' '}
                nên không làm hỏng tab gốc.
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
                if (window.confirm('Khôi phục toàn bộ về 28 bài học gốc từ Sheet NĂM 3 - HKI?')) {
                  onResetDefault();
                  setFeedback({
                    ok: true,
                    text: 'Đã khôi phục về dữ liệu khởi tạo gốc (28 bài học).',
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
