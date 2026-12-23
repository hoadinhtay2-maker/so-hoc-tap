import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarCheck2,
  Check,
  CheckCircle2,
  Clock3,
  ExternalLink,
  FileSpreadsheet,
  ImagePlus,
  KeyRound,
  Loader2,
  MapPin,
  Sparkles,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import type { StudyEvent } from '@/lib/types';
import { formatDateVN } from '@/lib/study-utils';
import {
  applyAIScheduleOps,
  checkAIStatus,
  compressScheduleImage,
  requestAISchedulePlan,
  saveGeminiApiKey,
  type AIScheduleOperation,
  type AISchedulePlanResult,
  type CompressedScheduleImage,
} from '@/lib/ai-schedule';

interface AIScheduleModalProps {
  appsScriptUrl: string;
  semesterName: string;
  subjects: string[];
  events: StudyEvent[];
  onAppliedEvents: (events: StudyEvent[], message: string, focusDate?: string) => void;
  onOpenSyncModal: () => void;
  onClose: () => void;
}

const PROMPT_TEMPLATES = [
  {
    label: 'Đổi phòng / giờ',
    text: 'Đổi phòng buổi học ... ngày ... sang phòng ..., tiết ...',
  },
  {
    label: 'Thêm lịch kiểm tra',
    text: 'Thêm lịch kiểm tra giữa kỳ môn ... ngày ..., 08:00–09:00 tại phòng ...',
  },
  {
    label: 'Báo nghỉ & học bù',
    text: 'Nghỉ buổi học ... ngày ..., dời sang học bù ngày ... tiết ... phòng ...',
  },
  {
    label: 'Đọc từ Google Sheet',
    text: 'Lọc toàn bộ lịch học của lớp Y-I2 K50 từ Google Sheet trên trong tháng tới và cập nhật vào lịch của mình.',
  },
];

const KIND_LABELS: Record<StudyEvent['kind'], string> = {
  class: 'Lịch học',
  exam: 'Lịch thi',
  practical: 'Thực hành',
  deadline: 'Hạn nộp',
  review: 'Ôn tập',
};

export function AIScheduleModal({
  appsScriptUrl,
  semesterName,
  subjects,
  events,
  onAppliedEvents,
  onOpenSyncModal,
  onClose,
}: AIScheduleModalProps) {
  const hasUrl = Boolean(appsScriptUrl.trim());

  // AI backend status
  const [checkingStatus, setCheckingStatus] = useState(hasUrl);
  const [aiConfigured, setAiConfigured] = useState(false);
  const [aiSupported, setAiSupported] = useState(true);
  const [aiModel, setAiModel] = useState('gemini-2.5-flash');
  const [showKeyForm, setShowKeyForm] = useState(false);
  const [apiKeyDraft, setApiKeyDraft] = useState('');
  const [savingKey, setSavingKey] = useState(false);

  // Composer inputs
  const [prompt, setPrompt] = useState('');
  const [sheetUrl, setSheetUrl] = useState('');
  const [attachedImg, setAttachedImg] = useState<CompressedScheduleImage | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Plan & Diff Preview state
  const [planning, setPlanning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [applying, setApplying] = useState(false);
  const [plan, setPlan] = useState<AISchedulePlanResult | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<Set<number>>(new Set());
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!planning) {
      setElapsedSec(0);
      return;
    }
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [planning]);

  const eventsById = useMemo(() => {
    const map = new Map<string, StudyEvent>();
    events.forEach((e) => map.set(e.id, e));
    return map;
  }, [events]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !planning && !applying) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, planning, applying]);

  useEffect(() => {
    if (!hasUrl) {
      setCheckingStatus(false);
      return;
    }
    let alive = true;
    setCheckingStatus(true);
    checkAIStatus(appsScriptUrl).then((res) => {
      if (!alive) return;
      setCheckingStatus(false);
      setAiSupported(res.supported);
      setAiConfigured(res.configured);
      if (res.model) setAiModel(res.model);
      if (res.supported && !res.configured) {
        setShowKeyForm(true);
      }
      if (!res.ok || !res.supported) {
        if (res.error) setFeedback({ ok: false, text: res.error });
      }
    });
    return () => {
      alive = false;
    };
  }, [appsScriptUrl, hasUrl]);

  async function handleSaveKey(e: React.FormEvent) {
    e.preventDefault();
    if (!apiKeyDraft.trim()) return;
    setSavingKey(true);
    setFeedback(null);
    const res = await saveGeminiApiKey(appsScriptUrl, apiKeyDraft.trim());
    setSavingKey(false);
    setFeedback({ ok: res.ok, text: res.message });
    if (res.ok && res.configured) {
      setAiConfigured(true);
      setApiKeyDraft('');
      setShowKeyForm(false);
    }
  }

  async function handleImageFile(file?: File | Blob | null) {
    if (!file) return;
    try {
      setFeedback(null);
      const compressed = await compressScheduleImage(file);
      setAttachedImg(compressed);
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Không thể đọc ảnh đính kèm.',
      });
    }
  }

  function handlePaste(e: React.ClipboardEvent) {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const blob = items[i].getAsFile();
        if (blob) {
          e.preventDefault();
          void handleImageFile(blob);
          return;
        }
      }
    }
  }

  async function handleAnalyze(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!hasUrl) {
      onOpenSyncModal();
      return;
    }
    if (!prompt.trim() && !sheetUrl.trim() && !attachedImg) {
      setFeedback({
        ok: false,
        text: 'Hãy nhập lệnh tiếng Việt, dán link Google Sheet hoặc đính kèm ảnh chụp TKB.',
      });
      return;
    }

    setPlanning(true);
    setFeedback(null);
    const res = await requestAISchedulePlan(appsScriptUrl, {
      prompt: prompt.trim(),
      sheetUrl: sheetUrl.trim(),
      imageBase64: attachedImg?.base64,
      imageMimeType: attachedImg?.mimeType,
      events,
      subjects,
      semesterName,
    });
    setPlanning(false);

    if (!res.ok) {
      if (res.needsApiKey) {
        setAiConfigured(false);
        setShowKeyForm(true);
      }
      setFeedback({ ok: false, text: res.error || 'AI không phân tích được yêu cầu.' });
      return;
    }

    const ops = res.operations || [];
    setPlan(res);
    setSelectedIdx(new Set(ops.map((_, idx) => idx)));
  }

  function toggleOpSelection(idx: number) {
    setSelectedIdx((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  }

  async function handleApplySelected() {
    if (!plan || !plan.operations) return;
    const chosenOps: AIScheduleOperation[] = plan.operations.filter((_, idx) =>
      selectedIdx.has(idx)
    );
    if (chosenOps.length === 0) return;

    setApplying(true);
    setFeedback(null);
    const res = await applyAIScheduleOps(appsScriptUrl, chosenOps, events);
    setApplying(false);

    if (!res.ok) {
      setFeedback({ ok: false, text: res.message });
      return;
    }

    const firstDate = chosenOps.find((o) => o.event?.date)?.event?.date;
    if (res.events) {
      onAppliedEvents(res.events, res.message, firstDate);
    }
    onClose();
  }

  const opsList = plan?.operations || [];
  const chosenCount = selectedIdx.size;

  const modalContent = (
    <div
      className="glass-backdrop"
      onClick={() => {
        if (!planning && !applying) onClose();
      }}
    >
      <div
        className="glass-strong animate-pop-in flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--glass-border-subtle)] p-4 sm:p-5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-700 to-sky-600 text-white shadow-sm">
              <Sparkles size={19} />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-[var(--text-primary)] sm:text-lg">
                Cập nhật lịch học bằng AI
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Nhập lệnh tiếng Việt, dán tin nhắn Zalo, ảnh TKB hoặc link Google Sheet bộ môn.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {hasUrl && aiSupported && (
              <button
                type="button"
                onClick={() => setShowKeyForm((v) => !v)}
                className="btn-liquid-glass !h-9 !px-2.5 !text-xs"
                title="Cài đặt hoặc đổi Gemini API Key trong Apps Script"
              >
                <KeyRound size={14} />
                <span className="hidden sm:inline">API Key</span>
              </button>
            )}
            <button
              type="button"
              disabled={planning || applying}
              onClick={onClose}
              className="btn-liquid-glass !h-9 !w-9 !p-0 disabled:opacity-50"
              aria-label="Đóng"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {/* Connection / AI Status Strip */}
          {!hasUrl ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-amber-500/16 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
              <span className="font-semibold">
                Cần kết nối URL Google Apps Script trong mục <strong>Đồng bộ</strong> để dùng Trợ lý
                lịch AI bảo mật.
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSyncModal();
                }}
                className="btn-liquid-primary !px-3.5 !py-1.5 !text-xs"
              >
                Mở Đồng bộ
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                {checkingStatus ? (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-muted)]">
                    <Loader2 size={13} className="animate-spin" />
                    Đang kiểm tra kết nối Gemini trên Apps Script...
                  </span>
                ) : !aiSupported ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/18 px-3 py-1 font-bold text-amber-900 dark:text-amber-200">
                    <AlertTriangle size={13} />
                    Cần cập nhật Code.gs v3 trên Apps Script
                  </span>
                ) : aiConfigured ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/16 px-3 py-1 font-bold text-emerald-900 dark:text-emerald-200">
                    <span className="h-2 w-2 rounded-full bg-emerald-600" />
                    Gemini sẵn sàng ({aiModel}) · Lưu khóa kín trên Apps Script
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/18 px-3 py-1 font-bold text-amber-900 dark:text-amber-200">
                    <KeyRound size={13} />
                    Chưa nhập Gemini API Key miễn phí
                  </span>
                )}
              </div>
              <span className="text-xs font-medium text-[var(--text-muted)]">
                Lịch hiện có: <strong>{events.length}</strong> buổi
              </span>
            </div>
          )}

          {/* 1-Time Gemini API Key Setup Panel (Stored privately in Apps Script PropertiesService) */}
          {hasUrl && showKeyForm && (
            <form
              onSubmit={handleSaveKey}
              className="animate-pop-in space-y-2.5 border-y border-[var(--glass-border-subtle)] py-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[var(--text-primary)]">
                  Cài đặt Gemini API Key (chỉ cần làm 1 lần cho mọi thiết bị)
                </span>
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-bold text-blue-800 hover:underline dark:text-sky-300"
                >
                  Lấy key miễn phí tại Google AI Studio
                  <ExternalLink size={12} />
                </a>
              </div>
              <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                Khóa được lưu riêng trong <strong>Script Properties</strong> thuộc tài khoản Google
                Apps Script của bạn — không lưu lên GitHub hay trình duyệt, máy tính và điện thoại
                dùng chung tự động.
              </p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="password"
                  value={apiKeyDraft}
                  onChange={(e) => setApiKeyDraft(e.target.value)}
                  placeholder="Dán Gemini API Key (AIzaSy...)..."
                  className="glass-input flex-1 !py-2 !text-xs"
                  autoComplete="off"
                />
                <button
                  type="submit"
                  disabled={savingKey || !apiKeyDraft.trim()}
                  className="btn-liquid-primary shrink-0 !px-4 !py-2 !text-xs disabled:opacity-50"
                >
                  {savingKey ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                  Lưu khóa an toàn
                </button>
              </div>
            </form>
          )}

          {/* STEP 1: COMPOSER */}
          {!plan ? (
            <form onSubmit={handleAnalyze} className="space-y-3.5">
              {/* Quick prompt chips */}
              <div className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible">
                {PROMPT_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.label}
                    type="button"
                    onClick={() => setPrompt(tpl.text)}
                    className="shrink-0 whitespace-nowrap rounded-full bg-blue-500/12 px-3 py-1 text-xs font-bold text-blue-900 transition hover:bg-blue-500/20 dark:text-sky-200"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>

              {/* Natural-language command input */}
              <label className="block text-xs font-bold text-[var(--text-primary)]">
                Yêu cầu cập nhật lịch (có thể dán tin nhắn Zalo hoặc Ctrl+V ảnh chụp TKB)
                <textarea
                  rows={4}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  onPaste={handlePaste}
                  placeholder="Ví dụ: Đổi phòng buổi Phụ sản I ngày 22/1 sang 03.RD; hoặc Thứ 5 28/1 thêm kiểm tra giữa kỳ Huyết học 08:00–09:00 phòng 10.KT..."
                  className="glass-input mt-1.5 resize-y !text-sm leading-relaxed"
                />
              </label>

              {/* Optional External Google Sheet URL */}
              <label className="block text-xs font-bold text-[var(--text-secondary)]">
                Link Google Sheet bộ môn (tuỳ chọn — AI tự đọc trực tiếp tab trong Sheet)
                <div className="glass-input mt-1.5 flex items-center gap-2 !py-0">
                  <FileSpreadsheet size={15} className="shrink-0 text-emerald-700 dark:text-emerald-300" />
                  <input
                    type="url"
                    value={sheetUrl}
                    onChange={(e) => setSheetUrl(e.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/d/.../edit?gid=..."
                    className="w-full bg-transparent py-2 text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
                  />
                  {sheetUrl && (
                    <button
                      type="button"
                      onClick={() => setSheetUrl('')}
                      className="rounded p-1 text-[var(--text-muted)] hover:text-rose-700"
                      aria-label="Xóa link Sheet"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
              </label>

              {/* Optional TKB Image Attachment */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--text-secondary)]">
                    Ảnh chụp thời khóa biểu / thông báo (tuỳ chọn)
                  </span>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="btn-liquid-glass !px-3 !py-1.5 !text-xs"
                  >
                    <ImagePlus size={14} />
                    {attachedImg ? 'Đổi ảnh khác' : 'Chọn ảnh TKB'}
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      void handleImageFile(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </div>

                {attachedImg && (
                  <div className="flex items-center justify-between gap-3 rounded-2xl bg-sky-500/10 p-2.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <img
                        src={attachedImg.previewUrl}
                        alt="Ảnh TKB đính kèm"
                        className="h-14 w-20 shrink-0 rounded-xl object-cover"
                      />
                      <div className="min-w-0 text-xs">
                        <div className="font-bold text-[var(--text-primary)]">
                          Đã đính kèm ảnh chụp lịch học
                        </div>
                        <div className="text-[var(--text-muted)]">
                          Đã tối ưu ~{attachedImg.sizeKB} KB để AI đọc nhanh
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAttachedImg(null)}
                      className="btn-liquid-glass !h-8 !w-8 shrink-0 !p-0 !text-rose-800 dark:!text-rose-300"
                      title="Gỡ ảnh đính kèm"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="btn-liquid-glass !px-4 !py-2 !text-xs"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={planning || !hasUrl || (!prompt.trim() && !sheetUrl.trim() && !attachedImg)}
                  className="btn-liquid-primary !px-5 !py-2 !text-xs disabled:opacity-50"
                >
                  {planning ? (
                    <>
                      <Loader2 size={15} className="animate-spin" />
                      AI đang phân tích... ({elapsedSec}s)
                    </>
                  ) : (
                    <>
                      <Sparkles size={15} />
                      Phân tích &amp; Xem trước thay đổi
                    </>
                  )}
                </button>
              </div>
            </form>
          ) : (
            /* STEP 2: SAFE INTERACTIVE DIFF PREVIEW */
            <div className="animate-pop-in space-y-4">
              {/* Summary Banner */}
              <div className="rounded-2xl bg-sky-500/12 px-4 py-3 text-xs leading-relaxed">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-extrabold text-blue-900 dark:text-sky-200">
                    <Sparkles size={14} />
                    Kế hoạch đề xuất ({plan.model || 'Gemini'})
                  </span>
                  {plan.sheetUsed && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/16 px-2.5 py-0.5 text-xs font-bold text-emerald-900 dark:text-emerald-200">
                      <FileSpreadsheet size={12} />
                      Đã đọc: {plan.sheetUsed}
                    </span>
                  )}
                </div>
                <p className="mt-1.5 font-medium text-[var(--text-primary)]">{plan.summary}</p>
              </div>

              {/* Warnings if any */}
              {plan.warnings && plan.warnings.length > 0 && (
                <div className="space-y-1 rounded-2xl bg-amber-500/16 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
                  <div className="flex items-center gap-1.5 font-extrabold">
                    <AlertTriangle size={14} />
                    Lưu ý từ AI:
                  </div>
                  <ul className="list-disc space-y-0.5 pl-4">
                    {plan.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Operations Diff Checklist */}
              {opsList.length === 0 ? (
                <div className="py-6 text-center text-xs text-[var(--text-muted)]">
                  AI không thấy thay đổi nào cần thực hiện (lịch hiện tại của bạn đã khớp).
                </div>
              ) : (
                <div>
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-bold text-[var(--text-primary)]">
                      Chọn thay đổi muốn áp dụng ({chosenCount}/{opsList.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (chosenCount === opsList.length) {
                          setSelectedIdx(new Set());
                        } else {
                          setSelectedIdx(new Set(opsList.map((_, i) => i)));
                        }
                      }}
                      className="font-bold text-blue-800 hover:underline dark:text-sky-300"
                    >
                      {chosenCount === opsList.length ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
                    </button>
                  </div>

                  <div className="divide-y divide-[var(--glass-border-subtle)] border-y border-[var(--glass-border-subtle)]">
                    {opsList.map((opItem, idx) => {
                      const checked = selectedIdx.has(idx);
                      const oldEv = opItem.targetId ? eventsById.get(opItem.targetId) : undefined;
                      const ev = opItem.event;
                      const barCls =
                        opItem.op === 'add'
                          ? 'bg-emerald-600'
                          : opItem.op === 'update'
                          ? 'bg-amber-600'
                          : 'bg-rose-600';
                      const badgeCls =
                        opItem.op === 'add'
                          ? 'bg-emerald-500/16 text-emerald-900 dark:text-emerald-200'
                          : opItem.op === 'update'
                          ? 'bg-amber-500/18 text-amber-900 dark:text-amber-200'
                          : 'bg-rose-500/16 text-rose-800 dark:text-rose-200';
                      const opLabel =
                        opItem.op === 'add'
                          ? '+ Thêm mới'
                          : opItem.op === 'update'
                          ? 'Cập nhật'
                          : 'Xóa buổi';

                      return (
                        <label
                          key={idx}
                          className={`glass-row flex cursor-pointer items-start gap-3 py-3 transition ${
                            checked ? 'opacity-100' : 'opacity-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleOpSelection(idx)}
                            className="mt-1 h-4 w-4 shrink-0 accent-blue-700"
                          />
                          <span
                            className={`mt-1 w-1 shrink-0 self-stretch rounded-full ${barCls}`}
                            aria-hidden="true"
                          />

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${badgeCls}`}
                              >
                                {opLabel}
                              </span>
                              {ev?.kind && (
                                <span className="rounded-full bg-black/6 px-2 py-0.5 text-xs font-semibold text-[var(--text-secondary)] dark:bg-white/10">
                                  {KIND_LABELS[ev.kind] || 'Lịch học'}
                                </span>
                              )}
                              <span className="text-xs text-[var(--text-muted)]">
                                {opItem.reason}
                              </span>
                            </div>

                            {opItem.op === 'delete' && oldEv ? (
                              <div className="space-y-0.5">
                                <div className="text-sm font-bold text-rose-800 line-through dark:text-rose-300">
                                  {oldEv.title}
                                </div>
                                <div className="text-xs text-[var(--text-muted)]">
                                  {formatDateVN(oldEv.date)}
                                  {oldEv.time
                                    ? ` · ${oldEv.time}${oldEv.endTime ? `–${oldEv.endTime}` : ''}`
                                    : ''}
                                  {oldEv.location ? ` · Phòng ${oldEv.location}` : ''}
                                </div>
                              </div>
                            ) : ev ? (
                              <div className="space-y-1">
                                <div className="text-sm font-extrabold text-[var(--text-primary)]">
                                  {ev.title}
                                </div>

                                {opItem.op === 'update' && oldEv && oldEv.title !== ev.title && (
                                  <div className="text-xs text-[var(--text-muted)] line-through">
                                    Cũ: {oldEv.title}
                                  </div>
                                )}

                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-[var(--text-secondary)]">
                                  <span className="inline-flex items-center gap-1">
                                    <Clock3 size={12} />
                                    {opItem.op === 'update' &&
                                    oldEv &&
                                    (oldEv.date !== ev.date || oldEv.time !== ev.time) ? (
                                      <>
                                        <span className="text-[var(--text-muted)] line-through">
                                          {formatDateVN(oldEv.date)} {oldEv.time}
                                        </span>
                                        <ArrowRight size={11} />
                                        <span className="font-bold text-blue-800 dark:text-sky-300">
                                          {formatDateVN(ev.date)} {ev.time}
                                          {ev.endTime ? `–${ev.endTime}` : ''}
                                        </span>
                                      </>
                                    ) : (
                                      <>
                                        {formatDateVN(ev.date)} · {ev.time}
                                        {ev.endTime ? `–${ev.endTime}` : ''}
                                      </>
                                    )}
                                  </span>

                                  {(ev.location || oldEv?.location) && (
                                    <span className="inline-flex items-center gap-1">
                                      <MapPin size={12} />
                                      {opItem.op === 'update' &&
                                      oldEv?.location &&
                                      ev.location &&
                                      oldEv.location !== ev.location ? (
                                        <>
                                          <span className="text-[var(--text-muted)] line-through">
                                            {oldEv.location}
                                          </span>
                                          <ArrowRight size={11} />
                                          <strong className="text-emerald-800 dark:text-emerald-300">
                                            Phòng {ev.location}
                                          </strong>
                                        </>
                                      ) : (
                                        <span>Phòng {ev.location || oldEv?.location}</span>
                                      )}
                                    </span>
                                  )}

                                  {ev.instructor && (
                                    <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
                                      <UserRound size={12} />
                                      {ev.instructor}
                                    </span>
                                  )}
                                </div>
                              </div>
                            ) : null}
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Preview Action Footer */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  disabled={applying}
                  onClick={() => {
                    setPlan(null);
                    setFeedback(null);
                  }}
                  className="btn-liquid-glass !px-3.5 !py-2 !text-xs disabled:opacity-50"
                >
                  <ArrowLeft size={14} />
                  Sửa lại lệnh
                </button>

                <button
                  type="button"
                  disabled={applying || chosenCount === 0}
                  onClick={handleApplySelected}
                  className="btn-liquid-primary !px-5 !py-2 !text-xs disabled:opacity-50"
                >
                  {applying ? (
                    <>
                      <Loader2 size={15} className="animate-spin" />
                      Đang cập nhật Google Calendar...
                    </>
                  ) : (
                    <>
                      <CalendarCheck2 size={15} />
                      Áp dụng {chosenCount} thay đổi &amp; Đồng bộ GCal
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Feedback Message */}
          {feedback && (
            <div
              className={`flex items-start gap-2 rounded-2xl px-4 py-3 text-xs font-semibold ${
                feedback.ok
                  ? 'bg-emerald-500/14 text-emerald-900 dark:text-emerald-200'
                  : 'bg-rose-500/14 text-rose-800 dark:text-rose-200'
              }`}
            >
              {feedback.ok ? (
                <CheckCircle2 size={15} className="mt-0.5 shrink-0" />
              ) : (
                <AlertTriangle size={15} className="mt-0.5 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
