// Gentle crystalline chime using Web Audio API (no external audio assets required)
export function playGlassChime(mode: 'focus-done' | 'break-done' | 'tick' = 'focus-done') {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes =
      mode === 'focus-done'
        ? [523.25, 659.25, 783.99, 1046.5] // C5 E5 G5 C6
        : mode === 'break-done'
        ? [659.25, 783.99]
        : [880];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.14);

      gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + idx * 0.14 + 0.7);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.14);
      osc.stop(ctx.currentTime + idx * 0.14 + 0.72);
    });
  } catch {
    // Ignore autoplay restrictions silently
  }
}
