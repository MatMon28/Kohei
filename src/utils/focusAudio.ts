/**
 * Offline-first Web Audio API acoustic cues for Focus Mode timers.
 * Produces short crisp countdown beeps at 3s / 2s / 1s and a 3-note ascending finish chime (~0.75s).
 * Never flashes the screen and never loops.
 */

let sharedAudioCtx: AudioContext | null = null;
let masterBus: AudioNode | null = null;
let externalAudioMuted = false;

/**
 * Strictly mutes/unmutes all Timer and Tabata cues when Coach Music is actively playing.
 */
export function setExternalAudioMuted(muted: boolean): void {
  externalAudioMuted = Boolean(muted);
}

export function isExternalAudioMuted(): boolean {
  return externalAudioMuted;
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new Ctx();
      masterBus = null;
    } catch {
      return null;
    }
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => { /* user gesture may be needed */ });
  }
  return sharedAudioCtx;
}

/**
 * Master loudness chain (`masterGain -> DynamicsCompressor -> destination`)
 * so Timer and Tabata cues cut cleanly through a noisy gym floor without clipping.
 */
function getMasterDestination(ctx: AudioContext): AudioNode {
  if (masterBus && sharedAudioCtx === ctx) return masterBus;
  try {
    const masterGain = ctx.createGain();
    masterGain.gain.value = 1.85;
    if (typeof ctx.createDynamicsCompressor === 'function') {
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-14, ctx.currentTime);
      compressor.knee.setValueAtTime(10, ctx.currentTime);
      compressor.ratio.setValueAtTime(8, ctx.currentTime);
      compressor.attack.setValueAtTime(0.002, ctx.currentTime);
      compressor.release.setValueAtTime(0.12, ctx.currentTime);
      masterGain.connect(compressor);
      compressor.connect(ctx.destination);
    } else {
      masterGain.connect(ctx.destination);
    }
    masterBus = masterGain;
    return masterGain;
  } catch {
    return ctx.destination;
  }
}

/** Plays a single short crisp countdown warning beep (used at 3s, 2s, 1s remaining before start). */
export function playCountdownBeep(muted: boolean, ignoreExternalMute = false): void {
  if (muted || (!ignoreExternalMute && externalAudioMuted)) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const dest = getMasterDestination(ctx);
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1046.5, now); // C6 cuts through gym floor noise
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.45, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.14);
  } catch { /* ignore audio errors in restricted environments */ }
}

/**
 * Plays a loud, clear ringing bell (metallic harmonic overtones, crisp attack, ~0.95s decay)
 * to signal the start of a Work interval.
 */
export function playWorkStartBell(muted: boolean): void {
  if (muted || externalAudioMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const dest = getMasterDestination(ctx);
    const now = ctx.currentTime;
    const partials = [
      { freq: 987.77, amp: 0.52, dur: 0.95 },   // B5 fundamental
      { freq: 1975.53, amp: 0.30, dur: 0.72 },  // 2.0x octave
      { freq: 2722.0, amp: 0.22, dur: 0.52 },   // 2.756x bell partial
      { freq: 4020.0, amp: 0.14, dur: 0.34 },   // 4.07x bright shimmer
    ];
    for (const p of partials) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(p.freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(p.amp, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + p.dur);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + p.dur + 0.02);
    }
  } catch { /* ignore audio errors in restricted environments */ }
}

/**
 * Plays a clearly distinct, longer ringing end-of-work bell/chime (~2.0s)
 * when a Work interval or Countdown finishes.
 */
export function playWorkEndChime(muted: boolean): void {
  if (muted || externalAudioMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const dest = getMasterDestination(ctx);
    const now = ctx.currentTime;
    // Double-strike descending bell/gong with metallic harmonics and two-stage ~1.85s decay
    const strikes = [
      { freq: 880.0, start: 0, gain: 0.46 },     // A5
      { freq: 659.25, start: 0.28, gain: 0.52 }, // E5 long ring
    ];
    for (const strike of strikes) {
      const partials = [
        { ratio: 1, gain: strike.gain, sustain: 0.65, end: 1.85 },
        { ratio: 2.0, gain: strike.gain * 0.52, sustain: 0.45, end: 1.35 },
        { ratio: 2.756, gain: strike.gain * 0.34, sustain: 0.30, end: 0.95 },
        { ratio: 4.07, gain: strike.gain * 0.18, sustain: 0.18, end: 0.60 },
      ];
      for (const p of partials) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(strike.freq * p.ratio, now + strike.start);
        gain.gain.setValueAtTime(0.0001, now + strike.start);
        gain.gain.exponentialRampToValueAtTime(p.gain, now + strike.start + 0.006);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, p.gain * 0.28), now + strike.start + p.sustain);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + strike.start + p.end);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(now + strike.start);
        osc.stop(now + strike.start + p.end + 0.02);
      }
    }
  } catch { /* ignore audio errors in restricted environments */ }
}

export const playFinishChime = playWorkEndChime;

/** Warm up AudioContext inside a user gesture handler so later timer cues play reliably on mobile WebViews. */
export function unlockFocusAudio(): void {
  getAudioContext();
}
