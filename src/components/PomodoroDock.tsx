import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Coffee,
  Pause,
  Play,
  RotateCcw,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { Lesson } from '@/lib/types';
import { playGlassChime } from '@/lib/sound';

interface PomodoroDockProps {
  lessons: Lesson[];
  activeLessonId: string;
  expanded: boolean;
  onExpandedChange: (v: boolean) => void;
  onSelectLesson: (id: string) => void;
  onLogFocusSession: (minutes: number, lesson?: Lesson) => void;
}

const PRESETS = [
  { id: 'classic', label: '25 / 5', focus: 25, breakMin: 5 },
  { id: 'deep', label: '50 / 10', focus: 50, breakMin: 10 },
  { id: 'sprint', label: '15 / 3', focus: 15, breakMin: 3 },
] as const;

export function PomodoroDock({
  lessons,
  activeLessonId,
  expanded,
  onExpandedChange,
  onSelectLesson,
  onLogFocusSession,
}: PomodoroDockProps) {
  const [presetIdx, setPresetIdx] = useState(0);
  const [phase, setPhase] = useState<'focus' | 'break'>('focus');
  const [secondsLeft, setSecondsLeft] = useState(PRESETS[0].focus * 60);
  const [running, setRunning] = useState(false);
  const [soundOn, setSoundOn] = useState(true);

  const preset = PRESETS[presetIdx];
  const totalSeconds = (phase === 'focus' ? preset.focus : preset.breakMin) * 60;
  const elapsedMinutes = Math.max(1, Math.round((totalSeconds - secondsLeft) / 60));
  const progressPct = totalSeconds > 0 ? ((totalSeconds - secondsLeft) / totalSeconds) * 100 : 0;

  const activeLesson = lessons.find((l) => l.id === activeLessonId);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          if (soundOn) {
            playGlassChime(phase === 'focus' ? 'focus-done' : 'break-done');
          }
          if (phase === 'focus') {
            onLogFocusSession(preset.focus, activeLesson);
            setPhase('break');
            return preset.breakMin * 60;
          } else {
            setPhase('focus');
            return preset.focus * 60;
          }
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running, phase, preset, soundOn, activeLesson, onLogFocusSession]);

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  function selectPreset(idx: number) {
    setPresetIdx(idx);
    setRunning(false);
    setPhase('focus');
    setSecondsLeft(PRESETS[idx].focus * 60);
  }

  function resetTimer() {
    setRunning(false);
    setSecondsLeft((phase === 'focus' ? preset.focus : preset.breakMin) * 60);
  }

  function switchPhase(next: 'focus' | 'break') {
    setRunning(false);
    setPhase(next);
    setSecondsLeft((next === 'focus' ? preset.focus : preset.breakMin) * 60);
  }

  function handleQuickLog() {
    const minsToLog = phase === 'focus' && secondsLeft < totalSeconds ? elapsedMinutes : preset.focus;
    if (soundOn) playGlassChime('focus-done');
    onLogFocusSession(minsToLog, activeLesson);
    resetTimer();
  }

  if (!expanded) {
    return (
      <div className="fixed right-3 bottom-24 z-30 md:right-5 md:bottom-5 md:z-40">
        <button
          type="button"
          onClick={() => onExpandedChange(true)}
          className="glass-pill glass-refract flex items-center gap-2 px-3 py-2 text-left transition hover:-translate-y-0.5 sm:gap-3 sm:px-4 sm:py-2.5"
        >
          <span
            className={`flex h-8 w-8 items-center justify-center rounded-full sm:h-9 sm:w-9 ${
              running
                ? 'bg-gradient-to-br from-blue-700 to-sky-600 text-white'
                : 'bg-sky-500/15 text-sky-800 dark:text-sky-300'
            }`}
          >
            {phase === 'focus' ? <Timer size={16} /> : <Coffee size={16} />}
          </span>
          <div>
            <div className="font-mono text-sm font-extrabold tracking-tight text-[var(--text-primary)]">
              {mins}:{secs}
            </div>
            <div className="hidden max-w-[140px] truncate text-xs font-medium text-[var(--text-muted)] sm:block">
              {running ? activeLesson?.title || 'Đang tập trung...' : 'Pomodoro Focus'}
            </div>
          </div>
        </button>
      </div>
    );
  }

  const r = 52;
  const circ = 2 * Math.PI * r;
  const offset = circ - (progressPct / 100) * circ;

  return (
    <div className="fixed right-3 bottom-24 left-3 z-50 sm:left-auto sm:w-[335px] md:right-4 md:bottom-4 md:z-40">
      <div className="glass-strong glass-refract animate-pop-in p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-500/15 text-sky-800 dark:text-sky-300">
              {phase === 'focus' ? <Timer size={16} /> : <Coffee size={16} />}
            </span>
            <div>
              <div className="text-xs font-extrabold text-[var(--text-primary)]">
                Deep Focus Pomodoro
              </div>
              <div className="text-xs text-[var(--text-muted)]">
                {phase === 'focus' ? 'Phiên tập trung sâu' : 'Nghỉ giải lao phục hồi'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSoundOn((v) => !v)}
              className="btn-liquid-glass !h-8 !w-8 !p-0"
              title={soundOn ? 'Tắt âm báo' : 'Bật âm báo'}
            >
              {soundOn ? <Volume2 size={14} /> : <VolumeX size={14} />}
            </button>
            <button
              type="button"
              onClick={() => onExpandedChange(false)}
              className="btn-liquid-glass !h-8 !w-8 !p-0"
              title="Thu gọn"
            >
              <ChevronDown size={15} />
            </button>
          </div>
        </div>

        {/* Phase switcher */}
        <div className="glass-rail mt-3.5 grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={() => switchPhase('focus')}
            className={`rounded-full py-1.5 text-xs font-bold transition ${
              phase === 'focus' ? 'seg-active' : 'text-[var(--text-secondary)]'
            }`}
          >
            Tập trung
          </button>
          <button
            type="button"
            onClick={() => switchPhase('break')}
            className={`rounded-full py-1.5 text-xs font-bold transition ${
              phase === 'break' ? 'seg-active' : 'text-[var(--text-secondary)]'
            }`}
          >
            Nghỉ ngắn
          </button>
        </div>

        {/* Circular Timer */}
        <div className="relative mx-auto my-4 h-32 w-32">
          <svg className="h-full w-full -rotate-90" viewBox="0 0 120 120">
            <defs>
              <linearGradient id="pomoGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor={phase === 'focus' ? '#0b5ed7' : '#059669'} />
                <stop offset="100%" stopColor={phase === 'focus' ? '#0284c7' : '#0d9488'} />
              </linearGradient>
            </defs>
            <circle
              cx="60"
              cy="60"
              r={r}
              fill="none"
              stroke="rgba(110,142,184,0.22)"
              strokeWidth="8"
            />
            <circle
              cx="60"
              cy="60"
              r={r}
              fill="none"
              stroke="url(#pomoGrad)"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={circ}
              strokeDashoffset={offset}
              style={{ transition: 'stroke-dashoffset 0.5s ease' }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-mono text-3xl font-extrabold tracking-tight text-[var(--text-primary)]">
              {mins}:{secs}
            </span>
            <span className="text-xs font-semibold text-[var(--text-muted)]">
              {running ? 'Đang chạy' : 'Tạm dừng'}
            </span>
          </div>
        </div>

        {/* Presets */}
        <div className="flex items-center justify-center gap-1.5">
          {PRESETS.map((p, i) => (
            <button
              key={p.id}
              type="button"
              onClick={() => selectPreset(i)}
              className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                presetIdx === i
                  ? 'bg-blue-700 text-white'
                  : 'bg-black/5 text-[var(--text-secondary)] hover:bg-black/10 dark:bg-white/8'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Linked Lesson Selector */}
        <div className="mt-3.5">
          <label className="block text-xs font-semibold text-[var(--text-secondary)]">
            Gắn với bài học (tự cộng phút học)
            <select
              value={activeLessonId}
              onChange={(e) => onSelectLesson(e.target.value)}
              className="glass-input mt-1.5 !py-1.5 !text-xs"
            >
              <option value="">Tự học chung (không gắn bài)</option>
              {lessons.map((l) => (
                <option key={l.id} value={l.id}>
                  [{l.subject}] {l.title.replace(/\n+/g, ' ')}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Controls */}
        <div className="mt-4 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className="btn-liquid-primary flex-1 !py-2 !text-xs"
          >
            {running ? <Pause size={14} /> : <Play size={14} />}
            {running ? 'Tạm dừng' : 'Bắt đầu'}
          </button>
          <button
            type="button"
            onClick={resetTimer}
            className="btn-liquid-glass !px-3 !py-2 !text-xs"
            title="Đặt lại đồng hồ"
          >
            <RotateCcw size={14} />
          </button>
          <button
            type="button"
            onClick={handleQuickLog}
            className="btn-liquid-glass !px-3 !py-2 !text-xs !text-emerald-800 dark:!text-emerald-300"
            title="Ghi nhận ngay phiên tập trung này vào biểu đồ & streak"
          >
            <CheckCircle2 size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
