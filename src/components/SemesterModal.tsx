import { useMemo, useRef, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Download,
  Eye,
  FolderPlus,
  GraduationCap,
  History,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  AppState,
  ArchivedSemester,
  Lesson,
  SemesterMeta,
  SubjectGuide,
} from '@/lib/types';
import { buildArchiveFromState, suggestNextSemester } from '@/lib/storage';
import { formatDateVN, todayISO } from '@/lib/study-utils';
import { exportSemesterPackageJSON, parseSemesterPackageJSON } from '@/lib/sync';

export interface StartNewSemesterPayload {
  archiveName: string;
  archiveYear: string;
  archiveNote: string;
  downloadArchiveJson: boolean;
  newSemester: SemesterMeta;
  carryUnfinishedLessons: boolean;
  keepPinnedResources: boolean;
  keepOldGuides: boolean;
  starterSubjects: string[];
  createStarterLessonPerSubject: boolean;
}

interface SemesterModalProps {
  state: AppState;
  viewingArchiveId: string | null;
  onUpdateCurrentMeta: (meta: SemesterMeta) => void;
  onSnapshotOnly: (archiveName: string, archiveYear: string, archiveNote: string, downloadJson: boolean) => void;
  onArchiveAndStartNew: (payload: StartNewSemesterPayload) => void;
  onViewArchive: (archive: ArchivedSemester) => void;
  onRestoreArchive: (archive: ArchivedSemester) => void;
  onDeleteArchive: (id: string) => void;
  onImportArchive: (pkg: ArchivedSemester) => void;
  onClose: () => void;
}

export function buildStarterDataFromSubjects(
  subjects: string[],
  createStarterLessons: boolean,
  startDate: string
): { lessons: Lesson[]; guides: SubjectGuide[] } {
  const cleanSubjects = [...new Set(subjects.map((s) => s.trim()).filter(Boolean))];
  const guides: SubjectGuide[] = cleanSubjects.map((sub) => ({
    id: crypto.randomUUID(),
    subject: sub,
    weights: [1, 2, 7],
    weightLabels: ['Quá trình (HS1)', 'Giữa kỳ / TH (HS2)', 'Thi Cuối kỳ (HS7)'],
    scores: [null, null, null],
    targetGrade: 8.5,
    content: `Cẩm nang môn ${sub}\n\n• Tài liệu chính & giáo trình:\n• Trọng tâm kiểm tra giữa kỳ / thực hành:\n• Kinh nghiệm ôn thi cuối kỳ:`,
  }));

  const lessons: Lesson[] = createStarterLessons
    ? cleanSubjects.map((sub) => ({
        id: crypto.randomUUID(),
        title: `1. Bài mở đầu — ${sub}`,
        subject: sub,
        status: 'Chưa học',
        progress: 0,
        studyDate: startDate || todayISO(),
        completedDate: '',
        links: '',
        docs: false,
        note: '',
        priority: 'medium',
        srsStage: 0,
        nextReviewDate: '',
        lastReviewedDate: '',
        studyMinutes: 0,
      }))
    : [];

  return { lessons, guides };
}

export function SemesterModal({
  state,
  viewingArchiveId,
  onUpdateCurrentMeta,
  onSnapshotOnly,
  onArchiveAndStartNew,
  onViewArchive,
  onRestoreArchive,
  onDeleteArchive,
  onImportArchive,
  onClose,
}: SemesterModalProps) {
  const [tab, setTab] = useState<'pack' | 'vault'>('pack');

  // Part 1: Current semester archive fields
  const [archiveName, setArchiveName] = useState(state.currentSemester.name);
  const [archiveYear, setArchiveYear] = useState(state.currentSemester.academicYear);
  const [archiveNote, setArchiveNote] = useState(state.currentSemester.note || '');
  const [downloadJson, setDownloadJson] = useState(true);

  // Part 2: New semester fields
  const suggestion = useMemo(() => suggestNextSemester(state.currentSemester), [state.currentSemester]);
  const [newName, setNewName] = useState(suggestion.name);
  const [newYear, setNewYear] = useState(suggestion.academicYear);
  const [newStartDate, setNewStartDate] = useState(todayISO());
  const [carryUnfinished, setCarryUnfinished] = useState(false);
  const [keepPinned, setKeepPinned] = useState(true);
  const [keepOldGuides, setKeepOldGuides] = useState(false);
  const [rawSubjects, setRawSubjects] = useState('');
  const [createStarterLessons, setCreateStarterLessons] = useState(true);

  // Vault confirmations & import
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmRestoreId, setConfirmRestoreId] = useState<string | null>(null);
  const [vaultFeedback, setVaultFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const importRef = useRef<HTMLInputElement>(null);

  const previewArchive = useMemo(
    () => buildArchiveFromState(state, archiveName, archiveYear, archiveNote),
    [state, archiveName, archiveYear, archiveNote]
  );

  const unfinishedCount = useMemo(
    () => state.lessons.filter((l) => l.status !== 'Finish').length,
    [state.lessons]
  );

  const parsedNewSubjects = useMemo(
    () =>
      rawSubjects
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean),
    [rawSubjects]
  );

  function handlePackAndStart(e: React.FormEvent) {
    e.preventDefault();
    if (!archiveName.trim() || !newName.trim()) return;
    onArchiveAndStartNew({
      archiveName: archiveName.trim(),
      archiveYear: archiveYear.trim() || String(new Date().getFullYear()),
      archiveNote: archiveNote.trim(),
      downloadArchiveJson: downloadJson,
      newSemester: {
        id: crypto.randomUUID(),
        name: newName.trim(),
        academicYear: newYear.trim() || String(new Date().getFullYear()),
        startDate: newStartDate || todayISO(),
        note: '',
      },
      carryUnfinishedLessons: carryUnfinished,
      keepPinnedResources: keepPinned,
      keepOldGuides,
      starterSubjects: parsedNewSubjects,
      createStarterLessonPerSubject: createStarterLessons,
    });
  }

  async function handleImportPackage(file: File | undefined) {
    if (!file) return;
    setVaultFeedback(null);
    try {
      const pkg = await parseSemesterPackageJSON(file);
      onImportArchive(pkg);
      setVaultFeedback({
        ok: true,
        text: `Đã nhập gói học kỳ "${pkg.name}" (${pkg.summary.totalLessons} bài học) vào Kho lưu trữ!`,
      });
    } catch (err) {
      setVaultFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Không thể đọc file gói học kỳ.',
      });
    }
  }

  return (
    <div className="glass-backdrop" onClick={onClose}>
      <div
        className="glass-strong animate-pop-in max-h-[92vh] w-full max-w-3xl overflow-y-auto p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue-500/14 text-blue-800 dark:text-sky-300">
              <Archive size={21} />
            </span>
            <div>
              <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
                Đóng gói học kỳ & Quản lý Kỳ học
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Lưu trữ trọn vẹn dữ liệu kỳ hiện tại và khởi tạo không gian sạch cho học kỳ mới.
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

        {/* Tab Switcher */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div className="glass-rail inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => setTab('pack')}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold transition ${
                tab === 'pack'
                  ? 'seg-active'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <FolderPlus size={14} />
              Đóng gói & Tạo kỳ mới
            </button>
            <button
              type="button"
              onClick={() => setTab('vault')}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold transition ${
                tab === 'vault'
                  ? 'seg-active'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <History size={14} />
              Kho học kỳ đã lưu ({state.archivedSemesters.length})
            </button>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/14 px-3 py-1 text-xs font-bold text-sky-900 dark:text-sky-200">
            <GraduationCap size={14} />
            Đang mở: {state.currentSemester.name} · {state.currentSemester.academicYear}
          </span>
        </div>

        {tab === 'pack' ? (
          <form onSubmit={handlePackAndStart} className="mt-5 space-y-6">
            {/* Step 1: Package Current Semester */}
            <section className="border-t border-[var(--glass-border-subtle)] pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-[var(--text-primary)]">
                  1. Đóng gói học kỳ hiện tại
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateCurrentMeta({
                      ...state.currentSemester,
                      name: archiveName.trim() || state.currentSemester.name,
                      academicYear: archiveYear.trim() || state.currentSemester.academicYear,
                      note: archiveNote.trim(),
                    });
                  }}
                  className="inline-flex items-center gap-1 text-xs font-bold text-blue-800 hover:underline dark:text-sky-300"
                >
                  <Save size={13} />
                  Chỉ lưu tên kỳ hiện tại
                </button>
              </div>

              {/* Compact Current Semester Metrics Strip (No nested cards!) */}
              <div className="mt-3 grid grid-cols-2 divide-x divide-[var(--glass-border-subtle)] border-y border-[var(--glass-border-subtle)] py-3 sm:grid-cols-4">
                <div className="px-3 first:pl-0">
                  <div className="text-xs text-[var(--text-muted)]">Hoàn thành</div>
                  <div className="mt-0.5 text-sm font-extrabold text-[var(--text-primary)]">
                    {previewArchive.summary.completedLessons}/{previewArchive.summary.totalLessons} bài ({previewArchive.summary.completionPercent}%)
                  </div>
                </div>
                <div className="px-3">
                  <div className="text-xs text-[var(--text-muted)]">Nhóm môn</div>
                  <div className="mt-0.5 text-sm font-extrabold text-[var(--text-primary)]">
                    {previewArchive.summary.subjectCount} môn
                  </div>
                </div>
                <div className="px-3">
                  <div className="text-xs text-[var(--text-muted)]">Tập trung</div>
                  <div className="mt-0.5 text-sm font-extrabold text-[var(--text-primary)]">
                    {previewArchive.summary.totalStudyMinutes} phút
                  </div>
                </div>
                <div className="px-3">
                  <div className="text-xs text-[var(--text-muted)]">GPA dự kiến</div>
                  <div className="mt-0.5 text-sm font-extrabold text-emerald-800 dark:text-emerald-300">
                    {previewArchive.summary.estimatedGpa4 !== null
                      ? `${previewArchive.summary.estimatedGpa4.toFixed(2)} / 4.0`
                      : 'Chưa nhập điểm'}
                  </div>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="block text-xs font-semibold text-[var(--text-secondary)] sm:col-span-2">
                  Tên gói học kỳ cần lưu *
                  <input
                    required
                    className="glass-input mt-1.5 !text-sm"
                    value={archiveName}
                    onChange={(e) => setArchiveName(e.target.value)}
                    placeholder="Ví dụ: Năm 3 · Học kỳ I"
                  />
                </label>
                <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                  Năm học
                  <input
                    className="glass-input mt-1.5 !text-sm"
                    value={archiveYear}
                    onChange={(e) => setArchiveYear(e.target.value)}
                    placeholder="2026"
                  />
                </label>
              </div>

              <label className="mt-3 block text-xs font-semibold text-[var(--text-secondary)]">
                Ghi chú tổng kết kỳ (tuỳ chọn)
                <input
                  className="glass-input mt-1.5 !text-sm"
                  value={archiveNote}
                  onChange={(e) => setArchiveNote(e.target.value)}
                  placeholder="Ví dụ: Đã thi xong Dược lý & GPB, cần giữ tài liệu Nội cơ sở..."
                />
              </label>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={downloadJson}
                    onChange={(e) => setDownloadJson(e.target.checked)}
                    className="h-4 w-4 accent-blue-700"
                  />
                  <span>Tự động tải thêm file gói học kỳ (.json) về máy để dự phòng</span>
                </label>

                <button
                  type="button"
                  onClick={() =>
                    onSnapshotOnly(archiveName.trim(), archiveYear.trim(), archiveNote.trim(), downloadJson)
                  }
                  className="btn-liquid-glass !px-3 !py-1.5 !text-xs"
                >
                  <Archive size={13} />
                  Chỉ lưu bản đóng gói (chưa tạo kỳ mới)
                </button>
              </div>
            </section>

            {/* Step 2: Configure New Semester */}
            <section className="border-t border-[var(--glass-border-subtle)] pt-5">
              <div className="flex items-center gap-2">
                <Sparkles size={16} className="text-blue-700 dark:text-sky-400" />
                <h3 className="text-sm font-extrabold text-[var(--text-primary)]">
                  2. Khởi tạo Học kỳ mới
                </h3>
              </div>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Toàn bộ bài học, ghi chú, biểu đồ và cẩm nang của kỳ cũ sẽ được niêm phong an toàn trong Kho lưu trữ trước khi chuyển sang kỳ mới.
              </p>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12">
                <label className="block text-xs font-semibold text-[var(--text-secondary)] sm:col-span-6">
                  Tên học kỳ mới *
                  <input
                    required
                    className="glass-input mt-1.5 !text-sm"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Ví dụ: Năm 3 · Học kỳ II"
                  />
                </label>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] sm:col-span-3">
                  Năm học
                  <input
                    className="glass-input mt-1.5 !text-sm"
                    value={newYear}
                    onChange={(e) => setNewYear(e.target.value)}
                    placeholder="2026-2027"
                  />
                </label>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] sm:col-span-3">
                  Ngày bắt đầu
                  <input
                    type="date"
                    className="glass-input mt-1.5 !text-sm"
                    value={newStartDate}
                    onChange={(e) => setNewStartDate(e.target.value)}
                  />
                </label>
              </div>

              {/* Carryover checkboxes */}
              <div className="mt-4 space-y-2.5 text-xs text-[var(--text-secondary)]">
                <label className="flex cursor-pointer items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={carryUnfinished}
                    onChange={(e) => setCarryUnfinished(e.target.checked)}
                    className="h-4 w-4 accent-blue-700"
                  />
                  <span>
                    Chuyển tiếp <strong>{unfinishedCount} bài học chưa hoàn thành</strong> sang kỳ mới để học tiếp
                  </span>
                </label>

                <label className="flex cursor-pointer items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={keepPinned}
                    onChange={(e) => setKeepPinned(e.target.checked)}
                    className="h-4 w-4 accent-blue-700"
                  />
                  <span>Giữ lại các Tài liệu ghim (Pinned links) sang kỳ mới</span>
                </label>

                <label className="flex cursor-pointer items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={keepOldGuides}
                    onChange={(e) => setKeepOldGuides(e.target.checked)}
                    className="h-4 w-4 accent-blue-700"
                  />
                  <span>Giữ lại Cẩm nang môn học của kỳ cũ (xóa trống điểm cũ)</span>
                </label>
              </div>

              {/* Quick seed new subjects */}
              <div className="mt-4">
                <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                  Nhập nhanh danh sách môn học kỳ mới (tuỳ chọn — cách nhau bởi dấu phẩy hoặc xuống dòng)
                  <textarea
                    rows={2}
                    className="glass-input mt-1.5 !text-sm"
                    value={rawSubjects}
                    onChange={(e) => setRawSubjects(e.target.value)}
                    placeholder="Ví dụ: Ngoại cơ sở 1, Vi sinh, Ký sinh trùng, Sinh lý bệnh - Miễn dịch"
                  />
                </label>

                {parsedNewSubjects.length > 0 && (
                  <div className="mt-2.5 space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {parsedNewSubjects.map((sub) => (
                        <span
                          key={sub}
                          className="rounded-full bg-blue-500/14 px-2.5 py-0.5 text-xs font-bold text-blue-900 dark:text-sky-200"
                        >
                          {sub}
                        </span>
                      ))}
                    </div>
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
                      <input
                        type="checkbox"
                        checked={createStarterLessons}
                        onChange={(e) => setCreateStarterLessons(e.target.checked)}
                        className="h-4 w-4 accent-blue-700"
                      />
                      <span>
                        Tự tạo sẵn 1 bài mở đầu & 1 Cẩm nang môn (hệ số 1-2-7) cho mỗi môn vừa nhập
                      </span>
                    </label>
                  </div>
                )}
              </div>
            </section>

            {/* Action Footer */}
            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[var(--glass-border-subtle)] pt-4">
              <button type="button" onClick={onClose} className="btn-liquid-glass !text-xs">
                Hủy
              </button>
              <button type="submit" className="btn-liquid-primary !text-xs">
                <Archive size={15} />
                Đóng gói kỳ hiện tại & Bắt đầu kỳ mới
              </button>
            </div>
          </form>
        ) : (
          /* Tab 2: Archived Semesters Vault */
          <section className="mt-5 border-t border-[var(--glass-border-subtle)] pt-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-[var(--text-primary)]">
                  Kho các học kỳ đã đóng gói
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Bấm <strong>Xem lại</strong> để mở toàn bộ biểu đồ, bài giảng và ghi chú của kỳ cũ ở chế độ chỉ đọc mà không làm mất kỳ hiện tại.
                </p>
              </div>
              <button
                type="button"
                onClick={() => importRef.current?.click()}
                className="btn-liquid-glass !px-3.5 !py-1.5 !text-xs"
              >
                <Upload size={14} />
                Nhập gói kỳ (.json)
              </button>
              <input
                ref={importRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => handleImportPackage(e.target.files?.[0])}
              />
            </div>

            {vaultFeedback && (
              <div
                className={`mt-4 flex items-center gap-2 rounded-2xl px-4 py-3 text-xs font-semibold ${
                  vaultFeedback.ok
                    ? 'bg-emerald-500/14 text-emerald-900 dark:text-emerald-200'
                    : 'bg-rose-500/14 text-rose-800 dark:text-rose-200'
                }`}
              >
                <CheckCircle2 size={15} className="shrink-0" />
                <span>{vaultFeedback.text}</span>
              </div>
            )}

            {state.archivedSemesters.length === 0 ? (
              <div className="py-10 text-center">
                <Archive size={28} className="mx-auto text-[var(--text-muted)]" />
                <p className="mt-2.5 text-sm font-semibold text-[var(--text-secondary)]">
                  Chưa có học kỳ nào được đóng gói.
                </p>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Chuyển sang tab <strong>Đóng gói & Tạo kỳ mới</strong> để lưu lại học kỳ hiện tại của bạn.
                </p>
              </div>
            ) : (
              <div className="mt-4 divide-y divide-[var(--glass-border-subtle)]">
                {state.archivedSemesters.map((pkg) => {
                  const isViewing = viewingArchiveId === pkg.id;
                  return (
                    <div key={pkg.id} className="py-4 first:pt-1">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="text-sm font-extrabold text-[var(--text-primary)]">
                              {pkg.name}
                            </h4>
                            <span className="rounded-full bg-blue-500/14 px-2.5 py-0.5 text-xs font-bold text-blue-900 dark:text-sky-200">
                              {pkg.academicYear}
                            </span>
                            {isViewing && (
                              <span className="rounded-full bg-emerald-500/16 px-2.5 py-0.5 text-xs font-bold text-emerald-900 dark:text-emerald-200">
                                Đang xem lại
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                            <span>Đóng gói ngày {formatDateVN(pkg.archivedAt.slice(0, 10))}</span>
                            <span>·</span>
                            <span>
                              {pkg.summary.completedLessons}/{pkg.summary.totalLessons} bài ({pkg.summary.completionPercent}%)
                            </span>
                            <span>·</span>
                            <span>{pkg.summary.subjectCount} môn</span>
                            <span>·</span>
                            <span>{pkg.summary.totalStudyMinutes} phút Focus</span>
                            {pkg.summary.estimatedGpa4 !== null && (
                              <>
                                <span>·</span>
                                <span className="font-bold text-emerald-800 dark:text-emerald-300">
                                  GPA {pkg.summary.estimatedGpa4.toFixed(2)}
                                </span>
                              </>
                            )}
                          </div>
                          {pkg.note && (
                            <p className="mt-1.5 text-xs text-[var(--text-secondary)]">{pkg.note}</p>
                          )}
                          <div className="liquid-progress-track mt-2.5 max-w-sm !h-1.5">
                            <div
                              className="liquid-progress-fill"
                              style={{ width: `${pkg.summary.completionPercent}%` }}
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onViewArchive(pkg)}
                            className="btn-liquid-primary !px-3 !py-1.5 !text-xs"
                          >
                            <Eye size={13} />
                            Xem lại
                          </button>

                          {confirmRestoreId === pkg.id ? (
                            <div className="flex items-center gap-1.5 rounded-full bg-amber-500/18 px-3 py-1 text-xs">
                              <span className="font-bold text-amber-900 dark:text-amber-200">
                                Khôi phục kỳ này?
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmRestoreId(null);
                                  onRestoreArchive(pkg);
                                }}
                                className="rounded-full bg-amber-800 px-2.5 py-0.5 font-bold text-white"
                              >
                                Đồng ý
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmRestoreId(null)}
                                className="text-[var(--text-secondary)] underline"
                              >
                                Hủy
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmRestoreId(pkg.id)}
                              className="btn-liquid-glass !px-3 !py-1.5 !text-xs"
                              title="Đưa học kỳ này trở lại làm học kỳ đang học (kỳ hiện tại sẽ tự động được đóng gói trước)"
                            >
                              <RotateCcw size={13} />
                              Khôi phục
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => exportSemesterPackageJSON(pkg)}
                            className="btn-liquid-glass !px-3 !py-1.5 !text-xs"
                            title="Tải file JSON riêng của gói học kỳ này"
                          >
                            <Download size={13} />
                            JSON
                          </button>

                          {confirmDeleteId === pkg.id ? (
                            <div className="flex items-center gap-1.5 rounded-full bg-rose-500/15 px-3 py-1 text-xs">
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmDeleteId(null);
                                  onDeleteArchive(pkg.id);
                                }}
                                className="rounded-full bg-rose-700 px-2.5 py-0.5 font-bold text-white"
                              >
                                Xóa luôn
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="text-[var(--text-secondary)] underline"
                              >
                                Hủy
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(pkg.id)}
                              className="btn-liquid-glass !px-2.5 !py-1.5 !text-xs !text-rose-800 dark:!text-rose-300"
                              title="Xóa gói học kỳ này khỏi Kho lưu trữ"
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
