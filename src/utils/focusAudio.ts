/**
 * Offline-first Web Audio API acoustic cues for Focus Mode timers.
 * Produces short crisp countdown beeps at 3s / 2s / 1s and a 3-note ascending finish chime (~0.75s).
 * Never flashes the screen and never loops.
 */

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => { /* user gesture may be needed */ });
  }
  return sharedAudioCtx;
}

/** Plays a single short crisp countdown warning beep (used at 3s, 2s, 1s remaining). */
export function playCountdownBeep(muted: boolean): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.18, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  } catch { /* ignore audio errors in restricted environments */ }
}

/**
 * Plays a distinct 3-note ascending acoustic chime (~0.75s total) when reaching 0.
 * Automatically stops after finishing.
 */
export function playFinishChime(muted: boolean): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    // C5 -> E5 -> G5 ascending triad chime
    const notes = [
      { freq: 523.25, start: 0, dur: 0.24 },
      { freq: 659.25, start: 0.16, dur: 0.26 },
      { freq: 783.99, start: 0.32, dur: 0.44 },
    ];
    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(note.freq, now + note.start);
      gain.gain.setValueAtTime(0.0001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(0.22, now + note.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.start);
      osc.stop(now + note.start + note.dur + 0.02);
    }
  } catch { /* ignore audio errors in restricted environments */ }
}

/** Warm up AudioContext inside a user gesture handler so later timer cues play reliably on mobile WebViews. */
export function unlockFocusAudio(): void {
  getAudioContext();
}
