import { Fragment, useState, type ReactNode } from 'react';
import {
  ArrowUpRight,
  BookMarked,
  Calculator,
  Edit3,
  Link2,
  Plus,
  Save,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import type { PinnedResource, SubjectGuide } from '@/lib/types';
import { calculateGradeInfo, subjectHue } from '@/lib/study-utils';
import { SubjectIcon } from './SubjectIcon';

interface GuidesAndGradesViewProps {
  pinnedResources: PinnedResource[];
  guides: SubjectGuide[];
  onAddPinned: (item: PinnedResource) => void;
  onDeletePinned: (id: string) => void;
  onUpdateGuide: (guide: SubjectGuide) => void;
  onAddGuide: (guide: SubjectGuide) => void;
}

const WEIGHT_PRESETS: Array<{
  id: string;
  label: string;
  weights: [number, number, number];
  labels: [string, string, string];
}> = [
  {
    id: '1-2-7',
    label: '1 – 2 – 7',
    weights: [1, 2, 7],
    labels: ['Quá trình (HS1)', 'Giữa kỳ / TH (HS2)', 'Thi Cuối kỳ (HS7)'],
  },
  {
    id: '1-3-6',
    label: '1 – 3 – 6',
    weights: [1, 3, 6],
    labels: ['Quá trình (HS1)', 'Thực hành (HS3)', 'LT Cuối kỳ (HS6)'],
  },
  {
    id: '2-3-5',
    label: '2 – 3 – 5',
    weights: [2, 3, 5],
    labels: ['Chuyên cần (HS2)', 'Giữa kỳ (HS3)', 'Thi Cuối kỳ (HS5)'],
  },
  {
    id: '1-4-5',
    label: '1 – 4 – 5',
    weights: [1, 4, 5],
    labels: ['Quá trình (HS1)', 'Thực hành (HS4)', 'Thi Cuối kỳ (HS5)'],
  },
  {
    id: '0-3-7',
    label: '3 – 7 (2 cột)',
    weights: [0, 3, 7],
    labels: ['Không dùng', 'Quá trình / GK (HS3)', 'Thi Cuối kỳ (HS7)'],
  },
];

function formatWeightBadge(weights: [number, number, number]): string {
  const active = weights.filter((w) => w > 0);
  return active.length > 0 ? active.join(' – ') : 'Chưa đặt';
}

function stripWeightSuffix(label: string): string {
  return label.replace(/\s*\(HS\s*[\d.]+\)\s*$/i, '').trim();
}

function buildLabelWithWeight(rawLabel: string, weight: number): string {
  const base = stripWeightSuffix(rawLabel) || 'Cột điểm';
  return weight > 0 ? `${base} (HS${weight})` : base;
}

function renderInlineBold(text: string): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-bold text-[var(--text-primary)]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

function renderFormattedGuideContent(content: string): ReactNode {
  const lines = content.split('\n');
  return (
    <div className="space-y-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) {
          return <div key={idx} className="h-1" aria-hidden="true" />;
        }

        // Main heading line (e.g. "Cẩm nang môn ..." or "### ...")
        if (/^(Cẩm nang môn\b|#{1,3}\s+)/i.test(line)) {
          const clean = line.replace(/^#{1,3}\s+/, '');
          return (
            <div key={idx} className="text-sm font-extrabold text-[var(--text-primary)]">
              {renderInlineBold(clean)}
            </div>
          );
        }

        // Section / bullet label before colon (e.g. "• Tài liệu chính & giáo trình: ..." or "Điểm số (1 - 2 - 7): ...")
        const colonMatch = line.match(/^([•\-–*]?\s*[^:\n]{2,65}:)(.*)$/);
        if (colonMatch && !/^https?:$/i.test(colonMatch[1].trim())) {
          const headingPart = colonMatch[1];
          const bodyPart = colonMatch[2];
          return (
            <p key={idx} className="m-0">
              <strong className="font-bold text-[var(--text-primary)]">{headingPart}</strong>
              {bodyPart ? renderInlineBold(bodyPart) : null}
            </p>
          );
        }

        return (
          <p key={idx} className="m-0">
            {renderInlineBold(line)}
          </p>
        );
      })}
    </div>
  );
}

export function GuidesAndGradesView({
  pinnedResources,
  guides,
  onAddPinned,
  onDeletePinned,
  onUpdateGuide,
  onAddGuide,
}: GuidesAndGradesViewProps) {
  const [addingPin, setAddingPin] = useState(false);
  const [pinLabel, setPinLabel] = useState('');
  const [pinUrl, setPinUrl] = useState('');
  const [pinCategory, setPinCategory] = useState('Tổng hợp');

  const [editingGuideId, setEditingGuideId] = useState<string | null>(null);
  const [draftContent, setDraftContent] = useState('');

  const [editingWeightsId, setEditingWeightsId] = useState<string | null>(null);
  const [draftWeights, setDraftWeights] = useState<[number, number, number]>([1, 2, 7]);
  const [draftLabels, setDraftLabels] = useState<[string, string, string]>([
    'Quá trình',
    'Giữa kỳ / TH',
    'Thi Cuối kỳ',
  ]);

  const [addingGuide, setAddingGuide] = useState(false);
  const [newSubject, setNewSubject] = useState('');
  const [newWeightPreset, setNewWeightPreset] = useState('1-2-7');
  const [newContent, setNewContent] = useState('');

  function handleSavePin(e: React.FormEvent) {
    e.preventDefault();
    if (!pinLabel.trim() || !pinUrl.trim()) return;
    onAddPinned({
      id: crypto.randomUUID(),
      label: pinLabel.trim(),
      url: pinUrl.trim(),
      category: pinCategory.trim() || 'Tổng hợp',
    });
    setPinLabel('');
    setPinUrl('');
    setAddingPin(false);
  }

  function handleCreateGuide(e: React.FormEvent) {
    e.preventDefault();
    if (!newSubject.trim()) return;
    const preset = WEIGHT_PRESETS.find((p) => p.id === newWeightPreset) || WEIGHT_PRESETS[0];
    onAddGuide({
      id: crypto.randomUUID(),
      subject: newSubject.trim(),
      weights: [...preset.weights],
      weightLabels: [...preset.labels],
      scores: [null, null, null],
      targetGrade: 8.5,
      content:
        newContent.trim() ||
        `Cẩm nang môn ${newSubject.trim()}\n\n• Tài liệu chính & giáo trình:\n• Trọng tâm kiểm tra giữa kỳ / thực hành:\n• Kinh nghiệm ôn thi cuối kỳ:`,
    });
    setNewSubject('');
    setNewContent('');
    setAddingGuide(false);
  }

  function updateScore(guide: SubjectGuide, index: 0 | 1 | 2, rawVal: string) {
    const next: [number | null, number | null, number | null] = [...guide.scores];
    if (rawVal === '') {
      next[index] = null;
    } else {
      const num = Math.max(0, Math.min(10, Number(rawVal)));
      next[index] = Number.isNaN(num) ? null : num;
    }
    onUpdateGuide({ ...guide, scores: next });
  }

  function openWeightsEditor(g: SubjectGuide) {
    if (editingWeightsId === g.id) {
      setEditingWeightsId(null);
      return;
    }
    setEditingWeightsId(g.id);
    setDraftWeights([...g.weights]);
    setDraftLabels([
      stripWeightSuffix(g.weightLabels[0]),
      stripWeightSuffix(g.weightLabels[1]),
      stripWeightSuffix(g.weightLabels[2]),
    ]);
  }

  function applyWeightPresetToGuide(
    g: SubjectGuide,
    preset: (typeof WEIGHT_PRESETS)[number]
  ) {
    setDraftWeights([...preset.weights]);
    setDraftLabels([
      stripWeightSuffix(preset.labels[0]),
      stripWeightSuffix(preset.labels[1]),
      stripWeightSuffix(preset.labels[2]),
    ]);
    onUpdateGuide({
      ...g,
      weights: [...preset.weights],
      weightLabels: [...preset.labels],
    });
  }

  function saveCustomWeights(g: SubjectGuide) {
    const cleanWeights: [number, number, number] = [
      Math.max(0, Number(draftWeights[0]) || 0),
      Math.max(0, Number(draftWeights[1]) || 0),
      Math.max(0, Number(draftWeights[2]) || 0),
    ];
    if (cleanWeights[0] + cleanWeights[1] + cleanWeights[2] === 0) return;

    const cleanLabels: [string, string, string] = [
      buildLabelWithWeight(draftLabels[0] || 'Quá trình', cleanWeights[0]),
      buildLabelWithWeight(draftLabels[1] || 'Giữa kỳ / TH', cleanWeights[1]),
      buildLabelWithWeight(draftLabels[2] || 'Thi Cuối kỳ', cleanWeights[2]),
    ];

    onUpdateGuide({
      ...g,
      weights: cleanWeights,
      weightLabels: cleanLabels,
    });
    setEditingWeightsId(null);
  }

  return (
    <div className="space-y-6">
      {/* Pinned Resources Section */}
      <section className="glass-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-500/14 text-blue-800 dark:text-sky-300">
              <Link2 size={19} />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-[var(--text-primary)]">
                Tài liệu ghim & Liên kết học tập nhanh
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Truy cập 1 chạm tới lịch thực hành, OneDrive bài giảng và Google Sheet gốc.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAddingPin((v) => !v)}
            className="btn-liquid-glass !text-xs"
          >
            {addingPin ? <X size={14} /> : <Plus size={14} />}
            {addingPin ? 'Đóng' : 'Ghim tài liệu mới'}
          </button>
        </div>

        {addingPin && (
          <form
            onSubmit={handleSavePin}
            className="mt-4 grid grid-cols-1 gap-3 border-t border-[var(--glass-border-subtle)] pt-4 sm:grid-cols-12"
          >
            <input
              required
              className="glass-input !text-xs sm:col-span-4"
              placeholder="Tên tài liệu (VD: Ngân hàng câu hỏi Dược lý)"
              value={pinLabel}
              onChange={(e) => setPinLabel(e.target.value)}
            />
            <input
              required
              type="url"
              className="glass-input !text-xs sm:col-span-5"
              placeholder="https://..."
              value={pinUrl}
              onChange={(e) => setPinUrl(e.target.value)}
            />
            <input
              className="glass-input !text-xs sm:col-span-2"
              placeholder="Môn học"
              value={pinCategory}
              onChange={(e) => setPinCategory(e.target.value)}
            />
            <button type="submit" className="btn-liquid-primary !py-2 !text-xs sm:col-span-1">
              Lưu
            </button>
          </form>
        )}

        <div className="mt-4 grid grid-cols-1 divide-y divide-[var(--glass-border-subtle)] border-t border-[var(--glass-border-subtle)] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-3">
          {pinnedResources.map((pin) => (
            <div
              key={pin.id}
              className="glass-row group flex items-center justify-between gap-3 px-3 py-3.5"
            >
              <a href={pin.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1">
                <span className="rounded-full bg-blue-500/14 px-2.5 py-0.5 text-xs font-bold text-blue-900 dark:text-sky-200">
                  {pin.category}
                </span>
                <div className="mt-1.5 flex items-center gap-1.5 text-sm font-bold text-[var(--text-primary)] group-hover:text-blue-700 dark:group-hover:text-sky-300">
                  <span className="truncate">{pin.label}</span>
                  <ArrowUpRight size={14} className="shrink-0" />
                </div>
              </a>
              <button
                type="button"
                onClick={() => onDeletePinned(pin.id)}
                className="rounded-lg p-1.5 text-[var(--text-muted)] opacity-75 transition hover:bg-rose-500/12 hover:text-rose-700 hover:opacity-100"
                title="Gỡ tài liệu ghim"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Subject Guides + Smart Grade Calculators */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <BookMarked size={20} className="text-blue-700 dark:text-sky-400" />
            <div>
              <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
                Cẩm nang ôn thi & Bộ tính điểm dự kiến
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Tự in đậm các mục trọng tâm, đổi hệ số điểm tùy môn (1-2-7, 1-3-6, 2-3-5, 3-7 hoặc tùy chỉnh) và tính ngược điểm cuối kỳ cần đạt.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAddingGuide((v) => !v)}
            className="btn-liquid-primary !py-2 !text-xs"
          >
            {addingGuide ? <X size={14} /> : <Plus size={14} />}
            {addingGuide ? 'Đóng' : 'Thêm cẩm nang môn'}
          </button>
        </div>

        {addingGuide && (
          <form onSubmit={handleCreateGuide} className="glass-surface space-y-3 p-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Tên môn học *
                <input
                  required
                  className="glass-input mt-1 !text-sm"
                  placeholder="Ví dụ: Vi sinh - Ký sinh trùng"
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value)}
                />
              </label>
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Cơ cấu hệ số điểm
                <select
                  className="glass-input mt-1 !text-sm"
                  value={newWeightPreset}
                  onChange={(e) => setNewWeightPreset(e.target.value)}
                >
                  {WEIGHT_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      Hệ số {p.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">
              Chiến lược học & nguồn đề (mẹo: chữ trước dấu ":" hoặc trong **...** sẽ tự in đậm)
              <textarea
                rows={3}
                className="glass-input mt-1 !text-sm"
                placeholder="• Tài liệu chính: ...&#10;• Trọng tâm giữa kỳ: ...&#10;• Kinh nghiệm cuối kỳ: ..."
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
              />
            </label>
            <button type="submit" className="btn-liquid-primary !text-xs">
              Thêm cẩm nang
            </button>
          </form>
        )}

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          {guides.map((g) => {
            const hue = subjectHue(g.subject);
            const calc = calculateGradeInfo(g.weights, g.scores, g.targetGrade);
            const isEditing = editingGuideId === g.id;
            const isEditingWeights = editingWeightsId === g.id;
            const activeWeightIndices = ([0, 1, 2] as const).filter((i) => g.weights[i] > 0);
            const sumDraftW =
              (Number(draftWeights[0]) || 0) +
              (Number(draftWeights[1]) || 0) +
              (Number(draftWeights[2]) || 0);

            return (
              <article
                key={g.id}
                className="glass-surface flex flex-col justify-between p-5 sm:p-6"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl hue-${hue}`}
                      >
                        <SubjectIcon subject={g.subject} size={22} />
                      </span>
                      <div>
                        <h3 className="text-base font-extrabold text-[var(--text-primary)]">
                          {g.subject}
                        </h3>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-[var(--text-muted)]">
                            Cơ cấu điểm: <strong className="text-[var(--text-primary)]">{formatWeightBadge(g.weights)}</strong>
                          </span>
                          <button
                            type="button"
                            onClick={() => openWeightsEditor(g)}
                            className="inline-flex items-center gap-1 rounded-full bg-blue-500/12 px-2 py-0.5 text-xs font-bold text-blue-900 transition hover:bg-blue-500/22 dark:text-sky-200"
                          >
                            <SlidersHorizontal size={11} />
                            {isEditingWeights ? 'Đóng hệ số' : 'Đổi hệ số'}
                          </button>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (isEditing) {
                          onUpdateGuide({ ...g, content: draftContent });
                          setEditingGuideId(null);
                        } else {
                          setDraftContent(g.content);
                          setEditingGuideId(g.id);
                        }
                      }}
                      className="btn-liquid-glass !px-3 !py-1.5 !text-xs"
                    >
                      {isEditing ? <Save size={13} /> : <Edit3 size={13} />}
                      {isEditing ? 'Lưu ghi chú' : 'Sửa'}
                    </button>
                  </div>

                  {/* Guide Strategy Copy with Auto-Bold Main Headings & Sections */}
                  <div className="mt-4">
                    {isEditing ? (
                      <div className="space-y-1.5">
                        <textarea
                          rows={7}
                          className="glass-input resize-y text-sm leading-relaxed"
                          value={draftContent}
                          onChange={(e) => setDraftContent(e.target.value)}
                        />
                        <p className="text-xs text-[var(--text-muted)]">
                          Mẹo: Các tiêu đề trước dấu hai chấm (VD: <code>• Tài liệu chính:</code>) hoặc bọc trong <code>**in đậm**</code> sẽ tự động được in đậm.
                        </p>
                      </div>
                    ) : (
                      renderFormattedGuideContent(g.content)
                    )}
                  </div>
                </div>

                {/* Seamless Grade Calculator Section */}
                <div className="mt-5 border-t border-[var(--glass-border-subtle)] pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--text-primary)]">
                        <Calculator size={15} className="text-blue-700 dark:text-sky-400" />
                        Dự tính điểm tổng kết
                      </span>
                      <button
                        type="button"
                        onClick={() => openWeightsEditor(g)}
                        className="text-xs font-bold text-blue-800 hover:underline dark:text-sky-300"
                      >
                        ({formatWeightBadge(g.weights)} · Đổi)
                      </button>
                    </div>

                    <div className="flex items-center gap-1 text-xs">
                      <span className="text-[var(--text-muted)]">Mục tiêu:</span>
                      {[
                        { label: 'A (8.5)', val: 8.5 },
                        { label: 'B+ (8.0)', val: 8.0 },
                        { label: 'B (7.0)', val: 7.0 },
                      ].map((opt) => (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() => onUpdateGuide({ ...g, targetGrade: opt.val })}
                          className={`rounded-full px-2.5 py-0.5 font-bold transition ${
                            g.targetGrade === opt.val
                              ? 'bg-blue-700 text-white'
                              : 'bg-black/5 text-[var(--text-secondary)] dark:bg-white/10'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Inline Weight Customizer */}
                  {isEditingWeights && (
                    <div className="animate-pop-in mt-3 space-y-3 border-y border-[var(--glass-border-subtle)] py-3.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold text-[var(--text-muted)]">
                          Mẫu nhanh:
                        </span>
                        {WEIGHT_PRESETS.map((preset) => {
                          const isCurrent =
                            g.weights[0] === preset.weights[0] &&
                            g.weights[1] === preset.weights[1] &&
                            g.weights[2] === preset.weights[2];
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => applyWeightPresetToGuide(g, preset)}
                              className={`rounded-full px-2.5 py-1 text-xs font-bold transition ${
                                isCurrent
                                  ? 'bg-blue-700 text-white'
                                  : 'bg-black/6 text-[var(--text-secondary)] hover:bg-black/10 dark:bg-white/10'
                              }`}
                            >
                              {preset.label}
                            </button>
                          );
                        })}
                      </div>

                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                        {([0, 1, 2] as const).map((idx) => (
                          <div key={idx} className="space-y-1.5">
                            <input
                              type="text"
                              aria-label={`Tên cột điểm ${idx + 1}`}
                              className="glass-input !py-1 !text-xs font-semibold"
                              value={draftLabels[idx]}
                              placeholder={`Cột ${idx + 1}`}
                              onChange={(e) => {
                                const next: [string, string, string] = [...draftLabels];
                                next[idx] = e.target.value;
                                setDraftLabels(next);
                              }}
                            />
                            <label className="flex items-center gap-2 text-xs font-semibold text-[var(--text-muted)]">
                              <span>Hệ số:</span>
                              <input
                                type="number"
                                min={0}
                                max={100}
                                step={0.5}
                                className="glass-input !w-20 !py-1 !text-xs font-bold"
                                value={draftWeights[idx]}
                                onChange={(e) => {
                                  const next: [number, number, number] = [...draftWeights];
                                  next[idx] = Math.max(0, Number(e.target.value) || 0);
                                  setDraftWeights(next);
                                }}
                              />
                            </label>
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-[var(--text-muted)]">
                          Tổng hệ số: <strong className="text-[var(--text-primary)]">{sumDraftW}</strong> (đặt <code>0</code> để ẩn cột không dùng)
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingWeightsId(null)}
                            className="btn-liquid-glass !px-3 !py-1 !text-xs"
                          >
                            Hủy
                          </button>
                          <button
                            type="button"
                            disabled={sumDraftW <= 0}
                            onClick={() => saveCustomWeights(g)}
                            className="btn-liquid-primary !px-3 !py-1 !text-xs disabled:opacity-50"
                          >
                            <Save size={12} />
                            Lưu hệ số
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Score Input Columns (auto-adapts to 2 or 3 active weighted columns!) */}
                  <div
                    className={`mt-3 grid gap-2.5 ${
                      activeWeightIndices.length === 2
                        ? 'grid-cols-2'
                        : activeWeightIndices.length === 1
                        ? 'grid-cols-1'
                        : 'grid-cols-3'
                    }`}
                  >
                    {activeWeightIndices.map((idx) => (
                      <label
                        key={idx}
                        className="block text-xs font-semibold text-[var(--text-secondary)]"
                      >
                        <span className="block truncate">{g.weightLabels[idx]}</span>
                        <input
                          type="number"
                          min={0}
                          max={10}
                          step={0.1}
                          placeholder="0 - 10"
                          value={g.scores[idx] ?? ''}
                          onChange={(e) => updateScore(g, idx, e.target.value)}
                          className="glass-input mt-1 !py-1.5 !text-sm font-bold"
                        />
                      </label>
                    ))}
                  </div>

                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 pt-2 text-xs">
                    <div>
                      {calc.finalScore !== null ? (
                        <div className="flex items-center gap-2">
                          <span className="text-[var(--text-muted)]">Tổng kết:</span>
                          <strong className="text-base font-extrabold text-emerald-800 dark:text-emerald-300">
                            {calc.finalScore}
                          </strong>
                          <span className="rounded-full bg-emerald-500/16 px-2.5 py-0.5 text-xs font-bold text-emerald-900 dark:text-emerald-200">
                            {calc.letter} · GPA {calc.gpa4.toFixed(1)}
                          </span>
                        </div>
                      ) : calc.partialAvg !== null ? (
                        <div className="text-[var(--text-secondary)]">
                          TB hiện tại:{' '}
                          <strong className="text-[var(--text-primary)]">{calc.partialAvg}</strong> (
                          {calc.letter})
                        </div>
                      ) : (
                        <div className="text-xs text-[var(--text-muted)]">
                          Nhập điểm quá trình & giữa kỳ để dự đoán điểm cuối kỳ cần đạt.
                        </div>
                      )}
                    </div>

                    {calc.neededFinal !== null && g.weights[2] > 0 && g.scores[2] === null && (
                      <div
                        className={`rounded-xl px-2.5 py-1 text-xs font-bold ${
                          calc.neededFinal > 10
                            ? 'bg-rose-500/15 text-rose-800 dark:text-rose-200'
                            : calc.neededFinal <= 7.5
                            ? 'bg-emerald-500/16 text-emerald-900 dark:text-emerald-200'
                            : 'bg-amber-500/18 text-amber-900 dark:text-amber-200'
                        }`}
                      >
                        {calc.neededFinal > 10
                          ? 'Cần >10đ cuối kỳ (vượt trần)'
                          : calc.neededFinal <= 0
                          ? 'Đã chắc chắn đạt mục tiêu!'
                          : `Cần ≥ ${calc.neededFinal}đ cuối kỳ`}
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
