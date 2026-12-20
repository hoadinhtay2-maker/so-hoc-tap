import { useState } from 'react';
import {
  ArrowUpRight,
  BookMarked,
  Calculator,
  Edit3,
  Link2,
  Plus,
  Save,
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

  const [addingGuide, setAddingGuide] = useState(false);
  const [newSubject, setNewSubject] = useState('');
  const [newWeightPreset, setNewWeightPreset] = useState<'1-2-7' | '1-3-6' | '2-3-5'>('1-2-7');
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
    const presetMap: Record<
      '1-2-7' | '1-3-6' | '2-3-5',
      { weights: [number, number, number]; labels: [string, string, string] }
    > = {
      '1-2-7': {
        weights: [1, 2, 7],
        labels: ['Quá trình (HS1)', 'Giữa kỳ / TH (HS2)', 'Cuối kỳ (HS7)'],
      },
      '1-3-6': {
        weights: [1, 3, 6],
        labels: ['Quá trình (HS1)', 'Thực hành (HS3)', 'Cuối kỳ (HS6)'],
      },
      '2-3-5': {
        weights: [2, 3, 5],
        labels: ['Chuyên cần (HS2)', 'Giữa kỳ (HS3)', 'Cuối kỳ (HS5)'],
      },
    };
    const cfg = presetMap[newWeightPreset];
    onAddGuide({
      id: crypto.randomUUID(),
      subject: newSubject.trim(),
      weights: cfg.weights,
      weightLabels: cfg.labels,
      scores: [null, null, null],
      targetGrade: 8.5,
      content: newContent.trim() || 'Ghi chú chiến lược học, sách giáo khoa và bộ đề cần ôn...',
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

  return (
    <div className="space-y-6">
      {/* Pinned Resources Section (Hairline grid, no nested cards!) */}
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
                Cẩm nang ôn thi & Bộ tính điểm dự kiến (Hệ số 1-2-7 / 1-3-6)
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Nhập điểm quá trình & giữa kỳ để tính ngay điểm cuối kỳ tối thiểu cần đạt cho mục tiêu A / B+ / B.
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
                  onChange={(e) =>
                    setNewWeightPreset(e.target.value as '1-2-7' | '1-3-6' | '2-3-5')
                  }
                >
                  <option value="1-2-7">Hệ số 1 - 2 - 7</option>
                  <option value="1-3-6">Hệ số 1 - 3 - 6</option>
                  <option value="2-3-5">Hệ số 2 - 3 - 5</option>
                </select>
              </label>
            </div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">
              Chiến lược học & nguồn đề
              <textarea
                rows={3}
                className="glass-input mt-1 !text-sm"
                placeholder="Ghi chú trọng tâm môn học, thầy cô, tài liệu MinMin..."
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
                        <span className="text-xs font-semibold text-[var(--text-muted)]">
                          Cơ cấu điểm: {g.weights.join(' – ')}
                        </span>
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

                  {/* Guide Strategy Copy */}
                  <div className="mt-4">
                    {isEditing ? (
                      <textarea
                        rows={7}
                        className="glass-input resize-y text-xs leading-relaxed"
                        value={draftContent}
                        onChange={(e) => setDraftContent(e.target.value)}
                      />
                    ) : (
                      <p className="text-sm leading-relaxed whitespace-pre-line text-[var(--text-secondary)]">
                        {g.content}
                      </p>
                    )}
                  </div>
                </div>

                {/* Seamless Grade Calculator Section (Hairline divider instead of nested box!) */}
                <div className="mt-5 border-t border-[var(--glass-border-subtle)] pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--text-primary)]">
                      <Calculator size={15} className="text-blue-700 dark:text-sky-400" />
                      Dự tính điểm tổng kết
                    </span>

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

                  <div className="mt-3 grid grid-cols-3 gap-2.5">
                    {([0, 1, 2] as const).map((idx) => (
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

                    {calc.neededFinal !== null && g.scores[2] === null && (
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
